import { describe, expect, it } from 'vitest';
import { optimizeIngredientSku, type SkuOptimizationCandidate } from '../src/recipe-product-optimizer.js';
import type { RecipeIngredient } from '../src/ai-recipes.js';
import type { CatalogProduct } from '../src/lenta-catalog.js';
import { productNameRelevance } from '../src/recipes.js';

const NOW = '2026-11-30T12:00:00.000Z';
const fresh = '2026-11-30T08:30:00.000Z';
const old = '2026-11-30T04:00:00.000Z';

function product(overrides: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    id: '100',
    name: 'Молоко 2,5% 900г',
    imageUrl: null,
    imageLargeUrl: null,
    isWeight: false,
    packageLabel: '900г',
    grossGrams: 900,
    unitPriceKop: 9900,
    unitRegularPriceKop: 9900,
    packPriceKop: 9900,
    discountPercent: null,
    isPromo: false,
    isLoyaltyPrice: false,
    inStock: true,
    categoryId: 3,
    ...overrides,
  };
}

function candidate(p: CatalogProduct, observedAt: string | null = fresh, priceIsStale = false): SkuOptimizationCandidate {
  return { product: p, observedAt, priceIsStale };
}

const milk500g: RecipeIngredient = { name: 'молоко', amount: 500, unit: 'г', searchQuery: 'молоко', optional: false };

describe('recipe SKU optimization', () => {
  it('chooses the cheapest fully fresh package option using real package-quantity semantics', () => {
    const smaller = product({ id: '10', name: 'Молоко 2,5% 450г', packageLabel: '450г', grossGrams: 450, unitPriceKop: 5990, packPriceKop: 5990 });
    const larger = product({ id: '20', name: 'Молоко 2,5% 900г', packageLabel: '900г', grossGrams: 900, unitPriceKop: 9900, packPriceKop: 9900 });
    const result = optimizeIngredientSku(milk500g, 'молоко', [candidate(smaller), candidate(larger)], { now: NOW, relevance: productNameRelevance });
    expect(result.status).toBe('optimized-priced');
    expect(result.selected).toMatchObject({ productId: '20', quantityMilli: 1000, packCount: 1, lineEstimateKop: 9900 });
    expect(result.options).toHaveLength(2);
    expect(result.diagnostics).toMatchObject({ inputCount: 2, eligibleCount: 2, pricedFreshCount: 2, priceMode: 'verified' });
  });

  it('never lets a stale cheap price beat a fresh catalog observation', () => {
    const staleCheap = product({ id: '10', name: 'Молоко 2,5% 450г', packageLabel: '450г', grossGrams: 450, unitPriceKop: 1000, packPriceKop: 1000 });
    const fresh = product({ id: '20', name: 'Молоко 2,5% 900г', packageLabel: '900г', grossGrams: 900, unitPriceKop: 9900, packPriceKop: 9900 });
    const result = optimizeIngredientSku(milk500g, 'молоко', [candidate(staleCheap, old, true), candidate(fresh, NOW, false)], { now: NOW, relevance: productNameRelevance });
    expect(result.selected?.productId).toBe('20');
    expect(result.selected?.lineEstimateKop).toBe(9900);
    expect(result.options).toHaveLength(2);
    expect(result.options[1]?.freshPrice).toBe(false);
  });

  it('calculates weighted SKU price per kg for the required amount, not by typical pack size', () => {
    const bananas = product({ id: 'banana', name: 'Бананы фасованные', isWeight: true, packageLabel: null, grossGrams: 1200, unitPriceKop: 18199, packPriceKop: 21839 });
    const result = optimizeIngredientSku({ name: 'бананы', amount: 500, unit: 'г', searchQuery: 'бананы', optional: false }, 'бананы', [candidate(bananas)], { now: NOW, relevance: productNameRelevance });
    expect(result.selected).toMatchObject({ productId: 'banana', quantityMilli: 500, quantityKind: 'weight', packCount: null, lineEstimateKop: 9100 });
  });

  it('ranks eligible alternatives deterministically when prices are not verified and prefers own brand only on a relevance tie', () => {
    const branded = product({ id: '2', name: 'ЛЕНТА молоко 2,5% 900г' });
    const generic = product({ id: '1', name: 'Молоко 2,5% 900г' });
    const result = optimizeIngredientSku(milk500g, 'молоко', [candidate(generic, old, true), candidate(branded, old, true)], { now: NOW, relevance: productNameRelevance });
    expect(result.status).toBe('ranked-unpriced');
    expect(result.selected?.productId).toBe('2');
    expect(result.selected?.lineEstimateKop).toBeNull();
    expect(result.diagnostics.priceMode).toBe('unverified');
    expect(result.options.map(x => x.productId)).toEqual(['2', '1']);
  });

  it('rejects pet-food lexical false positives, out-of-stock products, and duplicate SKU IDs', () => {
    const petFood = product({ id: 'pet', name: 'Корм для собак с говядиной' });
    const outOfStock = product({ id: 'stock', name: 'Говядина', inStock: false });
    const beef = { name: 'говядина', amount: 300, unit: 'г' as const, searchQuery: 'говядина', optional: false };
    const result = optimizeIngredientSku(beef, 'говядина', [candidate(petFood), candidate(outOfStock), candidate(outOfStock)], { now: NOW, relevance: productNameRelevance });
    expect(result.status).toBe('no-candidate');
    expect(result.rejected.map(x => x.reason)).toEqual(['ingredient-or-attribute-mismatch', 'out-of-stock', 'duplicate-or-empty-id']);
  });

  it('fails closed on unknown quantity, incompatible package units, and invalid timestamps', () => {
    const unknown = optimizeIngredientSku({ ...milk500g, amount: null }, 'молоко', [candidate(product())], { now: NOW, relevance: productNameRelevance });
    expect(unknown.status).toBe('quantity-unknown');
    const spoon = optimizeIngredientSku({ ...milk500g, unit: 'ст.л.' }, 'молоко', [candidate(product({ packageLabel: null, grossGrams: null }))], { now: NOW, relevance: productNameRelevance });
    expect(spoon.status).toBe('no-candidate');
    const badNow = optimizeIngredientSku(milk500g, 'молоко', [candidate(product())], { now: '2026-02-31T12:00:00Z', relevance: productNameRelevance });
    expect(badNow.status).toBe('quantity-unknown');
  });

  it('caps candidate evaluation and reports candidates beyond the cap', () => {
    const candidates = Array.from({ length: 15 }, (_, i) => candidate(product({ id: String(i), name: 'Молоко 2,5% 900г' })));
    const result = optimizeIngredientSku(milk500g, 'молоко', candidates, { now: NOW, maxCandidates: 12, relevance: productNameRelevance });
    expect(result.diagnostics).toMatchObject({ inputCount: 15, eligibleCount: 12, pricedFreshCount: 12, priceMode: 'verified' });
    expect(result.rejected).toHaveLength(3);
    expect(result.rejected.every(x => x.reason === 'candidate-limit')).toBe(true);
  });

  it('does not trust future price observations', () => {
    const future = product({ id: 'future', name: 'Молоко 2,5% 900г' });
    const result = optimizeIngredientSku(milk500g, 'молоко', [candidate(future, '2026-12-01T00:00:00.000Z', false)], { now: NOW, relevance: productNameRelevance });
    expect(result.status).toBe('ranked-unpriced');
    expect(result.selected?.lineEstimateKop).toBeNull();
  });
});
