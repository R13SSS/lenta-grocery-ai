/** Brand-independent, conservative detection of meaningful food-product modifiers. */
export type ProductVariantKind =
  | 'flavored' | 'sweetened' | 'smoked' | 'marinated' | 'spicy' | 'seasoned'
  | 'frozen' | 'dried' | 'canned' | 'instant' | 'ready-to-eat' | 'concentrated' | 'plant-milk-alternative';
export interface ProductVariantSignal { kind: ProductVariantKind; token: string; }
type VariantRule = { kind: ProductVariantKind; pattern: RegExp; token: string };
/** Unicode letter/number boundaries work for Russian names (unlike JS \b). */
const VARIANT_RULES: readonly VariantRule[] = [
  {kind:'flavored',pattern:/(?<![\p{L}\p{N}])(?:шоколад\p{L}*|chocolate)(?![\p{L}\p{N}])/iu,token:'chocolate'},
  {kind:'flavored',pattern:/(?<![\p{L}\p{N}])(?:клубнич\p{L}*|ягод\p{L}*|землянич\p{L}*|strawberry|berry)(?![\p{L}\p{N}])/iu,token:'berry'},
  {kind:'flavored',pattern:/(?<![\p{L}\p{N}])(?:ваниль\p{L}*|vanilla)(?![\p{L}\p{N}])/iu,token:'vanilla'},
  {kind:'flavored',pattern:/(?<![\p{L}\p{N}])(?:банан\p{L}*|banana)(?![\p{L}\p{N}])/iu,token:'banana'},
  {kind:'flavored',pattern:/(?<![\p{L}\p{N}])(?:карамел\p{L}*|caramel)(?![\p{L}\p{N}])/iu,token:'caramel'},
  {kind:'flavored',pattern:/(?<![\p{L}\p{N}])(?:кофейн\p{L}*|кофе\p{L}*|coffee)(?![\p{L}\p{N}])/iu,token:'coffee'},
  {kind:'sweetened',pattern:/(?<![\p{L}\p{N}])(?:с\s+сахар\p{L}*|подслащ\p{L}*|sweetened|sugar\s+added|сладк\p{L}*\s+(?:йогурт|творог|напит\p{L}*|молок\p{L}*|соус)|(?:йогурт|творог|напит\p{L}*|молок\p{L}*|соус)\s+сладк\p{L}*)(?![\p{L}\p{N}])/iu,token:'sweetened'},
  {kind:'smoked',pattern:/(?<![\p{L}\p{N}])(?:копч\p{L}*|smoked)(?![\p{L}\p{N}])/iu,token:'smoked'},
  {kind:'marinated',pattern:/(?<![\p{L}\p{N}])(?:маринован\p{L}*|marinated)(?![\p{L}\p{N}])/iu,token:'marinated'},
  {kind:'spicy',pattern:/(?<![\p{L}\p{N}])(?:остр\p{L}*|spicy)(?![\p{L}\p{N}])/iu,token:'spicy'},
  {kind:'seasoned',pattern:/(?<![\p{L}\p{N}])(?:приправ\p{L}*|с\s+пряност\p{L}*|seasoned)(?![\p{L}\p{N}])/iu,token:'seasoned'},
  {kind:'frozen',pattern:/(?<![\p{L}\p{N}])(?:заморож\p{L}*|морожен\p{L}*|frozen)(?![\p{L}\p{N}])/iu,token:'frozen'},
  {kind:'dried',pattern:/(?<![\p{L}\p{N}])(?:суш[её]н\p{L}*|вялен\p{L}*|dried|dehydrated)(?![\p{L}\p{N}])/iu,token:'dried'},
  {kind:'canned',pattern:/(?<![\p{L}\p{N}])(?:консерв\p{L}*|в\s+банке|canned|tinned)(?![\p{L}\p{N}])/iu,token:'canned'},
  {kind:'instant',pattern:/(?<![\p{L}\p{N}])(?:быстр\p{L}*\s+приготов\p{L}*|instant|quick\s+cook)(?![\p{L}\p{N}])/iu,token:'instant'},
  {kind:'ready-to-eat',pattern:/(?<![\p{L}\p{N}])(?:готов\p{L}*\s+к\s+употреб\p{L}*|ready\s+to\s+eat|ready\s+made)(?![\p{L}\p{N}])/iu,token:'ready-to-eat'},
  {kind:'concentrated',pattern:/(?<![\p{L}\p{N}])(?:концентр\p{L}*|томатн\p{L}*\s+паст\p{L}*|паст\p{L}*\s+томатн\p{L}*|tomato\s+paste|concentrated)(?![\p{L}\p{N}])/iu,token:'concentrated'},
  {kind:'plant-milk-alternative',pattern:/(?<![\p{L}\p{N}])(?:растительн\p{L}*\s+(?:напит\p{L}*|молок\p{L}*)|напит\p{L}*\s+(?:овсян\p{L}*|соев\p{L}*|миндал\p{L}*|рисов\p{L}*|кокосов\p{L}*)|(?:овсян\p{L}*|соев\p{L}*|миндал\p{L}*|рисов\p{L}*|кокосов\p{L}*)\s+напит\p{L}*|молок\p{L}*\s+(?:овсян\p{L}*|соев\p{L}*|миндал\p{L}*|рисов\p{L}*|кокосов\p{L}*)|соев\p{L}*\s+молок\p{L}*|овсян\p{L}*\s+молок\p{L}*|миндал\p{L}*\s+молок\p{L}*|кокосов\p{L}*\s+молок\p{L}*|рисов\p{L}*\s+молок\p{L}*|plant[- ]based\s+milk|oat\s+milk|soy\s+milk|almond\s+milk)(?![\p{L}\p{N}])/iu,token:'plant-milk'},
];
export function detectProductVariants(name: string): ProductVariantSignal[] {
  const normalized = name.normalize('NFKC');
  return VARIANT_RULES.filter(rule => rule.pattern.test(normalized)).map(({kind,token}) => ({kind,token}));
}
/** Exclude products with explicit modifiers not requested by the recipe context. */
export function isProductVariantCompatible(productName: string, recipeContext: string): boolean {
  if (!isProductSemanticallyCompatible(productName, recipeContext)) return false;
  const signals = detectProductVariants(productName);
  if (!signals.length) return true;
  const normalizedContext = recipeContext.normalize('NFKC');
  return signals.every(signal => VARIANT_RULES.find(rule => rule.token === signal.token)?.pattern.test(normalizedContext) ?? false);
}


/** Explicit substitute/processing signals that must never pass as an ordinary ingredient. */
const SUBSTITUTE_RULES: readonly { token: string; pattern: RegExp }[] = [
  { token: 'cheese-substitute', pattern: /(?<![\p{L}\p{N}])(?:сырн\p{L}*\s+продукт|продукт\s+сырн\p{L}*|сырный\s+заменител\p{L}*)(?![\p{L}\p{N}])/iu },
  { token: 'curd-substitute', pattern: /(?<![\p{L}\p{N}])(?:творожн\p{L}*\s+продукт|продукт\s+творожн\p{L}*|заменител\p{L}*\s+творог\p{L}*)(?![\p{L}\p{N}])/iu },
  { token: 'dairy-fat-substitute', pattern: /(?<![\p{L}\p{N}])(?:спред|растительн\p{L}*\s+сливочн\p{L}*|молокосодержащ\p{L}*\s+продукт)(?![\p{L}\p{N}])/iu },
  { token: 'meat-substitute', pattern: /(?<![\p{L}\p{N}])(?:мясн\p{L}*\s+продукт|мясосодержащ\p{L}*\s+продукт|растительн\p{L}*\s+мясо)(?![\p{L}\p{N}])/iu },
  { token: 'fish-substitute', pattern: /(?<![\p{L}\p{N}])(?:рыбн\p{L}*\s+продукт|рыбосодержащ\p{L}*\s+продукт|крабов\p{L}*\s+палочк\p{L}*)(?![\p{L}\p{N}])/iu },
];
const PROCESSING_RULES: readonly { token: string; pattern: RegExp }[] = [
  { token: 'drinkable', pattern: /(?<![\p{L}\p{N}])(?:(?:питьев\p{L}*|жидк\p{L}*)\s+(?:йогурт|творог)|(?:йогурт|творог)\s+(?:питьев\p{L}*|жидк\p{L}*))(?![\p{L}\p{N}])/iu },
  { token: 'powdered', pattern: /(?<![\p{L}\p{N}])(?:(?:сух\p{L}*|порошков\p{L}*)\s+(?:молок\p{L}*|сливк\p{L}*)|(?:молок\p{L}*|сливк\p{L}*)\s+(?:сух\p{L}*|порошков\p{L}*))(?![\p{L}\p{N}])/iu },
  { token: 'condensed', pattern: /(?<![\p{L}\p{N}])сгущ[её]н\p{L}*(?![\p{L}\p{N}])/iu },
];
/**
 * Conservative semantic compatibility check. It blocks explicit product substitutes
 * and processing forms unless the recipe itself asks for that form.
 * It deliberately does not infer equivalence from broad category words.
 */
export function isProductSemanticallyCompatible(productName: string, recipeContext: string): boolean {
  const product = productName.normalize('NFKC');
  const context = recipeContext.normalize('NFKC');
  for (const rule of SUBSTITUTE_RULES) {
    if (rule.pattern.test(product) && !rule.pattern.test(context)) return false;
  }
  for (const rule of PROCESSING_RULES) {
    if (rule.pattern.test(product) && !rule.pattern.test(context)) return false;
  }
  return true;
}
