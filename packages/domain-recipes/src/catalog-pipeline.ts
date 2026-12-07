import type { CanonicalIngredient } from './ingredients.js';
import { validateProductCatalog, type GroceryProduct } from './catalog.js';
import { matchProductsToBasket, matchesAfterPantry, type ProductMatch } from './product-matching.js';
import { planPackCombination, type PackOptimizationDiagnostics } from './pack-combination-optimizer.js';
import type { PackPlan } from './pack-planner.js';
import type { BasketQuantityGroup } from './basket-summary.js';
import type { PantryAdjustment } from './pantry.js';

export interface CatalogSnapshot {
  products: readonly GroceryProduct[];
  fetchedAt: string;
  storeId?: string;
  sourceId: string;
}
export interface CatalogPipelineOptions {
  now?: string;
  maxAgeDays?: number;
  usePantry?: boolean;
  pantry?: readonly PantryAdjustment[];
  maxCandidatesPerIngredient?: number;
  optimizerMaxNodes?: number;
  optimizerMaxExtraPacks?: number;
  priceMaxAgeDays?: number;
}
export interface CatalogPipelineResult {
  sourceId: string;
  fetchedAt: string;
  freshness: 'fresh' | 'stale' | 'invalid-timestamp';
  ageDays?: number;
  validation: ReturnType<typeof validateProductCatalog>;
  matches: readonly ProductMatch[];
  plans: readonly (PackPlan & { diagnostics: PackOptimizationDiagnostics })[];
  estimatedTotalKopecks?: number;
  pricedLineCount: number;
  warnings: readonly string[];
}
const DAY_MS=86_400_000;
function parseIsoUtc(value: string): number | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/.exec(value);
  if (!match) return undefined;
  const [, y, mo, d, h, mi, s, fraction] = match;
  const year=Number(y), month=Number(mo), day=Number(d), hour=Number(h), minute=Number(mi), second=Number(s);
  const epoch=Date.UTC(year,month-1,day,hour,minute,second,Number((fraction??'').padEnd(3,'0')));
  const check=new Date(epoch);
  if(check.getUTCFullYear()!==year||check.getUTCMonth()!==month-1||check.getUTCDate()!==day||check.getUTCHours()!==hour||check.getUTCMinutes()!==minute||check.getUTCSeconds()!==second)return undefined;
  return epoch;
}

/** Runs the full deterministic catalog -> candidates -> pack optimization pipeline. No network or price inference. */
export function runCatalogPipeline(
  groups: readonly BasketQuantityGroup[],
  snapshot: CatalogSnapshot,
  ingredients: readonly CanonicalIngredient[],
  options: CatalogPipelineOptions = {},
): CatalogPipelineResult {
  const nowIso = options.now ?? new Date().toISOString();
  const nowMs=parseIsoUtc(nowIso);
  const fetchedMs=parseIsoUtc(snapshot.fetchedAt);
  const maxAge=options.maxAgeDays ?? 14;
  if (nowMs === undefined || fetchedMs === undefined || fetchedMs > nowMs || !Number.isFinite(maxAge) || maxAge < 0) {
    const validation=validateProductCatalog(snapshot.products,ingredients);
    return {sourceId:snapshot.sourceId,fetchedAt:snapshot.fetchedAt,freshness:'invalid-timestamp',validation,matches:[],plans:[],pricedLineCount:0,warnings:[fetchedMs !== undefined && nowMs !== undefined && fetchedMs > nowMs ? 'Дата получения каталога находится в будущем; расчёт заблокирован' : 'Некорректная дата каталога или параметр свежести']};
  }
  const ageDays=Math.max(0,(nowMs-fetchedMs)/DAY_MS);
  const freshness=ageDays<=maxAge?'fresh':'stale';
  const validation=validateProductCatalog(snapshot.products,ingredients);
  const warnings:string[]=[];
  if(!snapshot.sourceId.trim()) warnings.push('Не указан идентификатор источника каталога');
  if(freshness==='stale') warnings.push('Каталог устарел: цены и наличие не гарантированы');
  if(validation.rejected.length) warnings.push(`Отброшено записей каталога: ${validation.rejected.length}`);

  // Store-scoped prices and availability must never leak across stores or be
  // treated as store-neutral when the user has not selected a store.
  const storeScopedProducts=validation.products.filter(p=>p.storeId !== undefined);
  const products=snapshot.storeId
    ? validation.products.filter(p=>p.storeId===snapshot.storeId)
    : validation.products.filter(p=>p.storeId===undefined);
  const excludedByStoreScope=validation.products.length-products.length;
  if(!snapshot.storeId) warnings.push('Магазин не выбран: расчёт стоимости корзины заблокирован');
  if(excludedByStoreScope>0) warnings.push(`Исключено товаров вне подтверждённого магазина: ${excludedByStoreScope}`);
  const matches=options.usePantry&&options.pantry
    ? matchesAfterPantry(groups,options.pantry,products)
    : matchProductsToBasket(groups,products);
  const optimizerOptions = { now: nowIso, ...(options.maxCandidatesPerIngredient !== undefined ? { maxCandidates: options.maxCandidatesPerIngredient } : {}), ...(options.optimizerMaxNodes !== undefined ? { maxNodes: options.optimizerMaxNodes } : {}), ...(options.optimizerMaxExtraPacks !== undefined ? { maxExtraPacks: options.optimizerMaxExtraPacks } : {}), ...(options.priceMaxAgeDays !== undefined ? { maxPriceAgeDays: options.priceMaxAgeDays } : {}) };
  const plans=matches.map(m=>planPackCombination(m,optimizerOptions));
  const priced=plans.filter(p=>p.totalKopecks!==undefined);
  const total=priced.reduce((sum,p)=>sum+(p.totalKopecks??0),0);
  if(plans.some(p=>p.status==='price-missing')) warnings.push('Часть товаров не имеет свежей подтверждённой цены');
  if(plans.some(p=>p.status==='no-candidate')) warnings.push('Часть ингредиентов не сопоставлена с товарами каталога');
  if(plans.some(p=>p.diagnostics.searchTruncated)) warnings.push('Оптимизация некоторых ингредиентов остановлена лимитом вычислений');
  return {
    sourceId:snapshot.sourceId,fetchedAt:snapshot.fetchedAt,freshness,ageDays,validation,matches,plans,
    ...(snapshot.storeId&&freshness==='fresh'&&priced.length===plans.length&&plans.length>0?{estimatedTotalKopecks:total}:{}),
    pricedLineCount:priced.length,warnings,
  };
}
