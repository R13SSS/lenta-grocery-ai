import { describe, expect, it } from 'vitest';
import { constraintsForMeal, hardExcludedIngredientsForMeal, participantsForMeal, validateHouseholdProfile } from '../src/household-profile.js';
import type { HouseholdFoodProfile } from '../src/household-profile.js';

const sample: HouseholdFoodProfile = {
  members: [
    { id: 'a', displayName: 'Adult', diet: 'omnivore', ageYears: 38 },
    { id: 'b', displayName: 'Teen', diet: 'omnivore', ageYears: 17, constraints: [
      { kind: 'allergy', ingredientId: 'peanut' },
      { kind: 'dislike', ingredientId: 'fish' },
    ] },
  ],
  meals: [
    { occasion: 'breakfast', participantIds: ['a'] },
    { occasion: 'dinner', participantIds: ['a', 'b'] },
  ],
  equipment: ['stove', 'oven'],
  servingsOverride: 2,
};

describe('household food profile', () => {
  it('uses explicit participants for each meal, without age/appetite serving multipliers', () => {
    expect(participantsForMeal(sample, 'breakfast').map(m => m.id)).toEqual(['a']);
    expect(participantsForMeal(sample, 'dinner').map(m => m.id)).toEqual(['a', 'b']);
  });
  it('only treats allergy and temporary-avoid constraints as hard exclusions', () => {
    expect(hardExcludedIngredientsForMeal(sample, 'dinner')).toEqual(['peanut']);
  });
  it('keeps allergies, intolerance, and dislikes separate per meal', () => {
    const constraints = constraintsForMeal(sample, 'dinner');
    expect(constraints.allergyIngredientIds).toEqual(['peanut']);
    expect(constraints.dislikedIngredientIds).toEqual(['fish']);
    expect(constraints.intoleranceIngredientIds).toEqual([]);
    expect(constraints.diets).toEqual(['omnivore']);
  });
  it('validates participant references and serving count', () => {
    expect(validateHouseholdProfile(sample).valid).toBe(true);
    expect(validateHouseholdProfile({ ...sample, servingsOverride: 0 }).valid).toBe(false);
    expect(validateHouseholdProfile({ ...sample, meals: [{ occasion: 'lunch', participantIds: ['ghost'] }] }).errors)
      .toContain('Unknown participant ghost in lunch');
  });
  it('rejects duplicate IDs and invalid member dimensions', () => {
    const invalid = { ...sample, members: [...sample.members, { id: 'a', diet: 'omnivore' as const, ageYears: -3 }] };
    expect(validateHouseholdProfile(invalid).valid).toBe(false);
  });
});
