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
  action: RecipeFeedbackAction;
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
const MAX_TAG_WEIGHT = 8;
const MAX_CUISINE_WEIGHT = 6;
/** Derive an explainable profile from feedback; the caller owns storage and privacy. */
export function learnPreferences(feedback: readonly RecipeFeedback[], config: RecipeAlgorithmConfig = {}): LearnedPreferences {
  const tagWeights: Record<string, number> = {};
  const cuisineWeights: Record<string, number> = {};
  for (const item of feedback) {
    const baseWeight = ACTION_WEIGHTS[item.action];\n    const configured = config.feedbackWeights?.[item.action];\n    const magnitude = validConfigNumber(configured, Math.abs(baseWeight), 0, 20);\n    const weight = baseWeight < 0 ? -magnitude : magnitude;
    if (weight === undefined) throw new RecipeDomainError(`Unknown feedback action: ${String(item.action)}`);
    for (const tag of new Set(item.tags)) tagWeights[tag] = (tagWeights[tag] ?? 0) + weight;
    if (item.cuisine) cuisineWeights[item.cuisine] = (cuisineWeights[item.cuisine] ?? 0) + weight;
  }
  return { tagWeights, cuisineWeights, feedbackCount: feedback.length };
}
/** Returns null when a recipe violates a hard ingredient exclusion. */
export function scoreRecipe(
  recipe: Recipe,
  preferences: RecipePreferences = {},
  learned: LearnedPreferences = { tagWeights: {}, cuisineWeights: {}, feedbackCount: 0 },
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
  let raw = 50;
  const reasons: string[] = [];
  for (const tag of new Set(recipe.tags)) {
    if (preferred.has(tag)) { raw += validConfigNumber(config.preferredTagBonus, 6, 0, 20); reasons.push(`Подходит по тегу «${tag}»`); }
    if (avoided.has(tag)) { raw -= validConfigNumber(config.avoidedTagPenalty, 12, 0, 30); reasons.push(`Не соответствует предпочтению «${tag}»`); }
    const learnedWeight = learned.tagWeights[tag] ?? 0;
    raw += Math.max(-tagCap, Math.min(tagCap, learnedWeight)) * learningScale;
    if (learnedWeight >= 2) reasons.push(`Нравится по вашим оценкам: «${tag}»`);
    else if (learnedWeight <= -2) reasons.push(`Снижен рейтинг из-за предпочтения «${tag}»`);
  }
  if (recipe.cuisine && cuisines.has(recipe.cuisine)) { raw += validConfigNumber(config.preferredCuisineBonus, 10, 0, 30); reasons.push(`Любимая кухня: ${recipe.cuisine}`); }
  if (recipe.cuisine) {
    const cuisineWeight = learned.cuisineWeights[recipe.cuisine] ?? 0;
    raw += Math.max(-cuisineCap, Math.min(cuisineCap, cuisineWeight)) * learningScale;
    if (cuisineWeight >= 2) reasons.push(`Вы часто выбираете ${recipe.cuisine}`);
    else if (cuisineWeight <= -2) reasons.push(`Меньше предложений кухни ${recipe.cuisine}`);
  }
  if (preferences.maxPrepMinutes !== undefined && recipe.prepMinutes !== undefined) {
    if (recipe.prepMinutes <= preferences.maxPrepMinutes) { raw += validConfigNumber(config.prepFitBonus, 5, 0, 20); reasons.push('Вписывается во время приготовления'); }
    else { raw -= Math.min(validConfigNumber(config.maxSlowRecipePenalty, 15, 0, 30), Math.ceil((recipe.prepMinutes - preferences.maxPrepMinutes) / 10) * validConfigNumber(config.slowRecipePenaltyPer10Minutes, 3, 0, 10)); reasons.push('Дольше выбранного времени приготовления'); }
  }
  return { recipeId: recipe.id, score: Math.max(0, Math.min(100, raw)), reasons: [...new Set(reasons)] };
}
/** Filter hard exclusions and sort deterministically: score descending, id ascending for ties. */
export function rankRecipes(recipes: readonly Recipe[], preferences: RecipePreferences = {}, learned?: LearnedPreferences, config: RecipeAlgorithmConfig = {}): RecipeScore[] {
  return recipes
    .map((recipe) => scoreRecipe(recipe, preferences, learned, config))
    .filter((result): result is RecipeScore => result !== null)
    .sort((a, b) => b.score - a.score || a.recipeId.localeCompare(b.recipeId));
}
export { normalizeRecipe, RECIPE_SCHEMA_VERSION, RecipeNormalizationError } from './normalize.js';
export type { RawRecipeRecord, NormalizedRecipe, NormalizedIngredientLine } from './normalize.js';

export { buildIngredientAliasIndex, resolveIngredientName, canonicalizeIngredientAlias, IngredientDictionaryError } from './ingredients.js';
export type { CanonicalIngredient, IngredientAliasIndex, IngredientLookup } from './ingredients.js';

export { applyReviewedIngredientMappings, IngredientMappingError } from './mapping.js';
export type { IngredientLineMapping, MappedIngredientLine, RecipeMappingResult, IngredientMappingStatus } from './mapping.js';

export { buildBasketDraft } from './basket.js';
export type { MealPlanDraft, PlannedRecipe, BasketDraft, BasketIngredientEntry, BasketUnresolvedEntry } from './basket.js';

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
