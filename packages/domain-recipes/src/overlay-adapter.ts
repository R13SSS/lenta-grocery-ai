import type { Recipe, RecipeFeedback, RecipePreferences } from './index.js';

export interface OverlayRecipeRecord {
  id: string;
  tag?: string;
  ingredients: readonly string[];
  /** Optional approximate duration supplied by recipe data, in minutes. */
  prepMinutes?: number;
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
/** Adapts the extension's local-storage shape to the domain contract. Missing metadata stays missing. */
export function buildOverlayRecommendationInput(
  sourceRecipes: readonly OverlayRecipeRecord[],
  sourceFeedback: Readonly<Record<string, OverlayFeedbackRecord>>,
  excludedIngredients: readonly string[],
  maxPrepMinutes?: number,
): OverlayRecommendationInput {
  const recipes: Recipe[] = sourceRecipes.map((source) => {
    if (source.prepMinutes !== undefined &&
        (!Number.isFinite(source.prepMinutes) || source.prepMinutes < 0)) {
      throw new Error(`Invalid prepMinutes for recipe ${source.id}`);
    }
    return {
      id: source.id,
      tags: source.tag ? [source.tag] : [],
      ingredientIds: source.ingredients.map((_, index) => `${source.id}:ingredient:${index}`),
      ...(source.prepMinutes === undefined ? {} : { prepMinutes: source.prepMinutes }),
    };
  });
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
    return [{ recipeId: recipe.id, actions, tags: recipe.tag ? [recipe.tag] : [] }];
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
