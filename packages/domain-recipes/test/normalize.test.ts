import { describe, expect, it } from 'vitest';
import { normalizeRecipe, RecipeNormalizationError, RECIPE_SCHEMA_VERSION } from '../src/normalize.js';

describe('recipe normalization', () => {
  it('cleans source text, normalizes tags and assigns stable ingredient identifiers', () => {
    const recipe = normalizeRecipe({
      id: ' recipe-1 ',
      title: '  Pasta & tomato  ',
      ingredientLines: ['  200 г <b>помидоров</b> ', '&nbsp;соль по вкусу'],
      tags: [' Быстро ', 'быстро', 'Ужин!'],
      instructionLines: ['  Нарежьте   овощи. ', ''],
    });
    expect(recipe.schemaVersion).toBe(RECIPE_SCHEMA_VERSION);
    expect(recipe.title).toBe('Pasta & tomato');
    expect(recipe.tags).toEqual(['быстро', 'ужин']);
    expect(recipe.ingredients[0]?.text).toBe('200 г помидоров');
    expect(recipe.ingredients[0]?.canonicalId).toBe('200-г-помидоров');
    expect(recipe.instructions).toEqual(['Нарежьте овощи.']);
    expect(recipe.ingredientIds).toEqual(recipe.ingredients.map((item) => item.canonicalId));
  });

  it('preserves ingredient lines and duplicates rather than guessing quantities or merging', () => {
    const recipe = normalizeRecipe({
      id: 'x', title: 'Dish', ingredientLines: ['1 ст. л. масла', '1 ст. л. масла'],
    });
    expect(recipe.ingredients).toHaveLength(2);
    expect(recipe.ingredients[0]?.canonicalId).toBe(recipe.ingredients[1]?.canonicalId);
  });

  it('keeps absent optional facts absent', () => {
    const recipe = normalizeRecipe({ id: 'x', title: 'Dish', ingredientLines: [] });
    expect(recipe).not.toHaveProperty('prepMinutes');
    expect(recipe).not.toHaveProperty('servings');
    expect(recipe).not.toHaveProperty('imageUrl');
    expect(recipe).not.toHaveProperty('sourceUrl');
  });

  it('rejects empty ID/title and invalid time or serving values', () => {
    expect(() => normalizeRecipe({ id: '', title: 'Dish', ingredientLines: [] })).toThrow(RecipeNormalizationError);
    expect(() => normalizeRecipe({ id: 'x', title: ' ', ingredientLines: [] })).toThrow(RecipeNormalizationError);
    expect(() => normalizeRecipe({ id: 'x', title: 'Dish', ingredientLines: [], prepMinutes: -1 })).toThrow(RecipeNormalizationError);
    expect(() => normalizeRecipe({ id: 'x', title: 'Dish', ingredientLines: [], servings: 0 })).toThrow(RecipeNormalizationError);
  });

  it('validates media/source URLs and allows only HTTP(S)', () => {
    expect(normalizeRecipe({ id: 'x', title: 'Dish', ingredientLines: [], sourceUrl: 'https://lenta.com/recipes/1' }).sourceUrl)
      .toBe('https://lenta.com/recipes/1');
    expect(() => normalizeRecipe({ id: 'x', title: 'Dish', ingredientLines: [], imageUrl: 'javascript:alert(1)' }))
      .toThrow(RecipeNormalizationError);
    expect(() => normalizeRecipe({ id: 'x', title: 'Dish', ingredientLines: [], sourceUrl: 'not a url' }))
      .toThrow(RecipeNormalizationError);
  });

  it('uses stable canonical IDs with Cyrillic and punctuation', () => {
    const a = normalizeRecipe({ id: 'a', title: 'A', ingredientLines: [' Сыр—творог! '] });
    const b = normalizeRecipe({ id: 'b', title: 'B', ingredientLines: ['сыр творог'] });
    expect(a.ingredients[0]?.canonicalId).toBe(b.ingredients[0]?.canonicalId);
  });
});
