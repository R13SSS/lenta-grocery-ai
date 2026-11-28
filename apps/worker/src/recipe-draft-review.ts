import type { IngredientCandidate } from './recipe-ingredient-normalizer.js';

export interface RecipeDraftReviewCheck {
  state: 'missing_instructions' | 'needs_manual_review' | 'reviewable';
  ingredientCount: number;
  parsedCount: number;
  quantityUnknownCount: number;
  toTasteCount: number;
  ambiguousCount: number;
  instructionCount: number;
  calculationReady: false;
  blockingReasons: string[];
  warnings: string[];
}

/** A conservative, informational quality gate. It never approves or calculates a draft. */
export function assessRecipeDraft(
  ingredients: IngredientCandidate[],
  instructions: string[],
  title: string,
  servings: number | null,
  timeMinutes: number | null,
): RecipeDraftReviewCheck {
  const parsedCount = ingredients.filter((i) => i.status === 'parsed').length;
  const quantityUnknownCount = ingredients.filter((i) => i.status === 'quantity_unknown').length;
  const toTasteCount = ingredients.filter((i) => i.status === 'to_taste').length;
  const ambiguousCount = ingredients.filter((i) => i.status === 'ambiguous').length;
  const blockingReasons: string[] = [];
  const warnings: string[] = [];
  if (!title.trim()) blockingReasons.push('title_missing');
  if (ingredients.length === 0) blockingReasons.push('ingredients_missing');
  if (instructions.length === 0) blockingReasons.push('instructions_missing');
  if (ambiguousCount > 0) blockingReasons.push('ambiguous_ingredients');
  if (quantityUnknownCount > 0 || toTasteCount > 0) warnings.push('ingredient_quantities_incomplete');
  if (servings === null) warnings.push('servings_unknown');
  if (timeMinutes === null) warnings.push('time_unknown');
  const state = instructions.length === 0 ? 'missing_instructions'
    : blockingReasons.length > 0 ? 'needs_manual_review' : 'reviewable';
  return {
    state, ingredientCount: ingredients.length, parsedCount, quantityUnknownCount,
    toTasteCount, ambiguousCount, instructionCount: instructions.length,
    calculationReady: false, blockingReasons, warnings,
  };
}
