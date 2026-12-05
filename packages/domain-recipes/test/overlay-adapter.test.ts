import { describe, expect, it } from 'vitest';
import { buildOverlayRecommendationInput } from '../src/overlay-adapter.js';
import { recommendRecipes } from '../src/recommend.js';

describe('buildOverlayRecommendationInput', () => {
  const recipes = [
    { id: 'one', tag: 'Гарнир', ingredients: ['картофель — 500 г', 'чеснок — 2 зубчика'] },
    { id: 'two', tag: 'Основное', ingredients: ['куриное филе — 300 г'] },
  ];

  it('preserves independent like, save and cooked signals in one snapshot record', () => {
    const input = buildOverlayRecommendationInput(
      recipes,
      { one: { action: 'like', saved: true, cooked: true } },
      [],
    );
    expect(input.feedback).toEqual([{
      recipeId: 'one',
      actions: ['like', 'save', 'cooked'],
      tags: ['Гарнир'],
    }]);
  });


  it('keeps dislike dominant even when an older saved/cooked flag remains', () => {
    const input = buildOverlayRecommendationInput(
      recipes,
      { one: { action: 'dislike', saved: true, cooked: true } },
      [],
    );
    const result = recommendRecipes(input.recipes, {
      preferences: input.preferences,
      feedback: input.feedback,
    });
    expect(result.map((item) => item.recipe.id)).not.toContain('one');
    expect(input.feedback[0]?.actions).toEqual(['dislike', 'save', 'cooked']);
  });

  it('converts displayed ingredient exclusions into hard domain constraints', () => {
    const input = buildOverlayRecommendationInput(recipes, {}, ['чеснок']);
    const result = recommendRecipes(input.recipes, {
      preferences: input.preferences,
      feedback: input.feedback,
    });
    expect(result.map((item) => item.recipe.id)).toEqual(['two']);
  });

  it('keeps absent prep-time metadata absent instead of inventing a value', () => {
    const input = buildOverlayRecommendationInput(recipes, {}, [], 30);
    expect(input.recipes.every((recipe) => recipe.prepMinutes === undefined)).toBe(true);
    expect(input.preferences.maxPrepMinutes).toBe(30);
  });

  it('passes through supplied prep-time metadata into the recipe domain', () => {
    const input = buildOverlayRecommendationInput([{ id: 'timed', ingredients: ['rice'], prepMinutes: 12 }], {}, []);
    expect(input.recipes[0]?.prepMinutes).toBe(12);
  });

  it('ignores empty legacy feedback records', () => {
    const input = buildOverlayRecommendationInput(recipes, { one: {} }, []);
    expect(input.feedback).toEqual([]);
  });
});
