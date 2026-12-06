/** Pure recipe recommendation core. No persistence, network, catalog, or Lenta dependency. */
export type RecipeFeedbackAction = 'like' | 'dislike' | 'save' | 'cooked' | 'skip';

export interface Recipe {
  id: string;
  tags: readonly string[];
  cuisine?: string;
  ingredientIds: readonly string[];
  prepMinutes?: number;
}
export interface RecipeFeedback {
  recipeId: string;
  /** Legacy single action; retained for stored profiles created by earlier versions. */
  action?: RecipeFeedbackAction;
  /** Independent user signals can coexist (e.g. liked and cooked). */
  actions?: readonly RecipeFeedbackAction[];
  tags: readonly string[];
  cuisine?: string;
}
export interface RecipePreferences {
  excludedIngredientIds?: readonly string[];
  preferredTags?: readonly string[];
  avoidedTags?: readonly string[];
  preferredCuisines?: readonly string[];
  maxPrepMinutes?: number;
}
export interface LearnedPreferences {
  tagWeights: Readonly<Record<string, number>>;
  cuisineWeights: Readonly<Record<string, number>>;
  feedbackCount: number;
}
export interface RecipeAlgorithmConfig {
  feedbackWeights?: Partial<Record<RecipeFeedbackAction, number>>;
  learningInfluence?: number;
  maxLearnedTagWeight?: number;
  maxLearnedCuisineWeight?: number;
  preferredTagBonus?: number;
  avoidedTagPenalty?: number;
  preferredCuisineBonus?: number;
  prepFitBonus?: number;
  slowRecipePenaltyPer10Minutes?: number;
  maxSlowRecipePenalty?: number;
  diversityStrength?: number;
}
export interface RecipeScore {
  recipeId: string;
  score: number;
  reasons: readonly string[];
}
export class RecipeDomainError extends Error {
  override readonly name = 'RecipeDomainError';
}
const ACTION_WEIGHTS: Readonly<Record<RecipeFeedbackAction, number>> = {
  like: 2, dislike: -3, save: 2, cooked: 3, skip: -1,
};
const DEFAULT_CONFIG = {
  learningInfluence: 6,
  maxLearnedTagWeight: 8,
  maxLearnedCuisineWeight: 6,
  preferredTagBonus: 6,
  avoidedTagPenalty: 12,
  preferredCuisineBonus: 10,
  prepFitBonus: 5,
  slowRecipePenaltyPer10Minutes: 3,
  maxSlowRecipePenalty: 15,
};
function boundedConfig(value: number | undefined, fallback: number, min: number, max: number): number {
  return value !== undefined && Number.isFinite(value) && value >= min && value <= max ? value : fallback;
}
/** Derive an explainable profile from feedback; the caller owns storage and privacy. */
export function learnPreferences(feedback: readonly RecipeFeedback[], config: RecipeAlgorithmConfig = {}): LearnedPreferences {
  const tagWeights: Record<string, number> = {};
  const cuisineWeights: Record<string, number> = {};
  for (const item of feedback) {
    const actions = [...new Set(item.actions?.length ? item.actions : item.action ? [item.action] : [])];
    if (!actions.length) throw new RecipeDomainError(`Feedback actions are required for recipe: ${item.recipeId}`);
    let combinedWeight = 0;
    for (const action of actions) {
      const baseWeight = ACTION_WEIGHTS[action];
      if (baseWeight === undefined) throw new RecipeDomainError(`Unknown feedback action: ${String(action)}`);
      const configuredMagnitude = config.feedbackWeights?.[action];
      const magnitude = boundedConfig(configuredMagnitude, Math.abs(baseWeight), 0, 20);
      combinedWeight += baseWeight < 0 ? -magnitude : magnitude;
    }
    if (actions.includes('dislike')) {
      const dislikeMagnitude = boundedConfig(config.feedbackWeights?.dislike, 3, 0, 20);
      combinedWeight = Math.min(combinedWeight, -dislikeMagnitude);
    }
    for (const tag of new Set(item.tags)) tagWeights[tag] = (tagWeights[tag] ?? 0) + combinedWeight;
    if (item.cuisine) cuisineWeights[item.cuisine] = (cuisineWeights[item.cuisine] ?? 0) + combinedWeight;
  }
  return { tagWeights, cuisineWeights, feedbackCount: feedback.length };
}
/** Returns null when a recipe violates a hard ingredient exclusion. */
export function scoreRecipe(
  recipe: Recipe,
  preferences: RecipePreferences = {},
  learned: LearnedPreferences = { tagWeights: {}, cuisineWeights: {}, feedbackCount: 0 },
  config: RecipeAlgorithmConfig = {},
): RecipeScore | null {
  if (preferences.maxPrepMinutes !== undefined &&
      (!Number.isFinite(preferences.maxPrepMinutes) || preferences.maxPrepMinutes < 0)) {
    throw new RecipeDomainError('maxPrepMinutes must be a non-negative finite number');
  }
  if (recipe.prepMinutes !== undefined &&
      (!Number.isFinite(recipe.prepMinutes) || recipe.prepMinutes < 0)) {
    throw new RecipeDomainError('prepMinutes must be a non-negative finite number');
  }
  const excluded = new Set(preferences.excludedIngredientIds ?? []);
  if (recipe.ingredientIds.some((id) => excluded.has(id))) return null;
  const preferred = new Set(preferences.preferredTags ?? []);
  const avoided = new Set(preferences.avoidedTags ?? []);
  const cuisines = new Set(preferences.preferredCuisines ?? []);
  const learningScale = boundedConfig(config.learningInfluence, 6, 0, 10) / 6;
  const tagCap = boundedConfig(config.maxLearnedTagWeight, DEFAULT_CONFIG.maxLearnedTagWeight, 0, 20);
  const cuisineCap = boundedConfig(config.maxLearnedCuisineWeight, DEFAULT_CONFIG.maxLearnedCuisineWeight, 0, 20);
  let raw = 50;
  const reasons: string[] = [];
  for (const tag of new Set(recipe.tags)) {
    if (preferred.has(tag)) {
      raw += boundedConfig(config.preferredTagBonus, DEFAULT_CONFIG.preferredTagBonus, 0, 20);
      reasons.push(`Подходит по тегу «${tag}»`);
    }
    if (avoided.has(tag)) {
      raw -= boundedConfig(config.avoidedTagPenalty, DEFAULT_CONFIG.avoidedTagPenalty, 0, 30);
      reasons.push(`Не соответствует предпочтению «${tag}»`);
    }
    const learnedWeight = learned.tagWeights[tag] ?? 0;
    raw += Math.max(-tagCap, Math.min(tagCap, learnedWeight)) * learningScale;
    if (learnedWeight >= 2) reasons.push(`Нравится по вашим оценкам: «${tag}»`);
    else if (learnedWeight <= -2) reasons.push(`Снижен рейтинг из-за предпочтения «${tag}»`);
  }
  if (recipe.cuisine && cuisines.has(recipe.cuisine)) {
    raw += boundedConfig(config.preferredCuisineBonus, DEFAULT_CONFIG.preferredCuisineBonus, 0, 30);
    reasons.push(`Любимая кухня: ${recipe.cuisine}`);
  }
  if (recipe.cuisine) {
    const cuisineWeight = learned.cuisineWeights[recipe.cuisine] ?? 0;
    raw += Math.max(-cuisineCap, Math.min(cuisineCap, cuisineWeight)) * learningScale;
    if (cuisineWeight >= 2) reasons.push(`Вы часто выбираете ${recipe.cuisine}`);
    else if (cuisineWeight <= -2) reasons.push(`Меньше предложений кухни ${recipe.cuisine}`);
  }
  if (preferences.maxPrepMinutes !== undefined && recipe.prepMinutes !== undefined) {
    if (recipe.prepMinutes <= preferences.maxPrepMinutes) {
      raw += boundedConfig(config.prepFitBonus, DEFAULT_CONFIG.prepFitBonus, 0, 20);
      reasons.push('Вписывается во время приготовления');
    } else {
      const per10 = boundedConfig(config.slowRecipePenaltyPer10Minutes, DEFAULT_CONFIG.slowRecipePenaltyPer10Minutes, 0, 10);
      const cap = boundedConfig(config.maxSlowRecipePenalty, DEFAULT_CONFIG.maxSlowRecipePenalty, 0, 30);
      raw -= Math.min(cap, Math.ceil((recipe.prepMinutes - preferences.maxPrepMinutes) / 10) * per10);
      reasons.push('Дольше выбранного времени приготовления');
    }
  }
  return { recipeId: recipe.id, score: Math.max(0, Math.min(100, raw)), reasons: [...new Set(reasons)] };
}
/** Filter hard exclusions and sort deterministically: score descending, id ascending for ties. */
export function rankRecipes(
  recipes: readonly Recipe[],
  preferences: RecipePreferences = {},
  learned?: LearnedPreferences,
  config: RecipeAlgorithmConfig = {},
): RecipeScore[] {
  return recipes
    .map((recipe) => scoreRecipe(recipe, preferences, learned, config))
    .filter((result): result is RecipeScore => result !== null)
    .sort((a, b) => b.score - a.score || a.recipeId.localeCompare(b.recipeId));
}
export { normalizeRecipe, RECIPE_SCHEMA_VERSION, RecipeNormalizationError } from './normalize.js';
export type { RawRecipeRecord, NormalizedRecipe, NormalizedIngredientLine } from './normalize.js';

export { buildIngredientAliasIndex, resolveIngredientName, canonicalizeIngredientAlias, ingredientClassesForCompatibility, IngredientDictionaryError } from './ingredients.js';
export type { CanonicalIngredient, IngredientDietClass, IngredientAliasIndex, IngredientLookup } from './ingredients.js';

export { applyReviewedIngredientMappings, IngredientMappingError } from './mapping.js';
export type { IngredientLineMapping, MappedIngredientLine, RecipeMappingResult, IngredientMappingStatus } from './mapping.js';

export { buildBasketDraft, BasketDraftError } from './basket.js';
export type { MealPlanDraft, PlannedRecipe, BasketDraft, BasketIngredientEntry, BasketSourceLine, BasketUnresolvedEntry, BasketScalingWarning } from './basket.js';

export { recommendMealPlan } from './plan.js';
export type { MealPlanRecommendation } from './plan.js';

export { parseLeadingQuantity } from './quantity.js';
export type { ParsedQuantity, QuantityUnit } from './quantity.js';

export { scaleIngredientLine } from './scaling.js';
export type { ScaledIngredientLine } from './scaling.js';

export { summarizeBasketQuantities } from './basket-summary.js';
export type { BasketQuantityGroup, BasketSummary } from './basket-summary.js';

export { subtractPantryStock } from './pantry.js';
export type { PantryStock, PantryAdjustment, PantryAdjustedSummary } from './pantry.js';

export { validateProductCatalog, catalogByIngredient, CatalogError } from './catalog.js';
export type { GroceryProduct, ProductAvailability, CatalogValidationResult } from './catalog.js';
export { matchProductsToBasket, matchesAfterPantry } from './product-matching.js';
export type { ProductCandidate, ProductMatch } from './product-matching.js';
export { planPacks } from './pack-planner.js';
export type { PlannedPackLine, PackPlan } from './pack-planner.js';
export { runCatalogPipeline } from './catalog-pipeline.js';
export type { CatalogSnapshot, CatalogPipelineOptions, CatalogPipelineResult } from './catalog-pipeline.js';
export { planPackCombination } from './pack-combination-optimizer.js';
export type { MultiPackOptions, PackOptimizationDiagnostics } from './pack-combination-optimizer.js';

export { suggestNutritionalRecipes, NutritionalSuggestionError } from './nutritional-suggestions.js';
export type { NutrientCode, NutrientSignal, NutritionalRecipeCandidate, NutritionalRecipeSuggestion, NutritionalSuggestionConfig } from './nutritional-suggestions.js';

export { validateHouseholdProfile, participantsForMeal, hardExcludedIngredientsForMeal, constraintsForMeal, HouseholdProfileError } from './household-profile.js';
export type { DietPattern, FoodConstraintKind, FoodConstraint, MealOccasion, KitchenEquipment, HouseholdMemberProfile, HouseholdMealSchedule, HouseholdFoodProfile, HouseholdProfileValidation, MealConstraintSet } from './household-profile.js';

export { evaluateRecipeCompatibility } from './compatibility.js';
export type { IntolerancePolicy, RecipeCompatibilityCandidate, CompatibilityConfig, CompatibilityStatus, RecipeCompatibilityResult } from './compatibility.js';

export { recommendHouseholdRecipes, recommendHouseholdRecipeFeed } from './household-recommend.js';
export type { RecipeCatalogAvailability, HouseholdRecipeCandidate, HouseholdRecommendOptions, HouseholdRecipeRecommendation, HouseholdRecipeFeedOptions, HouseholdRecipeFeed } from './household-recommend.js';

export { CANONICAL_INGREDIENTS, INGREDIENT_DIET_SOURCES } from './ingredient-registry.js';
export { importFdcFood, validateNutrientFoodRecords, calculateRecipeNutrients, NutrientCompositionError } from './nutrient-composition.js';
export type { NutrientUnit, FoodState, NutrientAmount, NutrientFoodRecord, FdcNutrientRow, FdcFoodImport, RecipeIngredientWeight, NutrientRecipeCalculation } from './nutrient-composition.js';
export { analyzeDietaryPatternOverTime, TemporalDietAnalysisError } from './temporal-diet-analysis.js';
export type { LoggedMealNutrients, TemporalDietAnalysisOptions, TemporalDietAnalysisResult } from './temporal-diet-analysis.js';

export { buildShoppingWorkflow } from './shopping-workflow.js';
export type { ShoppingWorkflowInput, ShoppingWorkflowResult } from './shopping-workflow.js';

export { detectProductVariants, isProductVariantCompatible } from './product-variants.js';
export type { ProductVariantKind, ProductVariantSignal } from './product-variants.js';

export { ingestLentaRecipeBatch, LentaRecipeIngestionError, LENTA_RECIPE_SOURCE } from './lenta-recipe-ingestion.js';
export type { LentaRecipeSourceRecord, IngestedLentaRecipe, RejectedLentaRecipe, LentaRecipeIngestionResult, LentaRecipeIngestionOptions } from './lenta-recipe-ingestion.js';

export { ingestLentaRecipeExport, parseIsoDurationMinutes } from './lenta-recipe-export.js';
export type { LentaRecipeExportStats, LentaRecipeExportIngestionResult } from './lenta-recipe-export.js';
