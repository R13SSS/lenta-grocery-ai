import { describe, expect, it } from 'vitest';
import { subtractPantryStock } from '../src/pantry.js';
import type { BasketSummary } from '../src/basket-summary.js';
const summary: BasketSummary = { groups: [
 { ingredientId: 'tomato', canonicalName: 'Помидоры', total: 350, unit: 'g', status: 'summed', lines: [] },
 { ingredientId: 'eggs', canonicalName: 'Яйца', total: 3, status: 'summed', lines: [] },
 { ingredientId: 'cheese', canonicalName: 'Сыр', status: 'separate', lines: [], reason: 'unparsed-lines' },
], unresolved: [], missingRecipeIds: [] };
describe('pantry stock subtraction', () => {
 it('subtracts matching units without going below zero', () => {
  expect(subtractPantryStock(summary, [{ ingredientId: 'tomato', amount: 200, unit: 'g' }]).adjustments[0]?.status).toBe('reduced');
  expect(subtractPantryStock(summary, [{ ingredientId: 'tomato', amount: 200, unit: 'g' }]).adjustments[0]?.remaining).toBe(150);
  expect(subtractPantryStock(summary, [{ ingredientId: 'tomato', amount: 500, unit: 'g' }]).adjustments[0]?.status).toBe('covered');
 });
 it('does not subtract across units or from unknown totals', () => {
  expect(subtractPantryStock(summary, [{ ingredientId: 'tomato', amount: 1, unit: 'kg' }]).adjustments[0]?.status).toBe('quantity-unknown');
  expect(subtractPantryStock(summary, [{ ingredientId: 'tomato', amount: 1, unit: 'kg' }]).adjustments[0]?.reason).toBe('unit-mismatch');
  expect(subtractPantryStock(summary, [{ ingredientId: 'eggs', amount: 1, unit: 'piece' }]).adjustments[1]?.status).toBe('quantity-unknown');
  expect(subtractPantryStock(summary, [{ ingredientId: 'cheese', amount: 100, unit: 'g' }]).adjustments[2]?.status).toBe('quantity-unknown');
 });
 it('rejects invalid stock values', () => {
  expect(subtractPantryStock(summary, [{ ingredientId: 'tomato', amount: -2, unit: 'g' }]).adjustments[0]?.reason).toBe('invalid-stock');
 });
});
