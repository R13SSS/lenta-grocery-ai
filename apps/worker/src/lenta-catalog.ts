/**
 * Lenta public catalog — Integration API client (https://lenta.com/llms.txt).
 * Unauthenticated, JSON, reachable from Cloudflare (VERIFIED Phase 02). Replaceable module:
 * routes depend only on the mapped types below, never on Lenta's raw shapes.
 *
 * Store: the owner's shop ТК10 = Integration API store 10 (store 46 is a delivery hub).
 * Channel `lo` with store 10 matches lenta.com for 23/24 sampled products (2026-11-26); the exception
 * was a card-only limited promo ("С Картой №1, до 5 кг"), which this API does not expose.
 *
 * Price semantics (VERIFIED 2026-11-26, channel lo):
 *  - all amounts are integers in kopecks;
 *  - piece goods: `price` = price per piece, `priceRegular` = without promo;
 *  - weighed goods (`isWeight`): `cost` = price per kg, `price` = price of the typical pack
 *    (`weight.gross` grams), e.g. cost 18199 × 1.2 kg = price 21839.
 * Catalog prices are estimates — never receipt prices (paid prices come from receipts).
 */

export const CATALOG_BASE = 'https://integration.api.lenta.com';
export const CATALOG_CHANNEL = 'lo';
const TIMEOUT_MS = 8000;

export class CatalogError extends Error {
  override readonly name = 'CatalogError';
  constructor(readonly status: number) {
    super(`Lenta catalog HTTP ${status}`);
  }
}

export interface CatalogCategory {
  id: number;
  name: string;
  imageUrl: string | null;
  hasChildren: boolean;
}

export interface CatalogProduct {
  id: string;
  name: string;
  /** 250×250 preview. */
  imageUrl: string | null;
  /** 500×500 for detail views. */
  imageLargeUrl: string | null;
  isWeight: boolean;
  /** "950г" etc. (may be null for loose goods). */
  packageLabel: string | null;
  /** Typical pack weight in grams for weighed goods. */
  grossGrams: number | null;
  /** Piece goods: per piece. Weighed goods: per kg. */
  unitPriceKop: number;
  unitRegularPriceKop: number;
  /** Price of one typical pack (= unit price for piece goods). */
  packPriceKop: number;
  discountPercent: number | null;
  isPromo: boolean;
  isLoyaltyPrice: boolean;
  inStock: boolean;
  categoryId: number | null;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const kop = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= 100_000_000_000 ? v : null);
const httpsUrl = (v: unknown): string | null => (typeof v === 'string' && /^https:\/\/cdn\.api\.lenta\.com\//.test(v) && v.length <= 500 ? v : null);

/** Maps one raw item; returns null when anything money-related is not a clean integer (never guess). */
export function mapProduct(raw: unknown): CatalogProduct | null {
  if (!isObj(raw)) return null;
  const id = raw['id'];
  const name = raw['name'];
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0 || typeof name !== 'string' || name.trim() === '') return null;
  const prices = isObj(raw['prices']) ? raw['prices'] : null;
  if (!prices) return null;
  const features = isObj(raw['features']) ? raw['features'] : {};
  const isWeight = raw['isWeight'] === true || features['isWeight'] === true;
  const price = kop(prices['price']);
  const priceRegular = kop(prices['priceRegular']);
  const cost = kop(prices['cost']);
  const costRegular = kop(prices['costRegular']);
  const unit = isWeight ? cost : price;
  const unitRegular = isWeight ? costRegular : priceRegular;
  if (unit === null || unitRegular === null || price === null) return null;

  const images = Array.isArray(raw['images']) ? raw['images'].filter(isObj) : [];
  images.sort((a, b) => Number(a['position'] ?? 0) - Number(b['position'] ?? 0));
  const first = images[0];
  const weight = isObj(raw['weight']) ? raw['weight'] : {};
  const gross = typeof weight['gross'] === 'number' && Number.isSafeInteger(weight['gross']) && weight['gross'] > 0 ? weight['gross'] : null;
  const pkg = typeof weight['package'] === 'string' && weight['package'].trim() ? weight['package'].trim().slice(0, 40) : null;
  const pct = prices['discountPercentage'];
  const count = raw['count'];

  return {
    id: String(id),
    name: name.trim().slice(0, 300),
    imageUrl: first ? httpsUrl(first['pathPreview']) ?? httpsUrl(first['pathMedium']) : null,
    imageLargeUrl: first ? httpsUrl(first['pathMedium']) ?? httpsUrl(first['pathLarge']) : null,
    isWeight,
    packageLabel: pkg,
    grossGrams: gross,
    unitPriceKop: unit,
    unitRegularPriceKop: Math.max(unitRegular, unit),
    packPriceKop: price,
    discountPercent: typeof pct === 'number' && Number.isInteger(pct) && pct > 0 && pct < 100 ? pct : null,
    isPromo: prices['isPromoactionPrice'] === true,
    isLoyaltyPrice: prices['isLoyaltyCardPrice'] === true,
    inStock: typeof count === 'number' ? count > 0 : true,
    categoryId: typeof raw['categoryId'] === 'number' ? raw['categoryId'] : null,
  };
}

export function mapCategory(raw: unknown): CatalogCategory | null {
  if (!isObj(raw)) return null;
  const id = raw['id'];
  const name = raw['name'];
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || typeof name !== 'string' || !name.trim()) return null;
  if (raw['isAdult'] === true) return null;
  return {
    id,
    name: name.trim(),
    imageUrl: httpsUrl(raw['imageWebUrl']) ?? httpsUrl(raw['iconUrl']),
    hasChildren: raw['hasChildren'] === true,
  };
}

async function getJson(path: string, params: Record<string, string | number | undefined>, storeId: number): Promise<Obj> {
  const url = new URL(CATALOG_BASE + path);
  url.searchParams.set('stores', String(storeId));
  url.searchParams.set('channel', CATALOG_CHANNEL);
  url.searchParams.set('retailBrand', 'lo');
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
  const res = await fetch(url.toString(), { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (res.status === 404) throw new CatalogError(404);
  if (!res.ok) throw new CatalogError(res.status);
  const body: unknown = await res.json();
  if (!isObj(body)) throw new CatalogError(502);
  return body;
}

export async function fetchCategories(storeId: number, parentId?: number): Promise<CatalogCategory[]> {
  const body = await getJson('/catalog/v1/categories', parentId ? { parentId } : { levels: 1 }, storeId);
  const list = Array.isArray(body['categories']) ? body['categories'] : [];
  return list.map(mapCategory).filter((c): c is CatalogCategory => c !== null);
}

export async function fetchItems(
  storeId: number,
  q: { query?: string; categoryId?: number; offset: number; limit: number },
): Promise<{ total: number; items: CatalogProduct[] }> {
  const body = await getJson(
    '/catalog/v1/items',
    { query: q.query, categoryId: q.categoryId, offset: q.offset, limit: q.limit },
    storeId,
  );
  const list = Array.isArray(body['items']) ? body['items'] : [];
  const total = typeof body['total'] === 'number' && Number.isSafeInteger(body['total']) ? body['total'] : list.length;
  return { total, items: list.map(mapProduct).filter((p): p is CatalogProduct => p !== null) };
}

export async function fetchItem(storeId: number, id: string): Promise<CatalogProduct | null> {
  try {
    return mapProduct(await getJson(`/catalog/v1/items/${encodeURIComponent(id)}`, {}, storeId));
  } catch (e) {
    if (e instanceof CatalogError && e.status === 404) return null;
    throw e;
  }
}
