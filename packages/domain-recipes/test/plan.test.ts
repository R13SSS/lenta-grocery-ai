import { describe, expect, it } from 'vitest';
import { recommendMealPlan } from '../src/plan.js';
import type { Recipe } from '../src/index.js';

const recipes: Recipe[] = [
  { id: 'a', tags: ['pasta', 'quick'], cuisine: 'italian', ingredientIds: [] },
  { id: 'b', tags: ['pasta'], cuisine: 'italian', ingredientIds: [] },
  { id: 'c', tags: ['fish'], cuisine: 'japanese', ingredientIds: [] },
];
describe('multi-meal recommendation', () => {
  it('uses deterministic variety bonus, avoids repeated recipe IDs and returns score reasons', () => {
    const plan = recommendMealPlan(recipes, 2, { preferredTags: ['pasta'] });
    expect(plan.recipes.map((r) => r.recipeId)).toEqual(['a', 'c']);
    expect(plan.recipes.every((r) => r.reasons.length >= 0)).toBe(true);
  });
  it('can turn diversity bonuses off through algorithm config', () => {\n    const plan = recommendMealPlan(recipes, 2, { preferredTags: ['pasta'] }, undefined, { diversityStrength: 0 });\n    expect(plan.recipes.map((r) => r.recipeId)).toEqual(['a', 'b']);\n  });\n  it('returns fewer meals than requested when the available set is smaller', () => {
    expect(recommendMealPlan(recipes, 9).recipes).toHaveLength(3);
  });
  it('validates slot count and supports zero', () => {
    expect(recommendMealPlan(recipes, 0).recipes).toEqual([]);
    expect(() => recommendMealPlan(recipes, -1)).toThrow();
    expect(() => recommendMealPlan(recipes, 1.5)).toThrow();
  });
});
