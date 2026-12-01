/** Lightweight, language-aware product variant detection. Brand/manufacturer tokens are intentionally ignored. */
export type ProductVariantKind = 'flavored' | 'sweetened' | 'smoked' | 'marinated' | 'spicy' | 'seasoned';
export interface ProductVariantSignal { kind: ProductVariantKind; token: string; }
const VARIANT_RULES: readonly {kind:ProductVariantKind;pattern:RegExp;token:string}[]=[
 {kind:'flavored',pattern:/\b(?:шоколадн\w*|chocolate)\b/iu,token:'chocolate'},
 {kind:'flavored',pattern:/\b(?:клубничн\w*|ягодн\w*|strawberry|berry)\b/iu,token:'berry'},
 {kind:'flavored',pattern:/\b(?:ванильн\w*|vanilla)\b/iu,token:'vanilla'},
 {kind:'flavored',pattern:/\b(?:бананов\w*|banana)\b/iu,token:'banana'},
 {kind:'flavored',pattern:/\b(?:карамельн\w*|карамел\w*|caramel)\b/iu,token:'caramel'},
 {kind:'flavored',pattern:/\b(?:кофейн\w*|кофейн\w*|coffee)\b/iu,token:'coffee'},
 {kind:'sweetened',pattern:/\b(?:сладк\w*|с сахар\w*|подслащ\w*|sweetened|sugar)\b/iu,token:'sweetened'},
 {kind:'smoked',pattern:/\b(?:копч[её]н\w*|smoked)\b/iu,token:'smoked'},
 {kind:'marinated',pattern:/\b(?:маринован\w*|marinated)\b/iu,token:'marinated'},
 {kind:'spicy',pattern:/\b(?:остр\w*|spicy|hot)\b/iu,token:'spicy'},
 {kind:'seasoned',pattern:/\b(?:приправ\w*|с пряност\w*|seasoned)\b/iu,token:'seasoned'},
];
export function detectProductVariants(name:string):ProductVariantSignal[]{
 const text=name.normalize('NFKC').toLocaleLowerCase('ru-RU');
 return VARIANT_RULES.filter(rule=>rule.pattern.test(text)).map(({kind,token})=>({kind,token}));
}
/** Reject meaningful variants absent from the recipe context, avoiding brand-specific rules. */
export function isProductVariantCompatible(productName:string,recipeContext:string):boolean {
 const detected=detectProductVariants(productName);
 if(!detected.length)return true;
 const context=recipeContext.normalize('NFKC').toLocaleLowerCase('ru-RU');
 return detected.every(signal=>{
  const rule=VARIANT_RULES.find(candidate=>candidate.token===signal.token);
  return !!rule&&rule.pattern.test(context);
 });
}
