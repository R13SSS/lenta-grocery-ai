/**
 * Conservative, model-free ingredient parsing. Explicit metric and count units only.
 * Kitchen measures, ranges and missing quantities remain unresolved.
 */
import { canonicalizeIngredientName } from './ingredient-canonicalizer.js';

export type NormalizedIngredientUnit = 'g' | 'ml' | 'piece' | 'to_taste';
export interface IngredientCandidate {
  raw: string; name: string; canonicalName: string; quantity: number | null; unit: NormalizedIngredientUnit | null;
  status: 'parsed' | 'quantity_unknown' | 'to_taste' | 'ambiguous';
}
const UNIT_MAP: Record<string, NormalizedIngredientUnit> = {
  г:'g', грамм:'g', грамма:'g', граммов:'g', кг:'g', килограмм:'g', килограмма:'g', килограммов:'g',
  мл:'ml', миллилитр:'ml', миллилитра:'ml', миллилитров:'ml', л:'ml', литр:'ml', литра:'ml', литров:'ml',
  шт:'piece', штука:'piece', штуки:'piece', штук:'piece', pcs:'piece',
  зубчик:'piece', зубчика:'piece', зубчиков:'piece', яйцо:'piece', яйца:'piece', яиц:'piece',
  головка:'piece', головки:'piece', головок:'piece', лист:'piece', листа:'piece', листьев:'piece',
};
const clean = (s:string) => s.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const TASTE_SUFFIX = /\s*(?:по вкусу|на вкус|сколько нужно|по необходимости)$/i;
function parseNumber(raw:string):number|null {
  const v=raw.replace(',','.').replace(/\s+/g,'');
  if(v.includes('/')) { const [a,b]=v.split('/').map(Number); return b && a && Number.isFinite(a/b) ? a/b : null; }
  const n=Number(v); return Number.isFinite(n) ? n : null;
}
function make(raw:string,name:string,status:IngredientCandidate['status'],quantity:number|null=null,unit:IngredientCandidate['unit']=null):IngredientCandidate {
  const normalizedName=name.trim(); return {raw,name:normalizedName,canonicalName:canonicalizeIngredientName(normalizedName),quantity,unit,status};
}
export function normalizeRecipeIngredient(raw:string):IngredientCandidate {
  const text=clean(raw);
  if(!text||text.length>500) return make(raw,text.slice(0,500),'ambiguous');
  const taste=TASTE_SUFFIX.exec(text);
  if(taste) return make(raw,text.slice(0,taste.index)||text,'to_taste',null,'to_taste');
  if(/\d\s*[-–]\s*\d/.test(text)) return make(raw,text,'ambiguous');
  // A standalone egg is an explicit count, not a bare ingredient with an unknown unit.
  const standaloneEgg=/^(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+)\s*(яйцо|яйца|яиц)$/i.exec(text);
  if(standaloneEgg) {
    const amount=parseNumber(standaloneEgg[1]!);
    if(!amount||amount<=0||amount>100_000) return make(raw,'яйцо','ambiguous');
    return make(raw,'яйцо','parsed',amount,'piece');
  }
  const metric=/^(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+)\s*(кг|килограмм(?:а|ов)?|г|грамм(?:а|ов)?|л|литр(?:а|ов)?|мл|миллилитр(?:а|ов)?)\s+(.+)$/i.exec(text);
  if(metric) {
    const amount=parseNumber(metric[1]!); const unitText=metric[2]!; const name=metric[3]!.trim();
    const unit=UNIT_MAP[unitText]??UNIT_MAP[unitText.replace(/а$/,'')];
    if(!amount||amount<=0||!unit||!name||amount>100_000) return make(raw,name||text,'ambiguous');
    const scaled=unit==='g'&&/^(?:кг|килограмм)/.test(unitText)?amount*1000:unit==='ml'&&/^(?:л|литр)/.test(unitText)?amount*1000:amount;
    if(!Number.isFinite(scaled)||scaled>100_000) return make(raw,name,'ambiguous');
    return make(raw,name,'parsed',scaled,unit);
  }
  const count=/^(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+)\s*(шт\.?|штук(?:а|и)?|pcs|зубчик(?:а|ов)?|яйц(?:о|а)?|яиц|головк(?:а|и)?|лист(?:а|ьев)?)\s+(.+)$/i.exec(text);
  if(count) {
    const amount=parseNumber(count[1]!); const unitText=count[2]!.replace(/\.$/,''); const rawName=count[3]!.trim();
    const unit=UNIT_MAP[unitText]??UNIT_MAP[unitText.replace(/а$/,'')];
    const name=/^(?:яйцо|яйца|яиц)$/i.test(unitText) ? 'яйцо' : rawName;
    if(!amount||amount<=0||amount>100_000||!unit) return make(raw,name,'ambiguous');
    return make(raw,name,'parsed',amount,unit);
  }
  const kitchen=/^(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+)\s*(стол(?:овая|овой|овые|овых) ложк(?:а|и)|чай(?:ная|ной|ные|ных) ложк(?:а|и)|стакан(?:а|ов)?|щепотк(?:а|и)|горсть|пакет(?:а|ов)?|банка|пачк(?:а|и))\s+(.+)$/i.exec(text);
  if(kitchen) return make(raw,kitchen[3]!.trim(),'ambiguous');
  const bare=/^(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+)\s+(.+)$/i.exec(text);
  if(bare) return make(raw,bare[2]!.trim(),'quantity_unknown');
  return make(raw,text,'quantity_unknown');
}
export function normalizeRecipeIngredients(rawIngredients:string[]):IngredientCandidate[] {
  return rawIngredients.map(normalizeRecipeIngredient);
}
