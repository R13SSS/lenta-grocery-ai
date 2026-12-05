import type { NutrientCode } from './nutritional-suggestions.js';
export type NutrientUnit='g'|'mg'|'mcg'|'kcal';
export type FoodState='raw'|'cooked'|'dry'|'prepared'|'unknown';
export interface NutrientAmount { nutrient:NutrientCode; amount:number; unit:NutrientUnit }
export interface NutrientFoodRecord { foodId:string; displayName:string; sourceFoodId:string; sourceDataset:'USDA Foundation Foods'|'USDA SR Legacy'|'USDA FNDDS'|'other'; sourceUrl:string; sourceRetrievedAt:string; state:FoodState; nutrientsPer100g:readonly NutrientAmount[] }
export interface FdcNutrientRow { nutrientId:number; amount?:number; unitName?:string }
export interface FdcFoodImport { foodId:string; displayName:string; fdcId:string|number; dataset:'USDA Foundation Foods'|'USDA SR Legacy'|'USDA FNDDS'; sourceRetrievedAt:string; state:FoodState; nutrients:readonly FdcNutrientRow[]; nutrientMap:Readonly<Record<number,{nutrient:NutrientCode;unit:NutrientUnit}>> }
export interface RecipeIngredientWeight { ingredientId:string; grams:number }
export interface NutrientRecipeCalculation { total:Partial<Record<NutrientCode,number>>; perServing:Partial<Record<NutrientCode,number>>; unitByNutrient:Partial<Record<NutrientCode,NutrientUnit>>; missingIngredientIds:string[]; missingNutrients:NutrientCode[]; coverage:number; servings:number }
export class NutrientCompositionError extends Error { override readonly name='NutrientCompositionError' }
export function importFdcFood(record:FdcFoodImport):NutrientFoodRecord {
 if(!record.foodId.trim()||!record.displayName.trim()||!String(record.fdcId).trim()) throw new NutrientCompositionError('Food identifiers and display name are required');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(record.sourceRetrievedAt)) throw new NutrientCompositionError('sourceRetrievedAt must be YYYY-MM-DD');
 const result:NutrientAmount[]=[];
 for(const row of record.nutrients) {
  const mapped=record.nutrientMap[row.nutrientId]; if(!mapped||row.amount===undefined)continue;
  if(!Number.isFinite(row.amount)||row.amount<0)throw new NutrientCompositionError('Invalid nutrient amount');
  result.push({nutrient:mapped.nutrient,amount:convertUnit(row.amount,row.unitName??'',mapped.unit),unit:mapped.unit});
 }
 const unique=new Map<NutrientCode,NutrientAmount>(); for(const n of result)unique.set(n.nutrient,n);
 return {foodId:record.foodId,displayName:record.displayName,sourceFoodId:String(record.fdcId),sourceDataset:record.dataset,sourceUrl:  `https://fdc.nal.usda.gov/food/${record.fdcId}`,sourceRetrievedAt:record.sourceRetrievedAt,state:record.state,nutrientsPer100g:[...unique.values()]};
}
function convertUnit(v:number,raw:string,target:NutrientUnit):number {
 const unit=raw.toLowerCase().replace(/[µμ]/g,'u').trim();
 if(target==='g'){if(unit==='g'||unit==='gram')return v;if(unit==='mg')return v/1000}
 if(target==='mg'){if(unit==='mg')return v;if(unit==='g'||unit==='gram')return v*1000;if(unit==='ug'||unit==='mcg')return v/1000}
 if(target==='mcg'){if(unit==='ug'||unit==='mcg')return v;if(unit==='mg')return v*1000;if(unit==='g'||unit==='gram')return v*1e6}
 if(target==='kcal'&&(unit==='kcal'||unit==='kilocalorie'))return v;
 throw new NutrientCompositionError(`Unsupported conversion: ${raw} → ${target}`);
}
export function validateNutrientFoodRecords(records:readonly NutrientFoodRecord[]):void {
 const ids=new Set<string>();
 for(const food of records){
  if(!food.foodId.trim()||!food.displayName.trim()||!/^https?:\/\//i.test(food.sourceUrl)||!/^\d{4}-\d{2}-\d{2}$/.test(food.sourceRetrievedAt))throw new NutrientCompositionError('Invalid food metadata');
  if(ids.has(food.foodId))throw new NutrientCompositionError(`Duplicate foodId ${food.foodId}`);ids.add(food.foodId);
  const seen=new Set<NutrientCode>(); for(const n of food.nutrientsPer100g){if(!Number.isFinite(n.amount)||n.amount<0)throw new NutrientCompositionError('Invalid nutrient value');if(seen.has(n.nutrient))throw new NutrientCompositionError('Duplicate nutrient code');seen.add(n.nutrient)}
 }
}
export function calculateRecipeNutrients(ingredients:readonly RecipeIngredientWeight[],records:readonly NutrientFoodRecord[],servings=1):NutrientRecipeCalculation {
 if(!Number.isFinite(servings)||servings<=0)throw new NutrientCompositionError('servings must be positive');
 for(const i of ingredients)if(!i.ingredientId.trim()||!Number.isFinite(i.grams)||i.grams<0)throw new NutrientCompositionError('Ingredient IDs and non-negative weights required');
 validateNutrientFoodRecords(records);
 const byId=new Map(records.map(r=>[r.foodId,r])); const total:Partial<Record<NutrientCode,number>>={},units:Partial<Record<NutrientCode,NutrientUnit>>={};
 const missingIngredientIds:string[]=[], allNutrients=new Set<NutrientCode>();
 for(const food of records)for(const n of food.nutrientsPer100g)allNutrients.add(n.nutrient);
 for(const i of ingredients){const record=byId.get(i.ingredientId);if(!record){missingIngredientIds.push(i.ingredientId);continue}
  for(const n of record.nutrientsPer100g){total[n.nutrient]=(total[n.nutrient]??0)+n.amount*i.grams/100;units[n.nutrient]=n.unit}
 }
 const missingNutrients=[...allNutrients].filter(n=>ingredients.some(i=>byId.get(i.ingredientId)&&!byId.get(i.ingredientId)!.nutrientsPer100g.some(item=>item.nutrient===n)));
 const perServing=Object.fromEntries(Object.entries(total).map(([k,v])=>[k,v/servings])) as Partial<Record<NutrientCode,number>>;
 const coverage=allNutrients.size===0||ingredients.length===0?0:ingredients.reduce((s,i)=>s+(byId.get(i.ingredientId)?.nutrientsPer100g.length??0)/allNutrients.size,0)/ingredients.length;
 return {total,perServing,unitByNutrient:units,missingIngredientIds:[...new Set(missingIngredientIds)],missingNutrients,coverage,servings};
}
