import type { BasketQuantityGroup } from './basket-summary.js';
import type { GroceryProduct } from './catalog.js';
import type { PantryAdjustment } from './pantry.js';
import type { QuantityUnit } from './quantity.js';
import { isProductVariantCompatible } from './product-variants.js';
export interface ProductCandidate { product: GroceryProduct; score: number; reasons: readonly string[]; }
export interface ProductMatch { ingredientId: string; canonicalName: string; requiredAmount?: number; requiredUnit?: QuantityUnit; candidates: readonly ProductCandidate[]; status: 'matched-candidates'|'no-products'|'quantity-unknown'|'unsupported-unit'; }
const UNITS = new Set<QuantityUnit>(['g','kg','ml','l','piece','tbsp','tsp','cup','unknown']);
function isQuantityUnit(value: string): value is QuantityUnit { return UNITS.has(value as QuantityUnit); }
const COMPATIBLE: Readonly<Record<QuantityUnit, readonly QuantityUnit[]>> = {
  g:['g','kg'], kg:['kg','g'], ml:['ml','l'], l:['l','ml'], piece:['piece'], tbsp:['tbsp'], tsp:['tsp'], cup:['cup'], unknown:[]
};
/** Deterministic, reviewable candidate generation. Products must already be mapped to a canonical ingredient. */
export function matchProductsToBasket(groups: readonly BasketQuantityGroup[], catalog: readonly GroceryProduct[]): ProductMatch[] {
  const out: ProductMatch[]=[];
  for(const g of groups){
    if(g.total===undefined || !g.unit){out.push({ingredientId:g.ingredientId,canonicalName:g.canonicalName,candidates:[],status:'quantity-unknown'});continue;}
    if (!isQuantityUnit(g.unit)) { out.push({ingredientId:g.ingredientId,canonicalName:g.canonicalName,requiredAmount:g.total,candidates:[],status:'unsupported-unit'}); continue; }
    const unit=g.unit;
    const compatible=COMPATIBLE[unit]??[];
    if(!compatible.length){out.push({ingredientId:g.ingredientId,canonicalName:g.canonicalName,requiredAmount:g.total,requiredUnit:g.unit,candidates:[],status:'unsupported-unit'});continue;}
    const recipeContext=[g.canonicalName,...g.lines.map(line=>line.text)].join(' ');
    const candidates=catalog.filter(p=>p.ingredientId===g.ingredientId&&p.availability!=='unavailable'&&compatible.includes(p.packUnit)&&isProductVariantCompatible(p.name,recipeContext))
      .map(p=>({product:p,score:(p.availability==='available'?10:0)+(p.priceKopecks!==undefined?2:0),reasons:[...(p.availability==='available'?['Отмечен как доступный']:['Наличие не подтверждено']),...(p.priceKopecks!==undefined?['Цена указана']:['Цена отсутствует'])]}))
      .sort((a,b)=>b.score-a.score||(a.product.priceKopecks??Infinity)-(b.product.priceKopecks??Infinity)||a.product.id.localeCompare(b.product.id));
    out.push({ingredientId:g.ingredientId,canonicalName:g.canonicalName,requiredAmount:g.total,requiredUnit:unit,candidates,status:candidates.length?'matched-candidates':'no-products'});
  }
  return out;
}
/** Pantry-aware view without mutating the source basket. */
export function matchesAfterPantry(groups: readonly BasketQuantityGroup[], pantry: readonly PantryAdjustment[], catalog: readonly GroceryProduct[]): ProductMatch[] {
  const adjusted=groups.map(g=>{const a=pantry.find(x=>x.ingredientId===g.ingredientId);if(a?.status==='covered')return {...g,total:0};if(a?.status==='reduced'&&a.remaining!==undefined)return {...g,total:a.remaining};return g;});
  return matchProductsToBasket(adjusted,catalog).filter(m=>m.requiredAmount!==0);
}
