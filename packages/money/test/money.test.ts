import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  MONEY_DOMAIN_BOUND,
  MoneyError,
  ZERO,
  add,
  compare,
  formatRub,
  fromRubJsonNumber,
  kopecks,
  mulByInt,
  negate,
  parseRubDecimalString,
  sub,
  sum,
  toRubDecimalString,
  type Kopecks,
} from '../src/index.js';

describe('parseRubDecimalString — decimal table (IMPLEMENTATION_ROADMAP Phase 03)', () => {
  it.each([
    ['599.99', 59999],
    ['175.2', 17520],
    ['0.1', 10],
    ['-0.01', -1],
    ['0', 0],
    ['10', 1000],
    ['1643.03', 164303],
    ['1000000000', 100_000_000_000],
  ])('%s → %i kopecks', (input, expected) => {
    expect(parseRubDecimalString(input)).toBe(expected);
  });

  it.each(['1e21', '1.234', '', ' 1.00', '1,00', '1 000.00', '+1.00', '.5', '5.', '0x10', 'NaN', '1000000000.01'])(
    'rejects %j',
    (input) => {
      expect(() => parseRubDecimalString(input)).toThrow(MoneyError);
    },
  );

  it('normalises -0 to 0', () => {
    expect(Object.is(parseRubDecimalString('-0.00'), 0)).toBe(true);
  });
});

describe('fromRubJsonNumber — values as they arrive in Lenta JSON', () => {
  it.each([
    [599.99, 59999],
    [175.2, 17520],
    [0.1, 10],
    [-0.01, -1],
    [129.99, 12999],
    [0.07, 7],
    [1.1, 110],
    [2.675, null], // three decimals → reject
    [1e21, null], // String(1e21) === '1e+21'
    [Number.NaN, null],
    [Number.POSITIVE_INFINITY, null],
  ])('%s', (input, expected) => {
    if (expected === null) {
      expect(() => fromRubJsonNumber(input)).toThrow(MoneyError);
    } else {
      expect(fromRubJsonNumber(input)).toBe(expected);
    }
  });

  it('rejects non-numbers', () => {
    expect(() => fromRubJsonNumber('599.99')).toThrow(MoneyError);
    expect(() => fromRubJsonNumber(null)).toThrow(MoneyError);
  });

  it('every 2-decimal amount survives JSON number round-trip exactly', () => {
    fc.assert(
      fc.property(fc.integer({ min: -10_000_000_00, max: 10_000_000_00 }), (k) => {
        const json = Number(toRubDecimalString(kopecks(k))); // what JSON.parse would yield
        return fromRubJsonNumber(json) === (k === 0 ? 0 : k);
      }),
      { numRuns: 2000 },
    );
  });
});

describe('arithmetic', () => {
  const arb = fc.integer({ min: -MONEY_DOMAIN_BOUND / 4, max: MONEY_DOMAIN_BOUND / 4 }).map((n) => kopecks(n));

  it('sum is associative and order-independent', () => {
    // Bound items so that every partial sum stays inside the domain (sum() validates each step).
    const item = fc.integer({ min: -MONEY_DOMAIN_BOUND / 40, max: MONEY_DOMAIN_BOUND / 40 }).map((n) => kopecks(n));
    fc.assert(
      fc.property(fc.array(item, { maxLength: 30 }), (xs) => {
        const forward = sum(xs);
        const backward = sum([...xs].reverse());
        const pairwise = xs.reduce<Kopecks>((acc, x) => add(acc, x), ZERO);
        return forward === backward && forward === pairwise;
      }),
    );
  });

  it('add/sub/negate are consistent', () => {
    fc.assert(
      fc.property(arb, arb, (a, b) => sub(add(a, b), b) === a && add(a, negate(a)) === 0),
    );
  });

  it('domain bound overflow throws', () => {
    expect(() => add(kopecks(MONEY_DOMAIN_BOUND), kopecks(1))).toThrow(MoneyError);
    expect(() => sum([kopecks(MONEY_DOMAIN_BOUND), kopecks(MONEY_DOMAIN_BOUND)])).toThrow(MoneyError);
    expect(() => mulByInt(kopecks(MONEY_DOMAIN_BOUND), 2)).toThrow(MoneyError);
  });

  it('rejects non-integer and unsafe inputs', () => {
    expect(() => kopecks(1.5)).toThrow(MoneyError);
    expect(() => kopecks(Number.MAX_SAFE_INTEGER)).toThrow(MoneyError);
    expect(() => mulByInt(kopecks(100), 1.5)).toThrow(MoneyError);
    expect(() => add(1.5 as Kopecks, kopecks(1))).toThrow(MoneyError);
  });

  it('compare', () => {
    expect(compare(kopecks(1), kopecks(2))).toBe(-1);
    expect(compare(kopecks(2), kopecks(2))).toBe(0);
    expect(compare(kopecks(3), kopecks(2))).toBe(1);
  });
});

describe('serialisation and display', () => {
  it('decimal string round-trip', () => {
    fc.assert(
      fc.property(fc.integer({ min: -MONEY_DOMAIN_BOUND, max: MONEY_DOMAIN_BOUND }), (n) => {
        const k = kopecks(n);
        return parseRubDecimalString(toRubDecimalString(k)) === k;
      }),
      { numRuns: 2000 },
    );
  });

  it.each([
    [0, '0,00 ₽'],
    [1, '0,01 ₽'],
    [164303, '1 643,03 ₽'],
    [-123456789, '−1 234 567,89 ₽'],
  ])('formatRub(%i)', (n, expected) => {
    expect(formatRub(kopecks(n))).toBe(expected);
  });
});

describe('mulMilliHalfUp (price per kg × grams)', () => {
  it('rounds half-up to kopecks with integer arithmetic', async () => {
    const { mulMilliHalfUp, kopecks } = await import('../src/index.js');
    expect(mulMilliHalfUp(kopecks(19999), 530)).toBe(10599); // 105.9947 → 105.99
    expect(mulMilliHalfUp(kopecks(19499), 1000)).toBe(19499);
    expect(mulMilliHalfUp(kopecks(18199), 1200)).toBe(21839); // Lenta: cost × 1.2 kg = price
    expect(mulMilliHalfUp(kopecks(1), 500)).toBe(1); // 0.5 kop → 1 (half-up)
    expect(mulMilliHalfUp(kopecks(1), 499)).toBe(0);
    expect(mulMilliHalfUp(kopecks(8999), 2000)).toBe(17998);
    expect(mulMilliHalfUp(kopecks(0), 123)).toBe(0);
  });
  it('rejects negative or fractional input', async () => {
    const { mulMilliHalfUp, kopecks } = await import('../src/index.js');
    expect(() => mulMilliHalfUp(kopecks(-1), 1000)).toThrow();
    expect(() => mulMilliHalfUp(kopecks(100), 1.5)).toThrow();
    expect(() => mulMilliHalfUp(kopecks(100), -1)).toThrow();
  });
});

