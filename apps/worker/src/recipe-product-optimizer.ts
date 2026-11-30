/**
 * Deterministic SKU selection for one recipe ingredient.
 *
 * This module reuses the established Lenta catalog mapper, ingredient matcher and
 * package-quantity rules. It deliberately does not fetch products, persist matches,
 * or alter the existing recipe/plan endpoints. The caller supplies catalog
 * candidates and their latest price-observation metadata.
 */
import { kopecks, mulMilliHalfUp } from '@lga/money';
import { purchaseQuantityMilli, type RecipeIngredient } from './ai-recipes.js';
import { isOwnBrand } from './promo.js';
import type { CatalogProduct } from './lenta-catalog.js';

export interface SkuOptimizationCandidate {
  product: CatalogProduct;
  observedAt: string | null;
  priceIsStale: boolean;
}

export interface SkuOptimizationOption {
  productId: string;
  productName: string;
  imageUrl: string | null;
  quantityMilli: number;
  /** Weighed goods use milli-kilograms; packaged products use thousandths of a pack. */
  quantityKind: 'weight' | 'packs';
  packCount: number | null;
  relevance: number;
  freshPrice: boolean;
  lineEstimateKop: number | null;
  lineSavingsKop: number;
  discountPercent: number | null;
  isOwnBrand: boolean;
  reasons: string[];
}

export interface SkuOptimizationResult {
  status: 'optimized-priced' | 'ranked-unpriced' | 'no-candidate' | 'quantity-unknown';
  selected: SkuOptimizationOption | null;
  options: SkuOptimizationOption[];
  rejected: { productId: string; reason: string }[];
  diagnostics: { inputCount: number; eligibleCount: number; pricedFreshCount: number; priceMode: 'verified' | 'unverified' };
}

function parseUtcIso(value: string): number | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/.exec(value);
  if (!match) return undefined;
  const [, y, mo, d, h, mi, s, fraction] = match;
  const year = Number(y), month = Number(mo), day = Number(d), hour = Number(h), minute = Number(mi), second = Number(s);
  const millis = Number((fraction ?? '').padEnd(3, '0'));
  const epoch = Date.UTC(year, month - 1, day, hour, minute, second, millis);
  const check = new Date(epoch);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day ||
      check.getUTCHours() !== hour || check.getUTCMinutes() !== minute || check.getUTCSeconds() !== second) return undefined;
  return epoch;
}

function freshObservation(candidate: SkuOptimizationCandidate, nowMs: number, maxAgeMs: number): boolean {
  const p = candidate.product;
  if (candidate.priceIsStale || !Number.isSafeInteger(p.unitPriceKop) || p.unitPriceKop < 0) return false;
  const observed = candidate.observedAt ? parseUtcIso(candidate.observedAt) : undefined;
  return observed !== undefined && observed <= nowMs && nowMs - observed <= maxAgeMs;
}

function compareUnpriced(a: SkuOptimizationOption, b: SkuOptimizationOption): number {
  return b.relevance - a.relevance ||
    Number(isOwnBrand(b.productName)) - Number(isOwnBrand(a.productName)) ||
    a.productId.localeCompare(b.productId);
}

function comparePriced(a: SkuOptimizationOption, b: SkuOptimizationOption): number {
  return (a.lineEstimateKop ?? Number.MAX_SAFE_INTEGER) - (b.lineEstimateKop ?? Number.MAX_SAFE_INTEGER) ||
    (a.packCount ?? 0) - (b.packCount ?? 0) ||
    b.relevance - a.relevance ||
    a.productId.localeCompare(b.productId);
}

/** Chooses among safely matched in-stock SKUs. Price is used only when its observation is fresh and valid. */
export function optimizeIngredientSku(
  ingredient: RecipeIngredient,
  query: string,
  candidates: readonly SkuOptimizationCandidate[],
  options: { now: string; maxPriceAgeHours?: number; maxCandidates?: number; relevance: (query: string, productName: string, ingredientName: string) => number },
): SkuOptimizationResult {
  const empty = (status: SkuOptimizationResult['status'], rejected: SkuOptimizationResult['rejected'] = []) => ({
    status, selected: null, options: [], rejected,
    diagnostics: { inputCount: candidates.length, eligibleCount: 0, pricedFreshCount: 0, priceMode: 'unverified' as const },
  });
  if (ingredient.amount === null || !Number.isFinite(ingredient.amount) || ingredient.amount <= 0) return empty('quantity-unknown');
  const nowMs = parseUtcIso(options.now);
  if (nowMs === undefined) return empty('quantity-unknown', candidates.map(c => ({ productId: c.product.id, reason: 'invalid-now-timestamp' })));
  const maxAgeHours = Math.max(0, Math.min(72, options.maxPriceAgeHours ?? 6));
  const maxAgeMs = maxAgeHours * 3_600_000;
  const maxCandidates = Math.max(1, Math.min(12, Math.floor(options.maxCandidates ?? 12)));
  const limitedCandidates = candidates.slice(0, maxCandidates);
  const seen = new Set<string>();
  const rejected: { productId: string; reason: string }[] = candidates.slice(maxCandidates).map(c => ({ productId: c.product.id, reason: 'candidate-limit' }));
  const eligible: SkuOptimizationOption[] = [];
  for (const candidate of limitedCandidates) {
    const p = candidate.product;
    if (!p.id || seen.has(p.id)) { rejected.push({ productId: p.id, reason: 'duplicate-or-empty-id' }); continue; }
    seen.add(p.id);
    if (!p.inStock) { rejected.push({ productId: p.id, reason: 'out-of-stock' }); continue; }
    const relevance = options.relevance(query, p.name, ingredient.name);
    if (relevance <= 0) { rejected.push({ productId: p.id, reason: 'ingredient-or-attribute-mismatch' }); continue; }
    const quantityMilli = purchaseQuantityMilli(ingredient, p);
    if (!Number.isSafeInteger(quantityMilli) || quantityMilli <= 0) { rejected.push({ productId: p.id, reason: 'quantity-or-package-unresolved' }); continue; }
    const freshPrice = freshObservation(candidate, nowMs, maxAgeMs);
    let lineEstimateKop: number | null = null;
    if (freshPrice) {
      try {
        lineEstimateKop = mulMilliHalfUp(kopecks(p.unitPriceKop), quantityMilli);
        if (!Number.isSafeInteger(lineEstimateKop) || lineEstimateKop < 0) lineEstimateKop = null;
      } catch {
        lineEstimateKop = null;
      }
    }
    const regularPrice = p.unitRegularPriceKop;
    const discountPercent = lineEstimateKop !== null && regularPrice > p.unitPriceKop && regularPrice > 0
      ? Math.trunc(((regularPrice - p.unitPriceKop) * 100) / regularPrice)
      : null;
    const lineSavingsKop = lineEstimateKop !== null && regularPrice > p.unitPriceKop
      ? mulMilliHalfUp(kopecks(regularPrice - p.unitPriceKop), quantityMilli)
      : 0;
    eligible.push({
      productId: p.id, productName: p.name, imageUrl: p.imageUrl, quantityMilli,
      quantityKind: p.isWeight ? 'weight' : 'packs',
      packCount: p.isWeight ? null : quantityMilli / 1000,
      relevance, freshPrice: lineEstimateKop !== null, lineEstimateKop, lineSavingsKop, discountPercent, isOwnBrand: isOwnBrand(p.name),
      reasons: [
        'Совпадение ингредиента и обязательных характеристик подтверждено текущим matcher',
        p.isWeight ? 'Весовой товар: количество рассчитывается в килограммах, типовая упаковка не ограничивает вес покупки' : 'Фасованный товар: используется существующий расчёт количества упаковок',
        lineEstimateKop !== null ? 'Использована свежая цена каталога' : 'Свежая подтверждённая цена отсутствует; стоимость не сравнивается',
      ],
    });
  }
  const priced = eligible.filter(o => o.lineEstimateKop !== null);
  const priceMode = priced.length > 0;
  const optionsRanked = [...eligible].sort(priceMode ? comparePriced : compareUnpriced);
  const selected = optionsRanked[0] ?? null;
  return {
    status: selected ? (priceMode ? 'optimized-priced' : 'ranked-unpriced') : 'no-candidate',
    selected,
    options: optionsRanked,
    rejected,
    diagnostics: { inputCount: candidates.length, eligibleCount: eligible.length, pricedFreshCount: priced.length, priceMode: priceMode ? 'verified' : 'unverified' },
  };
}
