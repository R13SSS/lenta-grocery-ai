import { describe, expect, it } from 'vitest';
import { learnPreferences, rankRecipes, scoreRecipe, RecipeDomainError, type Recipe, type RecipeFeedback } from '../src/index.js';

const recipes: Recipe[] = [
  { id: 'a', tags: ['pasta', 'quick'], cuisine: 'italian', ingredientIds: ['tomato'], prepMinutes: 20 },
  { id: 'b', tags: ['fish'], cuisine: 'japanese', ingredientIds: ['fish'], prepMinutes: 45 },
  { id: 'c', tags: ['quick'], ingredientIds: ['chicken'], prepMinutes: 10 },
];
const feedback: RecipeFeedback[] = [
  { recipeId: '1', action: 'like', tags: ['pasta', 'quick'], cuisine: 'italian' },
  { recipeId: '2', action: 'cooked', tags: ['pasta'], cuisine: 'italian' },
  { recipeId: '3', action: 'dislike', tags: ['fish'], cuisine: 'japanese' },
];

describe('recipe preference engine', () => {
  it('learns weighted tags and cuisines from feedback without persistence', () => {
    const learned = learnPreferences(feedback);
    expect(learned.tagWeights.pasta).toBe(5);
    expect(learned.tagWeights.fish).toBe(-3);
    expect(learned.cuisineWeights.italian).toBe(5);
    expect(learned.feedbackCount).toBe(3);
  });
  it('accepts custom feedback weights and can disable learned influence', () => {
    const custom = learnPreferences([{ recipeId: 'x', action: 'like', tags: ['quick'] }], { feedbackWeights: { like: 7 } });
    expect(custom.tagWeights.quick).toBe(7);
    const baseline = scoreRecipe(recipes[0]!, {}, { tagWeights: { pasta: 8 }, cuisineWeights: {}, feedbackCount: 1 });
    const disabled = scoreRecipe(recipes[0]!, {}, { tagWeights: { pasta: 8 }, cuisineWeights: {}, feedbackCount: 1 }, { learningInfluence: 0 });
    expect(disabled?.score).toBeLessThan(baseline?.score ?? 0);
  });
  it('deduplicates duplicate tags within one feedback event', () => {
    expect(learnPreferences([{ recipeId: '1', action: 'like', tags: ['quick', 'quick'] }]).tagWeights.quick).toBe(2);
  });
  it('hard-excludes recipes with explicitly excluded ingredients', () => {
    expect(scoreRecipe(recipes[1]!, { excludedIngredientIds: ['fish'] })).toBeNull();
    expect(scoreRecipe(recipes[1]!, { excludedIngredientIds: ['shellfish'] })).not.toBeNull();
  });
  it('ranks positively learned preferences and emits understandable reasons', () => {
    const learned = learnPreferences(feedback);
    const ranked = rankRecipes(recipes, { preferredTags: ['quick'], maxPrepMinutes: 30 }, learned);
    expect(ranked[0]?.recipeId).toBe('a');
    expect(ranked[0]?.reasons.some((reason) => reason.includes('оценкам'))).toBe(true);
    expect(ranked.some((result) => result.recipeId === 'b')).toBe(true);
  });
  it('shows a reason when explicit tags are avoided', () => {
    const result = scoreRecipe(recipes[0]!, { avoidedTags: ['pasta'] });
    expect(result?.reasons).toContain('Не соответствует предпочтению «pasta»');
  });
  it('is deterministic on equal scores using recipe id', () => {
    const equal: Recipe[] = [
      { id: 'z', tags: [], ingredientIds: [] },
      { id: 'a', tags: [], ingredientIds: [] },
    ];
    expect(rankRecipes(equal).map((result) => result.recipeId)).toEqual(['a', 'z']);
  });
  it('rejects invalid time constraints and feedback actions', () => {
    expect(() => scoreRecipe(recipes[0]!, { maxPrepMinutes: Number.NaN })).toThrow(RecipeDomainError);
    expect(() => learnPreferences([{ recipeId: 'x', action: 'unknown' as NonNullable<RecipeFeedback['action']>, tags: [] }])).toThrow(RecipeDomainError);
  });
});
