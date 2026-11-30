import type { BasketSummary, BasketQuantityGroup } from './basket-summary.js';
export interface PantryStock { ingredientId: string; amount?: number; unit?: string; }
export interface PantryAdjustment {
  ingredientId: string; canonicalName: string;
  status: 'covered' | 'reduced' | 'unchanged' | 'quantity-unknown';
  required?: number; remaining?: number; unit?: string;
  reason?: 'no-quantity' | 'unit-mismatch' | 'invalid-stock';
  lines: BasketQuantityGroup['lines'];
}
export interface PantryAdjustedSummary {
  adjustments: readonly PantryAdjustment[];
  unresolved: BasketSummary['unresolved'];
  missingRecipeIds: BasketSummary['missingRecipeIds'];
  scalingWarnings?: BasketSummary['scalingWarnings'];
}
/** Only subtracts stock for matching canonical ingredient IDs and exact units. */
export function subtractPantryStock(summary: BasketSummary, stock: readonly PantryStock[]): PantryAdjustedSummary {
  const stockById = new Map<string, PantryStock>();
  for (const item of stock) if (item.ingredientId.trim()) stockById.set(item.ingredientId, item);
  const adjustments = summary.groups.map((group): PantryAdjustment => {
    const item = stockById.get(group.ingredientId);
    if (!item) return { ingredientId: group.ingredientId, canonicalName: group.canonicalName, status: 'unchanged', lines: group.lines };
    if (item.amount !== undefined && (!Number.isFinite(item.amount) || item.amount < 0))
      return { ingredientId: group.ingredientId, canonicalName: group.canonicalName, status: 'unchanged', lines: group.lines, reason: 'invalid-stock' };
    if (group.total === undefined || !group.unit)
      return { ingredientId: group.ingredientId, canonicalName: group.canonicalName, status: 'quantity-unknown', lines: group.lines, reason: 'no-quantity' };
    if (item.amount === undefined || !item.unit || item.unit !== group.unit)
      return { ingredientId: group.ingredientId, canonicalName: group.canonicalName, status: 'quantity-unknown', required: group.total, unit: group.unit, lines: group.lines, reason: 'unit-mismatch' };
    const remaining = Math.max(0, group.total - item.amount);
    return { ingredientId: group.ingredientId, canonicalName: group.canonicalName, status: remaining === 0 ? 'covered' : 'reduced', required: group.total, remaining, unit: group.unit, lines: group.lines };
  });
  return { adjustments, unresolved: summary.unresolved, missingRecipeIds: summary.missingRecipeIds, ...(summary.scalingWarnings ? { scalingWarnings: summary.scalingWarnings } : {}) };
}
