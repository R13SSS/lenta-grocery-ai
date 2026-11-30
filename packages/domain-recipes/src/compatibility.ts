import type { DietPattern, KitchenEquipment, MealConstraintSet } from './household-profile.js';

export type IngredientDietClass = 'animal' | 'fish' | 'dairy' | 'egg' | 'plant' | 'unknown';
export type IntolerancePolicy = 'exclude' | 'warn' | 'ignore';
export interface RecipeCompatibilityCandidate {
  recipeId: string;
  ingredientIds: readonly string[];
  /** Classification must be verified; missing IDs are unknown, not assumed plant-safe. */
  ingredientClasses?: Readonly<Record<string, IngredientDietClass>>;
  requiredEquipment?: readonly KitchenEquipment[];
  /** Optional verified alternative methods: equipment group per alternative. */
  equipmentAlternatives?: readonly (readonly KitchenEquipment[])[];
}
export interface CompatibilityConfig { intolerancePolicy?: IntolerancePolicy; }
export type CompatibilityStatus = 'compatible' | 'excluded' | 'needs-review';
export interface RecipeCompatibilityResult {
  recipeId: string;
  status: CompatibilityStatus;
  reasons: readonly string[];
  missingEquipment: readonly KitchenEquipment[];
}
const DIET_BLOCKS: Readonly<Record<DietPattern, readonly IngredientDietClass[]>> = {
  omnivore: [], pescatarian: ['animal'], vegetarian: ['animal', 'fish'], vegan: ['animal', 'fish', 'dairy', 'egg'],
};
function uniqueSorted(values: readonly string[]): string[] { return [...new Set(values)].sort(); }
function allDietBlocked(classes: readonly IngredientDietClass[], diets: readonly DietPattern[]): boolean {
  return diets.length > 0 && diets.every(diet => classes.some(cls => DIET_BLOCKS[diet].includes(cls)));
}
/** Evaluate conservatively: unknown classifications request review, never imply safety. */
export function evaluateRecipeCompatibility(
  recipe: RecipeCompatibilityCandidate,
  constraints: MealConstraintSet,
  availableEquipment: readonly KitchenEquipment[],
  config: CompatibilityConfig = {},
): RecipeCompatibilityResult {
  const reasons: string[] = [];
  const ingredientSet = new Set(recipe.ingredientIds);
  const allergy = constraints.allergyIngredientIds.filter(id => ingredientSet.has(id));
  const temporary = constraints.temporaryAvoidIngredientIds.filter(id => ingredientSet.has(id));
  if (allergy.length) reasons.push(`Allergy ingredients: ${uniqueSorted(allergy).join(', ')}`);
  if (temporary.length) reasons.push(`Temporary exclusions: ${uniqueSorted(temporary).join(', ')}`);
  const blockedByDiet = recipe.ingredientIds.filter(id => {
    const cls = recipe.ingredientClasses?.[id];
    return cls ? allDietBlocked([cls], constraints.diets) : false;
  });
  if (blockedByDiet.length) reasons.push(`Diet-incompatible ingredients: ${uniqueSorted(blockedByDiet).join(', ')}`);
  const unknownClass = recipe.ingredientIds.filter(id => !recipe.ingredientClasses?.[id] || recipe.ingredientClasses[id] === 'unknown');
  if (unknownClass.length) reasons.push(`Unclassified ingredients require review: ${uniqueSorted(unknownClass).join(', ')}`);
  const intoleranceMatches = constraints.intoleranceIngredientIds.filter(id => ingredientSet.has(id));
  const policy = config.intolerancePolicy ?? 'warn';
  if (intoleranceMatches.length && policy !== 'ignore') reasons.push(`Intolerance ingredients: ${uniqueSorted(intoleranceMatches).join(', ')}`);
  const disliked = constraints.dislikedIngredientIds.filter(id => ingredientSet.has(id));
  if (disliked.length) reasons.push(`Disliked ingredients (soft preference): ${uniqueSorted(disliked).join(', ')}`);
  const available = new Set(availableEquipment);
  const missing = (recipe.requiredEquipment ?? []).filter(item => !available.has(item));
  const alternativeWorks = (recipe.equipmentAlternatives ?? []).some(alternative => alternative.every(item => available.has(item)));
  const missingEquipment = missing.length && !alternativeWorks ? uniqueSorted(missing) as KitchenEquipment[] : [];
  if (missingEquipment.length) reasons.push(`Missing equipment: ${missingEquipment.join(', ')}`);
  const strictExclusion = allergy.length > 0 || temporary.length > 0 || blockedByDiet.length > 0 ||
    (policy === 'exclude' && intoleranceMatches.length > 0) || missingEquipment.length > 0;
  const needsReview = unknownClass.length > 0 || (policy === 'warn' && intoleranceMatches.length > 0);
  return { recipeId: recipe.recipeId, status: strictExclusion ? 'excluded' : needsReview ? 'needs-review' : 'compatible', reasons, missingEquipment };
}
