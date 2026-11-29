import { quantityMilliFromJson } from '@lga/money';
import { canonicalizeIngredientName } from './ingredient-canonicalizer.js';

export type PantryDimension = 'mass' | 'volume' | 'count';
export type PantryBaseUnit = 'g' | 'ml' | 'pcs';

export interface PantryStock {
  id: number;
  canonicalName: string;
  displayName: string;
  dimension: PantryDimension;
  baseUnit: PantryBaseUnit;
  quantityMilli: number;
  updatedAt: string;
}

export interface PantryDemand {
  recipeId: string | number;
  ingredientIndex: number;
  name: string;
  amount: unknown;
  unit: string;
  optional?: boolean;
}

export interface NormalizedPantryQuantity {
  canonicalName: string;
  dimension: PantryDimension;
  baseUnit: PantryBaseUnit;
  quantityMilli: number;
}

export interface PantryAllocation {
  recipeId: string | number;
  ingredientIndex: number;
  canonicalName: string;
  displayName: string;
  dimension: PantryDimension;
  baseUnit: PantryBaseUnit;
  requiredMilli: number;
  pantryAvailableAtAllocationMilli: number;
  pantryUsedMilli: number;
  deficitMilli: number;
  amountForPurchase: number;
  purchaseUnit: PantryBaseUnit;
}

export interface PantryCoverageRow {
  canonicalName: string;
  displayName: string;
  dimension: PantryDimension;
  baseUnit: PantryBaseUnit;
  requiredMilli: number;
  pantryAvailableMilli: number;
  pantryUsedMilli: number;
  deficitMilli: number;
  pantryRemainingMilli: number;
  recipeIds: Array<string | number>;
  stockItemIds: number[];
}

export interface PantryCoverageResult {
  rows: PantryCoverageRow[];
  allocations: PantryAllocation[];
  unresolved: Array<{ recipeId: string | number; ingredientIndex: number; name: string; amount: unknown; unit: string; reason: string }>;
  warnings: string[];
}

interface UnitSpec {
  dimension: PantryDimension;
  baseUnit: PantryBaseUnit;
  numerator: number;
  denominator: number;
}

const MAX_BASE_MILLI = 1_000_000_000_000;
const UNIT_MAP = new Map<string, UnitSpec>();

function unitKey(unit: string): string {
  return unit.normalize('NFKC').toLowerCase().replace(/ё/g, 'е').replace(/[\s.]+/g, '');
}

function aliases(spec: UnitSpec, units: string[]): void {
  for (const unit of units) UNIT_MAP.set(unitKey(unit), spec);
}

const GRAM: UnitSpec = { dimension: 'mass', baseUnit: 'g', numerator: 1, denominator: 1 };
const KILOGRAM: UnitSpec = { dimension: 'mass', baseUnit: 'g', numerator: 1000, denominator: 1 };
const MILLIGRAM: UnitSpec = { dimension: 'mass', baseUnit: 'g', numerator: 1, denominator: 1000 };
const MILLILITRE: UnitSpec = { dimension: 'volume', baseUnit: 'ml', numerator: 1, denominator: 1 };
const LITRE: UnitSpec = { dimension: 'volume', baseUnit: 'ml', numerator: 1000, denominator: 1 };
const PIECE: UnitSpec = { dimension: 'count', baseUnit: 'pcs', numerator: 1, denominator: 1 };

aliases(GRAM, ['g', 'г', 'гр', 'грамм', 'грамма', 'граммов', 'gram', 'grams']);
aliases(KILOGRAM, ['kg', 'кг', 'килограмм', 'килограмма', 'килограммов']);
aliases(MILLIGRAM, ['mg', 'мг', 'миллиграмм', 'миллиграмма', 'миллиграммов']);
aliases(MILLILITRE, ['ml', 'мл', 'milliliter', 'milliliters', 'миллилитр', 'миллилитра', 'миллилитров']);
aliases(LITRE, ['l', 'л', 'liter', 'liters', 'литр', 'литра', 'литров']);
aliases(PIECE, ['pc', 'pcs', 'piece', 'pieces', 'шт', 'штука', 'штуки', 'штук']);

function dimensionUnitMatches(dimension: PantryDimension, unit: PantryBaseUnit): boolean {
  return (dimension === 'mass' && unit === 'g') || (dimension === 'volume' && unit === 'ml') || (dimension === 'count' && unit === 'pcs');
}

export function normalizePantryQuantity(amount: unknown, unit: string, name: string): NormalizedPantryQuantity | null {
  if (typeof name !== 'string' || !name.trim() || typeof unit !== 'string') return null;
  const canonicalName = canonicalizeIngredientName(name);
  if (!canonicalName) return null;
  const spec = UNIT_MAP.get(unitKey(unit));
  if (!spec) return null;
  let quantityMilli: number;
  try {
    const normalizedAmount = typeof amount === 'string' ? amount.replace(',', '.') : amount;
    quantityMilli = quantityMilliFromJson(normalizedAmount);
  } catch {
    return null;
  }
  const converted = BigInt(quantityMilli) * BigInt(spec.numerator);
  const divisor = BigInt(spec.denominator);
  if (converted % divisor !== 0n) return null;
  const baseMilli = converted / divisor;
  if (baseMilli < 0n || baseMilli > BigInt(MAX_BASE_MILLI)) return null;
  return { canonicalName, dimension: spec.dimension, baseUnit: spec.baseUnit, quantityMilli: Number(baseMilli) };
}

function stockKey(canonicalName: string, dimension: PantryDimension): string {
  return canonicalName + '|' + dimension;
}

export function calculatePantryCoverage(demands: readonly PantryDemand[], stock: readonly PantryStock[]): PantryCoverageResult {
  const warnings = new Set<string>();
  const stockTotals = new Map<string, number>();
  const stockIds = new Map<string, number[]>();

  for (const item of stock) {
    if (!item || !Number.isSafeInteger(item.id) || item.id < 1 || typeof item.displayName !== 'string' || !item.displayName.trim()) {
      warnings.add('A pantry row with invalid ID/display name was ignored.');
      continue;
    }
    const canonicalName = canonicalizeIngredientName(item.canonicalName);
    if (!canonicalName || !dimensionUnitMatches(item.dimension, item.baseUnit) || !Number.isSafeInteger(item.quantityMilli) || item.quantityMilli < 0 || item.quantityMilli > MAX_BASE_MILLI) {
      warnings.add('A pantry row with invalid canonical key, dimension, unit, or quantity was ignored.');
      continue;
    }
    const key = stockKey(canonicalName, item.dimension);
    const total = (stockTotals.get(key) ?? 0) + item.quantityMilli;
    if (!Number.isSafeInteger(total) || total > MAX_BASE_MILLI) {
      warnings.add('Pantry stock aggregation exceeded the safe limit; this row was ignored.');
      continue;
    }
    stockTotals.set(key, total);
    const ids = stockIds.get(key) ?? [];
    ids.push(item.id);
    stockIds.set(key, ids);
  }

  const remaining = new Map(stockTotals);
  const groups = new Map<string, {
    canonicalName: string;
    displayName: string;
    dimension: PantryDimension;
    baseUnit: PantryBaseUnit;
    requiredMilli: number;
    pantryAvailableMilli: number;
    pantryUsedMilli: number;
    recipeIds: Set<string | number>;
  }>();
  const allocations: PantryAllocation[] = [];
  const unresolved: PantryCoverageResult['unresolved'] = [];

  for (const demand of demands) {
    if (demand.optional) continue;
    const name = typeof demand.name === 'string' ? demand.name.trim() : '';
    const normalized = normalizePantryQuantity(demand.amount, demand.unit, name);
    if (!normalized) {
      unresolved.push({
        recipeId: demand.recipeId,
        ingredientIndex: demand.ingredientIndex,
        name,
        amount: demand.amount,
        unit: demand.unit,
        reason: 'Missing/qualitative amount or unsupported unit/precision',
      });
      continue;
    }
    const key = stockKey(normalized.canonicalName, normalized.dimension);
    const existingGroup = groups.get(key);
    if (existingGroup && existingGroup.requiredMilli + normalized.quantityMilli > MAX_BASE_MILLI) {
      unresolved.push({
        recipeId: demand.recipeId,
        ingredientIndex: demand.ingredientIndex,
        name,
        amount: demand.amount,
        unit: demand.unit,
        reason: 'Aggregated demand exceeds the safe calculation limit',
      });
      warnings.add('Demand aggregation exceeded the safe limit; an ingredient line was excluded.');
      continue;
    }
    const available = remaining.get(key) ?? 0;
    const used = Math.min(normalized.quantityMilli, available);
    const deficit = normalized.quantityMilli - used;
    remaining.set(key, available - used);
    const group = groups.get(key);
    if (group) {
      group.requiredMilli += normalized.quantityMilli;
      group.pantryUsedMilli += used;
      group.recipeIds.add(demand.recipeId);
    } else {
      groups.set(key, {
        canonicalName: normalized.canonicalName,
        displayName: name,
        dimension: normalized.dimension,
        baseUnit: normalized.baseUnit,
        requiredMilli: normalized.quantityMilli,
        pantryAvailableMilli: stockTotals.get(key) ?? 0,
        pantryUsedMilli: used,
        recipeIds: new Set([demand.recipeId]),
      });
    }
    allocations.push({
      recipeId: demand.recipeId,
      ingredientIndex: demand.ingredientIndex,
      canonicalName: normalized.canonicalName,
      displayName: name,
      dimension: normalized.dimension,
      baseUnit: normalized.baseUnit,
      requiredMilli: normalized.quantityMilli,
      pantryAvailableAtAllocationMilli: available,
      pantryUsedMilli: used,
      deficitMilli: deficit,
      amountForPurchase: deficit / 1000,
      purchaseUnit: normalized.baseUnit,
    });
  }

  const rows = [...groups.entries()].map(([key, group]) => {
    const pantryAvailableMilli = group.pantryAvailableMilli;
    const pantryUsedMilli = group.pantryUsedMilli;
    const deficitMilli = group.requiredMilli - pantryUsedMilli;
    return {
      canonicalName: group.canonicalName,
      displayName: group.displayName,
      dimension: group.dimension,
      baseUnit: group.baseUnit,
      requiredMilli: group.requiredMilli,
      pantryAvailableMilli,
      pantryUsedMilli,
      deficitMilli,
      pantryRemainingMilli: remaining.get(key) ?? 0,
      recipeIds: [...group.recipeIds].sort((a, b) => String(a).localeCompare(String(b))),
      stockItemIds: [...(stockIds.get(key) ?? [])].sort((a, b) => a - b),
    };
  }).sort((a, b) => a.canonicalName.localeCompare(b.canonicalName) || a.dimension.localeCompare(b.dimension));

  return { rows, allocations, unresolved, warnings: [...warnings] };
}
