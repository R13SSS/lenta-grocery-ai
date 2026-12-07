import type { ProductCandidate, ProductMatch } from './product-matching.js';
import type { QuantityUnit } from './quantity.js';
import type { PlannedPackLine, PackPlan } from './pack-planner.js';

function parseIsoUtc(value: string): number | undefined {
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
function convert(amount: number, from: QuantityUnit, to: QuantityUnit): number | undefined {
  if (from === to) return amount;
  if (from === 'g' && to === 'kg') return amount / 1000;
  if (from === 'kg' && to === 'g') return amount * 1000;
  if (from === 'ml' && to === 'l') return amount / 1000;
  if (from === 'l' && to === 'ml') return amount * 1000;
  return undefined;
}
export interface MultiPackOptions {
  maxCandidates?: number;
  maxExtraPacks?: number;
  maxNodes?: number;
  maxPriceAgeDays?: number;
  now?: string;
}
export interface PackOptimizationDiagnostics {
  nodesVisited: number;
  searchTruncated: boolean;
  priceMode: 'verified' | 'unverified';
}
function hasVerifiedPrice(candidate: ProductCandidate, nowMs: number, maxAgeMs: number): boolean {
  const p = candidate.product;
  if (p.availability !== 'available' || p.priceKopecks === undefined || !Number.isInteger(p.priceKopecks) || p.priceKopecks < 0 || !p.verifiedAt) return false;
  const verifiedAt = parseIsoUtc(p.verifiedAt);
  return verifiedAt !== undefined && verifiedAt <= nowMs && nowMs - verifiedAt <= maxAgeMs;
}
interface SearchResult { lines: PlannedPackLine[]; cost: number; excess: number; packCount: number; productCount: number; }
function comparePlans(a: SearchResult, b: SearchResult, priceMode: boolean): number {
  if (priceMode && a.cost !== b.cost) return a.cost - b.cost;
  if (a.packCount !== b.packCount) return a.packCount - b.packCount;
  if (a.excess !== b.excess) return a.excess - b.excess;
  if (a.productCount !== b.productCount) return a.productCount - b.productCount;
  return a.lines.map(l => l.productId).join('|').localeCompare(b.lines.map(l => l.productId).join('|'));
}

/** Bounded deterministic integer search across package sizes and SKUs for one ingredient. */
export function planPackCombination(match: ProductMatch, options: MultiPackOptions = {}): PackPlan & { diagnostics: PackOptimizationDiagnostics } {
  const noSearch: PackOptimizationDiagnostics = { nodesVisited: 0, searchTruncated: false, priceMode: 'unverified' };
  if (match.status === 'quantity-unknown' || match.requiredAmount === undefined || !match.requiredUnit ||
      !Number.isFinite(match.requiredAmount) || match.requiredAmount <= 0) {
    return { ingredientId: match.ingredientId, canonicalName: match.canonicalName, requiredAmount: 0, requiredUnit: 'unknown', status: 'quantity-unknown', lines: [], warnings: ['Не удалось определить требуемое количество'], diagnostics: noSearch };
  }
  const requiredAmount = match.requiredAmount;
  const requiredUnit = match.requiredUnit;
  const maxCandidates = Math.max(1, Math.min(12, Math.floor(options.maxCandidates ?? 5)));
  const maxExtraPacks = Math.max(0, Math.min(20, Math.floor(options.maxExtraPacks ?? 1)));
  const maxNodes = Math.max(1, Math.min(250_000, Math.floor(options.maxNodes ?? 12_000)));
  const maxPriceAgeDays = Math.max(0, Math.min(365, options.maxPriceAgeDays ?? 14));
  const nowMs = parseIsoUtc(options.now ?? new Date().toISOString());
  const candidates = match.candidates.slice(0, maxCandidates);
  const converted = candidates.map(candidate => ({ candidate, packAmount: convert(candidate.product.packAmount, candidate.product.packUnit, requiredUnit) }))
    .filter((entry): entry is { candidate: ProductCandidate; packAmount: number } => entry.packAmount !== undefined && Number.isFinite(entry.packAmount) && entry.packAmount > 0);
  if (!converted.length) {
    return { ingredientId: match.ingredientId, canonicalName: match.canonicalName, requiredAmount, requiredUnit, status: 'no-candidate', lines: [], warnings: ['Нет совместимых фасовок'], diagnostics: noSearch };
  }
  const verified = nowMs === undefined ? [] : converted.filter(entry => hasVerifiedPrice(entry.candidate, nowMs, maxPriceAgeDays * 86_400_000));
  const priceMode = verified.length > 0;
  const pool = priceMode ? verified : converted.filter(({ candidate }) => !hasVerifiedPrice(candidate, nowMs ?? 0, maxPriceAgeDays * 86_400_000));
  const minPack = Math.min(...pool.map(entry => entry.packAmount));
  const maxTotalPacks = Math.min(1000, Math.ceil(requiredAmount / minPack) + maxExtraPacks);
  let nodesVisited = 0;
  let searchTruncated = false;
  let best: SearchResult | undefined;
  const counts = new Array<number>(pool.length).fill(0);
  const consider = () => {
    const lines: PlannedPackLine[] = [];
    let bought = 0, cost = 0, packCount = 0;
    for (let i = 0; i < pool.length; i++) {
      const count = counts[i]!;
      if (!count) continue;
      const { candidate, packAmount } = pool[i]!;
      const p = candidate.product;
      const purchaseAmount = count * packAmount;
      lines.push({ productId: p.id, productName: p.name, packs: count, packAmount: p.packAmount, packUnit: p.packUnit, purchaseAmount, excessAmount: 0, ...(priceMode ? { unitPriceKopecks: p.priceKopecks, lineTotalKopecks: p.priceKopecks! * count } : {}) });
      bought += purchaseAmount;
      packCount += count;
      if (priceMode) cost += p.priceKopecks! * count;
    }
    if (bought < requiredAmount) return;
    const candidate: SearchResult = { lines, cost, excess: bought - requiredAmount, packCount, productCount: lines.length };
    if (!best || comparePlans(candidate, best, priceMode) < 0) best = candidate;
  };
  const walk = (index: number, amount: number, packs: number): void => {
    if (nodesVisited >= maxNodes) { searchTruncated = true; return; }
    nodesVisited++;
    if (amount >= requiredAmount) { consider(); return; }
    if (index >= pool.length || packs >= maxTotalPacks) return;
    const packAmount = pool[index]!.packAmount;
    const maxCount = Math.min(maxTotalPacks - packs, Math.ceil((requiredAmount - amount) / packAmount) + maxExtraPacks);
    for (let count = 0; count <= maxCount; count++) {
      if (nodesVisited >= maxNodes) { searchTruncated = true; break; }
      counts[index] = count;
      walk(index + 1, amount + count * packAmount, packs + count);
    }
    counts[index] = 0;
  };
  walk(0, 0, 0);
  if (!best) {
    const fallback = pool.slice().sort((a, b) => a.packAmount - b.packAmount || a.candidate.product.id.localeCompare(b.candidate.product.id))[0]!;
    const p = fallback.candidate.product;
    const packs = Math.ceil(requiredAmount / fallback.packAmount);
    const purchaseAmount = packs * fallback.packAmount;
    const line: PlannedPackLine = { productId: p.id, productName: p.name, packs, packAmount: p.packAmount, packUnit: p.packUnit, purchaseAmount, excessAmount: purchaseAmount - requiredAmount, ...(priceMode ? { unitPriceKopecks: p.priceKopecks, lineTotalKopecks: p.priceKopecks! * packs } : {}) };
    best = { lines: [line], cost: line.lineTotalKopecks ?? 0, excess: line.excessAmount, packCount: packs, productCount: 1 };
  }
  const bought = best.lines.reduce((sum, line) => sum + line.purchaseAmount, 0);
  const lines = best.lines.map(line => ({ ...line, excessAmount: bought - requiredAmount }));
  const totalKopecks = priceMode ? lines.reduce((sum, line) => sum + line.lineTotalKopecks!, 0) : undefined;
  const warnings = [
    ...(searchTruncated ? ['Поиск остановлен по лимиту вычислений; комбинация может быть не глобально оптимальной'] : []),
    ...(priceMode ? [] : ['Нет свежих подтверждённых цен; оптимизация выполнена по количеству упаковок и излишку']),
  ];
  return { ingredientId: match.ingredientId, canonicalName: match.canonicalName, requiredAmount, requiredUnit, status: totalKopecks !== undefined ? 'planned' : 'price-missing', lines, ...(totalKopecks !== undefined ? { totalKopecks } : {}), warnings, diagnostics: { nodesVisited, searchTruncated, priceMode: priceMode ? 'verified' : 'unverified' } };
}
