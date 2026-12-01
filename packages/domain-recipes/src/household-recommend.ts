import type { Recipe, RecipeFeedback, RecipePreferences, RecipeAlgorithmConfig } from './index.js';
import type { HouseholdFoodProfile, MealOccasion, KitchenEquipment } from './household-profile.js';
import { constraintsForMeal } from './household-profile.js';
import { evaluateRecipeCompatibility, type IntolerancePolicy, type CompatibilityStatus } from './compatibility.js';
import type { IngredientDietClass } from './ingredients.js';
import { recommendRecipes } from './recommend.js';

export interface HouseholdRecipeCandidate extends Recipe {
  ingredientClasses?: Readonly<Record<string, IngredientDietClass>>;
  requiredEquipment?: readonly KitchenEquipment[];
  equipmentAlternatives?: readonly (readonly KitchenEquipment[])[];
  /** Ingredient source lines that are not yet mapped to canonical ingredient IDs. */
  unresolvedIngredientLines?: readonly string[];
}
export interface HouseholdRecommendOptions {
  profile: HouseholdFoodProfile;
  occasion: MealOccasion;
  preferences?: RecipePreferences;
  feedback?: readonly RecipeFeedback[];
  config?: RecipeAlgorithmConfig;
  intolerancePolicy?: IntolerancePolicy;
  limit?: number;
}
export interface HouseholdRecipeRecommendation {
  recipe: HouseholdRecipeCandidate;
  score: number;
  reasons: readonly string[];
  compatibilityStatus: CompatibilityStatus;
}
/**
 * Household-aware recipe selection. Hard constraints remove candidates; unknown
 * or unresolved ingredient metadata stays visible only as needs-review, never as
 * certified compatible. Compatible results are ranked before review-needed results.
 */
export function recommendHouseholdRecipes<T extends HouseholdRecipeCandidate>(
  recipes: readonly T[],
  options: HouseholdRecommendOptions,
): HouseholdRecipeRecommendation[] {
  const limit = options.limit ?? recipes.length;
  if (!Number.isInteger(limit) || limit < 0) throw new Error('limit must be a non-negative integer');
  const constraints = constraintsForMeal(options.profile, options.occasion);
  const compatibility = new Map<string, { status: CompatibilityStatus; reasons: readonly string[]; softPenalty: number }>();
  const eligible: T[] = [];
  for (const recipe of recipes) {
    const result = evaluateRecipeCompatibility(
      { ...recipe, recipeId: recipe.id },
      constraints,
      options.profile.equipment,
      options.intolerancePolicy === undefined ? {} : { intolerancePolicy: options.intolerancePolicy },
    );
    let status = result.status;
    const reasons = [...result.reasons];
    if (!recipe.ingredientIds.length || (recipe.unresolvedIngredientLines?.length ?? 0) > 0) {
      status = status === 'excluded' ? 'excluded' : 'needs-review';
      reasons.push('Ingredient mapping is incomplete; household safety cannot be confirmed.');
    }
    compatibility.set(recipe.id, { status, reasons, softPenalty: result.softPreferencePenalty });
    if (status !== 'excluded') eligible.push(recipe);
  }
  const ranked = recommendRecipes(eligible, {
    ...(options.preferences === undefined ? {} : { preferences: options.preferences }),
    ...(options.feedback === undefined ? {} : { feedback: options.feedback }),
    ...(options.config === undefined ? {} : { config: options.config }),
    limit: eligible.length,
  });
  const result = ranked.map(item => {
    const check = compatibility.get(item.recipe.id)!;
    return {
      recipe: item.recipe,
      score: Math.max(0, item.score - check.softPenalty),
      reasons: [...item.reasons, ...check.reasons],
      compatibilityStatus: check.status,
    };
  });
  return result.sort((a, b) =>
    (a.compatibilityStatus === 'compatible' ? 0 : 1) - (b.compatibilityStatus === 'compatible' ? 0 : 1) ||
    b.score - a.score || a.recipe.id.localeCompare(b.recipe.id)).slice(0, limit);
}
