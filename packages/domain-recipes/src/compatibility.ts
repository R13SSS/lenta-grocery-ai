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
export interface CompatibilityConfig {
  intolerancePolicy?: IntolerancePolicy;
  /** Soft penalty per unique disliked ingredient, exposed to ranking rather than exclusion. */
  dislikePenaltyPerIngredient?: number;
}
export type CompatibilityStatus = 'compatible' | 'excluded' | 'needs-review';
export interface RecipeCompatibilityResult {
  recipeId: string;
  status: CompatibilityStatus;
  reasons: readonly string[];
  missingEquipment: readonly KitchenEquipment[];
  /** Downstream rankers may apply this; it never changes compatibility status. */
  softPreferencePenalty: number;
}
const DIET_BLOCKS: Readonly<Record<DietPattern, readonly IngredientDietClass[]>> = {
  omnivore: [], pescatarian: ['animal'], vegetarian: ['animal', 'fish'], vegan: ['animal', 'fish', 'dairy', 'egg'],
};
const VALID_CLASSES = new Set<IngredientDietClass>(['animal', 'fish', 'dairy', 'egg', 'plant', 'unknown']);
const VALID_INTOLERANCE_POLICIES = new Set<IntolerancePolicy>(['exclude', 'warn', 'ignore']);
function uniqueSorted(values: readonly string[]): string[] { return [...new Set(values)].sort(); }
function allDietBlocked(classes: readonly IngredientDietClass[], diets: readonly DietPattern[]): boolean {
  return diets.length > 0 && diets.some(diet => classes.some(cls => DIET_BLOCKS[diet].includes(cls)));
}
function boundedPenalty(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) && value >= 0 && value <= 20 ? value : 6;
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
  const allergy = uniqueSorted(constraints.allergyIngredientIds.filter(id => ingredientSet.has(id)));
  const temporary = uniqueSorted(constraints.temporaryAvoidIngredientIds.filter(id => ingredientSet.has(id)));
  if (allergy.length) reasons.push(`Allergy ingredients: ${allergy.join(', ')}`);
  if (temporary.length) reasons.push(`Temporary exclusions: ${temporary.join(', ')}`);

  const blockedByDiet = recipe.ingredientIds.filter(id => {
    const cls = recipe.ingredientClasses?.[id];
    return cls && VALID_CLASSES.has(cls) && cls !== 'unknown' ? allDietBlocked([cls], constraints.diets) : false;
  });
  const blockedSorted = uniqueSorted(blockedByDiet);
  if (blockedSorted.length) reasons.push(`Diet-incompatible ingredients: ${blockedSorted.join(', ')}`);

  const unknownClass = recipe.ingredientIds.filter(id => {
    const cls = recipe.ingredientClasses?.[id];
    return !cls || !VALID_CLASSES.has(cls) || cls === 'unknown';
  });
  const unknownSorted = uniqueSorted(unknownClass);
  if (unknownSorted.length) reasons.push(`Unclassified ingredients require review: ${unknownSorted.join(', ')}`);

  const intoleranceMatches = uniqueSorted(constraints.intoleranceIngredientIds.filter(id => ingredientSet.has(id)));
  const requestedPolicy = config.intolerancePolicy ?? 'warn';
  const policy: IntolerancePolicy = VALID_INTOLERANCE_POLICIES.has(requestedPolicy) ? requestedPolicy : 'warn';
  if (intoleranceMatches.length && policy !== 'ignore') reasons.push(`Intolerance ingredients: ${intoleranceMatches.join(', ')}`);

  const disliked = uniqueSorted(constraints.dislikedIngredientIds.filter(id => ingredientSet.has(id)));
  if (disliked.length) reasons.push(`Disliked ingredients (soft preference): ${disliked.join(', ')}`);
  const softPreferencePenalty = disliked.length * boundedPenalty(config.dislikePenaltyPerIngredient);

  const available = new Set(availableEquipment);
  const required = uniqueSorted(recipe.requiredEquipment ?? []);
  const missing = required.filter(item => !available.has(item));
  const alternativeWorks = (recipe.equipmentAlternatives ?? []).some(alternative => alternative.every(item => available.has(item)));
  const missingEquipment = missing.length && !alternativeWorks ? missing as KitchenEquipment[] : [];
  if (missingEquipment.length) reasons.push(`Missing equipment: ${missingEquipment.join(', ')}`);

  const strictExclusion = allergy.length > 0 || temporary.length > 0 || blockedSorted.length > 0 ||
    (policy === 'exclude' && intoleranceMatches.length > 0) || missingEquipment.length > 0;
  const needsReview = unknownSorted.length > 0 || (policy === 'warn' && intoleranceMatches.length > 0);
  return {
    recipeId: recipe.recipeId,
    status: strictExclusion ? 'excluded' : needsReview ? 'needs-review' : 'compatible',
    reasons,
    missingEquipment,
    softPreferencePenalty,
  };
}
