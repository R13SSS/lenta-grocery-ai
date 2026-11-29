import { add, isKopecks, kopecks, mulByInt, ZERO, type Kopecks } from '@lga/money';

export type BasketDimension = 'mass' | 'volume' | 'count';
export type BasketBaseUnit = 'g' | 'ml' | 'pcs';
export type BasketLineStatus = 'pantry-covered' | 'ready' | 'price-unknown' | 'no-product' | 'package-limit';

export interface IngredientInput {
  name: string;
  canonicalKey?: string;
  quantity: unknown;
  unit: string;
}

export interface RecipeInput {
  id: string;
  title?: string;
  ingredients: readonly IngredientInput[];
}

export interface PantryItem {
  name: string;
  canonicalKey?: string;
  quantity: unknown;
  unit: string;
}

export type EvidenceKind = 'catalog' | 'receipt' | 'manual';
export type EvidenceConfidence = 'verified' | 'imported' | 'manual';

export interface ProductEvidence {
  sourceKind: EvidenceKind;
  sourceRef: string;
  observedAt: string;
  confidence: EvidenceConfidence;
}

export interface ProductRecord {
  id: string;
  title: string;
  canonicalKey: string;
  packageQuantity: unknown;
  packageUnit: string;
  priceKopecks: number | null;
  evidence: ProductEvidence;
  storeId?: string;
}

export interface BasketOptions {
  /** If provided, only product records observed for this exact store are eligible. */
  storeId?: string;
  /** Prevent pathological package-count calculations. Defaults to 10,000. */
  maxPackageCount?: number;
}

export interface ProductCandidate {
  id: string;
  title: string;
  dimension: BasketDimension;
  baseUnit: BasketBaseUnit;
  packageBaseMilli: number;
  priceKopecks: number | null;
  evidence: ProductEvidence;
  storeId?: string;
}

export interface BasketLine {
  canonicalKey: string;
  name: string;
  recipeIds: string[];
  dimension: BasketDimension;
  baseUnit: BasketBaseUnit;
  requiredBaseMilli: number;
  pantryAvailableBaseMilli: number;
  pantryUsedBaseMilli: number;
  deficitBaseMilli: number;
  status: BasketLineStatus;
  candidateProducts: ProductCandidate[];
  selectedProductId: string | null;
  packageCount: number | null;
  purchaseBaseMilli: number | null;
  purchasedLeftoverBaseMilli: number | null;
  pantryLeftoverBaseMilli: number;
  purchaseCostKopecks: Kopecks | null;
  warnings: string[];
}

export interface UnresolvedIngredient {
  name: string;
  canonicalKey: string | null;
  quantity: unknown;
  unit: string;
  recipeId: string;
  reason: string;
}

export interface BasketResult {
  lines: BasketLine[];
  unresolved: UnresolvedIngredient[];
  knownSubtotalKopecks: Kopecks;
  estimatedTotalKopecks: Kopecks | null;
  estimateComplete: boolean;
  priceFreshnessChecked: false;
  warnings: string[];
}

interface UnitSpec {
  dimension: BasketDimension;
  baseUnit: BasketBaseUnit;
  numerator: number;
  denominator: number;
}

const MAX_QUANTITY_MILLI = 1_000_000_000_000;
const MAX_BASE_MILLI = 1_000_000_000_000;
const DEFAULT_MAX_PACKAGES = 10_000;

const UNIT_SPECS = new Map<string, UnitSpec>();
function addAliases(spec: UnitSpec, aliases: readonly string[]): void {
  for (const alias of aliases) UNIT_SPECS.set(normalizeUnitText(alias), spec);
}

const GRAM: UnitSpec = { dimension: 'mass', baseUnit: 'g', numerator: 1, denominator: 1 };
const KILOGRAM: UnitSpec = { dimension: 'mass', baseUnit: 'g', numerator: 1000, denominator: 1 };
const MILLIGRAM: UnitSpec = { dimension: 'mass', baseUnit: 'g', numerator: 1, denominator: 1000 };
const MILLILITRE: UnitSpec = { dimension: 'volume', baseUnit: 'ml', numerator: 1, denominator: 1 };
const LITRE: UnitSpec = { dimension: 'volume', baseUnit: 'ml', numerator: 1000, denominator: 1 };
const PIECE: UnitSpec = { dimension: 'count', baseUnit: 'pcs', numerator: 1, denominator: 1 };

addAliases(GRAM, ['g', 'gram', 'grams', 'г', 'гр', 'грамм', 'грамма', 'граммов']);
addAliases(KILOGRAM, ['kg', 'кг', 'килограмм', 'килограмма', 'килограммов']);
addAliases(MILLIGRAM, ['mg', 'мг', 'миллиграмм', 'миллиграмма', 'миллиграммов']);
addAliases(MILLILITRE, ['ml', 'мл', 'milliliter', 'milliliters', 'миллилитр', 'миллилитра', 'миллилитров']);
addAliases(LITRE, ['l', 'л', 'liter', 'liters', 'литр', 'литра', 'литров']);
addAliases(PIECE, ['pc', 'pcs', 'piece', 'pieces', 'шт', 'штука', 'штуки', 'штук']);

const HOUSEHOLD_UNITS = new Set([
  'стл', 'столоваяложка', 'tbsp', 'tablespoon', 'tablespoons',
  'чл', 'чайнл', 'чайнаяложка', 'tsp', 'teaspoon', 'teaspoons',
  'стакан', 'стак', 'cup', 'cups', 'щепотка', 'pinch', 'горсть', 'handful', 'пучок', 'bunch',
]);

export function normalizeIngredientKey(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function normalizeUnitText(value: string): string {
  return value.normalize('NFKC').toLowerCase().replace(/ё/g, 'е').replace(/[\s.]+/g, '');
}

function resolveUnit(unit: string): UnitSpec | null {
  return UNIT_SPECS.get(normalizeUnitText(unit)) ?? null;
}

/** Parses a non-negative decimal or simple fraction to thousandths without floating-point rounding. */
export function parseQuantityMilli(value: unknown): number | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  if (typeof value === 'number' && !Number.isFinite(value)) return null;
  const text = String(value).trim().replace(',', '.');
  let milli: bigint | null = null;

  const decimal = /^(\d{1,9})(?:\.(\d{1,3}))?$/.exec(text);
  if (decimal) {
    const whole = BigInt(decimal[1] ?? '0');
    const fractional = BigInt((decimal[2] ?? '').padEnd(3, '0') || '0');
    milli = whole * 1000n + fractional;
  } else {
    const mixed = /^(\d{1,6})\s+(\d{1,6})\/(\d{1,6})$/.exec(text);
    const fraction = /^(\d{1,6})\/(\d{1,6})$/.exec(text);
    const numerator = mixed ? BigInt(mixed[1] ?? '0') * BigInt(mixed[3] ?? '1') + BigInt(mixed[2] ?? '0') : fraction ? BigInt(fraction[1] ?? '0') : null;
    const denominator = mixed ? BigInt(mixed[3] ?? '0') : fraction ? BigInt(fraction[2] ?? '0') : null;
    if (numerator !== null && denominator !== null && denominator > 0n) {
      const scaled = numerator * 1000n;
      if (scaled % denominator === 0n) milli = scaled / denominator;
    }
  }

  if (milli === null || milli < 0n || milli > BigInt(MAX_QUANTITY_MILLI)) return null;
  return Number(milli);
}

function toBaseMilli(quantityMilli: number, unit: UnitSpec): number | null {
  const value = BigInt(quantityMilli) * BigInt(unit.numerator);
  const divisor = BigInt(unit.denominator);
  if (value % divisor !== 0n) return null;
  const baseMilli = value / divisor;
  if (baseMilli < 0n || baseMilli > BigInt(MAX_BASE_MILLI)) return null;
  return Number(baseMilli);
}

function validIsoWithOffset(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (year < 1970 || month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) return false;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const monthDays = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const maxDay = monthDays[month - 1];
  if (maxDay === undefined || day < 1 || day > maxDay) return false;
  if (match[7] !== 'Z') {
    const offsetHour = Number(match[9]);
    const offsetMinute = Number(match[10]);
    if (offsetHour > 14 || offsetMinute > 59 || (offsetHour === 14 && offsetMinute !== 0)) return false;
  }
  return true;
}

function isEvidenceValid(evidence: ProductEvidence): boolean {
  return (
    !!evidence &&
    ['catalog', 'receipt', 'manual'].includes(evidence.sourceKind) &&
    ['verified', 'imported', 'manual'].includes(evidence.confidence) &&
    typeof evidence.sourceRef === 'string' &&
    evidence.sourceRef.trim().length > 0 &&
    typeof evidence.observedAt === 'string' &&
    validIsoWithOffset(evidence.observedAt)
  );
}

function isValidPrice(value: unknown): value is number | null | undefined {
  return value === null || value === undefined || (isKopecks(value) && value >= 0);
}

function compareUnitPrice(a: ProductCandidate, b: ProductCandidate): number {
  const aPrice = BigInt(a.priceKopecks ?? 0);
  const bPrice = BigInt(b.priceKopecks ?? 0);
  const left = aPrice * BigInt(b.packageBaseMilli);
  const right = bPrice * BigInt(a.packageBaseMilli);
  return left < right ? -1 : left > right ? 1 : 0;
}

interface PurchasePlan {
  candidate: ProductCandidate;
  packageCount: number;
  purchaseBaseMilli: number;
  excessBaseMilli: number;
  costKopecks: Kopecks;
}

function choosePurchasePlan(deficit: number, candidates: ProductCandidate[], maxPackages: number): PurchasePlan | null {
  const plans: PurchasePlan[] = [];
  for (const candidate of candidates) {
    if (candidate.priceKopecks === null) continue;
    const packageCount = Math.ceil(deficit / candidate.packageBaseMilli);
    if (!Number.isSafeInteger(packageCount) || packageCount < 1 || packageCount > maxPackages) continue;
    const purchaseBaseMilli = candidate.packageBaseMilli * packageCount;
    if (!Number.isSafeInteger(purchaseBaseMilli) || purchaseBaseMilli > MAX_BASE_MILLI) continue;
    try {
      const costKopecks = mulByInt(kopecks(candidate.priceKopecks), packageCount);
      plans.push({
        candidate,
        packageCount,
        purchaseBaseMilli,
        excessBaseMilli: purchaseBaseMilli - deficit,
        costKopecks,
      });
    } catch {
      // Invalid or out-of-domain candidate cost is excluded rather than approximated.
    }
  }

  plans.sort((a, b) => {
    if (a.costKopecks !== b.costKopecks) return a.costKopecks - b.costKopecks;
    if (a.excessBaseMilli !== b.excessBaseMilli) return a.excessBaseMilli - b.excessBaseMilli;
    const unitPriceOrder = compareUnitPrice(a.candidate, b.candidate);
    if (unitPriceOrder !== 0) return unitPriceOrder;
    if (a.packageCount !== b.packageCount) return a.packageCount - b.packageCount;
    return a.candidate.id.localeCompare(b.candidate.id);
  });
  return plans[0] ?? null;
}

function candidateSort(a: ProductCandidate, b: ProductCandidate): number {
  if (a.packageBaseMilli !== b.packageBaseMilli) return a.packageBaseMilli - b.packageBaseMilli;
  return a.id.localeCompare(b.id);
}

export function buildBasket(
  recipes: readonly RecipeInput[],
  pantry: readonly PantryItem[] = [],
  products: readonly ProductRecord[] = [],
  options: BasketOptions = {},
): BasketResult {
  const warnings = new Set<string>();
  const unresolved: UnresolvedIngredient[] = [];
  const groups = new Map<string, {
    canonicalKey: string;
    name: string;
    dimension: BasketDimension;
    baseUnit: BasketBaseUnit;
    requiredBaseMilli: number;
    recipeIds: Set<string>;
  }>();
  const pantryTotals = new Map<string, number>();
  const maxPackages = options.maxPackageCount ?? DEFAULT_MAX_PACKAGES;

  if (!Number.isSafeInteger(maxPackages) || maxPackages < 1) {
    throw new Error('maxPackageCount must be a positive safe integer');
  }
  if (options.storeId !== undefined && !options.storeId.trim()) {
    throw new Error('storeId must be a non-empty string when supplied');
  }

  for (const recipe of recipes) {
    if (!recipe || typeof recipe.id !== 'string' || !Array.isArray(recipe.ingredients)) {
      warnings.add('A recipe record was malformed and skipped.');
      continue;
    }
    for (const ingredient of recipe.ingredients) {
      const name = typeof ingredient?.name === 'string' ? ingredient.name.trim() : '';
      const canonicalKey = normalizeIngredientKey(
        typeof ingredient?.canonicalKey === 'string' && ingredient.canonicalKey.trim() ? ingredient.canonicalKey : name,
      );
      const unit = typeof ingredient?.unit === 'string' ? ingredient.unit : '';
      const quantityMilli = parseQuantityMilli(ingredient?.quantity);
      const unitSpec = resolveUnit(unit);
      const reason = !name ? 'Missing ingredient name'
        : !canonicalKey ? 'Ingredient key is empty'
          : quantityMilli === null ? 'Quantity is missing, qualitative, malformed, or too precise'
            : !unitSpec ? (HOUSEHOLD_UNITS.has(normalizeUnitText(unit)) ? 'Household unit requires manual conversion' : 'Unsupported unit')
              : null;
      if (reason !== null) {
        unresolved.push({ name, canonicalKey: canonicalKey || null, quantity: ingredient?.quantity, unit, recipeId: recipe.id, reason });
        continue;
      }
      const baseMilli = toBaseMilli(quantityMilli, unitSpec);
      if (baseMilli === null) {
        unresolved.push({ name, canonicalKey, quantity: ingredient?.quantity, unit, recipeId: recipe.id, reason: 'Quantity conversion is not exact at 0.001 base-unit precision or exceeds limits' });
        continue;
      }
      const groupKey = canonicalKey + '|' + unitSpec.dimension;
      const group = groups.get(groupKey);
      if (group) {
        const total = group.requiredBaseMilli + baseMilli;
        if (!Number.isSafeInteger(total) || total > MAX_BASE_MILLI) {
          unresolved.push({ name, canonicalKey, quantity: ingredient?.quantity, unit, recipeId: recipe.id, reason: 'Aggregated quantity exceeds the safe calculation limit' });
          continue;
        }
        group.requiredBaseMilli = total;
        group.recipeIds.add(recipe.id);
      } else {
        groups.set(groupKey, {
          canonicalKey,
          name,
          dimension: unitSpec.dimension,
          baseUnit: unitSpec.baseUnit,
          requiredBaseMilli: baseMilli,
          recipeIds: new Set([recipe.id]),
        });
      }
    }
  }

  for (const item of pantry) {
    const name = typeof item?.name === 'string' ? item.name.trim() : '';
    const canonicalKey = normalizeIngredientKey(
      typeof item?.canonicalKey === 'string' && item.canonicalKey.trim() ? item.canonicalKey : name,
    );
    const unit = typeof item?.unit === 'string' ? item.unit : '';
    const quantityMilli = parseQuantityMilli(item?.quantity);
    const unitSpec = resolveUnit(unit);
    if (!name || !canonicalKey || quantityMilli === null || !unitSpec) {
      warnings.add('One or more pantry entries could not be applied (missing name/quantity or unsupported unit).');
      continue;
    }
    const baseMilli = toBaseMilli(quantityMilli, unitSpec);
    if (baseMilli === null) {
      warnings.add('One or more pantry entries exceed exact conversion precision or calculation limits.');
      continue;
    }
    const groupKey = canonicalKey + '|' + unitSpec.dimension;
    const total = (pantryTotals.get(groupKey) ?? 0) + baseMilli;
    if (!Number.isSafeInteger(total) || total > MAX_BASE_MILLI) {
      warnings.add('Pantry quantity for an ingredient exceeded the safe calculation limit; excess entry was ignored.');
      continue;
    }
    pantryTotals.set(groupKey, total);
  }

  const productCandidatesByKey = new Map<string, ProductCandidate[]>();
  const seenProductRecords = new Set<string>();
  for (const product of products) {
    if (!product || typeof product.id !== 'string' || !product.id.trim() || typeof product.title !== 'string' || !product.title.trim()) {
      warnings.add('A product record with missing ID/title was skipped.');
      continue;
    }
    if (!isEvidenceValid(product.evidence)) {
      warnings.add('A product record without valid source/date evidence was skipped.');
      continue;
    }
    if (!isValidPrice(product.priceKopecks)) {
      warnings.add('A product record with an invalid price was skipped.');
      continue;
    }
    if (options.storeId !== undefined && product.storeId !== options.storeId) {
      warnings.add('Products from another or unspecified store were excluded by the store filter.');
      continue;
    }
    if (options.storeId === undefined && product.storeId !== undefined) {
      warnings.add('Store-specific product prices were excluded because no store was selected.');
      continue;
    }
    const canonicalKey = normalizeIngredientKey(product.canonicalKey);
    const unitSpec = resolveUnit(product.packageUnit);
    const packageQuantityMilli = parseQuantityMilli(product.packageQuantity);
    if (!canonicalKey || !unitSpec || packageQuantityMilli === null) {
      warnings.add('A product with invalid canonical key, package size, or unit was skipped.');
      continue;
    }
    const packageBaseMilli = toBaseMilli(packageQuantityMilli, unitSpec);
    if (packageBaseMilli === null || packageBaseMilli <= 0) {
      warnings.add('A product with non-positive or unrepresentable package size was skipped.');
      continue;
    }
    const duplicateKey = product.id + '|' + (product.storeId ?? '');
    if (seenProductRecords.has(duplicateKey)) {
      warnings.add('Duplicate product ID/store records were skipped after the first valid record.');
      continue;
    }
    seenProductRecords.add(duplicateKey);
    const candidate: ProductCandidate = {
      id: product.id,
      title: product.title,
      dimension: unitSpec.dimension,
      baseUnit: unitSpec.baseUnit,
      packageBaseMilli,
      priceKopecks: product.priceKopecks ?? null,
      evidence: product.evidence,
      ...(product.storeId !== undefined ? { storeId: product.storeId } : {}),
    };
    const list = productCandidatesByKey.get(canonicalKey) ?? [];
    list.push(candidate);
    productCandidatesByKey.set(canonicalKey, list);
  }

  const lines: BasketLine[] = [];
  let knownSubtotalKopecks: Kopecks = ZERO;
  let subtotalValid = true;
  const groupEntries = [...groups.values()].sort((a, b) => {
    const dimensionOrder = { mass: 0, volume: 1, count: 2 };
    return a.canonicalKey.localeCompare(b.canonicalKey) || dimensionOrder[a.dimension] - dimensionOrder[b.dimension];
  });

  for (const group of groupEntries) {
    const groupKey = group.canonicalKey + '|' + group.dimension;
    const pantryAvailableBaseMilli = pantryTotals.get(groupKey) ?? 0;
    const pantryUsedBaseMilli = Math.min(group.requiredBaseMilli, pantryAvailableBaseMilli);
    const deficitBaseMilli = group.requiredBaseMilli - pantryUsedBaseMilli;
    const pantryLeftoverBaseMilli = pantryAvailableBaseMilli - pantryUsedBaseMilli;
    const candidates = (productCandidatesByKey.get(group.canonicalKey) ?? [])
      .filter((candidate) => candidate.dimension === group.dimension)
      .sort(candidateSort);
    const pricedCandidates = candidates.filter((candidate) => candidate.priceKopecks !== null);
    const unknownPriceCandidates = candidates.filter((candidate) => candidate.priceKopecks === null);
    const lineWarnings: string[] = [];
    let status: BasketLineStatus = 'pantry-covered';
    let selectedProductId: string | null = null;
    let packageCount: number | null = 0;
    let purchaseBaseMilli: number | null = 0;
    let purchasedLeftoverBaseMilli: number | null = 0;
    let purchaseCostKopecks: Kopecks | null = ZERO;

    if (deficitBaseMilli > 0) {
      packageCount = null;
      purchaseBaseMilli = null;
      purchasedLeftoverBaseMilli = null;
      purchaseCostKopecks = null;
      if (pricedCandidates.length > 0) {
        const plan = choosePurchasePlan(deficitBaseMilli, pricedCandidates, maxPackages);
        if (plan) {
          status = 'ready';
          selectedProductId = plan.candidate.id;
          packageCount = plan.packageCount;
          purchaseBaseMilli = plan.purchaseBaseMilli;
          purchasedLeftoverBaseMilli = plan.excessBaseMilli;
          purchaseCostKopecks = plan.costKopecks;
          if (plan.candidate.evidence.confidence === 'manual') {
            lineWarnings.push('Product or price was entered manually and is not independently verified.');
          }
          try {
            knownSubtotalKopecks = add(knownSubtotalKopecks, plan.costKopecks);
          } catch {
            subtotalValid = false;
            warnings.add('The sum of known line costs exceeded the money-domain limit; a complete total is unavailable.');
          }
        } else {
          status = 'package-limit';
          lineWarnings.push('No priced package option can cover this amount within the configured package limit.');
        }
      } else if (unknownPriceCandidates.length > 0) {
        status = 'price-unknown';
        lineWarnings.push('Matching products exist, but none has a usable price.');
      } else {
        status = 'no-product';
        lineWarnings.push('No evidence-backed product match exists for this ingredient and unit dimension.');
      }
      if (unknownPriceCandidates.length > 0 && pricedCandidates.length > 0) {
        lineWarnings.push('Some matching product options have unknown prices and were not used for cost selection.');
      }
    }

    lines.push({
      canonicalKey: group.canonicalKey,
      name: group.name,
      recipeIds: [...group.recipeIds].sort(),
      dimension: group.dimension,
      baseUnit: group.baseUnit,
      requiredBaseMilli: group.requiredBaseMilli,
      pantryAvailableBaseMilli,
      pantryUsedBaseMilli,
      deficitBaseMilli,
      status,
      candidateProducts: candidates,
      selectedProductId,
      packageCount,
      purchaseBaseMilli,
      purchasedLeftoverBaseMilli,
      pantryLeftoverBaseMilli,
      purchaseCostKopecks,
      warnings: lineWarnings,
    });
  }

  const estimateComplete = subtotalValid && unresolved.length === 0 && lines.every((line) => line.status === 'ready' || line.status === 'pantry-covered');
  if (products.some((product) => product?.priceKopecks !== null && product?.priceKopecks !== undefined)) {
    warnings.add('Price freshness is not checked here; observedAt/source must be reviewed by the caller before presenting a current-price estimate.');
  }
  if (unresolved.length > 0) warnings.add('Some recipe ingredients remain unresolved and are excluded from quantity and cost totals.');
  return {
    lines,
    unresolved,
    knownSubtotalKopecks,
    estimatedTotalKopecks: estimateComplete ? knownSubtotalKopecks : null,
    estimateComplete,
    priceFreshnessChecked: false,
    warnings: [...warnings],
  };
}
