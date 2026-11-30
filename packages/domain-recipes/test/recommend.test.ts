import { describe, expect, it } from 'vitest';
import { RecipeDomainError, type Recipe, type RecipeFeedback } from '../src/index.js';
import { recommendRecipes } from '../src/recommend.js';

const recipes: Recipe[] = [
  { id: 'pasta', tags: ['quick', 'pasta'], cuisine: 'italian', ingredientIds: ['tomato'], prepMinutes: 20 },
  { id: 'fish', tags: ['light', 'fish'], cuisine: 'japanese', ingredientIds: ['fish'], prepMinutes: 15 },
  { id: 'soup', tags: ['comfort', 'quick'], cuisine: 'russian', ingredientIds: ['potato'], prepMinutes: 35 },
];

describe('recommendRecipes', () => {
  it('returns full recipe records with explainable scores', () => {
    const result = recommendRecipes(recipes, { preferences: { preferredTags: ['quick'] } });
    expect(result[0]?.recipe.id).toBe('pasta');
    expect(result[0]?.reasons).toContain('Подходит по тегу «quick»');
    expect(result[0]?.score).toBeGreaterThan(50);
  });

  it('uses feedback to learn preferences and hides explicitly disliked recipes', () => {
    const feedback: RecipeFeedback[] = [
      { recipeId: 'pasta', action: 'like', tags: ['quick', 'pasta'], cuisine: 'italian' },
      { recipeId: 'fish', action: 'dislike', tags: ['fish'], cuisine: 'japanese' },
    ];
    const result = recommendRecipes(recipes, { feedback });
    expect(result.map((item) => item.recipe.id)).not.toContain('fish');
    expect(result[0]?.recipe.id).toBe('pasta');
    expect(result[0]?.reasons.some((reason) => reason.includes('оценкам'))).toBe(true);
  });


  it('combines independent signals without losing saved and cooked feedback', () => {
    const feedback: RecipeFeedback[] = [
      { recipeId: 'pasta', actions: ['like', 'save', 'cooked'], tags: ['quick'], cuisine: 'italian' },
    ];
    const result = recommendRecipes(recipes, { feedback });
    expect(result[0]?.recipe.id).toBe('pasta');
    expect(result[0]?.reasons.some((reason) => reason.includes('оценкам'))).toBe(true);
  });

  it('enforces ingredient exclusions as hard constraints', () => {
    const result = recommendRecipes(recipes, { preferences: { excludedIngredientIds: ['tomato', 'potato'] } });
    expect(result.map((item) => item.recipe.id)).toEqual(['fish']);
  });

  it('applies the requested result limit', () => {
    expect(recommendRecipes(recipes, { limit: 1 })).toHaveLength(1);
    expect(recommendRecipes(recipes, { limit: 0 })).toEqual([]);
  });

  it('is deterministic for identical input', () => {
    expect(recommendRecipes(recipes)).toEqual(recommendRecipes(recipes));
  });

  it('rejects invalid limits and duplicate recipe identities', () => {
    expect(() => recommendRecipes(recipes, { limit: -1 })).toThrow(RecipeDomainError);
    expect(() => recommendRecipes([...recipes, recipes[0]!])).toThrow(RecipeDomainError);
  });

  it('rejects conflicting current feedback records for the same recipe', () => {
    const feedback: RecipeFeedback[] = [
      { recipeId: 'pasta', action: 'like', tags: ['quick'] },
      { recipeId: 'pasta', action: 'dislike', tags: ['quick'] },
    ];
    expect(() => recommendRecipes(recipes, { feedback })).toThrow(RecipeDomainError);
  });
  it('ignores stale feedback for recipes outside the current catalog', () => {
    const staleFeedback: RecipeFeedback[] = [
      { recipeId: 'removed-recipe', action: 'like', tags: ['quick'], cuisine: 'italian' },
    ];
    expect(recommendRecipes(recipes, { feedback: staleFeedback }))
      .toEqual(recommendRecipes(recipes));
  });

  it('does not validate actions from stale feedback records', () => {
    const staleFeedback: RecipeFeedback[] = [
      { recipeId: 'removed-recipe', action: 'not-an-action' as NonNullable<RecipeFeedback['action']>, tags: ['quick'] },
    ];
    expect(() => recommendRecipes(recipes, { feedback: staleFeedback })).not.toThrow();
  });

});