import type { Recipe, RecipeFeedback, RecipePreferences } from './index.js';

export interface OverlayRecipeRecord {
  id: string;
  tag?: string;
  ingredients: readonly string[];
}

export interface OverlayFeedbackRecord {
  action?: 'like' | 'dislike' | null;
  saved?: boolean;
  cooked?: boolean;
}

export interface OverlayRecommendationInput {
  recipes: Recipe[];
  feedback: RecipeFeedback[];
  preferences: RecipePreferences;
}

/**
 * Adapts the extension's existing local-storage shape to the domain contract.
 * Ingredient IDs are stable within a recipe snapshot and exclusions are matched
 * against the exact displayed ingredient line, preserving the existing UI semantics.
 * Missing prep-time/cuisine metadata stays missing; this adapter never fabricates it.
 */
export function buildOverlayRecommendationInput(
  sourceRecipes: readonly OverlayRecipeRecord[],
  sourceFeedback: Readonly<Record<string, OverlayFeedbackRecord>>,
  excludedIngredients: readonly string[],
  maxPrepMinutes?: number,
): OverlayRecommendationInput {
  const recipes: Recipe[] = sourceRecipes.map((source) => ({
    id: source.id,
    tags: source.tag ? [source.tag] : [],
    ingredientIds: source.ingredients.map((_, index) => `${source.id}:ingredient:${index}`),
  }));

  const excludedIngredientIds = sourceRecipes.flatMap((source) =>
    source.ingredients.flatMap((ingredient, index) =>
      excludedIngredients.some((excluded) =>
        ingredient.toLocaleLowerCase().includes(excluded.toLocaleLowerCase()),
      ) ? [`${source.id}:ingredient:${index}`] : [],
    ),
  );

  const feedback: RecipeFeedback[] = sourceRecipes.flatMap((recipe) => {
    const stored = sourceFeedback[recipe.id];
    if (!stored) return [];
    const actions = [
      ...(stored.action === 'like' || stored.action === 'dislike' ? [stored.action] : []),
      ...(stored.saved ? ['save' as const] : []),
      ...(stored.cooked ? ['cooked' as const] : []),
    ];
    if (!actions.length) return [];
    return [{
      recipeId: recipe.id,
      actions,
      tags: recipe.tag ? [recipe.tag] : [],
    }];
  });

  return {
    recipes,
    feedback,
    preferences: {
      excludedIngredientIds,
      ...(maxPrepMinutes === undefined ? {} : { maxPrepMinutes }),
    },
  };
}
