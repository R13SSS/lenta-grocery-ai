import { describe, expect, it } from 'vitest';
import {
  PARSER_VERSION,
  canonicalReceiptString,
  parseLentaReceipt,
  receiptIdOf,
  summarizeListItem,
  type ParseFailureCode,
  type ParsedReceipt,
} from '../src/index.js';
import { NIGHT, PIECES, WEIGHED, clone, details, listItem, type ReceiptSpec } from '../src/testing.js';

function ok(spec: ReceiptSpec): ParsedReceipt {
  const r = parseLentaReceipt(listItem(spec), details(spec));
  if (!r.ok) throw new Error(`${r.code}: ${r.message}`);
  return r.receipt;
}

function failCode(list: unknown, det: unknown): ParseFailureCode {
  const r = parseLentaReceipt(list, det);
  if (r.ok) throw new Error('expected a failure');
  return r.code;
}

describe('parseLentaReceipt — real shapes', () => {
  it('pieces: kopecks, lines, saving, TotalPrice float artefact ignored', () => {
    const r = ok(PIECES);
    expect(r.sourceReceiptId).toBe('46/12/345/678');
    expect(r.paySumKop).toBe(64303);
    expect(r.savingKop).toBe(12050);
    expect(r.lines.map((l) => [l.lineNo, l.productId, l.quantityMilli, l.unitPriceKop, l.positionValueKop])).toEqual([
      [1, '123456', 2000, 8999, 17998],
      [2, '98765', 1000, 5400, 5400],
      [3, '555001', 1000, 40905, 40905],
    ]);
    expect(r.lines[2]?.imageUrl).toBe('https://cdn.example.test/img/1x1/small');
    expect(r.lines[0]?.imageUrl).toBeNull();
    expect(r.purchasedAtUtc).toBe('2026-11-25T18:12:34.000Z');
    expect(r.localDate).toBe('2026-11-25');
    expect(r.accountingMonth).toBe('2026-11');
    expect(r.storeType).toBe('hypermarket');
    expect(r.loyaltyPointsCenti).toBe(1250);
  });

  it('weighed: quantity in grams-precision milli-kg, PositionValue authoritative', () => {
    const r = ok(WEIGHED);
    expect(r.lines[0]).toMatchObject({ isWeighted: true, quantityMilli: 530, unitPriceWeightKop: 19999, positionValueKop: 10653 });
    expect(r.lines[1]).toMatchObject({ isWeighted: true, quantityMilli: 1000, positionValueKop: 16187 });
    expect(r.paySumKop).toBe(26840);
    expect(r.storeTitle).toBe('СуперЛента');
    expect(r.marketType).toBe('SM');
  });

  it('night purchase: DeliveryDate = previous UTC day, accounted in the Moscow month of the purchase', () => {
    const r = ok(NIGHT);
    expect(r.sourceDate).toBe('2026-11-30');
    expect(r.localDate).toBe('2026-12-01');
    expect(r.accountingMonth).toBe('2026-12');
    expect(r.purchasedAtUtc).toBe('2026-11-30T21:34:10.000Z');
    expect(r.lines).toHaveLength(2);
    expect(r.lines.map((l) => l.lineNo)).toEqual([1, 2]);
    expect(r.loyaltyAppliedCenti).toBe(5000);
  });

  it('parser version is recorded', () => {
    expect(PARSER_VERSION).toBeGreaterThanOrEqual(1);
  });
});

describe('parseLentaReceipt — failures are explicit, never guessed', () => {
  it('Σ PositionValue ≠ PaySum → SUM_MISMATCH', () => {
    const s = clone(PIECES);
    s.lines[0]!.positionValue = 179.97;
    expect(failCode(listItem(s), details(s))).toBe('SUM_MISMATCH');
  });

  it('negative line (refund) → NEGATIVE', () => {
    const s = clone(PIECES);
    s.lines.push({ id: '777', name: 'Возврат', quantity: 1, price: 10, positionValue: -10 });
    s.paySum = 633.03;
    expect(failCode(listItem(s), details(s))).toBe('NEGATIVE');
  });

  it('negative PaySum → NEGATIVE', () => {
    const s = clone(PIECES);
    s.paySum = -643.03;
    expect(failCode(listItem(s), details(s))).toBe('NEGATIVE');
  });

  it('list and details disagree → LIST_DETAIL_MISMATCH', () => {
    const d = details(PIECES) as { OrderList: Record<string, unknown>[] };
    d.OrderList[0]!['PaySum'] = 643.04;
    expect(failCode(listItem(PIECES), d)).toBe('LIST_DETAIL_MISMATCH');
    const d2 = details(PIECES) as { OrderList: Record<string, unknown>[] };
    d2.OrderList[0]!['DeliveryStoreTitle'] = 'Другая Лента';
    expect(failCode(listItem(PIECES), d2)).toBe('LIST_DETAIL_MISMATCH');
  });

  it('three decimals in money → MONEY', () => {
    const s = clone(PIECES);
    s.lines[1]!.price = 54.001;
    expect(failCode(listItem(s), details(s))).toBe('MONEY');
  });

  it('money as a string → MONEY', () => {
    const l = listItem(PIECES);
    l['PaySum'] = '643.03';
    expect(failCode(l, details(PIECES))).toBe('MONEY');
  });

  it('unexpected weight flag → FLAG', () => {
    const d = details(PIECES) as { OrderList: { OrderItemList: Record<string, unknown>[] }[] };
    d.OrderList[0]!.OrderItemList[0]!['FlagWeightGood'] = true;
    expect(failCode(listItem(PIECES), d)).toBe('FLAG');
  });

  it('fractional quantity on a piece item → QUANTITY', () => {
    const s = clone(PIECES);
    s.lines[1]!.quantity = 1.5;
    expect(failCode(listItem(s), details(s))).toBe('QUANTITY');
  });

  it('zero quantity → QUANTITY', () => {
    const s = clone(WEIGHED);
    s.lines[0]!.quantity = 0;
    expect(failCode(listItem(s), details(s))).toBe('QUANTITY');
  });

  it('empty receipt → EMPTY', () => {
    const s = clone(PIECES);
    s.lines = [];
    s.paySum = 0;
    expect(failCode(listItem(s), details(s))).toBe('EMPTY');
  });

  it('bad receipt or product id → ID', () => {
    const s = clone(PIECES);
    s.id = '46/12/345';
    expect(failCode(listItem(s), details(s))).toBe('ID');
    const t = clone(PIECES);
    t.lines[0]!.id = 'abc';
    expect(failCode(listItem(t), details(t))).toBe('ID');
  });

  it('time semantics changed (night stamp with same-day DeliveryDate) → TIME', () => {
    const s = clone(NIGHT);
    s.date = '2026-12-01';
    expect(failCode(listItem(s), details(s))).toBe('TIME');
  });

  it('details with zero or two orders → SHAPE', () => {
    expect(failCode(listItem(PIECES), { OrderList: [] })).toBe('SHAPE');
    const d = details(PIECES) as { OrderList: unknown[] };
    d.OrderList.push(d.OrderList[0]);
    expect(failCode(listItem(PIECES), d)).toBe('SHAPE');
    expect(failCode(listItem(PIECES), null)).toBe('SHAPE');
    expect(failCode(null, details(PIECES))).toBe('SHAPE');
  });

  it('failure keeps the receipt id when it is readable', () => {
    const s = clone(PIECES);
    s.paySum = 1;
    const r = parseLentaReceipt(listItem(s), details(s));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.sourceReceiptId).toBe('46/12/345/678');
  });
});

describe('identity', () => {
  it('canonical string is stable and ignores image URLs and derived fields', () => {
    const a = canonicalReceiptString(ok(PIECES));
    const s = clone(PIECES);
    s.lines[2]!.image = 'https://cdn.example.test/other';
    expect(canonicalReceiptString(ok(s))).toBe(a);
    const r1 = parseLentaReceipt(listItem(PIECES), details(PIECES), { accountingTimeZone: 'Asia/Yekaterinburg' });
    if (!r1.ok) throw new Error('parse');
    expect(canonicalReceiptString(r1.receipt)).toBe(a);
  });

  it('any content change changes the canonical string', () => {
    const a = canonicalReceiptString(ok(PIECES));
    const s = clone(PIECES);
    s.lines[0]!.name = 'Молоко 2,5% 930 мл';
    expect(canonicalReceiptString(ok(s))).not.toBe(a);
    const t = clone(PIECES);
    [t.lines[0], t.lines[1]] = [t.lines[1]!, t.lines[0]!];
    expect(canonicalReceiptString(ok(t))).not.toBe(a);
  });
});

describe('list helpers', () => {
  it('summarizeListItem', () => {
    expect(summarizeListItem(listItem(NIGHT))).toEqual({
      sourceReceiptId: '46/12/346/9',
      paySumKop: 19980,
      sourceDateTime: '2026-12-01T00:34:10Z',
      sourceDate: '2026-11-30',
    });
  });

  it('receiptIdOf tolerates garbage', () => {
    expect(receiptIdOf(listItem(PIECES))).toBe('46/12/345/678');
    expect(receiptIdOf({ Id: 5 })).toBeNull();
    expect(receiptIdOf('x')).toBeNull();
  });
});
