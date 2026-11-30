import { describe, expect, it } from 'vitest';
import { evaluateRecipeCompatibility } from '../src/compatibility.js';
import type { MealConstraintSet } from '../src/household-profile.js';

const constraints: MealConstraintSet = {
  diets: ['vegan'], allergyIngredientIds: ['peanut'], temporaryAvoidIngredientIds: ['mushroom'],
  intoleranceIngredientIds: ['milk'], dislikedIngredientIds: ['fish'],
};
const rice = { recipeId: 'recipe-1', ingredientIds: ['rice'], ingredientClasses: { rice: 'plant' as const } };

describe('recipe compatibility evaluator', () => {
  it('strictly excludes allergy and temporary-avoid matches', () => {
    expect(evaluateRecipeCompatibility({ ...rice, ingredientIds: ['peanut'], ingredientClasses: { peanut: 'plant' } }, constraints, []).status).toBe('excluded');
    expect(evaluateRecipeCompatibility({ ...rice, ingredientIds: ['mushroom'], ingredientClasses: { mushroom: 'plant' } }, constraints, []).status).toBe('excluded');
  });
  it('checks diet compatibility using verified ingredient classifications', () => {
    expect(evaluateRecipeCompatibility({ ...rice, ingredientIds: ['milk'], ingredientClasses: { milk: 'dairy' } }, constraints, []).status).toBe('excluded');
  });
  it('excludes a shared recipe if any selected participant diet conflicts', () => {
    const recipe = { ...rice, ingredientIds: ['milk'], ingredientClasses: { milk: 'dairy' as const } };
    const mixed = { ...constraints, diets: ['omnivore' as const, 'vegetarian' as const], allergyIngredientIds: [], temporaryAvoidIngredientIds: [] };
    expect(evaluateRecipeCompatibility(recipe, mixed, []).status).toBe('excluded');
  });
  it('unknown classifications request review instead of certifying compatibility', () => {
    const result = evaluateRecipeCompatibility({ recipeId: 'unknown', ingredientIds: ['mystery'], ingredientClasses: {} }, constraints, []);
    expect(result.status).toBe('needs-review');
    expect(result.reasons.some(reason => reason.includes('Unclassified'))).toBe(true);
  });
  it('invalid runtime ingredient classifications are unknown and need review', () => {
    const result = evaluateRecipeCompatibility({ recipeId: 'bad-meta', ingredientIds: ['mystery'], ingredientClasses: { mystery: 'wood' as never } }, constraints, []);
    expect(result.status).toBe('needs-review');
    expect(result.reasons.some(reason => reason.includes('Unclassified'))).toBe(true);
  });
  it('intolerance defaults to review and can be configured as exclusion', () => {
    const recipe = { recipeId: 'milk', ingredientIds: ['milk'], ingredientClasses: { milk: 'dairy' as const } };
    const c = { ...constraints, diets: ['omnivore' as const], allergyIngredientIds: [], temporaryAvoidIngredientIds: [] };
    expect(evaluateRecipeCompatibility(recipe, c, []).status).toBe('needs-review');
    expect(evaluateRecipeCompatibility(recipe, c, [], { intolerancePolicy: 'exclude' }).status).toBe('excluded');
    expect(evaluateRecipeCompatibility(recipe, c, [], { intolerancePolicy: 'ignore' }).status).toBe('compatible');
  });
  it('dislikes are soft and equipment alternatives can satisfy requirements', () => {
    const recipe = { recipeId: 'fish', ingredientIds: ['fish'], ingredientClasses: { fish: 'fish' as const }, requiredEquipment: ['oven' as const], equipmentAlternatives: [['stove' as const]] };
    const c = { ...constraints, diets: ['pescatarian' as const], allergyIngredientIds: [], temporaryAvoidIngredientIds: [], intoleranceIngredientIds: [] };
    const result = evaluateRecipeCompatibility(recipe, c, ['stove']);
    expect(result.status).toBe('compatible');
    expect(result.reasons.some(reason => reason.includes('soft preference'))).toBe(true);
    expect(result.missingEquipment).toEqual([]);
    expect(result.softPreferencePenalty).toBe(6);
  });
  it('returns a configurable penalty for unique disliked ingredients without excluding', () => {
    const recipe = { recipeId: 'mixed', ingredientIds: ['fish', 'fish', 'onion'], ingredientClasses: { fish: 'fish' as const, onion: 'plant' as const } };
    const c = { ...constraints, diets: ['omnivore' as const], allergyIngredientIds: [], temporaryAvoidIngredientIds: [], intoleranceIngredientIds: [] };
    expect(evaluateRecipeCompatibility(recipe, c, []).softPreferencePenalty).toBe(6);
    expect(evaluateRecipeCompatibility(recipe, c, [], { dislikePenaltyPerIngredient: 3 }).softPreferencePenalty).toBe(3);
    expect(evaluateRecipeCompatibility(recipe, c, [], { dislikePenaltyPerIngredient: 0 }).softPreferencePenalty).toBe(0);
    expect(evaluateRecipeCompatibility(recipe, c, []).status).toBe('compatible');
  });
  it('pescatarian and vegetarian allow egg and dairy', () => {
    const recipe = { recipeId: 'egg-dairy', ingredientIds: ['egg', 'milk'], ingredientClasses: { egg: 'egg' as const, milk: 'dairy' as const } };
    const c = { ...constraints, diets: ['pescatarian' as const, 'vegetarian' as const], allergyIngredientIds: [], temporaryAvoidIngredientIds: [], intoleranceIngredientIds: [], dislikedIngredientIds: [] };
    expect(evaluateRecipeCompatibility(recipe, c, []).status).toBe('compatible');
  });
  it('excludes missing required equipment when no alternate method is listed', () => {
    const recipe = { ...rice, requiredEquipment: ['oven' as const] };
    const c = { ...constraints, diets: ['omnivore' as const], allergyIngredientIds: [], temporaryAvoidIngredientIds: [], intoleranceIngredientIds: [], dislikedIngredientIds: [] };
    expect(evaluateRecipeCompatibility(recipe, c, []).status).toBe('excluded');
  });
});
