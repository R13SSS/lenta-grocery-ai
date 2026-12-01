import { describe, expect, it } from 'vitest';
import { recommendHouseholdRecipes } from '../src/household-recommend.js';
import type { HouseholdFoodProfile } from '../src/household-profile.js';

const profile: HouseholdFoodProfile = {
  members: [{ id: 'm1', diet: 'vegan', constraints: [{ kind: 'allergy', ingredientId: 'peanut' }] }],
  meals: [{ occasion: 'dinner', participantIds: ['m1'] }],
  equipment: ['stove'],
};
const base = {
  tags: ['quick'], ingredientIds: ['rice'], ingredientClasses: { rice: 'plant' as const },
  prepMinutes: 15,
};
describe('household recipe recommender', () => {
  it('removes hard exclusions and ranks verified-compatible recipes first', () => {
    const candidates = [
      { id: 'review', ...base, ingredientClasses: {} },
      { id: 'safe', ...base },
      { id: 'allergen', ...base, ingredientIds: ['peanut'], ingredientClasses: { peanut: 'plant' as const } },
    ];
    const result = recommendHouseholdRecipes(candidates, { profile, occasion: 'dinner' });
    expect(result.map(item => item.recipe.id)).toEqual(['safe', 'review']);
    expect(result[0]?.compatibilityStatus).toBe('compatible');
    expect(result[1]?.compatibilityStatus).toBe('needs-review');
    expect(result[1]?.reasons.some(reason => reason.includes('Unclassified'))).toBe(true);
  });
  it('unresolved ingredient lines are never marked compatible', () => {
    const recipe = { id: 'unmapped', ...base, ingredientIds: [], unresolvedIngredientLines: ['unknown source ingredient'] };
    const result = recommendHouseholdRecipes([recipe], { profile, occasion: 'dinner' });
    expect(result[0]?.compatibilityStatus).toBe('needs-review');
    expect(result[0]?.reasons.some(reason => reason.includes('mapping is incomplete'))).toBe(true);
  });
  it('excludes missing equipment', () => {
    const recipe = { id: 'no-oven', ...base, requiredEquipment: ['oven' as const] };
    expect(recommendHouseholdRecipes([recipe], { profile, occasion: 'dinner' })).toEqual([]);
  });
  it('applies soft dislike penalties without exclusion', () => {
    const dislikeProfile = { ...profile, members: [{ ...profile.members[0]!, constraints: [{ kind: 'dislike' as const, ingredientId: 'onion' }] }] };
    const candidates = [
      { id: 'plain', ...base },
      { id: 'with-onion', ...base, ingredientIds: ['rice', 'onion'], ingredientClasses: { rice: 'plant' as const, onion: 'plant' as const } },
    ];
    const result = recommendHouseholdRecipes(candidates, { profile: dislikeProfile, occasion: 'dinner' });
    expect(result[0]?.recipe.id).toBe('plain');
    expect(result[1]?.score).toBe((result[0]?.score ?? 0) - 6);
    expect(result[1]?.compatibilityStatus).toBe('compatible');
  });
  it('excludes ingredients incompatible with any selected household diet', () => {
    const sharedProfile = { ...profile, members: [
      { id: 'm1', diet: 'omnivore' as const },
      { id: 'm2', diet: 'vegetarian' as const },
    ], meals: [{ occasion: 'dinner' as const, participantIds: ['m1', 'm2'] }] };
    const fishRecipe = { id: 'fish-dinner', ...base, ingredientIds: ['fish'], ingredientClasses: { fish: 'fish' as const } };
    expect(recommendHouseholdRecipes([fishRecipe], { profile: sharedProfile, occasion: 'dinner' })).toEqual([]);
  });
  it('supports configurable intolerance policy through household options', () => {
    const intolerantProfile = { ...profile, members: [{ id: 'm1', diet: 'vegan' as const, constraints: [{ kind: 'intolerance' as const, ingredientId: 'soy' }] }] };
    const soyRecipe = { id: 'soy', ...base, ingredientIds: ['soy'], ingredientClasses: { soy: 'plant' as const } };
    expect(recommendHouseholdRecipes([soyRecipe], { profile: intolerantProfile, occasion: 'dinner' })[0]?.compatibilityStatus).toBe('needs-review');
    expect(recommendHouseholdRecipes([soyRecipe], { profile: intolerantProfile, occasion: 'dinner', intolerancePolicy: 'exclude' })).toEqual([]);
  });
  it('rejects invalid limits', () => {
    expect(() => recommendHouseholdRecipes([], { profile, occasion: 'dinner', limit: -1 })).toThrow();
  });
});
