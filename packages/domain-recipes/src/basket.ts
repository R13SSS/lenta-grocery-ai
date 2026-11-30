import type { CanonicalIngredient } from './ingredients.js';
import type { RecipeMappingResult } from './mapping.js';

export interface PlannedRecipe { recipeId: string; servings?: number; }
export interface MealPlanDraft { id: string; recipes: readonly PlannedRecipe[]; }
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
  status: 'unresolved' | 'suggested' | 'ambiguous';
}
export interface BasketDraft {
  planId: string;
  ingredients: readonly BasketIngredientEntry[];
  unresolved: readonly BasketUnresolvedEntry[];
  missingRecipeIds: readonly string[];
}

/**
 * Groups only line-level approved mappings. Quantity text stays per source line;
 * this module does not sum quantities, convert units, guess package sizes or prices.
 */
export function buildBasketDraft(
  plan: MealPlanDraft,
  mappedRecipes: readonly RecipeMappingResult[],
  dictionary: readonly CanonicalIngredient[],
): BasketDraft {
  const recipeById = new Map(mappedRecipes.map((result) => [result.recipe.id, result]));
  const ingredientById = new Map(dictionary.map((ingredient) => [ingredient.id, ingredient]));
  const selected = new Map<string, PlannedRecipe>();
  for (const planned of plan.recipes) {
    if (!planned.recipeId.trim()) continue;
    if (planned.servings !== undefined && (!Number.isFinite(planned.servings) || planned.servings <= 0)) {
      throw new Error(`Invalid serving count for recipe ${planned.recipeId}`);
    }
    if (!selected.has(planned.recipeId)) selected.set(planned.recipeId, planned);
  }
  const groups = new Map<string, { recipeIds: Set<string>; sourceLines: BasketIngredientEntry['sourceLines'][number][] }>();
  const unresolved: BasketUnresolvedEntry[] = [];
  const missingRecipeIds: string[] = [];
  for (const planned of selected.values()) {
    const mapped = recipeById.get(planned.recipeId);
    if (!mapped) { missingRecipeIds.push(planned.recipeId); continue; }
    for (const line of mapped.lines) {
      if (line.status === 'mapped' && line.ingredientId) {
        const bucket = groups.get(line.ingredientId) ?? { recipeIds: new Set<string>(), sourceLines: [] };
        bucket.recipeIds.add(mapped.recipe.id);
        bucket.sourceLines.push({ recipeId: mapped.recipe.id, text: line.text, sourceLineKey: line.sourceLineKey });
        groups.set(line.ingredientId, bucket);
      } else {
        unresolved.push({ recipeId: mapped.recipe.id, text: line.text, sourceLineKey: line.sourceLineKey, status: line.status === 'mapped' ? 'unresolved' : line.status });
      }
    }
  }
  return {
    planId: plan.id,
    ingredients: [...groups].map(([ingredientId, group]) => ({
      ingredientId,
      canonicalName: ingredientById.get(ingredientId)?.displayName ?? ingredientId,
      recipeIds: [...group.recipeIds],
      sourceLines: group.sourceLines,
    })),
    unresolved,
    missingRecipeIds,
  };
}
