import { describe, expect, it } from 'vitest';
import { calculatePantryCoverage, normalizePantryQuantity, type PantryDemand, type PantryStock } from '../src/pantry-engine.js';

const stock = (overrides: Partial<PantryStock> & Pick<PantryStock, 'id'>): PantryStock => ({
  id: overrides.id,
  canonicalName: overrides.canonicalName ?? 'рис',
  displayName: overrides.displayName ?? 'Рис',
  dimension: overrides.dimension ?? 'mass',
  baseUnit: overrides.baseUnit ?? 'g',
  quantityMilli: overrides.quantityMilli ?? 0,
  updatedAt: overrides.updatedAt ?? '2026-11-29T20:00:00.000Z',
});

const demand = (overrides: Partial<PantryDemand> & Pick<PantryDemand, 'recipeId' | 'ingredientIndex'>): PantryDemand => ({
  recipeId: overrides.recipeId,
  ingredientIndex: overrides.ingredientIndex,
  name: overrides.name ?? 'Рис',
  amount: overrides.amount !== undefined ? overrides.amount : 100,
  unit: overrides.unit ?? 'г',
  ...(overrides.optional !== undefined ? { optional: overrides.optional } : {}),
});

describe('normalizePantryQuantity', () => {
  it('converts kilograms to milli-grams (base grams × 1,000)', () => {
    expect(normalizePantryQuantity(1.25, 'кг', 'Рис')).toEqual({
      canonicalName: 'рис',
      dimension: 'mass',
      baseUnit: 'g',
      quantityMilli: 1_250_000,
    });
  });

  it('converts liters to milli-milliliters and keeps volume distinct from mass', () => {
    const volume = normalizePantryQuantity(0.5, 'л', 'Молоко');
    const mass = normalizePantryQuantity(500, 'г', 'Молоко');
    expect(volume?.quantityMilli).toBe(500_000);
    expect(volume?.dimension).toBe('volume');
    expect(mass?.dimension).toBe('mass');
  });

  it('keeps piece count in the count dimension', () => {
    expect(normalizePantryQuantity(2, 'шт', 'Яйца')?.quantityMilli).toBe(2_000);
    expect(normalizePantryQuantity(2, 'шт', 'Яйца')?.baseUnit).toBe('pcs');
  });

  it('accepts a decimal comma but rejects household units', () => {
    expect(normalizePantryQuantity('1,5', 'кг', 'Рис')?.quantityMilli).toBe(1_500_000);
    expect(normalizePantryQuantity(1, 'ст. л.', 'Сахар')).toBeNull();
  });

  it('rejects a conversion that would lose base-unit precision', () => {
    expect(normalizePantryQuantity('0,5', 'мг', 'Соль')).toBeNull();
  });
});

describe('calculatePantryCoverage', () => {
  it('subtracts pantry stock and leaves only the deficit to buy', () => {
    const result = calculatePantryCoverage(
      [demand({ recipeId: 10, ingredientIndex: 0, amount: 1.25, unit: 'кг' })],
      [stock({ id: 1, quantityMilli: 1_000_000 })],
    );
    expect(result.rows[0]).toMatchObject({
      requiredMilli: 1_250_000,
      pantryAvailableMilli: 1_000_000,
      pantryUsedMilli: 1_000_000,
      deficitMilli: 250_000,
      pantryRemainingMilli: 0,
    });
    expect(result.allocations[0]).toMatchObject({ amountForPurchase: 250, purchaseUnit: 'g' });
  });

  it('allocates stock across duplicate ingredient lines in deterministic input order', () => {
    const result = calculatePantryCoverage(
      [
        demand({ recipeId: 10, ingredientIndex: 0, amount: 400 }),
        demand({ recipeId: 11, ingredientIndex: 1, amount: 300 }),
      ],
      [stock({ id: 2, quantityMilli: 500_000 })],
    );
    expect(result.allocations.map((a) => [a.pantryUsedMilli, a.deficitMilli])).toEqual([
      [400_000, 0],
      [100_000, 200_000],
    ]);
    expect(result.rows[0]).toMatchObject({ requiredMilli: 700_000, pantryUsedMilli: 500_000, deficitMilli: 200_000 });
  });

  it('canonicalizes known aliases before applying stock', () => {
    const result = calculatePantryCoverage(
      [demand({ recipeId: 10, ingredientIndex: 0, name: 'Картошка', amount: 500 })],
      [stock({ id: 3, canonicalName: 'картофель', displayName: 'Картофель', quantityMilli: 300_000 })],
    );
    expect(result.allocations[0]?.pantryUsedMilli).toBe(300_000);
    expect(result.allocations[0]?.deficitMilli).toBe(200_000);
  });

  it('does not apply stock across dimensions', () => {
    const result = calculatePantryCoverage(
      [demand({ recipeId: 10, ingredientIndex: 0, name: 'Молоко', amount: 500, unit: 'мл' })],
      [stock({ id: 4, canonicalName: 'молоко', displayName: 'Молоко', dimension: 'mass', baseUnit: 'g', quantityMilli: 500_000 })],
    );
    expect(result.allocations[0]?.pantryUsedMilli).toBe(0);
    expect(result.allocations[0]?.deficitMilli).toBe(500_000);
  });

  it('skips optional lines and marks unknown amounts or units unresolved', () => {
    const result = calculatePantryCoverage([
      demand({ recipeId: 10, ingredientIndex: 0, name: 'Укроп', amount: 10, optional: true }),
      demand({ recipeId: 10, ingredientIndex: 1, name: 'Соль', amount: null, unit: 'по вкусу' }),
      demand({ recipeId: 10, ingredientIndex: 2, name: 'Сахар', amount: 2, unit: 'ст. л.' }),
    ], []);
    expect(result.allocations).toHaveLength(0);
    expect(result.unresolved).toHaveLength(2);
  });

  it('ignores malformed stock rows and emits a warning', () => {
    const result = calculatePantryCoverage(
      [demand({ recipeId: 10, ingredientIndex: 0, amount: 200 })],
      [stock({ id: 0, quantityMilli: -100 })],
    );
    expect(result.allocations[0]?.pantryUsedMilli).toBe(0);
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('tracks pantry surplus when the recipe needs less than available', () => {
    const result = calculatePantryCoverage(
      [demand({ recipeId: 10, ingredientIndex: 0, amount: 200 })],
      [stock({ id: 5, quantityMilli: 500_000 })],
    );
    expect(result.rows[0]).toMatchObject({ pantryUsedMilli: 200_000, deficitMilli: 0, pantryRemainingMilli: 300_000 });
    expect(result.allocations[0]?.amountForPurchase).toBe(0);
  });
});
