import type { BasketDraft, BasketIngredientEntry } from './basket.js';
import { parseLeadingQuantity } from './quantity.js';

export interface BasketQuantityGroup {
  ingredientId: string;
  canonicalName: string;
  unit?: string;
  total?: number;
  status: 'summed' | 'separate' | 'unquantified';
  lines: BasketIngredientEntry['sourceLines'];
  reason?: 'mixed-units' | 'unparsed-lines' | 'no-quantity';
}
export interface BasketSummary {
  groups: readonly BasketQuantityGroup[];
  unresolved: BasketDraft['unresolved'];
  missingRecipeIds: BasketDraft['missingRecipeIds'];
  scalingWarnings?: BasketDraft['scalingWarnings'];
}

/**
 * Summarizes basket quantities only when every line for an ingredient parses to
 * a simple scalar and uses the exact same unit token. It never converts units.
 */
export function summarizeBasketQuantities(draft: BasketDraft): BasketSummary {
  const groups: BasketQuantityGroup[] = [];
  for (const ingredient of draft.ingredients) {
    const parsed = ingredient.sourceLines.map(line => ({ line, parsed: parseLeadingQuantity(line.requiredText ?? line.text) }));
    const allSimple = parsed.every(item => item.parsed.status === 'parsed' && item.parsed.amount !== undefined);
    const unitTokens = parsed.map(item => item.parsed.unit ?? '');
    const sameUnit = unitTokens.every(unit => unit === unitTokens[0]);
    if (allSimple && sameUnit) {
      groups.push({
        ingredientId: ingredient.ingredientId,
        canonicalName: ingredient.canonicalName,
        ...(unitTokens[0] ? { unit: unitTokens[0] } : {}),
        total: parsed.reduce((sum, item) => sum + (item.parsed.amount ?? 0), 0),
        status: 'summed',
        lines: ingredient.sourceLines,
      });
    } else {
      groups.push({
        ingredientId: ingredient.ingredientId,
        canonicalName: ingredient.canonicalName,
        status: 'separate',
        lines: ingredient.sourceLines,
        reason: parsed.some(item => item.parsed.status !== 'parsed') ? 'unparsed-lines' : 'mixed-units',
      });
    }
  }
  return {
    groups,
    unresolved: draft.unresolved,
    missingRecipeIds: draft.missingRecipeIds,
    scalingWarnings: draft.scalingWarnings,
  };
}
