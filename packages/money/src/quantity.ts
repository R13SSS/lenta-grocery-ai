/**
 * Quantities as integer milli-units (ARCHITECTURE_PROPOSAL §5.1).
 * Lenta weighed goods arrive in kg with up to 2–3 decimals (e.g. 0.44) → 440 milli-kg.
 * Pieces arrive as integers (e.g. 4) → 4000 milli-pcs.
 */

declare const milliBrand: unique symbol;
export type MilliUnits = number & { readonly [milliBrand]: true };

export type QuantityUnit = 'pcs' | 'kg' | 'g' | 'l' | 'ml';

export class QuantityError extends Error {
  override readonly name = 'QuantityError';
}

/** Upper bound for a single line quantity: 1,000,000 units. */
export const QUANTITY_BOUND_MILLI = 1_000_000_000;

const DECIMAL_QTY = /^(\d{1,7})(?:\.(\d{1,3}))?$/;

/** "0.44" → 440, "2" → 2000, "1.235" → 1235. Negative, exponent and > 3 decimals rejected. */
export function parseQuantityMilliString(input: string): MilliUnits {
  const m = DECIMAL_QTY.exec(input);
  if (!m) {
    throw new QuantityError(`Not a quantity with ≤ 3 decimals: ${JSON.stringify(input)}`);
  }
  const whole = Number(m[1]);
  const frac = Number((m[2] ?? '').padEnd(3, '0'));
  const value = whole * 1000 + frac;
  if (!Number.isSafeInteger(value) || value > QUANTITY_BOUND_MILLI) {
    throw new QuantityError('Quantity out of range');
  }
  return value as MilliUnits;
}

/** Same as above for a JSON number / numeric string from the Lenta API. */
export function quantityMilliFromJson(value: unknown): MilliUnits {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new QuantityError('Non-finite quantity');
    return parseQuantityMilliString(String(value));
  }
  if (typeof value === 'string') {
    return parseQuantityMilliString(value.trim());
  }
  throw new QuantityError(`Unexpected quantity type: ${typeof value}`);
}
