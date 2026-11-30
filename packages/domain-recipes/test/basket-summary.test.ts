import { describe, expect, it } from 'vitest';
import { summarizeBasketQuantities } from '../src/basket-summary.js';
import type { BasketDraft } from '../src/basket.js';

const draft: BasketDraft = {
  planId: 'plan-a',
  ingredients: [
    { ingredientId: 'tomato', canonicalName: 'Помидоры', recipeIds: ['r1','r2'], sourceLines: [
      { recipeId: 'r1', text: '200 г помидоров', requiredText: '400 г помидоров', sourceLineKey: '200-г-помидоров' },
      { recipeId: 'r2', text: '150 г томатов', sourceLineKey: '150-г-томатов' },
    ]},
    { ingredientId: 'eggs', canonicalName: 'Яйца', recipeIds: ['r1','r3'], sourceLines: [
      { recipeId: 'r1', text: '2 яйца', sourceLineKey: '2-яйца' },
      { recipeId: 'r3', text: '1 шт. яйцо', sourceLineKey: '1-шт-яйцо' },
    ]},
    { ingredientId: 'cheese', canonicalName: 'Сыр', recipeIds: ['r1','r2'], sourceLines: [
      { recipeId: 'r1', text: '100 г сыра', sourceLineKey: '100-г-сыра' },
      { recipeId: 'r2', text: '1 упаковка сыра', sourceLineKey: '1-упаковка-сыра' },
    ]},
  ],
  unresolved: [],
  missingRecipeIds: [],
  scalingWarnings: [],
};

describe('basket quantity summary', () => {
  it('sums same ingredient when all lines use the same parsed unit', () => {
    expect(summarizeBasketQuantities(draft).groups[0]).toMatchObject({
      ingredientId: 'tomato', status: 'summed', unit: 'g', total: 550,
    });
  });
  it('keeps mixed unit forms separate rather than converting', () => {
    expect(summarizeBasketQuantities(draft).groups[1]).toMatchObject({
      ingredientId: 'eggs', status: 'separate', reason: 'mixed-units',
    });
  });
  it('does not aggregate package measures with grams', () => {
    expect(summarizeBasketQuantities(draft).groups[2]).toMatchObject({
      ingredientId: 'cheese', status: 'separate', reason: 'unparsed-lines',
    });
  });
});
