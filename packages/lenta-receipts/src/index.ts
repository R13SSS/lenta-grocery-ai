/**
 * @lga/lenta-receipts — deterministic parser for Lenta in-store purchase receipts.
 *
 * Input: one item of `GET /api-gateway/v1/purchases` (`OrderList[]`) and the full response of
 * `GET /api-gateway/v1/purchases/details?id=<Id>`, exactly as the owner's iPhone fetched them.
 * Shapes are documented in docs/phase04/LENTA_PAYLOAD_SHAPES.md (captured 2026-11-26, 32 receipts).
 *
 * Rules (financial accuracy first):
 *  - money arrives as JSON numbers in rubles → integer kopecks via string parsing (@lga/money);
 *  - `PositionValue` is authoritative per line; Σ PositionValue must equal `PaySum` exactly;
 *  - `TotalPrice` is ignored (observed float artefacts such as `…41998`);
 *  - negative amounts (refunds) are not modelled yet → `NEGATIVE` failure, excluded from totals;
 *  - anything unexpected fails loudly with a code — never guessed.
 */
import { fromRubJsonNumber, quantityMilliFromJson, sum, type Kopecks, type MilliUnits } from '@lga/money';
import { LentaTimeError, parseLentaPurchaseTime } from '@lga/lenta-time';

/** Bump when parsing semantics change (stored with every receipt). */
export const PARSER_VERSION = 1;

export const LIMITS = {
  maxLines: 500,
  maxNameLength: 500,
  maxTitleLength: 300,
  maxUrlLength: 1000,
} as const;

export type ParseFailureCode =
  | 'SHAPE'
  | 'ID'
  | 'MONEY'
  | 'QUANTITY'
  | 'TIME'
  | 'NEGATIVE'
  | 'EMPTY'
  | 'SUM_MISMATCH'
  | 'LIST_DETAIL_MISMATCH'
  | 'FLAG'
  | 'LIMIT';

export class ReceiptParseError extends Error {
  override readonly name = 'ReceiptParseError';
  constructor(
    readonly code: ParseFailureCode,
    message: string,
  ) {
    super(message);
  }
}

export interface ParsedLine {
  /** 1-based position in `OrderItemList` (product ids repeat within a receipt). */
  readonly lineNo: number;
  readonly productId: string;
  readonly name: string;
  readonly isWeighted: boolean;
  /** Pieces × 1000 or kilograms × 1000 (Lenta rounds weighed quantities to 0.01 kg). */
  readonly quantityMilli: MilliUnits;
  readonly unitPriceKop: Kopecks;
  readonly unitPriceWeightKop: Kopecks;
  /** Authoritative line total. */
  readonly positionValueKop: Kopecks;
  readonly imageUrl: string | null;
}

export interface ParsedReceipt {
  /** Lenta `Id`, e.g. `0046/1/123/4567`. Unique per purchase (32/32 observed). */
  readonly sourceReceiptId: string;
  readonly purchasedAtUtc: string;
  readonly sourceDateTime: string;
  readonly sourceDate: string;
  /** Moscow calendar date of the purchase. */
  readonly localDate: string;
  readonly accountingMonth: string;
  readonly storeTitle: string;
  readonly storeAddress: string | null;
  readonly storeType: string | null;
  readonly marketType: string | null;
  /** Amount of the purchase (= Σ lines). */
  readonly paySumKop: Kopecks;
  readonly savingKop: Kopecks;
  readonly savingLentaKop: Kopecks;
  /** Loyalty points × 100 (points are not money; kept for later analysis). */
  readonly loyaltyAppliedCenti: number;
  readonly loyaltyPointsCenti: number;
  readonly lines: readonly ParsedLine[];
}

export type ParseResult =
  | { readonly ok: true; readonly receipt: ParsedReceipt }
  | { readonly ok: false; readonly code: ParseFailureCode; readonly message: string; readonly sourceReceiptId: string | null };

export interface ListItemSummary {
  readonly sourceReceiptId: string;
  readonly paySumKop: Kopecks;
  readonly sourceDateTime: string;
  readonly sourceDate: string;
}

const RECEIPT_ID_RE = /^\d{1,6}(?:\/\d{1,12}){3}$/;
const PRODUCT_ID_RE = /^\d{1,12}$/;

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function obj(v: unknown, what: string): Obj {
  if (!isObj(v)) throw new ReceiptParseError('SHAPE', `${what} must be an object`);
  return v;
}

function str(o: Obj, key: string, max: number, what: string): string {
  const v = o[key];
  if (typeof v !== 'string') throw new ReceiptParseError('SHAPE', `${what}.${key} must be a string`);
  if (v.length > max) throw new ReceiptParseError('LIMIT', `${what}.${key} is longer than ${max}`);
  return v;
}

function optStr(o: Obj, key: string, max: number, what: string): string | null {
  const v = o[key];
  if (v === undefined || v === null || v === '') return null;
  return str(o, key, max, what);
}

function money(o: Obj, key: string, what: string): Kopecks {
  let k: Kopecks;
  try {
    k = fromRubJsonNumber(o[key]);
  } catch (e) {
    throw new ReceiptParseError('MONEY', `${what}.${key}: ${(e as Error).message}`);
  }
  if (k < 0) throw new ReceiptParseError('NEGATIVE', `${what}.${key} is negative (refunds are not supported yet)`);
  return k;
}

/** Loyalty points: same decimal format as money, stored as hundredths. Missing → 0. */
function points(o: Obj | null, key: string, what: string): number {
  if (!o || o[key] === undefined || o[key] === null) return 0;
  try {
    return fromRubJsonNumber(o[key]);
  } catch (e) {
    throw new ReceiptParseError('MONEY', `${what}.${key}: ${(e as Error).message}`);
  }
}

function receiptId(o: Obj, what: string): string {
  const id = o['Id'];
  if (typeof id !== 'string' || !RECEIPT_ID_RE.test(id)) {
    throw new ReceiptParseError('ID', `${what}.Id has an unexpected format`);
  }
  return id;
}

function time(dateTime: unknown, date: unknown, accountingTimeZone: string | undefined) {
  try {
    return parseLentaPurchaseTime(dateTime, date, accountingTimeZone ? { accountingTimeZone } : {});
  } catch (e) {
    if (e instanceof LentaTimeError) throw new ReceiptParseError('TIME', `${e.code}: ${e.message}`);
    throw e;
  }
}

/** Validates one list item (used to decide which receipts need details). */
export function summarizeListItem(item: unknown): ListItemSummary {
  const o = obj(item, 'list item');
  const sourceReceiptId = receiptId(o, 'list item');
  const paySumKop = money(o, 'PaySum', 'list item');
  const sourceDateTime = str(o, 'DeliveryDateTime', 40, 'list item');
  const sourceDate = str(o, 'DeliveryDate', 20, 'list item');
  time(sourceDateTime, sourceDate, undefined);
  return { sourceReceiptId, paySumKop, sourceDateTime, sourceDate };
}

/** Safe variant for callers that need an id even from a broken item. */
export function receiptIdOf(item: unknown): string | null {
  if (!isObj(item)) return null;
  const id = item['Id'];
  return typeof id === 'string' && RECEIPT_ID_RE.test(id) ? id : null;
}

export function parseLentaReceipt(
  listItem: unknown,
  detailResponse: unknown,
  options: { accountingTimeZone?: string } = {},
): ParseResult {
  const sourceReceiptId = receiptIdOf(listItem);
  try {
    return { ok: true, receipt: parseStrict(listItem, detailResponse, options.accountingTimeZone) };
  } catch (e) {
    if (e instanceof ReceiptParseError) return { ok: false, code: e.code, message: e.message, sourceReceiptId };
    throw e;
  }
}

function parseStrict(listItem: unknown, detailResponse: unknown, accountingTimeZone: string | undefined): ParsedReceipt {
  const list = summarizeListItem(listItem);
  const l = listItem as Obj;

  const resp = obj(detailResponse, 'details response');
  const orders = resp['OrderList'];
  if (!Array.isArray(orders) || orders.length !== 1) {
    throw new ReceiptParseError('SHAPE', 'details response must contain exactly one OrderList entry');
  }
  const d = obj(orders[0], 'details');

  const t = time(d['DeliveryDateTime'], d['DeliveryDate'], accountingTimeZone);
  const paySumKop = money(d, 'PaySum', 'details');
  const storeTitle = str(d, 'DeliveryStoreTitle', LIMITS.maxTitleLength, 'details');

  if (
    t.sourceDateTime !== list.sourceDateTime ||
    t.sourceDate !== list.sourceDate ||
    paySumKop !== list.paySumKop ||
    storeTitle !== l['DeliveryStoreTitle']
  ) {
    throw new ReceiptParseError('LIST_DETAIL_MISMATCH', 'list item and details disagree on time, amount or store');
  }

  const items = d['OrderItemList'];
  if (!Array.isArray(items)) throw new ReceiptParseError('SHAPE', 'details.OrderItemList must be an array');
  if (items.length === 0) throw new ReceiptParseError('EMPTY', 'receipt has no lines');
  if (items.length > LIMITS.maxLines) throw new ReceiptParseError('LIMIT', `receipt has more than ${LIMITS.maxLines} lines`);

  const lines = items.map((raw, i) => parseLine(raw, i + 1));
  const total = sum(lines.map((x) => x.positionValueKop));
  if (total !== paySumKop) {
    throw new ReceiptParseError('SUM_MISMATCH', `Σ PositionValue (${total}) ≠ PaySum (${paySumKop}) in kopecks`);
  }

  const loyalty = isObj(d['Loyalty']) ? d['Loyalty'] : null;
  return {
    sourceReceiptId: list.sourceReceiptId,
    purchasedAtUtc: t.utcInstant,
    sourceDateTime: t.sourceDateTime,
    sourceDate: t.sourceDate,
    localDate: t.localDate,
    accountingMonth: t.accountingMonth,
    storeTitle,
    storeAddress: optStr(d, 'DeliveryAddress', LIMITS.maxTitleLength, 'details'),
    storeType: optStr(d, 'StoreType', 40, 'details'),
    marketType: optStr(d, 'MarketType', 10, 'details'),
    paySumKop,
    savingKop: money(d, 'Saving', 'details'),
    savingLentaKop: d['SavingLenta'] === undefined ? (0 as Kopecks) : money(d, 'SavingLenta', 'details'),
    loyaltyAppliedCenti: points(loyalty, 'Applied', 'details.Loyalty'),
    loyaltyPointsCenti: points(loyalty, 'Points', 'details.Loyalty'),
    lines,
  };
}

function parseLine(raw: unknown, lineNo: number): ParsedLine {
  const what = `line ${lineNo}`;
  const o = obj(raw, what);
  const productId = o['Id'];
  if (typeof productId !== 'string' || !PRODUCT_ID_RE.test(productId)) {
    throw new ReceiptParseError('ID', `${what}.Id has an unexpected format`);
  }
  const flag = o['FlagWeightGood'];
  if (flag !== '0' && flag !== '1') throw new ReceiptParseError('FLAG', `${what}.FlagWeightGood must be "0" or "1"`);
  const isWeighted = flag === '1';

  let quantityMilli: MilliUnits;
  try {
    quantityMilli = quantityMilliFromJson(o['Quantity']);
  } catch (e) {
    const q = o['Quantity'];
    if (typeof q === 'number' && q < 0) throw new ReceiptParseError('NEGATIVE', `${what}.Quantity is negative`);
    throw new ReceiptParseError('QUANTITY', `${what}.Quantity: ${(e as Error).message}`);
  }
  if (quantityMilli <= 0) throw new ReceiptParseError('QUANTITY', `${what}.Quantity must be positive`);
  if (!isWeighted && quantityMilli % 1000 !== 0) {
    throw new ReceiptParseError('QUANTITY', `${what}: piece item with a fractional quantity`);
  }

  const name = str(o, 'Name', LIMITS.maxNameLength, what).trim();
  if (name === '') throw new ReceiptParseError('SHAPE', `${what}.Name is empty`);
  const imageUrl = optStr(o, 'ImageSmallUrl', LIMITS.maxUrlLength, what);

  return {
    lineNo,
    productId,
    name,
    isWeighted,
    quantityMilli,
    unitPriceKop: money(o, 'Price', what),
    unitPriceWeightKop: money(o, 'PriceWeight', what),
    positionValueKop: money(o, 'PositionValue', what),
    imageUrl: imageUrl && /^https:\/\//.test(imageUrl) ? imageUrl : null,
  };
}

/**
 * Canonical content string for identity fingerprints (ADR-017): source facts only, fixed order.
 * Excluded on purpose: derived values (accounting month depends on settings) and image URLs (CDN
 * links may change without the purchase changing).
 */
export function canonicalReceiptString(r: ParsedReceipt): string {
  return JSON.stringify([
    'lenta-receipt-v1',
    r.sourceReceiptId,
    r.sourceDateTime,
    r.sourceDate,
    r.storeTitle,
    r.storeAddress,
    r.storeType,
    r.marketType,
    r.paySumKop,
    r.savingKop,
    r.savingLentaKop,
    r.loyaltyAppliedCenti,
    r.loyaltyPointsCenti,
    r.lines.map((x) => [
      x.lineNo,
      x.productId,
      x.name,
      x.isWeighted ? 1 : 0,
      x.quantityMilli,
      x.unitPriceKop,
      x.unitPriceWeightKop,
      x.positionValueKop,
    ]),
  ]);
}
