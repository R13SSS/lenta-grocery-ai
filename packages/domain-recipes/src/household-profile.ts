/** Household & Food Profile v1.
 * Serving quantities are derived from selected participants/explicit servings only.
 * Age and appetite are intentionally not converted into portion multipliers.
 */
export type DietPattern = 'omnivore' | 'pescatarian' | 'vegetarian' | 'vegan';
export type FoodConstraintKind = 'allergy' | 'intolerance' | 'dislike' | 'temporaryAvoid';
export type MealOccasion = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type KitchenEquipment =
  | 'stove' | 'oven' | 'microwave' | 'multicooker' | 'airFryer' | 'blender'
  | 'grill' | 'waffleMaker' | 'riceCooker' | 'foodProcessor' | 'steamer' | 'toaster';

export interface HouseholdMemberProfile {
  id: string;
  displayName?: string;
  diet: DietPattern;
  /** Ingredient IDs, scoped to this member; allergy/intolerance/dislike are distinct. */
  constraints?: readonly FoodConstraint[];
  /** Optional context fields. They do not determine serving quantity. */
  ageYears?: number;
  nutritionContext?: {
    sex?: 'female' | 'male' | 'unspecified';
    heightCm?: number;
    weightKg?: number;
    activity?: 'low' | 'light' | 'moderate' | 'high';
    goal?: 'maintain' | 'change' | 'unspecified';
  };
}
export interface FoodConstraint {
  kind: FoodConstraintKind;
  ingredientId: string;
  customName?: string;
}
export interface HouseholdMealSchedule {
  occasion: MealOccasion;
  /** The selected participants for this specific meal. */
  participantIds: readonly string[];
}
export interface HouseholdFoodProfile {
  members: readonly HouseholdMemberProfile[];
  meals: readonly HouseholdMealSchedule[];
  equipment: readonly KitchenEquipment[];
  /** Explicit optional user override; never guessed from age or appetite. */
  servingsOverride?: number;
}
export interface HouseholdProfileValidation {
  valid: boolean;
  errors: string[];
}
export class HouseholdProfileError extends Error {
  override readonly name = 'HouseholdProfileError';
}
export function validateHouseholdProfile(profile: HouseholdFoodProfile): HouseholdProfileValidation {
  const errors: string[] = [];
  if (!profile.members.length) errors.push('At least one household member is required');
  const ids = new Set<string>();
  for (const member of profile.members) {
    if (!['omnivore', 'pescatarian', 'vegetarian', 'vegan'].includes(member.diet))
      errors.push(`Invalid diet for member: ${member.id}`);
    if (!member.id.trim()) errors.push('Member IDs must not be blank');
    if (ids.has(member.id)) errors.push(`Duplicate member ID: ${member.id}`);
    ids.add(member.id);
    if (member.ageYears !== undefined && (!Number.isFinite(member.ageYears) || member.ageYears < 0 || member.ageYears > 120))
      errors.push(`Invalid age for member: ${member.id}`);
    for (const constraint of member.constraints ?? []) {
      if (!constraint.ingredientId.trim()) errors.push(`Blank ingredient ID for member: ${member.id}`);
      if (!['allergy', 'intolerance', 'dislike', 'temporaryAvoid'].includes(constraint.kind))
        errors.push(`Invalid constraint kind for member: ${member.id}`);
    }
    const context = member.nutritionContext;
    if (context?.heightCm !== undefined && (!Number.isFinite(context.heightCm) || context.heightCm <= 0))
      errors.push(`Invalid height for member: ${member.id}`);
    if (context?.weightKg !== undefined && (!Number.isFinite(context.weightKg) || context.weightKg <= 0))
      errors.push(`Invalid weight for member: ${member.id}`);
  }
  for (const meal of profile.meals) {
    if (new Set(meal.participantIds).size !== meal.participantIds.length)
      errors.push(`Duplicate participants in ${meal.occasion}`);
    if (!meal.participantIds.length) errors.push(`Meal ${meal.occasion} must have at least one participant`);
    for (const participantId of meal.participantIds) {
      if (!ids.has(participantId)) errors.push(`Unknown participant ${participantId} in ${meal.occasion}`);
    }
  }
  if (profile.servingsOverride !== undefined && (!Number.isInteger(profile.servingsOverride) || profile.servingsOverride < 1 || profile.servingsOverride > 100))
    errors.push('servingsOverride must be an integer from 1 to 100');
  return { valid: errors.length === 0, errors };
}
/** Return only the explicitly selected participants for the requested occasion. */
export function participantsForMeal(profile: HouseholdFoodProfile, occasion: MealOccasion): HouseholdMemberProfile[] {
  const validation = validateHouseholdProfile(profile);
  if (!validation.valid) throw new HouseholdProfileError(validation.errors.join('; '));
  const participantIds = profile.meals.find((meal => meal.occasion === occasion))?.participantIds ?? [];
  const selected = new Set(participantIds);
  return profile.members.filter(member => selected.has(member.id));
}
/** Allergies and temporary exclusions remain distinct, explicit hard constraints. */
export function hardExcludedIngredientsForMeal(profile: HouseholdFoodProfile, occasion: MealOccasion): string[] {
  const participants = participantsForMeal(profile, occasion);
  return [...new Set(participants.flatMap(member =>
    (member.constraints ?? [])
      .filter(constraint => constraint.kind === 'allergy' || constraint.kind === 'temporaryAvoid')
      .map(constraint => constraint.ingredientId)
  ))];
}

/** Per-meal aggregation of member dietary patterns and food constraints.
 * Diet compatibility and recipe ingredient classification are handled by the recipe
 * candidate evaluator; this returns the inputs without guessing classifications.
 */
export interface MealConstraintSet {
  diets: readonly DietPattern[];
  allergyIngredientIds: readonly string[];
  temporaryAvoidIngredientIds: readonly string[];
  intoleranceIngredientIds: readonly string[];
  dislikedIngredientIds: readonly string[];
}
export function constraintsForMeal(profile: HouseholdFoodProfile, occasion: MealOccasion): MealConstraintSet {
  const members = participantsForMeal(profile, occasion);
  const unique = (values: string[]) => [...new Set(values)].sort();
  const byKind = (kind: FoodConstraintKind) => unique(members.flatMap(member =>
    (member.constraints ?? []).filter(item => item.kind === kind).map(item => item.ingredientId)
  ));
  return {
    diets: [...new Set(members.map(member => member.diet))].sort(),
    allergyIngredientIds: byKind('allergy'),
    temporaryAvoidIngredientIds: byKind('temporaryAvoid'),
    intoleranceIngredientIds: byKind('intolerance'),
    dislikedIngredientIds: byKind('dislike'),
  };
}
