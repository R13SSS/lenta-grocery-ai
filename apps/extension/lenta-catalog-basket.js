(() => {
  if (globalThis.LgaCatalogBasket) return;
  const UNIT_MAP={g:'g',гр:'g',г:'g',kg:'g',кг:'g',мл:'ml',ml:'ml',l:'ml',л:'ml',шт:'piece',штука:'piece',штук:'piece',pcs:'piece'};
  const parseAmount=(text)=>{
    if(typeof text!=='string')return null;
    const value=text.normalize('NFKC').trim().replace(/,/g,'.');
    const m=/^(\d+(?:\.\d+)?)\s*(кг|kg|г|гр|g|л|l|мл|ml|шт\.?|штук|штука|pcs)?(?:\s|$)/iu.exec(value);
    if(!m)return null;
    const n=Number(m[1]);if(!Number.isFinite(n)||n<=0)return null;
    const raw=(m[2]||'').toLocaleLowerCase('ru-RU').replace(/\.$/,'');
    if(!raw)return{amount:n,unit:'unknown'};
    const unit=UNIT_MAP[raw];if(!unit)return null;
    return unit==='g'&&(raw==='кг'||raw==='kg')?{amount:n*1000,unit:'g'}:unit==='ml'&&(raw==='л'||raw==='l')?{amount:n*1000,unit:'ml'}:{amount:n,unit};
  };
  const parsePackage=(text)=>{
    if(typeof text!=='string')return null;
    const value=text.normalize('NFKC').trim().replace(/,/g,'.');
    const multipack=/^(\d+)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(кг|kg|г|гр|g|л|l|мл|ml|шт\.?|pcs)\.?$/iu.exec(value);
    if(multipack){const count=Number(multipack[1]),single=parseAmount(multipack[2]+' '+multipack[3]);if(!single||single.unit==='unknown')return null;return{amount:single.amount*count,unit:single.unit,packCount:count,sourceText:text};}
    const parsed=parseAmount(value);if(!parsed||parsed.unit==='unknown')return null;
    return{amount:parsed.amount,unit:parsed.unit,packCount:1,sourceText:text};
  };
  const parseRecipeLine=(text)=>{
    if(typeof text!=='string')return null;
    const trimmed=text.trim().replace(/^(?:[-•]\s*)/,'');
    const suffix=/^(.+?)\s*[—–-]\s*(\d+(?:[.,]\d+)?)\s*(кг|kg|г|гр|g|л|l|мл|ml|шт\.?|штук|штука|pcs)\s*$/iu.exec(trimmed);
    if(suffix){const parsed=parseAmount(suffix[2]+' '+suffix[3]);const ingredientName=suffix[1].trim();if(!parsed||!ingredientName)return null;return{ingredientName,amount:parsed.amount,unit:parsed.unit,sourceText:text};}
    const parsed=parseAmount(trimmed);
    if(!parsed||parsed.unit==='unknown')return null;
    const ingredientName=trimmed.replace(/^\d+(?:[.,]\d+)?\s*(?:кг|kg|г|гр|g|л|l|мл|ml|шт\.?|штук|штука|pcs)\s*/iu,'').trim();
    if(!ingredientName)return null;
    return{ingredientName,amount:parsed.amount,unit:parsed.unit,sourceText:text};
  };
  const convert=(amount,from,to)=>{if(from===to)return amount;if(from==='g'&&to==='kg')return amount/1000;if(from==='kg'&&to==='g')return amount*1000;if(from==='ml'&&to==='l')return amount/1000;if(from==='l'&&to==='ml')return amount*1000;return null;};
  const planProduct=(product,requiredAmount,requiredUnit)=>{
    if(!product||!Number.isFinite(requiredAmount)||requiredAmount<=0||!requiredUnit)return{status:'invalid-input'};
    const pack=parsePackage(product.packageDescription);if(!pack)return{status:'package-unknown'};
    const packAmount=convert(pack.amount,pack.unit,requiredUnit);if(packAmount===null||packAmount<=0)return{status:'unit-incompatible'};
    const packs=Math.ceil(requiredAmount/packAmount),lineTotal=Number.isInteger(product.priceKopecks)&&product.priceKopecks>=0?product.priceKopecks*packs:undefined;
    return{status:lineTotal===undefined?'price-missing':'planned',packs,packAmount,requiredAmount,requiredUnit,purchasedAmount:packs*packAmount,excessAmount:packs*packAmount-requiredAmount,...(lineTotal!==undefined?{lineTotalKopecks:lineTotal}:{})};
  };
  const scaleRecipeAmount=(amount,sourceServings,targetServings)=>{if(!Number.isFinite(amount)||amount<=0||!Number.isFinite(sourceServings)||sourceServings<=0||!Number.isFinite(targetServings)||targetServings<=0)return null;return Math.floor(amount*targetServings/sourceServings*10+0.5)/10;};
  const formatPrice=kopecks=>Number.isInteger(kopecks)&&kopecks>=0?(Math.floor(kopecks/100)+'.'+String(kopecks%100).padStart(2,'0')+' ₽'):'Цена не указана';
  globalThis.LgaCatalogBasket=Object.freeze({parseAmount,parsePackage,parseRecipeLine,convert,scaleRecipeAmount,planProduct,formatPrice});
})();