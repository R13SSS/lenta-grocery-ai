import { buildOverlayRecommendationInput } from '../../packages/domain-recipes/src/overlay-adapter.js';
import { recommendRecipes } from '../../packages/domain-recipes/src/recommend.js';
import { CANONICAL_INGREDIENTS } from '../../packages/domain-recipes/src/ingredient-registry.js';
import { isProductVariantCompatible, isProductSemanticallyCompatible, detectProductVariants } from '../../packages/domain-recipes/src/product-variants.js';
import { buildIngredientAliasIndex, resolveIngredientName } from '../../packages/domain-recipes/src/ingredients.js';

const ingredientAliasIndex = buildIngredientAliasIndex(CANONICAL_INGREDIENTS);

Object.defineProperty(globalThis, 'LgaRecipeDomain', {
  configurable: false,
  enumerable: false,
  writable: false,
  value: Object.freeze({
    buildOverlayRecommendationInput,
    recommendRecipes,
    ingredientRegistry: CANONICAL_INGREDIENTS,
    resolveIngredientName: (name: string) => resolveIngredientName(name, ingredientAliasIndex),
    isProductVariantCompatible,
    isProductSemanticallyCompatible,
    detectProductVariants,
  }),
});
