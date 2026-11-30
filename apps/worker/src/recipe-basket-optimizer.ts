import type { CatalogProduct } from './lenta-catalog.js';

export type BasketUnit = 'g' | 'ml' | 'piece';
export interface BasketDemand { ingredientKey: string; ingredientName: string; requiredAmount: number; unit: BasketUnit; recipeIds?: string[] }
export interface BasketCandidate { product: CatalogProduct; observedAt: string | null; priceIsStale?: boolean; relevance?: number }
export interface BasketOptimizationInput {
  demands: BasketDemand[];
  candidatesByIngredient: Record<string, BasketCandidate[]>;
  now: string;
  maxPriceAgeHours?: number;
  maxCandidates?: number;
  maxExtraPacks?: number;
  maxNodes?: number;
}
export interface BasketPackLine {
  productId: string; productName: string; imageUrl: string | null; packs: number; packSize: number;
  unit: BasketUnit; boughtAmount: number; requiredAmount: number; excessAmount: number;
  unitPriceKop: number | null; totalKop: number | null; freshPrice: boolean; isWeight: boolean;
}
export interface BasketIngredientPlan {
  ingredientKey: string; ingredientName: string; unit: BasketUnit; requiredAmount: number; lines: BasketPackLine[];
  totalKop: number | null; status: 'optimized' | 'unpriced' | 'no-candidate' | 'unit-conflict';
  warnings: string[]; diagnostics: { candidates: number; nodesVisited: number; searchTruncated: boolean; priceMode: 'verified' | 'unverified' };
}
export interface BasketOptimizationResult { ingredients: BasketIngredientPlan[]; lines: BasketPackLine[]; totalKop: number | null; priceCoverage: 'complete' | 'partial' | 'none'; warnings: string[] }

function utc(value:string):number|undefined {
  const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/.exec(value);
  if(!m)return; const y=Number(m[1]),mo=Number(m[2]),d=Number(m[3]),h=Number(m[4]),mi=Number(m[5]),s=Number(m[6]),ms=Number((m[7]??'').padEnd(3,'0'));
  const n=Date.UTC(y,mo-1,d,h,mi,s,ms),dt=new Date(n);
  return dt.getUTCFullYear()===y&&dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d&&dt.getUTCHours()===h&&dt.getUTCMinutes()===mi&&dt.getUTCSeconds()===s?n:undefined;
}
function hasFresh(c:BasketCandidate,now:number,age:number):boolean {
  const observed=c.observedAt?utc(c.observedAt):undefined;
  return !c.priceIsStale&&Number.isSafeInteger(c.product.unitPriceKop)&&c.product.unitPriceKop>=0&&observed!==undefined&&observed<=now&&now-observed<=age;
}
function roundedQuantity(value:number):number { return Math.floor(value + 0.5); }
function sizeOf(p:CatalogProduct,u:BasketUnit):number|undefined {
  const label=p.packageLabel??'';
  if(u==='g'){
    const kg=/(\d+(?:[.,]\d+)?)\s*(?:кг|kg)/i.exec(label); if(kg)return roundedQuantity(+kg[1]!.replace(',','.')*1000);
    const g=/(\d+(?:[.,]\d+)?)\s*(?:г|гр|g)/i.exec(label);return g?roundedQuantity(+g[1]!.replace(',','.')):p.grossGrams??undefined;
  }
  if(u==='ml'){
    const l=/(\d+(?:[.,]\d+)?)\s*(?:л|l)/i.exec(label);if(l)return roundedQuantity(+l[1]!.replace(',','.')*1000);
    const ml=/(\d+(?:[.,]\d+)?)\s*(?:мл|ml)/i.exec(label);return ml?roundedQuantity(+ml[1]!.replace(',','.')):undefined;
  }
  const pcs=/(\d+(?:[.,]\d+)?)\s*(?:шт|штук|pcs)/i.exec(label);return pcs?roundedQuantity(+pcs[1]!.replace(',','.')):1;
}
interface Plan { lines:BasketPackLine[]; cost:number|null; packs:number; excess:number; relevance:number }
function compare(a:Plan,b:Plan,priced:boolean):number {
  if(priced&&a.cost!==null&&b.cost!==null&&a.cost!==b.cost)return a.cost-b.cost;
  return a.packs-b.packs||a.excess-b.excess||b.relevance-a.relevance||a.lines.map(x=>x.productId).join('|').localeCompare(b.lines.map(x=>x.productId).join('|'));
}
function optimizeDemand(key:string,d:BasketDemand,candidates:BasketCandidate[],now:number,age:number,cap:number,extra:number,nodeLimit:number):BasketIngredientPlan {
  const diagnostic:{candidates:number;nodesVisited:number;searchTruncated:boolean;priceMode:'verified'|'unverified'}={candidates:0,nodesVisited:0,searchTruncated:false,priceMode:'unverified'};
  const empty=(status:BasketIngredientPlan['status'],warning:string):BasketIngredientPlan=>({ingredientKey:key,ingredientName:d.ingredientName,unit:d.unit,requiredAmount:d.requiredAmount,lines:[],totalKop:null,status,warnings:[warning],diagnostics:diagnostic});
  if(!Number.isFinite(d.requiredAmount)||d.requiredAmount<=0)return empty('no-candidate','Неизвестное или некорректное количество ингредиента');
  const limited=candidates.slice(0,cap).filter(c=>c.product.inStock&&c.product.id);
  const fresh=limited.filter(c=>hasFresh(c,now,age));
  const priced=fresh.length>0, pool=priced?fresh:limited;
  diagnostic.candidates=pool.length;diagnostic.priceMode=priced?'verified':'unverified';
  let best:Plan|undefined,nodes=0,truncated=false;
  const consider=(plan:Plan)=>{if(!best||compare(plan,best,priced)<0)best=plan;};
  // Weighed products are priced per kilogram and are purchased by exact required grams, never as full packs.
  if(d.unit==='g')for(const c of pool.filter(x=>x.product.isWeight)){
    const total=priced?Math.floor((c.product.unitPriceKop*d.requiredAmount+500)/1000):null;
    consider({lines:[{productId:c.product.id,productName:c.product.name,imageUrl:c.product.imageUrl,packs:0,packSize:0,unit:d.unit,boughtAmount:d.requiredAmount,requiredAmount:d.requiredAmount,excessAmount:0,unitPriceKop:priced?c.product.unitPriceKop:null,totalKop:total,freshPrice:priced,isWeight:true}],cost:total,packs:0,excess:0,relevance:c.relevance??0});
  }
  const packCandidates=pool.filter(x=>!x.product.isWeight).map(c=>({c,size:sizeOf(c.product,d.unit)})).filter((x):x is {c:BasketCandidate;size:number}=>x.size!==undefined&&Number.isFinite(x.size)&&x.size>0);
  if(packCandidates.length){
    const min=Math.min(...packCandidates.map(x=>x.size)), maxPacks=Math.min(1000,Math.ceil(d.requiredAmount/min)+extra), counts=new Array(packCandidates.length).fill(0);
    const visit=(index:number,amount:number,packs:number)=>{
      if(nodes>=nodeLimit){truncated=true;return;}nodes++;
      if(amount>=d.requiredAmount){
        const lines=counts.map((n,i)=>n?{c:packCandidates[i]!.c,size:packCandidates[i]!.size,n}:null).filter((x):x is {c:BasketCandidate;size:number;n:number}=>x!==null).map(x=>{
          const p=x.c.product;return {productId:p.id,productName:p.name,imageUrl:p.imageUrl,packs:x.n,packSize:x.size,unit:d.unit,boughtAmount:x.n*x.size,requiredAmount:d.requiredAmount,excessAmount:amount-d.requiredAmount,unitPriceKop:priced?p.unitPriceKop:null,totalKop:priced?p.unitPriceKop*x.n:null,freshPrice:priced,isWeight:false};
        });
        const cost=priced?lines.reduce((s,l)=>s+(l.totalKop??0),0):null;
        consider({lines,cost,packs,excess:amount-d.requiredAmount,relevance:lines.reduce((s,l)=>s+(packCandidates.find(x=>x.c.product.id===l.productId)?.c.relevance??0),0)});return;
      }
      if(index>=packCandidates.length||packs>=maxPacks)return;
      const sz=packCandidates[index]!.size,limit=Math.min(maxPacks-packs,Math.ceil((d.requiredAmount-amount)/sz)+extra);
      for(let n=0;n<=limit;n++){if(nodes>=nodeLimit){truncated=true;break;}counts[index]=n;visit(index+1,amount+n*sz,packs+n);}counts[index]=0;
    };
    visit(0,0,0);
  }
  diagnostic.nodesVisited=nodes;diagnostic.searchTruncated=truncated;
  if(!best)return {...empty('no-candidate','Не найден подходящий товар или фасовка'),diagnostics:{...diagnostic}};
  const completeCost=priced&&best.lines.every(x=>x.totalKop!==null)?best.lines.reduce((s,x)=>s+(x.totalKop??0),0):null;
  const warnings=[...(truncated?['Лимит поиска достигнут; комбинация может быть не глобально оптимальной']:[]),...(priced?[]:['Свежих цен нет; сравнение стоимости отключено']),...(best.excess>0?['Покупка упаковками создаёт остаток — его полезно учесть в других блюдах']:[])];
  return {ingredientKey:key,ingredientName:d.ingredientName,unit:d.unit,requiredAmount:d.requiredAmount,lines:best.lines,totalKop:completeCost,status:best.lines.length?(completeCost!==null?'optimized':'unpriced'):'no-candidate',warnings,diagnostics:{...diagnostic}};
}
export function optimizeRecipeBasket(input:BasketOptimizationInput):BasketOptimizationResult {
  const now=utc(input.now);if(now===undefined)return {ingredients:[],lines:[],totalKop:null,priceCoverage:'none',warnings:['Некорректная UTC-дата']};
  const merged=new Map<string,BasketDemand>(),conflicts=new Set<string>(),warnings:string[]=[];
  for(const d of input.demands){const key=d.ingredientKey.trim().toLowerCase();if(!key)continue;const prev=merged.get(key);
    if(!prev){merged.set(key,{...d,ingredientKey:key,recipeIds:[...(d.recipeIds??[])]});continue;}
    if(prev.unit!==d.unit){conflicts.add(key);warnings.push('Конфликт единиц измерения: '+d.ingredientName);continue;}
    prev.requiredAmount+=d.requiredAmount;prev.recipeIds=[...new Set([...(prev.recipeIds??[]),...(d.recipeIds??[])])];
  }
  const age=Math.max(0,Math.min(72,input.maxPriceAgeHours??6))*3600000,cap=Math.max(1,Math.min(12,Math.floor(input.maxCandidates??12))),extra=Math.max(0,Math.min(20,Math.floor(input.maxExtraPacks??1))),limit=Math.max(1,Math.min(250000,Math.floor(input.maxNodes??12000)));
  const ingredients=[...merged.values()].map(d=>conflicts.has(d.ingredientKey)?{ingredientKey:d.ingredientKey,ingredientName:d.ingredientName,unit:d.unit,requiredAmount:d.requiredAmount,lines:[],totalKop:null,status:'unit-conflict' as const,warnings:['Единицы расходятся; объединение и расчёт остановлены'],diagnostics:{candidates:0,nodesVisited:0,searchTruncated:false,priceMode:'unverified' as const}}:optimizeDemand(d.ingredientKey,d,input.candidatesByIngredient[d.ingredientKey]??[],now,age,cap,extra,limit));
  const lines=ingredients.flatMap(x=>x.lines),costs=ingredients.map(x=>x.totalKop),totalKop=costs.every(x=>x!==null)?costs.reduce((s,x)=>s+(x??0),0):null;
  const coverage=costs.every(x=>x!==null)?'complete' as const:costs.some(x=>x!==null)?'partial' as const:'none' as const;
  ingredients.forEach(x=>warnings.push(...x.warnings));return {ingredients,lines,totalKop,priceCoverage:coverage,warnings:[...new Set(warnings)]};
}
