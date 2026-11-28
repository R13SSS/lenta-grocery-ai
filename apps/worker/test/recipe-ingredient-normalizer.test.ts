import { describe, expect, it } from 'vitest';
import { normalizeRecipeIngredient, normalizeRecipeIngredients } from '../src/recipe-ingredient-normalizer.js';

describe('conservative ingredient normalization', () => {
  it('converts explicit metric mass and volume to base units', () => {
    expect(normalizeRecipeIngredient('1,5 кг картофеля')).toMatchObject({ name: 'картофеля', quantity: 1500, unit: 'g', status: 'parsed' });
    expect(normalizeRecipeIngredient('0.5 л молока')).toMatchObject({ name: 'молока', quantity: 500, unit: 'ml', status: 'parsed' });
    expect(normalizeRecipeIngredient('250 грамм сахара')).toMatchObject({ name: 'сахара', quantity: 250, unit: 'g', status: 'parsed' });
  });
  it('supports simple fractions and count units', () => {
    expect(normalizeRecipeIngredient('1/2 шт. лимона')).toMatchObject({ name: 'лимона', quantity: 0.5, unit: 'piece', status: 'parsed' });
    expect(normalizeRecipeIngredient('2 штуки яйца')).toMatchObject({ name: 'яйца', quantity: 2, unit: 'piece', status: 'parsed' });
  });
  it('does not guess quantities for vague ingredients', () => {
    expect(normalizeRecipeIngredient('соль по вкусу')).toMatchObject({ quantity: null, unit: null, status: 'quantity_unknown' });
    expect(normalizeRecipeIngredient('немного перца')).toMatchObject({ quantity: null, unit: 'to_taste', status: 'to_taste' });
    expect(normalizeRecipeIngredient('морковь')).toMatchObject({ quantity: null, unit: null, status: 'quantity_unknown' });
  });
  it('rejects ranges and malformed or unsafe quantities', () => {
    expect(normalizeRecipeIngredient('2-3 зубчика чеснока').status).toBe('ambiguous');
    expect(normalizeRecipeIngredient('0 г соли').status).toBe('ambiguous');
    expect(normalizeRecipeIngredient('999999 кг муки').status).toBe('ambiguous');
  });
  it('returns a one-to-one ordered array for draft intake', () => {
    const result = normalizeRecipeIngredients(['200 г риса', 'масло']);
    expect(result.map((x) => x.status)).toEqual(['parsed', 'quantity_unknown']);
    expect(result[0]?.raw).toBe('200 г риса');
  });
});
