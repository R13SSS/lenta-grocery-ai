import type { ProductMatch, ProductCandidate } from './product-matching.js';
import type { QuantityUnit } from './quantity.js';
import type { PlannedPackLine, PackPlan } from './pack-planner.js';

function convert(amount:number,from:QuantityUnit,to:QuantityUnit):number|undefined {
 if(from===to)return amount;
 if(from==='g'&&to==='kg')return amount/1000;if(from==='kg'&&to==='g')return amount*1000;
 if(from==='ml'&&to==='l')return amount/1000;if(from==='l'&&to==='ml')return amount*1000;
 return undefined;
}
export interface MultiPackOptions {
 maxCandidates?: number;
 maxExtraPacks?: number;
 maxNodes?: number;
}
/**
 * Enumerates bounded multi-product combinations per ingredient. Uses verified prices if any;
 * never invents prices or package conversions. A combination must cover required quantity.
 */
export function planPackCombination(match:ProductMatch,options:MultiPackOptions={}):PackPlan {
 if(match.status==='quantity-unknown'||match.requiredAmount===undefined||!match.requiredUnit)
  return {ingredientId:match.ingredientId,canonicalName:match.canonicalName,requiredAmount:0,requiredUnit:'unknown',status:'quantity-unknown',lines:[],warnings:['Не удалось определить требуемое количество']};
 const candidateLimit=options.maxCandidates??5, extra=options.maxExtraPacks??1, maxNodes=options.maxNodes??12000;
 const selectedCandidates=match.candidates.slice(0,candidateLimit);
 if(!selectedCandidates.length)
  return {ingredientId:match.ingredientId,canonicalName:match.canonicalName,requiredAmount:match.requiredAmount,requiredUnit:match.requiredUnit,status:'no-candidate',lines:[],warnings:['Нет подходящих товаров']};
 // When any candidates have verified prices, optimize only those. Otherwise preserve a
 // quantity-covering unpriced option but do not claim a cost.
 const priced=selectedCandidates.filter(c=>c.product.priceKopecks!==undefined);
 const pool=priced.length?priced:selectedlectedCandidatesFallback(selectedCandidates);
 const optionsByCandidate=pool.map(c=>({candidate:c,packAmount:convert(c.product.packAmount,c.product.packUnit,match.requiredUnit)})).filter(x=>x.packAmount!==undefined&&x.packAmount>0);
 if(!optionsByCandidate.length)
  return {ingredientId:match.ingredientId,canonicalName:match.canonicalName,requiredAmount:match.requiredAmount,requiredUnit:match.requiredUnit,status:'no-candidate',lines:[],warnings:['Нет совместимых фасовок']};
 const upper=Math.max(1,Math.ceil(match.requiredAmount/Math.min(...optionsByCandidate.map(o=>o.packAmount!)))+extra);
 let nodes=0,best:{lines:PlannedPackLine[];cost:number;excess:number;packs:number;products:number}|undefined;
 const counts:number[]=[];
 function evaluate(){
  const lines:PlannedPackLine[]=[];let totalPurchase=0,cost=0,packCount=0,hasPrice=true;
  for(let i=0;i<counts.length;i++){const n=counts[i]!;if(!n)continue;const o=optionsByCandidate[i]!,p=o.candidate.product,amount=n*o.packAmount!;
   const line:PlannedPackLine={productId:p.id,productName:p.name,packs:n,packAmount:p.packAmount,packUnit:p.packUnit,purchaseAmount:amount,excessAmount:0,...(p.priceKopecks!==undefined?{unitPriceKopecks:p.priceKopecks,lineTotalKopecks:p.priceKopecks*n}:{})};
   lines.push(line);totalPurchase+=amount;packCount+=n;if(p.priceKopecks!==undefined)cost+=p.priceKopecks*n;else hasPrice=false;
  }
  if(totalPurchase<match.requiredAmount)return;
  const excess=totalPurchase-match.requiredAmount;
  if(!best|| (hasPrice&&cost<best.cost)|| (cost===best.cost&&excess<best.excess)||(cost===best.cost&&excess===best.excess&&packCount<best.packs)||(cost===best.cost&&excess===best.excess&&packCount===best.packs&&lines.length<best.products))
   best={lines,cost:hasPrice?cost:Infinity,excess,packs:packCount,products:lines.length};
 }
 function walk(i:number,remaining:number){
  if(++nodes>maxNodes)return;
  if(i===optionsByCandidate.length){if(remaining<=0)evaluate();return;}
  const packSize=optionsByCandidate[i]!.packAmount!;
  const max=Math.min(upper,Math.ceil(Math.max(0,remaining)/packSize)+extra);
  for(let n=0;n<=max;n++){counts[i]=n;walk(i+1,remaining-n*packSize);}
 }
 walk(0,match.requiredAmount);
 if(!best){
  const greedy=optionsByCandidate.slice().sort((a,b)=>a.packAmount!-b.packAmount!)[0]!;
  const p=greedy.candidate.product,packs=Math.ceil(match.requiredAmount/greedy.packAmount!);
  const amount=packs*greedy.packAmount!;
  const line:PlannedPackLine={productId:p.id,productName:p.name,packs,packAmount:p.packAmount,packUnit:p.packUnit,purchaseAmount:amount,excessAmount:amount-match.requiredAmount,...(p.priceKopecks!==undefined?{unitPriceKopecks:p.priceKopecks,lineTotalKopecks:p.priceKopecks*packs}:{})};
  best={lines:[line],cost:line.lineTotalKopecks??Infinity,excess:line.excessAmount,packs,products:1};
 }
 const lines=best.lines.map(l=>({...l,excessAmount:Math.max(0,best!.lines.reduce((s,x)=>s+x.purchaseAmount,0)-match.requiredAmount)}));
 const total=lines.every(l=>l.lineTotalKopecks!==undefined)?lines.reduce((s,l)=>s+l.lineTotalKopecks!,0):undefined;
 return {ingredientId:match.ingredientId,canonicalName:match.canonicalName,requiredAmount:match.requiredAmount,requiredUnit:match.requiredUnit,status:total!==undefined?'planned':'price-missing',lines,...(total!==undefined?{totalKopecks:total}:{}),warnings:[...(nodes>maxNodes?['Оптимизация ограничена лимитом перебора']:[]),...(total===undefined?['В выбранной комбинации нет полной проверенной стоимости']:[])]};
}
function selectedFallback(candidates:readonly ProductCandidate[]):ProductCandidate[] {return candidates.filter(c=>c.product.priceKopecks===undefined);}
