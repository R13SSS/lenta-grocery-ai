import type { ProductCandidate, ProductMatch } from './product-matching.js';
import type { QuantityUnit } from './quantity.js';
import type { PlannedPackLine, PackPlan } from './pack-planner.js';

function parseIsoUtc(value: string): number | undefined {
  const match = /^(\\d{4})-(\\d{2})-(\\d{2})T(\\d{2}):(\\d{2}):(\\d{2})(?:\\.(\\d{1,3}))?Z$/.exec(value);
  if (!match) return undefined;
  const [, y, mo, d, h, mi, s, fraction] = match;
  const parts = [Number(y), Number(mo), Number(d), Number(h), Number(mi), Number(s)];
  const epoch = Date.UTC(parts[0]!, parts[1]!-1, parts[2]!, parts[3]!, parts[4]!, parts[5]!, Number((fraction ?? '').padEnd(3,'0')));
  const check = new Date(epoch);
  if (check.getUTCFullYear()!==parts[0] || check.getUTCMonth()!==parts[1]!-1 || check.getUTCDate()!==parts[2] || check.getUTCHours()!==parts[3] || check.getUTCMinutes()!==parts[4] || check.getUTCSeconds()!==parts[5]) return undefined;
  return epoch;
}
function convert(amount: number, from: QuantityUnit, to: QuantityUnit): number | undefined {
  if (from === to) return amount;
  if (from === 'g' && to === 'kg') return amount / 1000;
  if (from === 'kg' && to === 'g') return amount * 1000;
  if (from === 'ml' && to === 'l') return amount / 1000;
  if (from === 'l' && to === 'ml') return amount * 1000;
  return undefined;
}

export interface MultiPackOptions {
  /** Maximum catalog candidates considered, capped at 12 to bound branching. */
  maxCandidates?: number;
  /** Additional packs beyond the simple smallest-pack coverage bound. */
  maxExtraPacks?: number;
  /** Hard recursion-node budget. */
  maxNodes?: number;
  /** Price verification freshness window. */
  maxPriceAgeDays?: number;
  /** Current time used for verification freshness. */
  now?: string;
}
export interface PackOptimizationDiagnostics {
  nodesVisited: number;
  searchTruncated: boolean;
  priceMode: 'verified' | 'unverified';
}

/** A price is trusted for optimization only if its verification timestamp is valid and fresh. */
function hasVerifiedPrice(candidate: ProductCandidate, nowMs: number, maxAgeMs: number): boolean {
  const product = candidate.product;
  if (product.priceKopecks === undefined || !Number.isInteger(product.priceKopecks) || product.priceKopecks < 0) return false;
  if (!product.verifiedAt) return false;
  const verifiedAt = parseIsoUtc(product.verifiedAt);
  return verifiedAt !== undefined && verifiedAt <= nowMs && nowMs - verifiedAt <= maxAgeMs;
}
function comparePlans(a: SearchResult, b: SearchResult, priceMode: boolean): number {
  if (priceMode && a.cost !== b.cost) return a.cost - b.cost;
  if (a.packCount !== b.packCount) return a.packCount - b.packCount;
  if (a.excess !== b.excess) return a.excess - b.excess;
  if (a.productCount !== b.productCount) return a.productCount - b.productCount;
  return a.lines.map(l => l.productId).join('|').localeCompare(b.lines.map(l => l.productId).join('|'));
}
interface SearchResult { lines: PlannedPackLine[]; cost: number; excess: number; packCount: number; productCount: number; }

/**
 * Deterministic bounded integer-search optimizer. It supports multiple product sizes
 * and multiple SKUs for one ingredient, but never mixes unverified prices into a
 * claimed price-optimal result. It reports when the node budget cut search short.
 */
export function planPackCombination(match: ProductMatch, options: MultiPackOptions = {}): PackPlan & { diagnostics: PackOptimizationDiagnostics } {
  const emptyDiagnostics: PackOptimizationDiagnostics = { nodesVisited: 0, searchTruncated: false, priceMode: 'unverified' };
  if (match.status === 'quantity-unknown' || match.requiredAmount === undefined || !match.requiredUnit || !Number.isFinite(match.requiredAmount) || match.requiredAmount <= 0) {
    return { ingredientId: match.ingredientId, canonicalName: match.canonicalName, requiredAmount: 0, requiredUnit: 'unknown', status: 'quantity-unknown', lines: [], warnings: ['Не удалось определить требуемое количество'], diagnostics: emptyDiagnostics };
  }
  const maxCandidates = Math.max(1, Math.min(12, Math.floor(options.maxCandidates ?? 5)));
  const maxExtraPacks = Math.max(0, Math.min(20, Math.floor(options.maxExtraPacks ?? 1)));
  const maxNodes = Math.max(1, Math.min(250_000, Math.floor(options.maxNodes ?? 12_000)));
  const maxPriceAgeDays = Math.max(0, Math.min(365, options.maxPriceAgeDays ?? 14));
  const nowMs = parseIsoUtc(options.now ?? new Date().toISOString()) ?? 0;
  const candidates = match.candidates.slice(0, maxCandidates);
  const converted = candidates.map(candidate => ({ candidate, packAmount: convert(candidate.product.packAmount, candidate.product.packUnit, match.requiredUnit!) }))
    .filter((entry): entry is { candidate: ProductCandidate; packAmount: number } => entry.packAmount !== undefined && Number.isFinite(entry.packAmount) && entry.packAmount > 0);
  if (!converted.length) {
    return { ingredientId: match.ingredientId, canonicalName: match.canonicalName, requiredAmount: match.requiredAmount, requiredUnit: match.requiredUnit, status: 'no-candidate', lines: [], warnings: ['Нет совместимых фасовок'], diagnostics: emptyDiagnostics };
  }
  const verified = converted.filter(entry => hasVerifiedPrice(entry.candidate, nowMs, maxPriceAgeDays * 86_400_000));
  // Do not mix priced and unpriced SKUs in the same combination: that would make
  // the total cost look complete when part of the basket is unknown.
  const priceMode = verified.length > 0;
  const pool = priceMode ? verified : converted.filter(entry => entry.candidate.product.priceKopecks === undefined || !hasVerifiedPrice(entry.candidate, nowMs, maxPriceAgeDays * 86_400_000));
  const minPack = Math.min(...pool.map(entry => entry.packAmount));
  const maxTotalPacks = Math.min(1000, Math.ceil(match.requiredAmount / minPack) + maxExtraPacks);
  let nodesVisited = 0;
  let searchTruncated = false;
  let best: SearchResult | undefined;
  const counts = new Array<number>(pool.length).fill(0);
  const suffixMax = pool.map((entry, i) => pool.slice(i).reduce((sum, p) => sum + p.packAmount, 0));
  const consider = () => {
    const lines: PlannedPackLine[] = [];
    let bought = 0, cost = 0, packs = 0;
    for (let i = 0; i < pool.length; i++) {
      const count = counts[i]!;
      if (!count) continue;
      const { candidate, packAmount } = pool[i]!;
      const product = candidate.product;
      const purchaseAmount = count * packAmount;
      lines.push({ productId: product.id, productName: product.name, packs: count, packAmount: product.packAmount, packUnit: product.packUnit, purchaseAmount, excessAmount: 0, ...(priceMode ? { unitPriceKopecks: product.priceKopecks, lineTotalKopecks: product.priceKopecks! * count } : {}) });
      bought += purchaseAmount;
      packs += count;
      if (priceMode) cost += product.priceKopecks! * count;
    }
    if (bought < match.requiredAmount) return;
    const result: SearchResult = { lines, cost, excess: bought - match.requiredAmount, packCount: packs, productCount: lines.length };
    if (!best || comparePlans(result, best, priceMode) < 0) best = result;
  };
  const walk = (index: number, amount: number, packCount: number): void => {
    if (nodesVisited >= maxNodes) { searchTruncated = true; return; }
    nodesVisited++;
    if (amount >= match.requiredAmount) { consider(); return; }
    if (index >= pool.length || packCount >= maxTotalPacks) return;
    if (amount + suffixMax[index]! * (maxTotalPacks - packCount) < match.requiredAmount) return;
    const { packAmount } = pool[index]!;
    const maxCount = Math.min(maxTotalPacks - packCount, Math.ceil((match.requiredAmount - amount) / packAmount) + maxExtraPacks);
    for (let n = 0; n <= maxCount; n++) {
      if (nodesVisited >= maxNodes) { searchTruncated = true; break; }
      counts[index] = n;
      walk(index + 1, amount + n * packAmount, packCount + n);
    }
    counts[index] = 0;
  };
  walk(0, 0, 0);
  if (!best) {
    // A deterministic fallback guarantees a useful quantity estimate even if the
    // budget was exhausted before a covering combination was evaluated.
    const fallback = pool.slice().sort((a, b) => a.packAmount - b.packAmount || a.candidate.product.id.localeCompare(b.candidate.product.id))[0]!;
    const count = Math.ceil(match.requiredAmount / fallback.packAmount);
    const product = fallback.candidate.product;
    const purchaseAmount = count * fallback.packAmount;
    const lines: PlannedPackLine[] = [{ productId: product.id, productName: product.name, packs: count, packAmount: product.packAmount, packUnit: product.packUnit, purchaseAmount, excessAmount: purchaseAmount - match.requiredAmount, ...(priceMode ? { unitPriceKopecks: product.priceKopecks, lineTotalKopecks: product.priceKopecks! * count } : {}) }];
    best = { lines, cost: priceMode ? product.priceKopecks! * count : 0, excess: purchaseAmount - match.requiredAmount, packCount: count, productCount: 1 };
  }
  const purchasedAmount = best.lines.reduce((sum, line) => sum + line.purchaseAmount, 0);
  const lines = best.lines.map(line => ({ ...line, excessAmount: purchasedAmount - match.requiredAmount }));
  const totalKopecks = priceMode ? lines.reduce((sum, line) => sum + line.lineTotalKopecks!, 0) : undefined;
  const warnings = [
    ...(searchTruncated ? ['Поиск остановлен по лимиту вычислений; комбинация может быть не глобально оптимальной'] : []),
    ...(priceMode ? [] : ['Нет свежих подтверждённых цен; оптимизация выполнена по количеству упаковок и излишку']),
  ];
  return {
    ingredientId: match.ingredientId, canonicalName: match.canonicalName, requiredAmount: match.requiredAmount, requiredUnit: match.requiredUnit,
    status: totalKopecks !== undefined ? 'planned' : 'price-missing', lines, ...(totalKopecks !== undefined ? { totalKopecks } : {}), warnings,
    diagnostics: { nodesVisited, searchTruncated, priceMode: priceMode ? 'verified' : 'unverified' },
  };
}
