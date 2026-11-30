import type { ProductMatch, ProductCandidate } from './product-matching.js';
import type { QuantityUnit } from './quantity.js';
export interface PlannedPackLine { productId: string; productName: string; packs: number; packAmount: number; packUnit: QuantityUnit; purchaseAmount: number; excessAmount: number; unitPriceKopecks?: number; lineTotalKopecks?: number; }
export interface PackPlan { ingredientId: string; canonicalName: string; requiredAmount: number; requiredUnit: QuantityUnit; status: 'planned'|'price-missing'|'no-candidate'|'quantity-unknown'; lines: readonly PlannedPackLine[]; totalKopecks?: number; warnings: readonly string[]; }
function convert(amount:number,from:QuantityUnit,to:QuantityUnit):number|undefined {
 if(from===to)return amount;
 if(from==='g'&&to==='kg')return amount/1000;if(from==='kg'&&to==='g')return amount*1000;
 if(from==='ml'&&to==='l')return amount/1000;if(from==='l'&&to==='ml')return amount*1000;
 return undefined;
}
/** Select cheapest eligible package combination. Ties resolve by fewer packs then product IDs. */
export function planPacks(match:ProductMatch, maxProductsPerIngredient=3):PackPlan {
 if(match.status==='quantity-unknown'||match.requiredAmount===undefined||!match.requiredUnit)return {ingredientId:match.ingredientId,canonicalName:match.canonicalName,requiredAmount:0,requiredUnit:'unknown',status:'quantity-unknown',lines:[],warnings:['Не удалось определить требуемое количество']};
 const candidates=match.candidates.slice(0,maxProductsPerIngredient);
 if(!candidates.length)return {ingredientId:match.ingredientId,canonicalName:match.canonicalName,requiredAmount:match.requiredAmount,requiredUnit:match.requiredUnit,status:'no-candidate',lines:[],warnings:['Нет подтверждённых подходящих товаров']};
 const options:PlannedPackLine[]=[];
 for(const c of candidates){const p=c.product;const pack=convert(p.packAmount,p.packUnit,match.requiredUnit);if(pack===undefined||pack<=0)continue;
 const packs=Math.ceil(match.requiredAmount/pack);const purchase=packs*pack;const line:PlannedPackLine={productId:p.id,productName:p.name,packs,packAmount:p.packAmount,packUnit:p.packUnit,purchaseAmount:purchase,excessAmount:Math.max(0,purchase-match.requiredAmount),...(p.priceKopecks!==undefined?{unitPriceKopecks:p.priceKopecks,lineTotalKopecks:p.priceKopecks*packs}:{})};options.push(line);}
 if(!options.length)return {ingredientId:match.ingredientId,canonicalName:match.canonicalName,requiredAmount:match.requiredAmount,requiredUnit:match.requiredUnit,status:'no-candidate',lines:[],warnings:['Нет совместимых единиц фасовки']};
 const priced=options.filter(o=>o.lineTotalKopecks!==undefined).sort((a,b)=>a.lineTotalKopecks!-b.lineTotalKopecks!||a.packs-b.packs||a.productId.localeCompare(b.productId));
 const unpriced=options.filter(o=>o.lineTotalKopecks===undefined).sort((a,b)=>a.packs-b.packs||a.productId.localeCompare(b.productId));
 const selected=priced[0]??unpriced[0]!;
 return {ingredientId:match.ingredientId,canonicalName:match.canonicalName,requiredAmount:match.requiredAmount,requiredUnit:match.requiredUnit,status:selected.lineTotalKopecks===undefined?'price-missing':'planned',lines:[selected],...(selected.lineTotalKopecks!==undefined?{totalKopecks:selected.lineTotalKopecks}:{}),warnings:selected.lineTotalKopecks===undefined?['У товара отсутствует подтверждённая цена']:[]};
}
