import { describe, expect, it } from 'vitest';
import { QuantityError, parseQuantityMilliString, quantityMilliFromJson } from '../src/index.js';

describe('quantities in milli-units', () => {
  it.each([
    ['0.44', 440],
    ['2', 2000],
    ['1.235', 1235],
    ['0.1', 100],
  ])('%s → %i', (input, expected) => {
    expect(parseQuantityMilliString(input)).toBe(expected);
  });

  it.each(['-1', '1.2345', '1e3', '', '1,5'])('rejects %j', (input) => {
    expect(() => parseQuantityMilliString(input)).toThrow(QuantityError);
  });

  it('accepts JSON numbers and numeric strings', () => {
    expect(quantityMilliFromJson(0.44)).toBe(440);
    expect(quantityMilliFromJson(4)).toBe(4000);
    expect(quantityMilliFromJson('1.5')).toBe(1500);
    expect(() => quantityMilliFromJson(Number.NaN)).toThrow(QuantityError);
    expect(() => quantityMilliFromJson(null)).toThrow(QuantityError);
  });
});
