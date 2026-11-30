import type { NormalizedRecipe } from './normalize.js';
import type { CanonicalIngredient } from './ingredients.js';

export interface PlannedRecipe {
  recipeId: string;
  servings?: number;
}
export interface MealPlanDraft {
  id: string;
  recipes: readonly PlannedRecipe[];
}
export interface BasketIngredientEntry {
  ingredientId: string;
  canonicalName: string;
  recipeIds: readonly string[];
  sourceLines: readonly { recipeId: string; text: string; sourceLineKey: string }[];
}
export interface BasketUnresolvedEntry {
  recipeId: string;
  text: string;
  sourceLineKey: string;
}
export interface BasketDraft {
  planId: string;
  ingredients: readonly BasketIngredientEntry[];
  unresolved: readonly BasketUnresolvedEntry[];
  missingRecipeIds: readonly string[];
}

/**
 * Builds a basket preview from canonical mappings only. It never merges quantities,
 * converts units, guesses package sizes, or invents costs; raw lines remain visible.
 */
export function buildBasketDraft(
  plan: MealPlanDraft,
  recipes: readonly NormalizedRecipe[],
  dictionary: readonly CanonicalIngredient[],
): BasketDraft {
  const recipeById = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const ingredientById = new Map(dictionary.map((ingredient) => [ingredient.id, ingredient]));
  const uniquePlans = new Map<string, PlannedRecipe>();
  for (const planned of plan.recipes) {
    if (!planned.recipeId.trim()) continue;
    if (planned.servings !== undefined && (!Number.isFinite(planned.servings) || planned.servings <= 0)) {
      throw new Error(`Invalid serving count for recipe ${planned.recipeId}`);
    }
    if (!uniquePlans.has(planned.recipeId)) uniquePlans.set(planned.recipeId, planned);
  }
  const grouped = new Map<string, { recipeIds: Set<string>; sourceLines: BasketIngredientEntry['sourceLines'][number][] }>();
  const unresolved: BasketUnresolvedEntry[] = [];
  const missingRecipeIds: string[] = [];
  for (const planned of uniquePlans.values()) {
    const recipe = recipeById.get(planned.recipeId);
    if (!recipe) { missingRecipeIds.push(planned.recipeId); continue; }
    for (const line of recipe.ingredients) {
      const match = recipe.ingredientIds.find((id) => {
        const ingredient = ingredientById.get(id);
        return ingredient && line.sourceLineKey && recipe.ingredients.length > 0;
      });
      // Ingredient identity on the recipe is not enough to map each individual source line.
      // Until line-level reviewed mapping is retained in the recipe, leave every line unresolved.
      void match;
      unresolved.push({ recipeId: recipe.id, text: line.text, sourceLineKey: line.sourceLineKey });
    }
  }
  return { planId: plan.id, ingredients: [...grouped].map(([ingredientId, group]) => ({
    ingredientId, canonicalName: ingredientById.get(ingredientId)?.displayName ?? ingredientId,
    recipeIds: [...group.recipeIds], sourceLines: group.sourceLines,
  })), unresolved, missingRecipeIds };
}
