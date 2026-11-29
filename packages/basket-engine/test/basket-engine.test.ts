import { describe, expect, it } from 'vitest';
import {
  buildBasket,
  normalizeIngredientKey,
  parseQuantityMilli,
  type IngredientInput,
  type ProductRecord,
  type ProductEvidence,
  type RecipeInput,
} from '../src/index.js';

const evidence: ProductEvidence = {
  sourceKind: 'catalog',
  sourceRef: 'https://lenta.com/catalog/product/test-sku',
  observedAt: '2026-11-29T20:00:00+03:00',
  confidence: 'verified',
};

function ingredient(name: string, quantity: unknown, unit: string, canonicalKey?: string): IngredientInput {
  return { name, quantity, unit, ...(canonicalKey ? { canonicalKey } : {}) };
}

function recipe(id: string, ingredients: IngredientInput[]): RecipeInput {
  return { id, title: id, ingredients };
}

function sku(overrides: Partial<ProductRecord> & Pick<ProductRecord, 'id'>): ProductRecord {
  return {
    id: overrides.id,
    title: overrides.title ?? overrides.id,
    canonicalKey: overrides.canonicalKey ?? 'рис',
    packageQuantity: overrides.packageQuantity ?? 1,
    packageUnit: overrides.packageUnit ?? 'кг',
    priceKopecks: overrides.priceKopecks !== undefined ? overrides.priceKopecks : 10_000,
    evidence: overrides.evidence ?? evidence,
    ...(overrides.storeId !== undefined ? { storeId: overrides.storeId } : {}),
  };
}

describe('parseQuantityMilli', () => {
  it.each([
    ['1', 1000],
    ['1,25', 1250],
    ['1/2', 500],
    ['1 1/2', 1500],
    ['2/4', 500],
    [0, 0],
  ])('parses exact quantity %j', (input, expected) => {
    expect(parseQuantityMilli(input)).toBe(expected);
  });

  it.each(['-1', '1.2345', '1/3', '1e3', 'по вкусу', '', null, undefined, Number.NaN])('rejects uncertain quantity %j', (input) => {
    expect(parseQuantityMilli(input)).toBeNull();
  });
});

describe('basket aggregation and unit safety', () => {
  it('aggregates grams and kilograms across recipes into grams', () => {
    const result = buildBasket([
      recipe('r1', [ingredient('Рис', 100, 'г')]),
      recipe('r2', [ingredient('рисовая крупа', 0.25, 'кг', 'рис')]),
    ]);
    expect(result.lines).toHaveLength(1);
    expect(result.lines[0]?.requiredBaseMilli).toBe(350_000);
    expect(result.lines[0]?.recipeIds).toEqual(['r1', 'r2']);
  });

  it('converts liters to milliliters but never mixes volume with mass', () => {
    const result = buildBasket([
      recipe('r1', [ingredient('Молоко', 1, 'л')]),
      recipe('r2', [ingredient('молоко', 500, 'мл')]),
      recipe('r3', [ingredient('молоко', 250, 'г')]),
    ]);
    expect(result.lines).toHaveLength(2);
    const volume = result.lines.find((line) => line.dimension === 'volume');
    const mass = result.lines.find((line) => line.dimension === 'mass');
    expect(volume?.requiredBaseMilli).toBe(1_500_000);
    expect(mass?.requiredBaseMilli).toBe(250_000);
  });

  it('keeps piece counts in their own dimension and rounds package count up', () => {
    const result = buildBasket(
      [recipe('r1', [ingredient('Яйца', 4, 'шт')])],
      [],
      [sku({ id: 'egg-6', canonicalKey: 'яйца', packageQuantity: 6, packageUnit: 'шт', priceKopecks: 300 })],
    );
    const line = result.lines[0];
    expect(line?.dimension).toBe('count');
    expect(line?.packageCount).toBe(1);
    expect(line?.purchaseBaseMilli).toBe(6_000);
    expect(line?.purchasedLeftoverBaseMilli).toBe(2_000);
  });

  it('accepts an exact fraction and converts half a kilogram', () => {
    const result = buildBasket([recipe('r1', [ingredient('Мука', '1/2', 'кг')])]);
    expect(result.lines[0]?.requiredBaseMilli).toBe(500_000);
  });

  it('refuses conversions that would lose precision (half milligram)', () => {
    const result = buildBasket([recipe('r1', [ingredient('Вещество', '0,5', 'мг')])]);
    expect(result.unresolved).toHaveLength(1);
    expect(result.unresolved[0]?.reason).toContain('exact');
    expect(result.estimateComplete).toBe(false);
  });

  it('does not fuzzy-merge different names without a reviewed canonical key', () => {
    const result = buildBasket([recipe('r1', [
      ingredient('куриное филе', 200, 'г'),
      ingredient('филе курицы', 100, 'г'),
    ])]);
    expect(result.lines).toHaveLength(2);
  });

  it('normalizes spelling and punctuation for exact keys only', () => {
    expect(normalizeIngredientKey('  Ёлочка—рис, 1  ')).toBe('елочка рис 1');
    const result = buildBasket([recipe('r1', [ingredient('Рис', 100, 'г')])], [], [
      sku({ id: 'rice-1', canonicalKey: ' РИС! ' }),
    ]);
    expect(result.lines[0]?.selectedProductId).toBe('rice-1');
  });
});

describe('pantry and package costing', () => {
  it('subtracts pantry stock and reports purchased surplus separately', () => {
    const result = buildBasket(
      [recipe('r1', [ingredient('Рис', 1.25, 'кг')])],
      [{ name: 'Рис', quantity: 1, unit: 'кг' }],
      [sku({ id: 'rice-500', canonicalKey: 'рис', packageQuantity: 500, packageUnit: 'г', priceKopecks: 5_000 })],
    );
    const line = result.lines[0];
    expect(line?.pantryUsedBaseMilli).toBe(1_000_000);
    expect(line?.deficitBaseMilli).toBe(250_000);
    expect(line?.packageCount).toBe(1);
    expect(line?.purchasedLeftoverBaseMilli).toBe(250_000);
    expect(line?.purchaseCostKopecks).toBe(5_000);
    expect(result.estimatedTotalKopecks).toBe(5_000);
  });

  it('selects the SKU with the lowest actual package spend, not lowest unit price', () => {
    const result = buildBasket([recipe('r1', [ingredient('Рис', 650, 'г')])], [], [
      sku({ id: 'rice-500', canonicalKey: 'рис', packageQuantity: 500, packageUnit: 'г', priceKopecks: 13_000 }),
      sku({ id: 'rice-1000', canonicalKey: 'рис', packageQuantity: 1, packageUnit: 'кг', priceKopecks: 22_000 }),
      sku({ id: 'rice-250', canonicalKey: 'рис', packageQuantity: 250, packageUnit: 'г', priceKopecks: 6_000 }),
    ]);
    const line = result.lines[0];
    expect(line?.selectedProductId).toBe('rice-250');
    expect(line?.packageCount).toBe(3);
    expect(line?.purchaseBaseMilli).toBe(750_000);
    expect(line?.purchasedLeftoverBaseMilli).toBe(100_000);
    expect(result.estimatedTotalKopecks).toBe(18_000);
  });

  it('breaks equal-cost plans by lower overbuy first', () => {
    const result = buildBasket([recipe('r1', [ingredient('Рис', 700, 'г')])], [], [
      sku({ id: 'rice-1000', canonicalKey: 'рис', packageQuantity: 1, packageUnit: 'кг', priceKopecks: 10_000 }),
      sku({ id: 'rice-750', canonicalKey: 'рис', packageQuantity: 750, packageUnit: 'г', priceKopecks: 10_000 }),
    ]);
    expect(result.lines[0]?.selectedProductId).toBe('rice-750');
    expect(result.lines[0]?.purchasedLeftoverBaseMilli).toBe(50_000);
  });

  it('accepts a verified zero price without treating it as missing', () => {
    const result = buildBasket([recipe('r1', [ingredient('Рис', 300, 'г')])], [], [
      sku({ id: 'rice-free', canonicalKey: 'рис', packageQuantity: 1, packageUnit: 'кг', priceKopecks: 0 }),
    ]);
    expect(result.lines[0]?.status).toBe('ready');
    expect(result.lines[0]?.purchaseCostKopecks).toBe(0);
    expect(result.estimateComplete).toBe(true);
    expect(result.estimatedTotalKopecks).toBe(0);
  });

  it('keeps unknown-price products as candidates but does not choose them or invent a total', () => {
    const result = buildBasket([recipe('r1', [ingredient('Рис', 300, 'г')])], [], [
      sku({ id: 'rice-unknown', canonicalKey: 'рис', packageQuantity: 1, packageUnit: 'кг', priceKopecks: null }),
    ]);
    expect(result.lines[0]?.status).toBe('price-unknown');
    expect(result.lines[0]?.candidateProducts[0]?.id).toBe('rice-unknown');
    expect(result.lines[0]?.selectedProductId).toBeNull();
    expect(result.knownSubtotalKopecks).toBe(0);
    expect(result.estimatedTotalKopecks).toBeNull();
    expect(result.estimateComplete).toBe(false);
  });

  it('reports no product match rather than substituting an unrelated SKU', () => {
    const result = buildBasket([recipe('r1', [ingredient('Рис', 300, 'г')])]);
    expect(result.lines[0]?.status).toBe('no-product');
    expect(result.estimatedTotalKopecks).toBeNull();
  });

  it('does not convert household spoon units silently', () => {
    const result = buildBasket([recipe('r1', [ingredient('Сахар', 2, 'ст. л.')])]);
    expect(result.unresolved[0]?.reason).toContain('Household unit');
    expect(result.estimateComplete).toBe(false);
  });

  it('keeps qualitative or missing quantities unresolved', () => {
    const result = buildBasket([recipe('r1', [
      ingredient('Соль', 'по вкусу', 'г'),
      ingredient('Перец', null, 'г'),
    ])]);
    expect(result.unresolved).toHaveLength(2);
    expect(result.estimatedTotalKopecks).toBeNull();
  });

  it('limits package count and leaves estimate incomplete if no plan fits', () => {
    const result = buildBasket(
      [recipe('r1', [ingredient('Рис', 500, 'г')])],
      [],
      [sku({ id: 'rice-100', canonicalKey: 'рис', packageQuantity: 100, packageUnit: 'г', priceKopecks: 1_000 })],
      { maxPackageCount: 2 },
    );
    expect(result.lines[0]?.status).toBe('package-limit');
    expect(result.estimatedTotalKopecks).toBeNull();
  });
});

describe('product provenance and store scope', () => {
  it('rejects product records without valid evidence date', () => {
    const result = buildBasket([recipe('r1', [ingredient('Рис', 300, 'г')])], [], [
      sku({ id: 'bad-date', canonicalKey: 'рис', evidence: { ...evidence, observedAt: '2026-02-31T12:00:00Z' } }),
    ]);
    expect(result.lines[0]?.status).toBe('no-product');
    expect(result.warnings.some((warning) => warning.includes('source/date evidence'))).toBe(true);
  });

  it('requires explicit store context for store-specific prices', () => {
    const storeSku = sku({ id: 'rice-store46', canonicalKey: 'рис', packageQuantity: 1, packageUnit: 'кг', priceKopecks: 1_000, storeId: '46' });
    const withoutStore = buildBasket([recipe('r1', [ingredient('Рис', 300, 'г')])], [], [storeSku]);
    expect(withoutStore.lines[0]?.status).toBe('no-product');
    const withStore = buildBasket([recipe('r1', [ingredient('Рис', 300, 'г')])], [], [storeSku], { storeId: '46' });
    expect(withStore.lines[0]?.selectedProductId).toBe('rice-store46');
  });

  it('skips duplicate product/store rows deterministically', () => {
    const result = buildBasket([recipe('r1', [ingredient('Рис', 300, 'г')])], [], [
      sku({ id: 'rice-1', canonicalKey: 'рис', packageQuantity: 1, packageUnit: 'кг', priceKopecks: 1_000 }),
      sku({ id: 'rice-1', canonicalKey: 'рис', packageQuantity: 500, packageUnit: 'г', priceKopecks: 500 }),
    ]);
    expect(result.lines[0]?.candidateProducts).toHaveLength(1);
    expect(result.lines[0]?.candidateProducts[0]?.packageBaseMilli).toBe(1_000_000);
    expect(result.warnings.some((warning) => warning.includes('Duplicate product'))).toBe(true);
  });
});
