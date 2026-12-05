import type { Recipe, RecipeFeedback, RecipePreferences, RecipeAlgorithmConfig } from './index.js';
import type { HouseholdFoodProfile, MealOccasion, KitchenEquipment } from './household-profile.js';
import { constraintsForMeal } from './household-profile.js';
import { evaluateRecipeCompatibility, type IntolerancePolicy, type CompatibilityStatus } from './compatibility.js';
import type { IngredientDietClass } from './ingredients.js';
import { recommendRecipes } from './recommend.js';
import { suggestNutritionalRecipes, type NutrientSignal, type NutrientCode, type NutritionalRecipeSuggestion, type NutritionalSuggestionConfig } from './nutritional-suggestions.js';

export type RecipeCatalogAvailability = 'available' | 'partial' | 'unavailable' | 'unknown';
export interface HouseholdRecipeCandidate extends Recipe {
  ingredientClasses?: Readonly<Record<string, IngredientDietClass>>;
  requiredEquipment?: readonly KitchenEquipment[];
  equipmentAlternatives?: readonly (readonly KitchenEquipment[])[];
  /** Ingredient source lines that are not yet mapped to canonical ingredient IDs. */
  unresolvedIngredientLines?: readonly string[];
  /** Catalog status supplied by the catalog adapter; never inferred from missing data. */
  catalogAvailability?: RecipeCatalogAvailability;
  /** Verified estimated cost in kopecks for the candidate's stated serving count. */
  estimatedCostKopecks?: number;
  /** Nutrient highlights must come from reviewed nutrient-composition data. */
  nutrientHighlights?: readonly NutrientCode[];
}
export interface HouseholdRecommendOptions {
  profile: HouseholdFoodProfile;
  occasion: MealOccasion;
  preferences?: RecipePreferences;
  feedback?: readonly RecipeFeedback[];
  config?: RecipeAlgorithmConfig;
  intolerancePolicy?: IntolerancePolicy;
  limit?: number;
  /** Soft per-meal budget signal; estimates must be supplied by the catalog/basket pipeline. */
  mealBudgetKopecks?: number;
  /** Excludes candidates unless their verified cost is within the meal budget. */
  strictMealBudget?: boolean;
}
export interface HouseholdRecipeRecommendation {
  recipe: HouseholdRecipeCandidate;
  score: number;
  reasons: readonly string[];
  compatibilityStatus: CompatibilityStatus;
  catalogAvailability: RecipeCatalogAvailability;
  estimatedCostKopecks?: number;
  budgetFit?: 'within' | 'over' | 'unknown';
}
export interface HouseholdRecipeFeedOptions extends HouseholdRecommendOptions {
  nutritionalSignals?: readonly NutrientSignal[];
  nutritionalConfig?: NutritionalSuggestionConfig;
}
export interface HouseholdRecipeFeed {
  /** Main feed: taste, convenience, and budget/catalog context; no nutrition gate. */
  recipes: readonly HouseholdRecipeRecommendation[];
  /** Separate optional shortlist. It never removes or replaces main-feed recipes. */
  nutritionalSuggestions: readonly NutritionalRecipeSuggestion[];
}
const AVAILABILITY_SCORE: Readonly<Record<RecipeCatalogAvailability, number>> = {
  available: 8, partial: 3, unavailable: -12, unknown: 0,
};
function validateCandidateCost(cost: number | undefined, id: string): void {
  if (cost !== undefined && (!Number.isSafeInteger(cost) || cost < 0))
    throw new Error(`Invalid estimated cost for recipe ${id}`);
}
function budgetModifier(cost: number | undefined, budget: number | undefined): { score: number; fit: 'within' | 'over' | 'unknown'; reason?: string } {
  if (budget === undefined || cost === undefined) return { score: 0, fit: 'unknown' };
  if (cost <= budget) return { score: 5, fit: 'within', reason: 'Вписывается в ориентир бюджета на приём пищи' };
  const overRatio = budget === 0 ? 1 : (cost - budget) / budget;
  const penalty = Math.min(15, 5 + Math.ceil(overRatio * 10));
  return { score: -penalty, fit: 'over', reason: 'Выше ориентировочного бюджета на приём пищи' };
}
/**
 * Household-aware recipe selection. Hard constraints remove candidates; unknown
 * or unresolved ingredient metadata stays visible only as needs-review, never as
 * certified compatible. Compatible results rank before review-needed results.
 * Catalog availability and supplied cost estimates influence score, not safety.
 */
export function recommendHouseholdRecipes<T extends HouseholdRecipeCandidate>(
  recipes: readonly T[],
  options: HouseholdRecommendOptions,
): HouseholdRecipeRecommendation[] {
  const limit = options.limit ?? recipes.length;
  if (!Number.isInteger(limit) || limit < 0) throw new Error('limit must be a non-negative integer');
  if (options.mealBudgetKopecks !== undefined && (!Number.isSafeInteger(options.mealBudgetKopecks) || options.mealBudgetKopecks < 0))
    throw new Error('mealBudgetKopecks must be a non-negative integer');
  const constraints = constraintsForMeal(options.profile, options.occasion);
  const compatibility = new Map<string, { status: CompatibilityStatus; reasons: readonly string[]; softPenalty: number; availability: RecipeCatalogAvailability; estimatedCost?: number; budgetFit: 'within'|'over'|'unknown'; scoreModifier: number }>();
  const eligible: T[] = [];
  for (const recipe of recipes) {
    validateCandidateCost(recipe.estimatedCostKopecks, recipe.id);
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
    const availability = recipe.catalogAvailability ?? 'unknown';
    if (!['available', 'partial', 'unavailable', 'unknown'].includes(availability)) throw new Error(`Invalid catalog availability for recipe ${recipe.id}`);
    const budget = budgetModifier(recipe.estimatedCostKopecks, options.mealBudgetKopecks);
    const modifier = AVAILABILITY_SCORE[availability] + budget.score - result.softPreferencePenalty;
    if (availability !== 'unknown') reasons.push(availability === 'available' ? 'Есть подтверждённые доступные товары' : availability === 'partial' ? 'Доступна часть ингредиентов' : 'Есть ингредиенты без доступных товаров');
    if (budget.reason) reasons.push(budget.reason);
    if (options.mealBudgetKopecks !== undefined && budget.fit === 'unknown') reasons.push('Стоимость приёма пищи не подтверждена');
    compatibility.set(recipe.id, { status, reasons, softPenalty: result.softPreferencePenalty, availability, ...(recipe.estimatedCostKopecks === undefined ? {} : { estimatedCost: recipe.estimatedCostKopecks }), budgetFit: budget.fit, scoreModifier: modifier });
    if (status !== 'excluded' && !(options.strictMealBudget && options.mealBudgetKopecks !== undefined && budget.fit !== 'within')) eligible.push(recipe);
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
      score: Math.max(0, item.score + check.scoreModifier),
      reasons: [...item.reasons, ...check.reasons],
      compatibilityStatus: check.status,
      catalogAvailability: check.availability,
      ...(check.estimatedCost === undefined ? {} : { estimatedCostKopecks: check.estimatedCost }),
      ...(options.mealBudgetKopecks === undefined ? {} : { budgetFit: check.budgetFit }),
    };
  });
  return result.sort((a, b) =>
    (a.compatibilityStatus === 'compatible' ? 0 : 1) - (b.compatibilityStatus === 'compatible' ? 0 : 1) ||
    b.score - a.score || a.recipe.id.localeCompare(b.recipe.id)).slice(0, limit);
}
/** Combines the main household feed with a separate optional nutrition shortlist. */
export function recommendHouseholdRecipeFeed<T extends HouseholdRecipeCandidate>(
  recipes: readonly T[],
  options: HouseholdRecipeFeedOptions,
): HouseholdRecipeFeed {
  const ranked = recommendHouseholdRecipes(recipes, options);
  const nutritionCandidates = ranked
    .filter(item => item.compatibilityStatus === 'compatible' && item.catalogAvailability !== 'unavailable')
    .map(item => ({
      recipeId: item.recipe.id,
      title: item.recipe.id,
      nutrientHighlights: item.recipe.nutrientHighlights ?? [],
      tasteScore: Math.max(0, Math.min(100, item.score)),
    }));
  const nutritionalSuggestions = options.nutritionalSignals?.length
    ? suggestNutritionalRecipes(nutritionCandidates, options.nutritionalSignals, options.nutritionalConfig)
    : [];
  return { recipes: ranked, nutritionalSuggestions };
}
