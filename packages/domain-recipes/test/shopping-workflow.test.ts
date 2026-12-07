import { describe, expect, it } from 'vitest';
import { buildShoppingWorkflow } from '../src/shopping-workflow.js';
import { normalizeRecipe } from '../src/normalize.js';
import { applyReviewedIngredientMappings } from '../src/mapping.js';
import type { CanonicalIngredient } from '../src/ingredients.js';
import type { GroceryProduct } from '../src/catalog.js';

const ingredients: CanonicalIngredient[] = [
  { id: 'potato', displayName: 'Картофель', aliases: ['картошка'] },
  { id: 'chicken', displayName: 'Курица', aliases: ['куриное филе'] },
];
const recipeMapped = () => {
  const recipe = normalizeRecipe({ id: 'meal', title: 'Курица с картофелем', ingredientLines: ['500 г картофеля', '300 г куриного филе'], prepMinutes: 45, servings: 2 });
  return applyReviewedIngredientMappings(recipe, [
    { sourceLineKey: recipe.ingredients[0]!.sourceLineKey, ingredientId: 'potato', status: 'approved', evidence: 'Synthetic fixture' },
    { sourceLineKey: recipe.ingredients[1]!.sourceLineKey, ingredientId: 'chicken', status: 'approved', evidence: 'Synthetic fixture' },
  ], ingredients);
};
const products: GroceryProduct[] = [
  { id: 'p-500', name: 'Картофель 500 г', ingredientId: 'potato', packAmount: 500, packUnit: 'g', priceKopecks: 8900, currency: 'RUB', availability: 'available', storeId: 's1', source: 'fixture', verifiedAt: '2026-11-30T12:00:00Z' },
  { id: 'c-300', name: 'Куриное филе 300 г', ingredientId: 'chicken', packAmount: 300, packUnit: 'g', priceKopecks: 24900, currency: 'RUB', availability: 'available', storeId: 's1', source: 'fixture', verifiedAt: '2026-11-30T12:00:00Z' },
];
const catalog = { products, fetchedAt: '2026-11-30T12:00:00Z', sourceId: 'fixture', storeId: 's1' };
const plan = { id: 'dinner', recipes: [{ recipeId: 'meal', servings: 2 }] };

describe('shopping workflow integration', () => {
  it('connects mapped recipe lines through package planning to a fresh estimate', () => {
    const result = buildShoppingWorkflow({ plan, mappedRecipes: [recipeMapped()], ingredients, catalog, options: { now: '2026-11-30T12:00:00Z' } });
    expect(result.status).toBe('ready');
    expect(result.summary.groups).toHaveLength(2);
    expect(result.catalog.plans).toHaveLength(2);
    expect(result.estimatedTotalKopecks).toBe(33800);
    expect(result.basketLineCount).toBe(2);
    expect(result.warnings).toEqual([]);
  });
  it('requires review and excludes unapproved source lines from matching', () => {
    const recipe = normalizeRecipe({ id: 'unmapped', title: 'Test', ingredientLines: ['250 г неизвестного продукта'] });
    const unmapped = applyReviewedIngredientMappings(recipe, [], ingredients);
    const result = buildShoppingWorkflow({ plan: { id: 'p', recipes: [{ recipeId: 'unmapped' }] }, mappedRecipes: [unmapped], ingredients, catalog, options: { now: '2026-11-30T12:00:00Z' } });
    expect(result.status).toBe('mapping-review');
    expect(result.unresolvedLineCount).toBe(1);
    expect(result.catalog.matches).toHaveLength(0);
    expect(result.estimatedTotalKopecks).toBeUndefined();
  });
  it('blocks basket readiness and cost when a requested portion cannot be scaled', () => {
    const recipe = normalizeRecipe({ id: 'no-base-servings', title: 'Test without base servings', ingredientLines: ['250 г картофеля'] });
    const mapped = applyReviewedIngredientMappings(recipe, [
      { sourceLineKey: recipe.ingredients[0]!.sourceLineKey, ingredientId: 'potato', status: 'approved', evidence: 'Synthetic fixture' },
    ], ingredients);
    const result = buildShoppingWorkflow({
      plan: { id: 'scaled-plan', recipes: [{ recipeId: 'no-base-servings', servings: 4 }] },
      mappedRecipes: [mapped], ingredients, catalog,
      options: { now: '2026-11-30T12:00:00Z' },
    });
    expect(result.status).toBe('quantity-review');
    expect(result.draft.scalingWarnings).toHaveLength(1);
    expect(result.catalog.estimatedTotalKopecks).toBeUndefined();
    expect(result.estimatedTotalKopecks).toBeUndefined();
  });
  it('flags missing catalog products and prevents a misleading total', () => {
    const result = buildShoppingWorkflow({ plan, mappedRecipes: [recipeMapped()], ingredients, catalog: { ...catalog, products: [products[0]!] }, options: { now: '2026-11-30T12:00:00Z' } });
    expect(result.status).toBe('catalog-incomplete');
    expect(result.catalog.plans.some(p => p.status === 'no-candidate')).toBe(true);
    expect(result.estimatedTotalKopecks).toBeUndefined();
  });
  it('withholds cost when price/catalog freshness is stale', () => {
    const result = buildShoppingWorkflow({ plan, mappedRecipes: [recipeMapped()], ingredients, catalog: { ...catalog, fetchedAt: '2026-10-01T12:00:00Z' }, options: { now: '2026-11-30T12:00:00Z' } });
    expect(result.status).toBe('price-incomplete');
    expect(result.estimatedTotalKopecks).toBeUndefined();
  });
});
