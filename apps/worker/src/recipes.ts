/**
 * AI recipe feed (swipe), saved recipes, weekly plan and the merged shopping list.
 * Text comes from a third-party model (Workers AI); products, quantities and prices are deterministic:
 * ingredients are matched to Lenta catalog items, package quantities are computed by rules, and costs
 * use the latest catalog price observation for the user's store. The model never sees or returns prices.
 */
import type { Hono } from 'hono';
import { kopecks, mulMilliHalfUp, sum } from '@lga/money';
import { nowIso } from './auth.js';
import { isRecord, readJsonBody, type AppContext, type AppEnv, type Middleware } from './app-env.js';
import {
  DEFAULT_AI_MODEL,
  FALLBACK_AI_MODEL,
  base64Bytes,
  describeDishInEnglish,
  generateDishImage,
  generateForDishes,
  generateRecipes,
  imagePrompt,
  isStaple,
  purchaseQuantityMilli,
  type AiBinding,
  type GeneratedRecipe,
  type RecipeIngredient,
} from './ai-recipes.js';
import { productStatements, PRICE_MAX_AGE_HOURS } from './catalog.js';
import { optimizeIngredientSku, type SkuOptimizationCandidate } from './recipe-product-optimizer.js';
import { optimizeRecipeBasket, type BasketCandidate, type BasketDemand } from './recipe-basket-optimizer.js';
import { CatalogError, fetchItem, fetchItems, type CatalogProduct } from './lenta-catalog.js';
import { STRONG_DISCOUNT_PERCENT, currentPromos, isOwnBrand } from './promo.js';
import { pickDishes, sameDish, type Dish, type PickInput } from './dishes.js';
import { parseMealIntent } from './meal-intent.js';

/** Hard application cap on actual text-model invocations, including fallback calls (not user batches). */
/** 9 × ~700 observed Neurons + 10 × (~104 image + ~30 description) ≈ 7,640/day, below the 10,000 free allocation estimate. */
export const AI_DAILY_CALL_LIMIT = 9;
export const RECIPES_PER_CALL = 3;
/** Image cap is shared by first-generation and regenerated images; the estimate includes English descriptions. */
export const AI_DAILY_IMAGE_LIMIT = 10;
/** Bump when the image model or prompt style changes: older photos are regenerated once and the URL changes (browser cache). */
export const IMAGE_STYLE_VERSION = 2;
/** Generation is refused while this many undecided recipes are waiting in the feed. */
const MAX_PENDING = 9;
/** Catalog searches per request (subrequest budget on Workers Free is 50). */
const MAX_RESOLVE = 12;
/** Price revalidation is bounded separately so recipe endpoints stay within Worker Free subrequest limits. */
const MAX_RECIPE_PRICE_REFRESH = 8;
/** A no-match result is retried once the catalog may have changed (but not on every page view). */
const NEGATIVE_MATCH_RETRY_HOURS = 24;

/** Dish choice (curated real dishes); indirection so tests can pin the dishes. */
export const dishProvider = {
  pick(input: PickInput): Dish[] {
    return pickDishes(input, RECIPES_PER_CALL);
  },
};

/** Keeps only recipes that are one of the requested dishes (each dish at most once). */
export function alignToDishes<T extends { title: string }>(recipes: T[], dishes: Dish[]): { kept: T[]; dropped: number } {
  if (dishes.length === 0) return { kept: recipes, dropped: 0 };
  const free = [...dishes];
  const kept: T[] = [];
  for (const r of recipes) {
    const i = free.findIndex((d) => sameDish(d.name, r.title));
    if (i >= 0) {
      free.splice(i, 1);
      kept.push(r);
    }
  }
  return { kept, dropped: recipes.length - kept.length };
}

/** Indirection so tests can supply a fake model; production uses the Workers AI binding. */
export const aiProvider = {
  get(c: AppContext): AiBinding | undefined {
    return c.env.AI as AiBinding | undefined;
  },
};

interface RecipeRow {
  id: number;
  created_at: string;
  source: string;
  title: string;
  summary: string;
  time_minutes: number;
  servings: number;
  difficulty: string;
  kcal_per_serving: number | null;
  tags_json: string;
  ingredients_json: string;
  steps_json: string;
  status: string;
  in_plan: number;
  rating: number | null;
  cover_url: string | null;
  photo_prompt: string | null;
  has_photo: number;
}

/** cover_url: photo of the first matched ingredient (a real Lenta product image; no generated pictures). */
const RECIPE_COLS = `id, created_at, source, title, summary, time_minutes, servings, difficulty, kcal_per_serving,
  tags_json, ingredients_json, steps_json, status, in_plan, rating, photo_prompt,
  EXISTS (SELECT 1 FROM recipe_images ri WHERE ri.recipe_id = recipes.id AND ri.style_version = ${IMAGE_STYLE_VERSION}) AS has_photo,
  (SELECT p.image_url FROM recipe_products rp JOIN products p ON p.product_id = rp.product_id
    WHERE rp.recipe_id = recipes.id AND p.image_url IS NOT NULL ORDER BY rp.ingredient_idx LIMIT 1) AS cover_url`;

function cardOf(r: RecipeRow) {
  const ingredients = JSON.parse(r.ingredients_json) as RecipeIngredient[];
  return {
    id: r.id,
    createdAt: r.created_at,
    title: r.title,
    summary: r.summary,
    timeMinutes: r.time_minutes,
    servings: r.servings,
    difficulty: r.difficulty,
    kcalPerServing: r.kcal_per_serving,
    tags: JSON.parse(r.tags_json) as string[],
    status: r.status,
    inPlan: r.in_plan === 1,
    rating: r.rating,
    ingredientNames: ingredients.map((i) => i.name),
    coverImageUrl: r.cover_url,
    /** Generated dish photo; the endpoint creates it on first request (daily cap), 404 → use coverImageUrl. */
    photoUrl: `/api/v1/recipes/${r.id}/image?v=${IMAGE_STYLE_VERSION}`,
    hasPhoto: r.has_photo === 1,
    model: r.source,
  };
}

const RECIPE_ID_RE = /^\d{1,12}$/;

async function loadRecipe(c: AppContext, userId: number, idText: string): Promise<RecipeRow | null> {
  if (!RECIPE_ID_RE.test(idText)) return null;
  return c.env.DB.prepare(`SELECT ${RECIPE_COLS} FROM recipes WHERE id = ?1 AND user_id = ?2`).bind(Number(idText), userId).first<RecipeRow>();
}

async function storeOf(c: AppContext, userId: number): Promise<number> {
  const row = await c.env.DB.prepare('SELECT lenta_store_id FROM users WHERE id = ?1').bind(userId).first<{ lenta_store_id: number | null }>();
  return row?.lenta_store_id ?? 10;
}

// ---------- ingredient → product matching ----------

const stem = (w: string) => w.toLowerCase().replace(/ё/g, 'е').slice(0, Math.max(3, Math.min(5, w.length - 1)));
const words = (s: string) => s.toLowerCase().replace(/ё/g, 'е').split(/[^a-zа-я0-9]+/).filter((w) => w.length >= 3);
const tokens = (s: string) => words(s);
const CHICKEN_QUERY_VARIANTS = ['куриное филе', 'куриная грудка', 'грудка куриная', 'куриное', 'куриная', 'куриный'];
const INGREDIENT_QUERY_ALIASES: Record<string, string[]> = {
  'куриное филе': ['куриная грудка', 'грудка куриная'],
  'грудка куриная': ['куриное филе', 'филе куриное'],
  'курица': CHICKEN_QUERY_VARIANTS,
  'курицы': CHICKEN_QUERY_VARIANTS,
  'курицу': CHICKEN_QUERY_VARIANTS,
  'куриный': CHICKEN_QUERY_VARIANTS,
  'куриная': CHICKEN_QUERY_VARIANTS,
  'куриное': CHICKEN_QUERY_VARIANTS,
  'куриным': CHICKEN_QUERY_VARIANTS,
  'куриных': CHICKEN_QUERY_VARIANTS,
  'фарш говяжий': ['говяжий фарш'],
  'говяжий фарш': ['фарш говяжий'],
  'помидор': ['томат', 'помидоры', 'томаты'],
  'помидоры': ['томат', 'помидор', 'томаты'],
  'лук репчатый': ['репчатый лук'],
  'репчатый лук': ['лук репчатый'],
  'яйцо': ['яйца куриные', 'яйцо куриное'],
  'картофель': ['картошка'],
};

/** Guard against lexical matches from non-food catalog categories, notably pet food. */
const NON_FOOD_CONTEXT_PREFIXES = ['корм', 'кош', 'собак', 'собач', 'зоотовар', 'питом', 'наполн', 'животн'];


const explicitPercent = (text: string): number | null => {
  const match = /(\d+(?:[.,]\d+)?)\s*%/.exec(text);
  return match ? Number(match[1]!.replace(',', '.')) : null;
};

/** Required modifiers are checked against the product name; a broad search query cannot erase them. */
function ingredientAttributesCompatible(query: string, ingredientName: string, productName: string): boolean {
  const qPercent = explicitPercent(query);
  const iPercent = explicitPercent(ingredientName);
  if (qPercent !== null && iPercent !== null && qPercent !== iPercent) return false;
  const requiredPercent = iPercent ?? qPercent;
  if (requiredPercent !== null && explicitPercent(productName) !== requiredPercent) return false;

  const requiredText = (query + ' ' + ingredientName).toLowerCase().replace(/ё/g, 'е');
  const productText = productName.toLowerCase().replace(/ё/g, 'е');
  const productTokens = productText.split(/[^a-zа-я0-9%]+/).filter(Boolean);
  const hasPrefix = (prefix: string) => productTokens.some((token) => token.startsWith(prefix));
  const hasPhrase = (phrase: string) => productText.includes(phrase);
  const rules: { pattern: RegExp; matches: () => boolean }[] = [
    { pattern: /(?:^|\s)без\s+лактоз/, matches: () => hasPhrase('без лактоз') || hasPrefix('безлактоз') },
    { pattern: /(?:^|\s)безлактоз/, matches: () => hasPrefix('безлактоз') },
    { pattern: /(?:^|\s)без\s+глютен/, matches: () => hasPhrase('без глютен') || hasPrefix('безглютен') },
    { pattern: /(?:^|\s)безглютен/, matches: () => hasPrefix('безглютен') },
    { pattern: /(?:^|\s)без\s+сахар/, matches: () => hasPhrase('без сахар') || hasPrefix('безсахар') },
    { pattern: /(?:^|\s)безсахар/, matches: () => hasPrefix('безсахар') },
    { pattern: /(?:^|\s)без\s+сол/, matches: () => hasPhrase('без сол') || hasPrefix('бессол') || hasPrefix('безсол') },
    { pattern: /(?:^|\s)растительн(?:ое|ый|ая)\s+(?:молок|сливк)/, matches: () => hasPrefix('раститель') },
    { pattern: /(?:^|\s)обезжир/, matches: () => hasPrefix('обезжир') },
    { pattern: /(?:^|\s)веган/, matches: () => hasPrefix('веган') },
  ];
  return rules.every((rule) => !rule.pattern.test(requiredText) || rule.matches());
}

function relevanceForPhrase(query: string, productName: string): number {
  const queryStems = [...new Set(words(query).map(stem))];
  if (!queryStems.length) return 0;
  const productTokens = tokens(productName);
  const hits = queryStems.filter((s) => productTokens.some((token) => token.startsWith(s))).length;
  return queryStems.length > 1 && hits < 2 ? 0 : hits;
}

export function productNameRelevance(query: string, productName: string, ingredientName = query): number {
  if (tokens(productName).some((token) => NON_FOOD_CONTEXT_PREFIXES.some((prefix) => token.startsWith(prefix)))) return 0;
  if (!ingredientAttributesCompatible(query, ingredientName, productName)) return 0;
  const normalized = query.toLowerCase().replace(/ё/g, 'е').trim().split(' ').filter(Boolean).join(' ');
  const variants = [normalized, ...(INGREDIENT_QUERY_ALIASES[normalized] ?? [])];
  return Math.max(...variants.map((q) => relevanceForPhrase(q, productName)));
}
export function pickProduct(query: string, items: CatalogProduct[], ingredientName = query): CatalogProduct | null {
  let best: CatalogProduct | null = null;
  let bestScore = 0;
  for (const p of items) {
    if (!p.inStock) continue;
    const relevance = productNameRelevance(query, p.name, ingredientName);
    if (relevance === 0) continue;
    const score = relevance * 100 + (isOwnBrand(p.name) ? 10 : 0) + Math.trunc(Math.min(p.discountPercent ?? 0, 50) / 10);
    if (score > bestScore) { best = p; bestScore = score; }
  }
  return best;
}
const needsProduct = (i: RecipeIngredient) => i.unit !== 'по вкусу' && !isStaple(i.name);

/** Resolves still-unmatched ingredients against the catalog (bounded per request) and records the result. */
async function resolveIngredients(
  c: AppContext,
  userId: number,
  recipeId: number,
  ingredients: RecipeIngredient[],
  limit = MAX_RESOLVE,
): Promise<number> {
  const db = c.env.DB;
  const storeId = await storeOf(c, userId);
  // Product resolution is store-specific; re-resolve when the selected store changes.
  const done = new Set(
    (await db.prepare('SELECT ingredient_idx FROM recipe_products WHERE recipe_id = ?1 AND resolved_store_id = ?2 AND (product_id IS NOT NULL OR resolved_at >= ?3)').bind(recipeId, storeId, nowIso(Date.now() - NEGATIVE_MATCH_RETRY_HOURS * 3600000)).all<{ ingredient_idx: number }>()).results.map((r) => r.ingredient_idx),
  );
  const todo = ingredients.map((ing, idx) => ({ ing, idx })).filter(({ ing, idx }) => needsProduct(ing) && !ing.optional && !done.has(idx)).slice(0, Math.max(0, limit));
  if (todo.length === 0) return 0;
  const results = await Promise.allSettled(todo.map(({ ing }) => fetchItems(storeId, { query: ing.searchQuery, offset: 0, limit: 8 })));
  const now = nowIso();
  const stmts: D1PreparedStatement[] = [];
  results.forEach((r, k) => {
    if (r.status !== 'fulfilled') return; // transient upstream error: retried on the next view
    const { ing, idx } = todo[k]!;
    const p = pickProduct(ing.searchQuery, r.value.items, ing.name) ?? pickProduct(ing.name, r.value.items, ing.name);
    if (p) stmts.push(...productStatements(c, p, storeId, now));
    stmts.push(
      db
        .prepare(
          `INSERT INTO recipe_products (recipe_id, ingredient_idx, product_id, quantity_milli, resolved_at, resolved_store_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
           ON CONFLICT(recipe_id, ingredient_idx) DO UPDATE SET product_id = excluded.product_id,
             quantity_milli = excluded.quantity_milli, resolved_at = excluded.resolved_at, resolved_store_id = excluded.resolved_store_id`,
        )
        .bind(recipeId, idx, p?.id ?? null, p ? (purchaseQuantityMilli(ing, p) || null) : null, now, storeId),
    );
  });
  if (stmts.length > 0) await db.batch(stmts);
  return todo.length;
}


/** Refresh stale price observations for already-resolved recipe SKUs; failures leave the last price visible but stale. */
async function refreshRecipeProductPrices(c: AppContext, userId: number, recipeId?: number): Promise<number> {
  const db = c.env.DB;
  const storeId = await storeOf(c, userId);
  const staleBefore = nowIso(Date.now() - PRICE_MAX_AGE_HOURS * 3600000);
  const detailSql = `SELECT DISTINCT rp.product_id FROM recipe_products rp JOIN recipes r ON r.id = rp.recipe_id
    WHERE r.user_id = ?1 AND r.id = ?2 AND rp.resolved_store_id = ?3 AND rp.product_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM price_observations o WHERE o.product_id = rp.product_id AND o.store_id = ?3 AND o.observed_at >= ?4)
    ORDER BY rp.product_id LIMIT ?5`;
  const planSql = `SELECT DISTINCT rp.product_id FROM recipe_products rp JOIN recipes r ON r.id = rp.recipe_id
    WHERE r.user_id = ?1 AND r.in_plan = 1 AND rp.resolved_store_id = ?2 AND rp.product_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM price_observations o WHERE o.product_id = rp.product_id AND o.store_id = ?2 AND o.observed_at >= ?3)
    ORDER BY rp.product_id LIMIT ?4`;
  const rows = recipeId === undefined
    ? (await db.prepare(planSql).bind(userId, storeId, staleBefore, MAX_RECIPE_PRICE_REFRESH).all<{ product_id: string }>()).results
    : (await db.prepare(detailSql).bind(userId, recipeId, storeId, staleBefore, MAX_RECIPE_PRICE_REFRESH).all<{ product_id: string }>()).results;
  const ids = rows.map((r) => r.product_id);
  if (ids.length === 0) return 0;
  const fetched = await Promise.allSettled(ids.map((id) => fetchItem(storeId, id)));
  const now = nowIso();
  const statements = fetched.flatMap((r) => r.status === 'fulfilled' && r.value ? productStatements(c, r.value, storeId, now) : []);
  if (statements.length > 0) await db.batch(statements);
  return fetched.filter((r) => r.status === 'fulfilled' && r.value !== null).length;
}

interface MatchRow {
  recipe_id: number;
  ingredient_idx: number;
  resolved_store_id: number | null;
  product_id: string | null;
  quantity_milli: number | null;
  name: string | null;
  image_url: string | null;
  is_weight: number | null;
  package_label: string | null;
  gross_grams: number | null;
  unit_price_kop: number | null;
  unit_regular_kop: number | null;
  in_stock: number | null;
  observed_at: string | null;
}

const MATCH_SQL = (where: string) => `
  SELECT rp.recipe_id, rp.ingredient_idx, rp.resolved_store_id, rp.product_id, rp.quantity_milli, p.name, p.image_url, p.is_weight,
         p.package_label, p.gross_grams, o.unit_price_kop, o.unit_regular_kop, o.in_stock, o.observed_at
  FROM recipe_products rp
  JOIN recipes r ON r.id = rp.recipe_id
  JOIN users u ON u.id = r.user_id
  LEFT JOIN products p ON p.product_id = rp.product_id
  LEFT JOIN price_observations o ON o.id = (
    SELECT id FROM price_observations WHERE product_id = rp.product_id AND store_id = COALESCE(u.lenta_store_id, 10)
    ORDER BY observed_at DESC, id DESC LIMIT 1)
  WHERE ${where}
    AND rp.resolved_store_id = COALESCE(u.lenta_store_id, 10)
  ORDER BY rp.recipe_id, rp.ingredient_idx`;

/** Display-only discount percent (truncated); money itself is always computed from integer kopecks. */
export function discountOf(unit: number | null, regular: number | null): number | null {
  if (unit === null || regular === null || regular <= unit || regular <= 0) return null;
  const pct = Math.trunc(((regular - unit) * 100) / regular);
  return pct >= 1 ? pct : null;
}

/** Savings of one line versus the regular price (integer kopecks, half-up), 0 without a discount. */
export function lineSavingsKop(unit: number | null, regular: number | null, quantityMilli: number | null): number {
  if (unit === null || regular === null || !quantityMilli || regular <= unit) return 0;
  return mulMilliHalfUp(kopecks(regular - unit), quantityMilli);
}

function productOf(m: MatchRow) {
  if (!m.product_id || m.name === null) return null;
  const priceIsStale = m.observed_at === null || m.observed_at < nowIso(Date.now() - PRICE_MAX_AGE_HOURS * 3600000);
  return {
    productId: m.product_id,
    name: m.name,
    imageUrl: m.image_url,
    isWeight: m.is_weight === 1,
    packageLabel: m.package_label,
    grossGrams: m.gross_grams,
    unitPriceKop: m.unit_price_kop,
    unitRegularPriceKop: m.unit_regular_kop,
    isOwnBrand: isOwnBrand(m.name),
    discountPercent: priceIsStale ? null : discountOf(m.unit_price_kop, m.unit_regular_kop),
    inStock: m.in_stock === null ? null : m.in_stock === 1,
    priceObservedAt: m.observed_at,
    priceIsStale,
  };
}

async function recipeDetail(c: AppContext, userId: number, row: RecipeRow) {
  const ingredients = JSON.parse(row.ingredients_json) as RecipeIngredient[];
  await resolveIngredients(c, userId, row.id, ingredients);
  await refreshRecipeProductPrices(c, userId, row.id);
  const matches = (await c.env.DB.prepare(MATCH_SQL('rp.recipe_id = ?1')).bind(row.id).all<MatchRow>()).results;
  const byIdx = new Map(matches.map((m) => [m.ingredient_idx, m]));
  const lines = ingredients.map((ing, idx) => {
    const m = byIdx.get(idx);
    const product = m ? productOf(m) : null;
    const quantityMilli = product ? m!.quantity_milli : null;
    const lineKop = product && product.unitPriceKop !== null && quantityMilli ? mulMilliHalfUp(kopecks(product.unitPriceKop), quantityMilli) : null;
    return {
      idx,
      ...ing,
      atHome: !needsProduct(ing),
      matchState: !needsProduct(ing) ? 'not_needed' : ing.optional ? 'optional' : !m ? 'pending' : !product ? 'not_found' : !quantityMilli ? 'quantity_unknown' : 'matched',
      product,
      quantityMilli,
      lineEstimateKop: lineKop,
      lineSavingsKop: product && !product.priceIsStale ? lineSavingsKop(product.unitPriceKop, product.unitRegularPriceKop, quantityMilli) : 0,
      // Staples («обычно есть дома») are bought only on explicit request (POST …/ingredients/:idx/to-basket).
      inBasketPlan: !!product && !ing.optional && needsProduct(ing),
    };
  });
  const estimateLines = lines.filter((l) => !l.optional && needsProduct(l));
  const pricedToBuy = estimateLines.filter((l) => l.lineEstimateKop !== null);
  const unpricedCount = estimateLines.length - pricedToBuy.length;
  const stalePriceCount = estimateLines.filter((l) => l.product?.priceIsStale && l.product.unitPriceKop !== null).length;
  return {
    recipe: { ...cardOf(row), steps: JSON.parse(row.steps_json) as string[] },
    ingredients: lines,
    totalEstimateKop: sum(pricedToBuy.map((l) => kopecks(l.lineEstimateKop as number))),
    estimateCoverage: estimateLines.length === 0 ? 'none' : unpricedCount === 0 ? 'complete' : pricedToBuy.length === 0 ? 'none' : 'partial',
    unpricedCount,
    stalePriceCount,
    savingsKop: sum(pricedToBuy.map((l) => kopecks(l.lineSavingsKop))),
    ownBrandCount: pricedToBuy.filter((l) => l.product?.isOwnBrand).length,
    promoCount: pricedToBuy.filter((l) => (l.product?.discountPercent ?? 0) > 0).length,
    pendingCount: lines.filter((l) => l.matchState === 'pending').length,
    notFoundCount: lines.filter((l) => l.matchState === 'not_found').length,
    priceSource: 'Цены из каталога Ленты для вашего магазина; количество — ближайшая упаковка, округлённая вверх',
  };
}

// ---------- plan merge ----------

type Need = { productId: string; product: NonNullable<ReturnType<typeof productOf>>; ings: RecipeIngredient[]; summedMilli: number; quantityUnknown: boolean; recipes: Set<number> };

/** Same product from several recipes: sum the amounts in grams/ml when units allow, then round up to packs once. */
export function mergedQuantityMilli(n: Pick<Need, 'ings' | 'summedMilli'> & { quantityUnknown?: boolean; product: { isWeight: boolean; packageLabel: string | null; grossGrams: number | null } }): number {
  if (n.quantityUnknown || n.ings.length === 0) return 0;
  const mass = n.ings.every((i) => i.unit === 'г' || i.unit === 'кг');
  const vol = n.ings.every((i) => i.unit === 'мл' || i.unit === 'л');
  const pcs = n.ings.every((i) => i.unit === 'шт');
  if (mass) return purchaseQuantityMilli({ unit: 'г', amount: n.ings.reduce((a, i) => a + (i.amount ?? 0) * (i.unit === 'кг' ? 1000 : 1), 0) }, n.product);
  if (vol) return purchaseQuantityMilli({ unit: 'мл', amount: n.ings.reduce((a, i) => a + (i.amount ?? 0) * (i.unit === 'л' ? 1000 : 1), 0) }, n.product);
  if (pcs) return purchaseQuantityMilli({ unit: 'шт', amount: n.ings.reduce((a, i) => a + (i.amount ?? 0), 0) }, n.product);
  // Mixed or incompatible units cannot be safely combined; keep the line unpriced.
  return 0;
}

async function planView(c: AppContext, userId: number) {
  const db = c.env.DB;
  const plan = (await db.prepare(`SELECT ${RECIPE_COLS} FROM recipes WHERE user_id = ?1 AND in_plan = 1 ORDER BY decided_at, id`).bind(userId).all<RecipeRow>())
    .results;
  // Resolve a bounded number of pending ingredients per request (shared catalog budget).
  let budget = MAX_RESOLVE;
  for (const r of plan) {
    if (budget <= 0) break;
    budget -= await resolveIngredients(c, userId, r.id, JSON.parse(r.ingredients_json) as RecipeIngredient[], budget);
  }
  await refreshRecipeProductPrices(c, userId);
  const matches = plan.length
    ? (await db.prepare(MATCH_SQL('r.user_id = ?1 AND r.in_plan = 1')).bind(userId).all<MatchRow>()).results
    : [];
  const ingsOf = new Map(plan.map((r) => [r.id, JSON.parse(r.ingredients_json) as RecipeIngredient[]]));
  const needs = new Map<string, Need>();
  let pending = 0;
  for (const r of plan) {
    const ings = ingsOf.get(r.id)!;
    const resolved = new Set(matches.filter((m) => m.recipe_id === r.id).map((m) => m.ingredient_idx));
    pending += ings.filter((i, idx) => needsProduct(i) && !i.optional && !resolved.has(idx)).length;
  }
  for (const m of matches) {
    const ing = ingsOf.get(m.recipe_id)?.[m.ingredient_idx];
    const product = productOf(m);
    if (!ing || !product || ing.optional || !needsProduct(ing)) continue;
    const n = needs.get(product.productId) ?? { productId: product.productId, product, ings: [], summedMilli: 0, quantityUnknown: false, recipes: new Set<number>() };
    n.ings.push(ing);
    n.summedMilli += m.quantity_milli ?? 0;
    n.quantityUnknown ||= !m.quantity_milli;
    n.recipes.add(m.recipe_id);
    needs.set(product.productId, n);
  }
  const items = [...needs.values()].map((n) => {
    const calculatedQuantityMilli = mergedQuantityMilli(n);
    const quantityMilli = calculatedQuantityMilli > 0 ? calculatedQuantityMilli : null;
    const unit = n.product.unitPriceKop;
    return {
      ...n.product,
      quantityMilli,
      quantityUnknown: quantityMilli === null,
      lineEstimateKop: unit === null || quantityMilli === null ? null : mulMilliHalfUp(kopecks(unit), quantityMilli),
      lineSavingsKop: quantityMilli === null || n.product.priceIsStale ? 0 : lineSavingsKop(unit, n.product.unitRegularPriceKop, quantityMilli),
      forRecipes: [...n.recipes],
      ingredientNames: [...new Set(n.ings.map((i) => i.name))],
    };
  });
  // Global package preview: uses only already-resolved recipe SKUs and their existing price observations.
  // This is preview-only; it does not search the catalog or write new price observations.
  const globalDemands: BasketDemand[] = [];
  const globalCandidates: Record<string, BasketCandidate[]> = {};
  const canonicalKey = (ing: RecipeIngredient) => (ing.searchQuery || ing.name).toLocaleLowerCase('ru').replace(/[\s\p{P}]+/gu, '');
  for (const r of plan) {
    const ingredients = ingsOf.get(r.id)!;
    for (let idx = 0; idx < ingredients.length; idx++) {
      const ing = ingredients[idx]!;
      if (ing.optional || !needsProduct(ing) || ing.amount === null) continue;
      let amount: number | null = null, unit: BasketDemand['unit'] | null = null;
      if (ing.unit === 'г') { amount = ing.amount; unit = 'g'; }
      else if (ing.unit === 'кг') { amount = ing.amount * 1000; unit = 'g'; }
      else if (ing.unit === 'мл') { amount = ing.amount; unit = 'ml'; }
      else if (ing.unit === 'л') { amount = ing.amount * 1000; unit = 'ml'; }
      else if (ing.unit === 'шт') { amount = ing.amount; unit = 'piece'; }
      if (amount === null || !unit || !Number.isFinite(amount) || amount <= 0) continue;
      const key = canonicalKey(ing);
      globalDemands.push({ ingredientKey: key, ingredientName: ing.name, requiredAmount: amount, unit, recipeIds: [String(r.id)] });
      const m = matches.find((x) => x.recipe_id === r.id && x.ingredient_idx === idx);
      if (!m || !m.product_id || !m.name || m.in_stock !== 1) continue;
      // Never turn a missing catalog price into a synthetic zero-cost SKU.
      if (m.unit_price_kop === null || !Number.isSafeInteger(m.unit_price_kop) || m.unit_price_kop < 0) continue;
      const product = {
        id: m.product_id, name: m.name, imageUrl: m.image_url, imageLargeUrl: m.image_url,
        isWeight: m.is_weight === 1, packageLabel: m.package_label, grossGrams: m.gross_grams,
        unitPriceKop: m.unit_price_kop, unitRegularPriceKop: m.unit_regular_kop ?? m.unit_price_kop,
        packPriceKop: m.unit_price_kop, discountPercent: discountOf(m.unit_price_kop, m.unit_regular_kop),
        isPromo: (m.unit_regular_kop ?? 0) > (m.unit_price_kop ?? 0), isLoyaltyPrice: false,
        inStock: m.in_stock === 1, categoryId: 0,
      } as CatalogProduct;
      const candidate: BasketCandidate = { product, observedAt: m.observed_at, priceIsStale: m.observed_at === null || m.observed_at < nowIso(Date.now() - PRICE_MAX_AGE_HOURS * 3600000), relevance: 1 };
      const list = globalCandidates[key] ?? (globalCandidates[key] = []);
      const previous = list.find((x) => x.product.id === product.id);
      if (!previous) list.push(candidate);
      else if ((candidate.observedAt ?? '') > (previous.observedAt ?? '')) list[list.indexOf(previous)] = candidate;
    }
  }
  const globalOptimization = optimizeRecipeBasket({ demands: globalDemands, candidatesByIngredient: globalCandidates, now: nowIso(), maxPriceAgeHours: PRICE_MAX_AGE_HOURS, maxCandidates: 12, maxExtraPacks: 1, maxNodes: 12000 });
  const atHome = [...new Set(plan.flatMap((r) => ingsOf.get(r.id)!.filter((i) => !needsProduct(i)).map((i) => i.name)))];
  const pricedItems = items.filter((i) => i.lineEstimateKop !== null);
  const notFoundCount = matches.filter((m) => {
    const ing = ingsOf.get(m.recipe_id)?.[m.ingredient_idx];
    return !!ing && !ing.optional && needsProduct(ing) && !m.product_id;
  }).length;
  const unpricedCount = items.length - pricedItems.length + notFoundCount + pending;
  const stalePriceCount = items.filter((i) => i.priceIsStale && i.unitPriceKop !== null).length;
  return {
    recipes: plan.map(cardOf),
    items,
    totalEstimateKop: sum(pricedItems.map((i) => kopecks(i.lineEstimateKop as number))),
    estimateCoverage: items.length === 0 ? 'none' : unpricedCount === 0 ? 'complete' : pricedItems.length === 0 ? 'none' : 'partial',
    unpricedCount,
    stalePriceCount,
    savingsKop: sum(pricedItems.map((i) => kopecks(i.lineSavingsKop))),
    ownBrandCount: pricedItems.filter((i) => i.isOwnBrand).length,
    promoCount: pricedItems.filter((i) => (i.discountPercent ?? 0) > 0).length,
    pendingCount: pending,
    notFoundCount,
    quantityUnknownCount: items.filter((i) => i.quantityUnknown).length,
    atHome,
    globalOptimization,
  };
}

// ---------- event log (basis of the «Для Ленты» metrics) ----------

type EventType = 'recipes_generated' | 'recipe_liked' | 'recipe_disliked' | 'recipe_to_basket' | 'plan_to_basket' | 'ingredient_to_basket' | 'substitution';
interface EventStats { items?: number; amountKop?: number; ownBrandItems?: number; promoItems?: number; savingsKop?: number }

async function logEvent(c: AppContext, userId: number, type: EventType, recipeId: number | null, st: EventStats = {}): Promise<void> {
  try {
    await c.env.DB.prepare(
      `INSERT INTO events (user_id, at, type, recipe_id, items, amount_kop, own_brand_items, promo_items, savings_kop)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
    )
      .bind(userId, nowIso(), type, recipeId, st.items ?? 0, st.amountKop ?? 0, st.ownBrandItems ?? 0, st.promoItems ?? 0, st.savingsKop ?? 0)
      .run();
  } catch (e) {
    console.warn('events.log failed', type, e instanceof Error ? e.message : e); // metrics must never break the user action
  }
}

/** a × 100 / b as a display-only integer percent (half-up); null when b = 0. */
const pctOf = (a: number, b: number): number | null => (b > 0 ? Math.trunc((a * 200 + b) / (b * 2)) : null);

async function insights(c: AppContext, userId: number) {
  const db = c.env.DB;
  const [byType, recipesToBasket, liked] = await db.batch([
    db
      .prepare(
        `SELECT type, COUNT(*) AS n, COALESCE(SUM(items), 0) AS items, COALESCE(SUM(amount_kop), 0) AS amount,
                COALESCE(SUM(own_brand_items), 0) AS own, COALESCE(SUM(promo_items), 0) AS promo, COALESCE(SUM(savings_kop), 0) AS savings,
                MIN(at) AS first_at
         FROM events WHERE user_id = ?1 GROUP BY type`,
      )
      .bind(userId),
    db.prepare(`SELECT COUNT(DISTINCT recipe_id) AS n FROM events WHERE user_id = ?1 AND type = 'recipe_to_basket'`).bind(userId),
    db.prepare(`SELECT COUNT(*) AS n FROM recipes WHERE user_id = ?1 AND status = 'liked'`).bind(userId),
  ]);
  type Row = { type: EventType; n: number; items: number; amount: number; own: number; promo: number; savings: number; first_at: string };
  const rows = (byType?.results ?? []) as Row[];
  const get = (t: EventType) => rows.find((r) => r.type === t) ?? { type: t, n: 0, items: 0, amount: 0, own: 0, promo: 0, savings: 0, first_at: null };
  const gen = get('recipes_generated');
  const likes = get('recipe_liked');
  const dislikes = get('recipe_disliked');
  const baskets = [get('recipe_to_basket'), get('plan_to_basket')];
  const basketEvents = baskets.reduce((a, r) => a + r.n, 0);
  const basketItems = baskets.reduce((a, r) => a + r.items, 0);
  const basketAmount = baskets.reduce((a, r) => a + r.amount, 0);
  const ownItems = baskets.reduce((a, r) => a + r.own, 0);
  const promoItems = baskets.reduce((a, r) => a + r.promo, 0);
  const savings = baskets.reduce((a, r) => a + r.savings, 0);
  const distinctToBasket = ((recipesToBasket?.results[0] as { n: number } | undefined)?.n ?? 0);
  const likedNow = ((liked?.results[0] as { n: number } | undefined)?.n ?? 0);
  const firstAt = rows.map((r) => r.first_at).filter(Boolean).sort()[0] ?? null;
  return {
    since: firstAt,
    recipesGenerated: gen.items,
    swipes: likes.n + dislikes.n,
    likes: likes.n,
    likeRatePercent: pctOf(likes.n, likes.n + dislikes.n),
    likedRecipes: likedNow,
    recipesAddedToBasket: distinctToBasket,
    recipeToBasketPercent: pctOf(distinctToBasket, likedNow),
    basketActions: basketEvents,
    itemsAddedFromRecipes: basketItems,
    amountAddedFromRecipesKop: basketAmount,
    averageRecipeBasketKop: basketEvents > 0 ? Math.trunc((basketAmount * 2 + basketEvents) / (basketEvents * 2)) : null,
    ownBrandSharePercent: pctOf(ownItems, basketItems),
    promoSharePercent: pctOf(promoItems, basketItems),
    customerSavingsKop: savings,
    extraItems: get('ingredient_to_basket').n,
    substitutions: get('substitution').n,
    note: 'Данные этого аккаунта (демо). В пилоте те же метрики считаются по группе покупателей и сравниваются с контрольной группой.',
  };
}

/** Basket gets at least the needed amount (MAX, so pressing twice does not double). */
async function addToBasket(c: AppContext, userId: number, items: { productId: string; quantityMilli: number }[]) {
  const now = nowIso();
  const db = c.env.DB;
  if (items.length === 0) return 0;
  const storeId = await storeOf(c, userId);
  await db.batch(
    items.map((i) =>
      db
        .prepare(
          `INSERT INTO basket_items (user_id, product_id, quantity_milli, added_at, updated_at, store_id) VALUES (?1, ?2, ?3, ?4, ?4, ?5)
           ON CONFLICT(user_id, product_id, store_id) DO UPDATE SET quantity_milli = MAX(basket_items.quantity_milli, excluded.quantity_milli),
             updated_at = excluded.updated_at, store_id = excluded.store_id`,
        )
        .bind(userId, i.productId, Math.min(i.quantityMilli, 1_000_000), now, storeId),
    ),
  );
  return items.length;
}

// ---------- AI usage ----------

async function contextFor(c: AppContext, userId: number) {
  const db = c.env.DB;
  let promoProducts: string[] = [];
  let allPromos: string[] = [];
  try {
    // A rotating handful (not the whole list), so recipes are not stuffed with promo items.
    allPromos = (await currentPromos(c, await storeOf(c, userId))).map((p) => p.shortName);
    const start = allPromos.length > 0 ? Date.now() % allPromos.length : 0;
    promoProducts = [...allPromos.slice(start), ...allPromos.slice(0, start)].slice(0, 6);
  } catch (e) {
    console.warn('promos unavailable', e instanceof Error ? e.message : e); // recipes still work without promos
  }
  const [freq, liked, disliked, recent, prefs] = await db.batch([
    db
      .prepare(
        `SELECT l.name, COUNT(*) AS n FROM receipt_lines l JOIN receipts r ON r.id = l.receipt_id
         WHERE r.user_id = ?1 GROUP BY l.product_id ORDER BY n DESC LIMIT 25`,
      )
      .bind(userId),
    db.prepare(`SELECT title FROM recipes WHERE user_id = ?1 AND status = 'liked' ORDER BY COALESCE(rating, 3) DESC, decided_at DESC LIMIT 10`).bind(userId),
    db.prepare(`SELECT title FROM recipes WHERE user_id = ?1 AND status = 'disliked' ORDER BY decided_at DESC LIMIT 50`).bind(userId),
    db.prepare('SELECT title FROM recipes WHERE user_id = ?1 ORDER BY id DESC LIMIT 30').bind(userId),
    db.prepare('SELECT food_notes, servings FROM user_preferences WHERE user_id = ?1').bind(userId),
  ]);
  const titles = (r: D1Result | undefined) => ((r?.results ?? []) as { title: string }[]).map((x) => x.title);
  const p = prefs?.results[0] as { food_notes: string; servings: number } | undefined;
  return {
    // Receipt names are long ("Молоко NEO 0,5%, 950г"): keep the first words only — no prices are sent.
    frequentProducts: ((freq?.results ?? []) as { name: string }[]).map((x) => x.name.split(/[,(]/)[0]!.trim().split(/\s+/).slice(0, 3).join(' ')),
    liked: titles(liked),
    disliked: titles(disliked),
    avoidTitles: titles(recent),
    foodNotes: p?.food_notes ?? '',
    servings: p?.servings ?? 2,
    promoProducts,
    dishes: dishProvider
      .pick({ recent: titles(recent), disliked: titles(disliked), liked: titles(liked), promos: allPromos, random: Math.random })
      .map((d) => ({ name: d.name, airfryer: !!d.airfryer })),
    count: RECIPES_PER_CALL,
  };
}

async function insertRecipes(c: AppContext, userId: number, model: string, list: GeneratedRecipe[]): Promise<number[]> {
  const now = nowIso();
  const db = c.env.DB;
  if (list.length === 0) return [];
  const res = await db.batch(
    list.map((r) =>
      db
        .prepare(
          `INSERT INTO recipes (user_id, created_at, source, title, summary, time_minutes, servings, difficulty, kcal_per_serving,
             tags_json, ingredients_json, steps_json, photo_prompt) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13) RETURNING id`,
        )
        .bind(
          userId,
          now,
          model,
          r.title,
          r.summary,
          r.timeMinutes,
          r.servings,
          r.difficulty,
          r.kcalPerServing,
          JSON.stringify(r.tags),
          JSON.stringify(r.ingredients),
          JSON.stringify(r.steps),
          r.photoPrompt,
        ),
    ),
  );
  return res.map((r) => (r.results[0] as { id: number }).id);
}

/** Creates the dish photo once (daily cap reserved first). Returns true, or the reason it cannot be made now. */
/** Atomically reserve actual model invocations. Fallback calls consume the same daily budget. */
async function reserveAiCalls(db: D1Database, day: string, count: number): Promise<boolean> {
  const reserved = await db.prepare(
    `INSERT INTO ai_usage (day, calls) VALUES (?1, ?2)
     ON CONFLICT(day) DO UPDATE SET calls = ai_usage.calls + excluded.calls
     WHERE ai_usage.calls <= ?3 RETURNING calls`,
  ).bind(day, count, AI_DAILY_CALL_LIMIT - count).first<{ calls: number }>();
  return !!reserved;
}

async function ensureImage(
  c: AppContext,
  row: Pick<RecipeRow, 'id' | 'title' | 'photo_prompt'> & { summary?: string; ingredients_json?: string },
): Promise<true | string> {
  const db = c.env.DB;
  const ai = aiProvider.get(c);
  if (!ai) return 'ai_not_configured';
  const have = await db.prepare('SELECT 1 AS x FROM recipe_images WHERE recipe_id = ?1 AND style_version = ?2').bind(row.id, IMAGE_STYLE_VERSION).first();
  if (have) return true;
  const day = nowIso().slice(0, 10);
  const reserved = await db
    .prepare(
      `INSERT INTO ai_usage (day, calls, images) VALUES (?1, 0, 1)
       ON CONFLICT(day) DO UPDATE SET images = ai_usage.images + 1 WHERE ai_usage.images < ?2 RETURNING images`,
    )
    .bind(day, AI_DAILY_IMAGE_LIMIT)
    .first();
  if (!reserved) return 'daily_image_limit';
  const t0 = Date.now();
  try {
    let photoPrompt = row.photo_prompt;
    if (!photoPrompt && row.ingredients_json) {
      // Older recipes have only a Russian title, which the image model cannot read → describe the dish in English first.
      const ings = JSON.parse(row.ingredients_json) as RecipeIngredient[];
      photoPrompt = await describeDishInEnglish(ai, { title: row.title, summary: row.summary ?? '', ingredientNames: ings.map((i) => i.name) });
      if (photoPrompt) await db.prepare('UPDATE recipes SET photo_prompt = ?1 WHERE id = ?2').bind(photoPrompt, row.id).run();
    }
    const prompt = imagePrompt({ title: row.title, photoPrompt });
    const img = await generateDishImage(ai, prompt);
    await db
      .prepare(
        `INSERT INTO recipe_images (recipe_id, created_at, model, mime, data_b64, style_version) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(recipe_id) DO UPDATE SET created_at = excluded.created_at, model = excluded.model, mime = excluded.mime,
           data_b64 = excluded.data_b64, style_version = excluded.style_version`,
      )
      .bind(row.id, nowIso(), img.model, img.mime, img.b64, IMAGE_STYLE_VERSION)
      .run();
    console.log('recipes.image', { recipeId: row.id, model: img.model, note: img.note, mime: img.mime, ms: Date.now() - t0, b64Chars: img.b64.length, photoPrompt });
    lastImageNote.set(row.id, img.note ?? '');
    return true;
  } catch (e) {
    const reason = e instanceof Error ? e.message.slice(0, 200) : 'error';
    console.warn('recipes.image failed', { recipeId: row.id, ms: Date.now() - t0, error: reason });
    return `generation_failed: ${reason}`;
  }
}

/** Per-isolate note from the latest generation (fallback reason), exposed as a response header for diagnostics. */
const lastImageNote = new Map<number, string>();

/** Background work after the response when the runtime provides it (tests call fetch without a context). */
function background(c: AppContext, p: Promise<unknown>): void {
  try {
    c.executionCtx.waitUntil(p);
  } catch {
    void p;
  }
}

async function feed(c: AppContext, userId: number) {
  const rows = (await c.env.DB.prepare(`SELECT ${RECIPE_COLS} FROM recipes WHERE user_id = ?1 AND status = 'new' ORDER BY id DESC LIMIT 20`).bind(userId).all<RecipeRow>())
    .results;
  const day = nowIso().slice(0, 10);
  const usage = await c.env.DB.prepare('SELECT calls FROM ai_usage WHERE day = ?1').bind(day).first<{ calls: number }>();
  return { recipes: rows.map(cardOf), aiCallsToday: usage?.calls ?? 0, aiDailyLimit: AI_DAILY_CALL_LIMIT, aiConfigured: !!aiProvider.get(c) };
}

export function registerRecipeRoutes(app: Hono<AppEnv>, requireSession: Middleware): void {
  /** Model-free preview parser; never calls an AI provider and is not yet a full meal planner. */
  app.post('/api/v1/meal-intent/parse', requireSession, async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    if (!isRecord(parsed.body) || typeof parsed.body.text !== 'string') return c.json({ error: 'invalid_request' }, 400);
    const text = parsed.body.text.trim();
    if (!text || text.length > 600) return c.json({ error: 'invalid_text', maxLength: 600 }, 400);
    return c.json({ intent: parseMealIntent(text) });
  });

  app.get('/api/v1/recipes/feed', requireSession, async (c) => c.json(await feed(c, c.get('session').userId)));

  /** «Обновить подборку»: drops undecided recipes (never liked, rated or planned) so the next batch starts clean. */
  app.post('/api/v1/recipes/feed/reset', requireSession, async (c) => {
    const userId = c.get('session').userId;
    // RETURNING counts recipes only (meta.changes would include cascaded product/photo rows).
    const res = await c.env.DB.prepare(`DELETE FROM recipes WHERE user_id = ?1 AND status = 'new' AND in_plan = 0 AND rating IS NULL RETURNING id`)
      .bind(userId)
      .all();
    return c.json({ removed: res.results.length, ...(await feed(c, userId)) });
  });

  app.post('/api/v1/recipes/generate', requireSession, async (c) => {
    const userId = c.get('session').userId;
    const ai = aiProvider.get(c);
    if (!ai) return c.json({ error: 'ai_not_configured' }, 503);
    const db = c.env.DB;
    const pending = await db.prepare(`SELECT COUNT(*) AS n FROM recipes WHERE user_id = ?1 AND status = 'new'`).bind(userId).first<{ n: number }>();
    if ((pending?.n ?? 0) >= MAX_PENDING) return c.json({ error: 'feed_full', ...(await feed(c, userId)) }, 409);
    const day = nowIso().slice(0, 10);
    const ctx = await contextFor(c, userId);
    // Reserve all primary dish calls atomically; fallback calls reserve one more slot each.
    const primaryCalls = Math.max(1, ctx.dishes?.length ?? 1);
    if (!(await reserveAiCalls(db, day, primaryCalls))) {
      return c.json({ error: 'ai_daily_limit', aiDailyLimit: AI_DAILY_CALL_LIMIT }, 429);
    }
    const primary = c.env.AI_MODEL || DEFAULT_AI_MODEL;
    const models = primary === FALLBACK_AI_MODEL ? [primary] : [primary, FALLBACK_AI_MODEL];
    let model = primary;
    let out: { recipes: GeneratedRecipe[]; rejected: number; reasons: string[] } | null = null;
    let attempts: unknown[] = [];
    if (ctx.dishes?.length) {
      // Real dishes: one parallel call per dish; only answers that are the requested dish are kept.
      const per = await generateForDishes(ai, models, ctx, () => reserveAiCalls(db, day, 1));
      attempts = per;
      const recipes: GeneratedRecipe[] = [];
      const reasons: string[] = [];
      for (const p of per) {
        if (p.recipe && sameDish(p.dish, p.recipe.title)) {
          recipes.push(p.recipe);
          model = p.model ?? model;
        } else {
          reasons.push(p.recipe ? `not_requested:${p.recipe.title.slice(0, 40)}` : `failed:${p.dish}`);
          for (const t of p.tries) reasons.push(...(((t as { reasons?: string[] }).reasons ?? []).map((r) => `${p.dish}: ${r}`)));
        }
      }
      out = { recipes, rejected: per.length - recipes.length, reasons };
    } else {
      for (const [modelIndex, m] of models.entries()) {
        if (modelIndex > 0 && !(await reserveAiCalls(db, day, 1))) break;
        model = m;
        const t0 = Date.now();
        try {
          const r = await generateRecipes(ai, m, ctx);
          attempts.push({ model: m, ms: Date.now() - t0, valid: r.recipes.length, rejected: r.rejected, ...r.diag });
          out = { recipes: r.recipes, rejected: r.rejected, reasons: r.reasons };
          if (r.recipes.length > 0) break;
        } catch (e) {
          attempts.push({ model: m, ms: Date.now() - t0, error: e instanceof Error ? e.message.slice(0, 200) : 'error' });
        }
      }
    }
    console.log('recipes.generate', { attempts });
    if (!out || out.recipes.length === 0) {
      await db.prepare('UPDATE ai_usage SET failures = failures + 1 WHERE day = ?1').bind(day).run();
      console.warn('recipes.generate failed', { attempts });
      return c.json({ error: 'ai_failed', rejectReasons: (out?.reasons ?? []).slice(0, 10), ...(await feed(c, userId)) }, 502);
    }
    const fresh = out.recipes.slice(0, RECIPES_PER_CALL);
    const ids = await insertRecipes(c, userId, model, fresh);
    await logEvent(c, userId, 'recipes_generated', null, { items: ids.length });
    // Match the first ingredients right away so feed cards get a real product photo (bounded catalog budget).
    try {
      let budget = MAX_RESOLVE;
      for (const [k, id] of ids.entries()) {
        budget -= await resolveIngredients(c, userId, id, fresh[k]!.ingredients, Math.min(4, budget));
      }
    } catch (e) {
      console.warn('recipes.generate: product matching postponed', e instanceof Error ? e.message : e);
    }
    // Dish photos are made after the response (≈ 3–6 s each); cards fall back to a product photo meanwhile.
    background(c, Promise.allSettled(ids.map((id, k) => ensureImage(c, { id, title: fresh[k]!.title, photo_prompt: fresh[k]!.photoPrompt, summary: fresh[k]!.summary, ingredients_json: JSON.stringify(fresh[k]!.ingredients) }))));
    return c.json({
      generated: Math.min(out.recipes.length, RECIPES_PER_CALL),
      rejected: out.rejected,
      rejectReasons: out.reasons.slice(0, 10),
      ...(await feed(c, userId)),
    });
  });

  /** Saved (liked) recipes, newest decision first. */
  app.get('/api/v1/recipes', requireSession, async (c) => {
    const status = c.req.query('status') ?? 'liked';
    if (status !== 'liked' && status !== 'disliked') return c.json({ error: 'invalid_request' }, 400);
    const rows = (
      await c.env.DB.prepare(`SELECT ${RECIPE_COLS} FROM recipes WHERE user_id = ?1 AND status = ?2 ORDER BY decided_at DESC, id DESC LIMIT 100`)
        .bind(c.get('session').userId, status)
        .all<RecipeRow>()
    ).results;
    return c.json({ recipes: rows.map(cardOf) });
  });

  /** Dish photo (generated on first request). Long private cache: a recipe's photo never changes. */
  app.get('/api/v1/recipes/:id/image', requireSession, async (c) => {
    const userId = c.get('session').userId;
    const row = await loadRecipe(c, userId, c.req.param('id') ?? '');
    if (!row) return c.json({ error: 'not_found' }, 404);
    if (row.has_photo !== 1) {
      const made = await ensureImage(c, row);
      const old = made === true ? null : await c.env.DB.prepare('SELECT 1 AS x FROM recipe_images WHERE recipe_id = ?1').bind(row.id).first();
      if (made !== true && !old) return c.json({ error: 'no_image', reason: made }, 404);
    }
    const img = await c.env.DB.prepare('SELECT mime, model, data_b64 FROM recipe_images WHERE recipe_id = ?1')
      .bind(row.id)
      .first<{ mime: string; model: string; data_b64: string }>();
    // An older-style photo is still better than nothing if regeneration is not possible today.
    if (!img) return c.json({ error: 'no_image' }, 404);
    const headers: Record<string, string> = { 'Content-Type': img.mime, 'Cache-Control': 'private, max-age=31536000, immutable', 'X-Image-Model': img.model };
    const note = lastImageNote.get(row.id);
    if (note) headers['X-Image-Note'] = note.replace(/[^\x20-\x7E]/g, '?');
    lastImageNote.delete(row.id);
    return new Response(base64Bytes(img.data_b64), { headers });
  });

  app.get('/api/v1/recipes/:id', requireSession, async (c) => {
    const userId = c.get('session').userId;
    const row = await loadRecipe(c, userId, c.req.param('id') ?? '');
    if (!row) return c.json({ error: 'not_found' }, 404);
    try {
      return c.json(await recipeDetail(c, userId, row));
    } catch (e) {
      if (e instanceof CatalogError) return c.json({ error: 'catalog_unavailable' }, 502);
      throw e;
    }
  });

  /** { status?: 'liked'|'disliked'|'new', rating?: 1..5|null, inPlan?: boolean } */
  app.put('/api/v1/recipes/:id', requireSession, async (c) => {
    const userId = c.get('session').userId;
    const row = await loadRecipe(c, userId, c.req.param('id') ?? '');
    if (!row) return c.json({ error: 'not_found' }, 404);
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const b = parsed.body;
    if (!isRecord(b)) return c.json({ error: 'invalid_request' }, 400);
    const status = b['status'] ?? row.status;
    const rating = 'rating' in b ? b['rating'] : row.rating;
    const inPlan = 'inPlan' in b ? b['inPlan'] : row.in_plan === 1;
    if (
      (status !== 'liked' && status !== 'disliked' && status !== 'new') ||
      (rating !== null && (typeof rating !== 'number' || !Number.isInteger(rating) || rating < 1 || rating > 5)) ||
      typeof inPlan !== 'boolean'
    ) {
      return c.json({ error: 'invalid_request' }, 400);
    }
    // Planning or rating a recipe implies keeping it; disliking removes it from the plan.
    const finalStatus = status === 'disliked' ? 'disliked' : inPlan || rating !== null ? 'liked' : status;
    const finalPlan = finalStatus === 'disliked' ? 0 : inPlan ? 1 : 0;
    await c.env.DB.prepare('UPDATE recipes SET status = ?1, rating = ?2, in_plan = ?3, decided_at = ?4 WHERE id = ?5 AND user_id = ?6')
      .bind(finalStatus, rating, finalPlan, finalStatus === 'new' ? null : nowIso(), row.id, userId)
      .run();
    if (finalStatus !== row.status && (finalStatus === 'liked' || finalStatus === 'disliked')) {
      await logEvent(c, userId, finalStatus === 'liked' ? 'recipe_liked' : 'recipe_disliked', row.id);
    }
    const updated = await loadRecipe(c, userId, String(row.id));
    return c.json({ recipe: cardOf(updated!) });
  });

  /**
   * Adds one ingredient (typically a staple «обычно есть дома» or an optional one) to the basket:
   * matched against the Lenta catalog on demand, one pack (or the needed amount), MAX semantics.
   */
  app.post('/api/v1/recipes/:id/ingredients/:idx/to-basket', requireSession, async (c) => {
    const userId = c.get('session').userId;
    const row = await loadRecipe(c, userId, c.req.param('id') ?? '');
    const idxText = c.req.param('idx') ?? '';
    if (!row || !/^\d{1,2}$/.test(idxText)) return c.json({ error: 'not_found' }, 404);
    const idx = Number(idxText);
    const ing = (JSON.parse(row.ingredients_json) as RecipeIngredient[])[idx];
    if (!ing) return c.json({ error: 'not_found' }, 404);
    const db = c.env.DB;
    const storeId = await storeOf(c, userId);
    let m = (await db.prepare(MATCH_SQL('rp.recipe_id = ?1 AND rp.ingredient_idx = ?2')).bind(row.id, idx).all<MatchRow>()).results[0];
    if (!m || !m.product_id || m.resolved_store_id !== storeId) {
      let found: CatalogProduct | null = null;
      try {
        const res = await fetchItems(storeId, { query: ing.searchQuery, offset: 0, limit: 8 });
        found = pickProduct(ing.searchQuery, res.items) ?? pickProduct(ing.name, res.items);
      } catch (e) {
        if (e instanceof CatalogError) return c.json({ error: 'catalog_unavailable' }, 502);
        throw e;
      }
      if (!found) return c.json({ error: 'product_not_found' }, 404);
      const now = nowIso();
      await db.batch([
        ...productStatements(c, found, storeId, now),
        db
          .prepare(
            `INSERT INTO recipe_products (recipe_id, ingredient_idx, product_id, quantity_milli, resolved_at, resolved_store_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(recipe_id, ingredient_idx) DO UPDATE SET product_id = excluded.product_id,
               quantity_milli = excluded.quantity_milli, resolved_at = excluded.resolved_at, resolved_store_id = excluded.resolved_store_id`,
          )
          .bind(row.id, idx, found.id, purchaseQuantityMilli(ing, found) || (!found.isWeight && ing.unit === 'по вкусу' ? 1000 : null), now, storeId),
      ]);
      m = (await db.prepare(MATCH_SQL('rp.recipe_id = ?1 AND rp.ingredient_idx = ?2')).bind(row.id, idx).all<MatchRow>()).results[0];
    }
    const product = m ? productOf(m) : null;
    if (!m || !product) return c.json({ error: 'product_not_found' }, 404);
    if (!m.quantity_milli) return c.json({ error: 'quantity_unknown', product, ingredient: ing.name, unit: ing.unit }, 409);
    await addToBasket(c, userId, [{ productId: product.productId, quantityMilli: m.quantity_milli }]);
    const lineKop = product.unitPriceKop === null ? 0 : mulMilliHalfUp(kopecks(product.unitPriceKop), m.quantity_milli);
    await logEvent(c, userId, 'ingredient_to_basket', row.id, {
      items: 1,
      amountKop: lineKop,
      ownBrandItems: product.isOwnBrand ? 1 : 0,
      promoItems: product.discountPercent ? 1 : 0,
      savingsKop: lineSavingsKop(product.unitPriceKop, product.unitRegularPriceKop, m.quantity_milli),
    });
    return c.json({
      added: 1,
      product,
      quantityMilli: m.quantity_milli,
      lineEstimateKop: product.unitPriceKop === null ? null : mulMilliHalfUp(kopecks(product.unitPriceKop), m.quantity_milli),
    });
  });

  app.post('/api/v1/recipes/:id/to-basket', requireSession, async (c) => {
    const userId = c.get('session').userId;
    const row = await loadRecipe(c, userId, c.req.param('id') ?? '');
    if (!row) return c.json({ error: 'not_found' }, 404);
    const d = await recipeDetail(c, userId, row);
    const items = d.ingredients
      .filter((l) => l.inBasketPlan && l.product && l.quantityMilli)
      .map((l) => ({ productId: l.product!.productId, quantityMilli: l.quantityMilli! }));
    const added = await addToBasket(c, userId, items);
    if (added > 0) {
      await logEvent(c, userId, 'recipe_to_basket', row.id, {
        items: added,
        amountKop: d.totalEstimateKop,
        ownBrandItems: d.ownBrandCount,
        promoItems: d.promoCount,
        savingsKop: d.savingsKop,
      });
    }
    return c.json({ added, pendingCount: d.pendingCount, totalEstimateKop: d.totalEstimateKop, savingsKop: d.savingsKop });
  });

  app.get('/api/v1/insights', requireSession, async (c) => c.json(await insights(c, c.get('session').userId)));

  app.get('/api/v1/promos', requireSession, async (c) => {
    try {
      const promos = await currentPromos(c, await storeOf(c, c.get('session').userId));
      return c.json({ promos, minDiscountPercent: STRONG_DISCOUNT_PERCENT });
    } catch (e) {
      if (e instanceof CatalogError) return c.json({ error: 'catalog_unavailable' }, 502);
      throw e;
    }
  });

  /** Alternatives for one ingredient: same search, every in-stock hit with its pack quantity and cost, cheapest first. */
  app.get('/api/v1/recipes/:id/ingredients/:idx/alternatives', requireSession, async (c) => {
    const userId = c.get('session').userId;
    const row = await loadRecipe(c, userId, c.req.param('id') ?? '');
    const idxText = c.req.param('idx') ?? '';
    if (!row || !/^\d{1,2}$/.test(idxText)) return c.json({ error: 'not_found' }, 404);
    const idx = Number(idxText);
    const ing = (JSON.parse(row.ingredients_json) as RecipeIngredient[])[idx];
    if (!ing) return c.json({ error: 'not_found' }, 404);
    const storeId = await storeOf(c, userId);
    const current = await c.env.DB.prepare('SELECT product_id, resolved_store_id FROM recipe_products WHERE recipe_id = ?1 AND ingredient_idx = ?2')
      .bind(row.id, idx)
      .first<{ product_id: string | null; resolved_store_id: number | null }>();
    let items: CatalogProduct[];
    try {
      items = (await fetchItems(storeId, { query: ing.searchQuery, offset: 0, limit: 16 })).items;
    } catch (e) {
      if (e instanceof CatalogError) return c.json({ error: 'catalog_unavailable' }, 502);
      throw e;
    }
    const now = nowIso();
    const candidates: SkuOptimizationCandidate[] = items.map(product => ({ product, observedAt: now, priceIsStale: false }));
    const optimized = optimizeIngredientSku(ing, ing.searchQuery, candidates, { now, maxCandidates: 12, relevance: productNameRelevance });
    const byId = new Map(items.map(product => [product.id, product]));
    const options = optimized.options
      .filter(option => option.quantityMilli > 0 && option.lineEstimateKop !== null)
      .slice(0, 10)
      .map(option => ({
        productId: option.productId,
        name: option.productName,
        imageUrl: option.imageUrl,
        isWeight: byId.get(option.productId)?.isWeight ?? false,
        quantityMilli: option.quantityMilli,
        lineEstimateKop: option.lineEstimateKop,
        lineSavingsKop: option.lineSavingsKop,
        discountPercent: option.discountPercent,
        isOwnBrand: option.isOwnBrand,
        isCurrent: option.productId === current?.product_id && current?.resolved_store_id === storeId,
      }));
    return c.json({ ingredient: ing, options, optimizationDiagnostics: optimized.diagnostics });
  });

  /** Replace the product for one ingredient; the product is re-read from the Lenta catalog (never trusted from the client). */
  app.put('/api/v1/recipes/:id/ingredients/:idx', requireSession, async (c) => {
    const userId = c.get('session').userId;
    const row = await loadRecipe(c, userId, c.req.param('id') ?? '');
    const idxText = c.req.param('idx') ?? '';
    if (!row || !/^\d{1,2}$/.test(idxText)) return c.json({ error: 'not_found' }, 404);
    const idx = Number(idxText);
    const ing = (JSON.parse(row.ingredients_json) as RecipeIngredient[])[idx];
    if (!ing) return c.json({ error: 'not_found' }, 404);
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const productId = isRecord(parsed.body) ? parsed.body['productId'] : null;
    if (typeof productId !== 'string' || !/^\d{1,12}$/.test(productId)) return c.json({ error: 'invalid_request' }, 400);
    const storeId = await storeOf(c, userId);
    let p: CatalogProduct | null;
    try {
      p = await fetchItem(storeId, productId);
    } catch (e) {
      if (e instanceof CatalogError) return c.json({ error: 'catalog_unavailable' }, 502);
      throw e;
    }
    if (!p || !p.inStock) return c.json({ error: 'product_unavailable' }, 409);
    const now = nowIso();
    const db = c.env.DB;
    await db.batch([
      ...productStatements(c, p, storeId, now),
      db
        .prepare(
          `INSERT INTO recipe_products (recipe_id, ingredient_idx, product_id, quantity_milli, resolved_at, resolved_store_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
           ON CONFLICT(recipe_id, ingredient_idx) DO UPDATE SET product_id = excluded.product_id,
             quantity_milli = excluded.quantity_milli, resolved_at = excluded.resolved_at, resolved_store_id = excluded.resolved_store_id`,
        )
        .bind(row.id, idx, p.id, purchaseQuantityMilli(ing, p), now, storeId),
    ]);
    await logEvent(c, userId, 'substitution', row.id, { items: 1, ownBrandItems: isOwnBrand(p.name) ? 1 : 0, promoItems: p.discountPercent ? 1 : 0 });
    return c.json(await recipeDetail(c, userId, row));
  });

  app.get('/api/v1/plan', requireSession, async (c) => c.json(await planView(c, c.get('session').userId)));

  app.post('/api/v1/plan/to-basket', requireSession, async (c) => {
    const userId = c.get('session').userId;
    const p = await planView(c, userId);
    const optimizedByProduct = new Map<string, number>();
    const optimizedIds = new Set<string>();
    for (const line of p.globalOptimization.lines) {
      const quantityMilli = line.isWeight ? line.boughtAmount : line.packs * 1000;
      if (!Number.isSafeInteger(quantityMilli) || quantityMilli <= 0) continue;
      optimizedIds.add(line.productId);
      optimizedByProduct.set(line.productId, (optimizedByProduct.get(line.productId) ?? 0) + quantityMilli);
    }
    const basketItems = [
      ...[...optimizedByProduct].map(([productId, quantityMilli]) => ({ productId, quantityMilli })),
      ...p.items.filter((i) => !optimizedIds.has(i.productId) && i.quantityMilli !== null).map((i) => ({ productId: i.productId, quantityMilli: i.quantityMilli! })),
    ];
    const added = await addToBasket(c, userId, basketItems);
    if (added > 0) {
      await logEvent(c, userId, 'plan_to_basket', null, {
        items: added,
        amountKop: p.totalEstimateKop,
        ownBrandItems: p.ownBrandCount,
        promoItems: p.promoCount,
        savingsKop: p.savingsKop,
      });
    }
    return c.json({ added, pendingCount: p.pendingCount, notFoundCount: p.notFoundCount, quantityUnknownCount: p.quantityUnknownCount, unpricedCount: p.unpricedCount, totalEstimateKop: p.totalEstimateKop, savingsKop: p.savingsKop });
  });
}
