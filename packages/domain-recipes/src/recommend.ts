import {
  learnPreferences,
  rankRecipes,
  RecipeDomainError,
  type Recipe,
  type RecipeFeedback,
  type RecipeAlgorithmConfig,
  type RecipePreferences,
} from './index.js';

export interface RecipeRecommendation<T extends Recipe = Recipe> {
  recipe: T;
  score: number;
  reasons: readonly string[];
}

export interface RecommendRecipesOptions {
  preferences?: RecipePreferences;
  feedback?: readonly RecipeFeedback[];
  config?: RecipeAlgorithmConfig;
  limit?: number;
}

/**
 * Builds a deterministic, explainable recommendation list from a recipe snapshot.
 *
 * Feedback is a current per-recipe state (one record per recipe), not an event log.
 * Disliked recipes are excluded from the visible candidates; their negative tag and
 * cuisine signals still inform learning for other recipes. Hard ingredient exclusions
 * are enforced by rankRecipes and cannot be overridden by learned preferences.
 *
 * The function owns no persistence, network calls, AI provider, or mutable state.
 */
export function recommendRecipes<T extends Recipe>(
  recipes: readonly T[],
  options: RecommendRecipesOptions = {},
): RecipeRecommendation<T>[] {
  const limit = options.limit ?? recipes.length;
  if (!Number.isInteger(limit) || limit < 0) {
    throw new RecipeDomainError('limit must be a non-negative integer');
  }

  const recipeById = new Map<string, T>();
  for (const recipe of recipes) {
    if (!recipe.id.trim()) throw new RecipeDomainError('Recipe ID is required');
    if (recipeById.has(recipe.id)) {
      throw new RecipeDomainError(`Duplicate recipe ID: ${recipe.id}`);
    }
    recipeById.set(recipe.id, recipe);
  }

  // Stale feedback for removed recipes must not bias this catalog snapshot.
  const feedback = (options.feedback ?? []).filter((item) => recipeById.has(item.recipeId));
  const feedbackRecipeIds = new Set<string>();
  for (const item of feedback) {
    if (!recipeById.has(item.recipeId)) continue;
    if (feedbackRecipeIds.has(item.recipeId)) {
      throw new RecipeDomainError(`Duplicate current feedback for recipe: ${item.recipeId}`);
    }
    feedbackRecipeIds.add(item.recipeId);
  }

  const dislikedIds = new Set(
    feedback.filter((item) => (item.actions?.length ? item.actions : [item.action]).includes('dislike')).map((item) => item.recipeId),
  );
  const learned = learnPreferences(feedback, options.config);
  const candidates = recipes.filter((recipe) => !dislikedIds.has(recipe.id));
  const scores = rankRecipes(candidates, options.preferences, learned, options.config);

  return scores.slice(0, limit).flatMap((score) => {
    const recipe = recipeById.get(score.recipeId);
    return recipe ? [{ recipe, score: score.score, reasons: score.reasons }] : [];
  });
}
