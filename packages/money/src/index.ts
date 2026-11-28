/**
 * @lga/money — integer-kopeck money core.
 *
 * Rules (ARCHITECTURE_PROPOSAL §5.1, §7.1, ADR-002):
 * - Money is an integer number of kopecks in a JS `number`, valid only if `Number.isSafeInteger`
 *   and within the domain bound ±100,000,000,000 kopecks (±1 billion ₽).
 * - All arithmetic goes through these helpers; every result is re-validated; violations throw.
 * - Decimal input is parsed from its string form by digit concatenation — never `x * 100`,
 *   `Math.round`, `parseFloat` or `toFixed`.
 */

declare const kopecksBrand: unique symbol;
/** Integer amount of kopecks. Construct only via helpers in this module. */
export type Kopecks = number & { readonly [kopecksBrand]: true };

/** Domain bound in kopecks (inclusive): ±1,000,000,000.00 ₽. */
export const MONEY_DOMAIN_BOUND = 100_000_000_000;

export class MoneyError extends Error {
  override readonly name = 'MoneyError';
}

export function isKopecks(value: unknown): value is Kopecks {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= -MONEY_DOMAIN_BOUND &&
    value <= MONEY_DOMAIN_BOUND
  );
}

/** Validates an integer kopeck amount (e.g. read from D1 or an API) and brands it. */
export function kopecks(value: number): Kopecks {
  if (!isKopecks(value)) {
    throw new MoneyError(`Invalid kopeck amount: ${String(value)}`);
  }
  // Normalise -0 to 0 so that serialisation is stable.
  return (value === 0 ? 0 : value) as Kopecks;
}

export const ZERO: Kopecks = kopecks(0);

export function add(a: Kopecks, b: Kopecks): Kopecks {
  return kopecks(checkInput(a) + checkInput(b));
}

export function sub(a: Kopecks, b: Kopecks): Kopecks {
  return kopecks(checkInput(a) - checkInput(b));
}

export function negate(a: Kopecks): Kopecks {
  return kopecks(-checkInput(a));
}

/** Multiplies by an integer factor (e.g. a count). Fractional factors are rejected. */
export function mulByInt(a: Kopecks, factor: number): Kopecks {
  if (!Number.isSafeInteger(factor)) {
    throw new MoneyError(`Factor must be a safe integer: ${String(factor)}`);
  }
  const result = checkInput(a) * factor;
  if (!Number.isSafeInteger(result)) {
    throw new MoneyError('Multiplication overflow');
  }
  return kopecks(result);
}

/**
 * Price per 1000 units × quantity in thousandths (e.g. ₽/kg × grams), rounded half-up to whole
 * kopecks with integer arithmetic only: (price × milli + 500) div 1000. Non-negative inputs only.
 */
export function mulMilliHalfUp(pricePer1000: Kopecks, quantityMilli: number): Kopecks {
  const p = checkInput(pricePer1000);
  if (!Number.isSafeInteger(quantityMilli) || quantityMilli < 0 || p < 0) {
    throw new MoneyError('mulMilliHalfUp expects a non-negative price and integer quantity');
  }
  const product = p * quantityMilli;
  if (!Number.isSafeInteger(product + 500)) throw new MoneyError('Multiplication overflow');
  const rounded = (product + 500 - ((product + 500) % 1000)) / 1000;
  return kopecks(rounded);
}

/** Sums a list of amounts, re-validating after every step (so overflow is detected early). */
export function sum(values: readonly Kopecks[]): Kopecks {
  let total = 0;
  for (const v of values) {
    total = kopecks(total + checkInput(v));
  }
  return kopecks(total);
}

export function compare(a: Kopecks, b: Kopecks): -1 | 0 | 1 {
  const x = checkInput(a);
  const y = checkInput(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

export function equals(a: Kopecks, b: Kopecks): boolean {
  return compare(a, b) === 0;
}

const RUB_DECIMAL = /^(-?)(\d{1,10})(?:\.(\d{1,2}))?$/;

/**
 * Parses a ruble decimal string with at most 2 fractional digits into kopecks.
 * Examples: "599.99" → 59999, "175.2" → 17520, "0.1" → 10, "-0.01" → -1.
 * Rejects exponent form, more than 2 fractional digits, separators, whitespace, empty input.
 */
export function parseRubDecimalString(input: string): Kopecks {
  const m = RUB_DECIMAL.exec(input);
  if (!m) {
    throw new MoneyError(`Not a ruble amount with ≤ 2 decimals: ${JSON.stringify(input)}`);
  }
  const sign = m[1] === '-' ? -1 : 1;
  const rubles = Number(m[2]);
  const fraction = Number((m[3] ?? '').padEnd(2, '0'));
  if (!Number.isSafeInteger(rubles)) {
    throw new MoneyError('Ruble part out of range');
  }
  return kopecks(sign * (rubles * 100 + fraction));
}

/**
 * Converts a ruble amount that arrived as a JSON number (Lenta API) into kopecks.
 * Uses the shortest round-trip string form `String(value)`, then the decimal parser.
 * `1e21` (→ "1e+21"), `1.234`, NaN, ±Infinity and non-numbers are rejected.
 */
export function fromRubJsonNumber(value: unknown): Kopecks {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new MoneyError(`Expected a finite JSON number, got ${typeof value}`);
  }
  return parseRubDecimalString(String(value));
}

/** "1234.56" / "-0.01" — canonical machine-readable decimal string. */
export function toRubDecimalString(amount: Kopecks): string {
  const v = checkInput(amount);
  const neg = v < 0;
  const abs = Math.abs(v);
  const rub = Math.trunc(abs / 100);
  const kop = abs - rub * 100;
  return `${neg ? '-' : ''}${rub}.${String(kop).padStart(2, '0')}`;
}

const NBSP = ' ';

/** Display form "1 234,56 ₽" (no-break spaces). For UI/widget only — never parse it back. */
export function formatRub(amount: Kopecks): string {
  const [intPart, fracPart] = toRubDecimalString(amount).split('.') as [string, string];
  const neg = intPart.startsWith('-');
  const digits = neg ? intPart.slice(1) : intPart;
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${neg ? '−' : ''}${grouped},${fracPart}${NBSP}₽`;
}

function checkInput(v: Kopecks): number {
  if (!isKopecks(v)) {
    throw new MoneyError(`Invalid kopeck operand: ${String(v)}`);
  }
  return v;
}

export * from './quantity.js';
