import { buildOverlayRecommendationInput } from '../../packages/domain-recipes/src/overlay-adapter.js';
import { recommendRecipes } from '../../packages/domain-recipes/src/recommend.js';

Object.defineProperty(globalThis, 'LgaRecipeDomain', {
  configurable: false,
  enumerable: false,
  writable: false,
  value: Object.freeze({ buildOverlayRecommendationInput, recommendRecipes }),
});
