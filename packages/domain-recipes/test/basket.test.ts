import { describe, expect, it } from 'vitest';
import { buildBasketDraft } from '../src/basket.js';
import { normalizeRecipe } from '../src/normalize.js';
import type { CanonicalIngredient } from '../src/ingredients.js';

const recipes = [
  normalizeRecipe({ id: 'a', title: 'Meal A', ingredientLines: ['200 г томатов', 'соль'] }),
  normalizeRecipe({ id: 'b', title: 'Meal B', ingredientLines: ['100 г томатов', 'масло'] }),
];
const dictionary: CanonicalIngredient[] = [{ id: 'tomato', displayName: 'Томат', aliases: ['томаты'] }];

describe('basket draft', () => {
  it('keeps recipe source lines separate, avoids unsafe quantity merges, deduplicates selected recipes', () => {
    const draft = buildBasketDraft({ id: 'today', recipes: [{ recipeId: 'a' }, { recipeId: 'a' }, { recipeId: 'b' }] }, recipes, dictionary);
    expect(draft.unresolved).toHaveLength(4);
    expect(draft.unresolved.map((line) => line.text)).toEqual(['200 г томатов', 'соль', '100 г томатов', 'масло']);
    expect(draft.ingredients).toEqual([]);
  });
  it('reports missing recipes and rejects invalid servings', () => {
    expect(buildBasketDraft({ id: 'x', recipes: [{ recipeId: 'gone' }] }, recipes, dictionary).missingRecipeIds).toEqual(['gone']);
    expect(() => buildBasketDraft({ id: 'x', recipes: [{ recipeId: 'a', servings: 0 }] }, recipes, dictionary)).toThrow();
  });
});
