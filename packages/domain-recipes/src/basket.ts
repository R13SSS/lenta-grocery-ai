import type { CanonicalIngredient } from './ingredients.js';
import type { RecipeMappingResult } from './mapping.js';
import { scaleIngredientLine, type ScaledIngredientLine } from './scaling.js';

export interface PlannedRecipe { recipeId: string; servings?: number; }
export interface MealPlanDraft { id: string; recipes: readonly PlannedRecipe[]; }
export interface BasketSourceLine {
  recipeId: string;
  /** Original source text is retained for audit and display. */
  text: string;
  sourceLineKey: string;
  /** Desired quantity after portion scaling, present only when scaling succeeded. */
  requiredText?: string;
}
export interface BasketIngredientEntry {
  ingredientId: string;
  canonicalName: string;
  recipeIds: readonly string[];
  sourceLines: readonly BasketSourceLine[];
}
export interface BasketUnresolvedEntry {
  recipeId: string;
  text: string;
  sourceLineKey: string;
  status: 'unresolved' | 'suggested' | 'ambiguous';
  requiredText?: string;
}
export interface BasketScalingWarning {
  recipeId: string;
  sourceLineKey: string;
  reason: 'missing-base-servings' | NonNullable<ScaledIngredientLine['reason']>;
}
export interface BasketDraft {
  planId: string;
  ingredients: readonly BasketIngredientEntry[];
  unresolved: readonly BasketUnresolvedEntry[];
  missingRecipeIds: readonly string[];
  scalingWarnings: readonly BasketScalingWarning[];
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
  const scalingWarnings: BasketScalingWarning[] = [];
  for (const planned of selected.values()) {
    const mapped = recipeById.get(planned.recipeId);
    if (!mapped) { missingRecipeIds.push(planned.recipeId); continue; }
    for (const line of mapped.lines) {
      let requiredText: string | undefined;
      if (planned.servings !== undefined) {
        if (mapped.recipe.servings === undefined) {
          scalingWarnings.push({ recipeId: mapped.recipe.id, sourceLineKey: line.sourceLineKey, reason: 'missing-base-servings' });
        } else {
          const scaled = scaleIngredientLine(line.text, mapped.recipe.servings, planned.servings);
          if (scaled.status === 'scaled') requiredText = scaled.scaledText;
          else if (scaled.reason) scalingWarnings.push({ recipeId: mapped.recipe.id, sourceLineKey: line.sourceLineKey, reason: scaled.reason });
        }
      }
      if (line.status === 'mapped' && line.ingredientId) {
        const bucket = groups.get(line.ingredientId) ?? { recipeIds: new Set<string>(), sourceLines: [] };
        bucket.recipeIds.add(mapped.recipe.id);
        bucket.sourceLines.push({ recipeId: mapped.recipe.id, text: line.text, sourceLineKey: line.sourceLineKey, ...(requiredText ? { requiredText } : {}) });
        groups.set(line.ingredientId, bucket);
      } else {
        unresolved.push({ recipeId: mapped.recipe.id, text: line.text, sourceLineKey: line.sourceLineKey, status: line.status === 'mapped' ? 'unresolved' : line.status, ...(requiredText ? { requiredText } : {}) });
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
    scalingWarnings,
  };
}
