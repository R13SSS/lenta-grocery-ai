import type { BasketSummary } from './basket-summary.js';
import type { PantryAdjustedSummary } from './pantry.js';
import type { ProductMatch } from './product-matching.js';
import { planPacks, type PackPlan } from './pack-planner.js';
export interface ShoppingListPlan { planId?: string; packs: readonly PackPlan[]; totalKopecks?: number; pricedIngredientCount: number; missingPriceCount: number; unresolved: BasketSummary['unresolved']; missingRecipeIds: BasketSummary['missingRecipeIds']; scalingWarnings: BasketSummary['scalingWarnings']; }
export function buildShoppingList(summary: BasketSummary, matches: readonly ProductMatch[], pantry?: PantryAdjustedSummary): ShoppingListPlan {
 const packs=matches.map(planPacks);
 const totals=packs.flatMap(p=>p.totalKopecks===undefined?[]:[p.totalKopecks]);
 const missingPriceCount=packs.filter(p=>p.status==='price-missing'||p.status==='no-candidate'||p.status==='quantity-unknown').length;
 return {packs,totalKopecks:missingPriceCount===0?totals.reduce((a,b)=>a+b,0):undefined,pricedIngredientCount:packs.filter(p=>p.totalKopecks!==undefined).length,missingPriceCount,unresolved:pantry?.unresolved??summary.unresolved,missingRecipeIds:pantry?.missingRecipeIds??summary.missingRecipeIds,scalingWarnings:pantry?.scalingWarnings??summary.scalingWarnings};
}
