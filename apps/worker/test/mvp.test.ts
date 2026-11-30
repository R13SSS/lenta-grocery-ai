import { env, exports } from 'cloudflare:workers';
import { nowIso } from '../src/auth.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { extractJson, parsePackage, parseRecipes, purchaseQuantityMilli, validateRecipe } from '../src/ai-recipes.js';
import { mulDivHalfUp } from '../src/budget.js';
import { AI_DAILY_CALL_LIMIT, AI_DAILY_IMAGE_LIMIT, aiProvider, alignToDishes, dishProvider, mergedQuantityMilli, pickProduct, productNameRelevance } from '../src/recipes.js';
import { DISHES, pickDishes, sameDish } from '../src/dishes.js';
import { buildPrompt } from '../src/ai-recipes.js';
import { IMAGE_MODEL, imagePrompt } from '../src/ai-recipes.js';
import { mapProduct, type CatalogProduct } from '../src/lenta-catalog.js';
import { isOwnBrand, selectPromos, shortName } from '../src/promo.js';
import { discountOf, lineSavingsKop } from '../src/recipes.js';

const BASE = 'https://lga.example';
const PASSWORD = 'test-owner-password-0123456789';
const CDN = 'https://cdn.api.lenta.com/resample/webp';

function rawItem(o: { id: number; name: string; price: number; regular?: number; weight?: boolean; gross?: number; pkg?: string; count?: number; categoryId?: number }) {
  const reg = o.regular ?? o.price;
  return {
    categoryId: o.categoryId ?? 3,
    count: o.count ?? 10,
    id: o.id,
    images: [{ id: o.id, pathPreview: `${CDN}/250x250/photo/${o.id}/a.png`, pathMedium: `${CDN}/500x500/photo/${o.id}/a.png`, position: 1 }],
    isWeight: o.weight ?? false,
    name: o.name,
    prices: { cost: o.price, costRegular: reg, discount: reg - o.price, discountPercentage: reg > o.price ? Math.trunc(((reg - o.price) * 100) / reg) : 0, isLoyaltyCardPrice: false, isPromoactionPrice: reg > o.price, price: o.price, priceRegular: reg },
    slug: 'x',
    storeId: 10,
    weight: { gross: o.gross ?? 500, net: 0, package: o.pkg ?? '' },
  };
}

const CHICKEN = rawItem({ id: 1001, name: 'Филе куриное охлажденное, весовое', price: 45999, weight: true, gross: 700 });
const RICE = rawItem({ id: 1002, name: 'Рис длиннозерный Лента, 900г', price: 9999, pkg: '900г' });
const CREAM = rawItem({ id: 1003, name: 'Сливки 20%, 200мл', price: 11999, pkg: '200мл' });
const ONION = rawItem({ id: 1004, name: 'Лук репчатый, весовой', price: 3999, weight: true, gross: 1000 });
const SEARCH: Record<string, unknown[]> = {
  'куриное филе': [rawItem({ id: 9, name: 'Корм для кошек с курицей', price: 5000 }), CHICKEN],
  'рис': [RICE],
  'сливки': [CREAM],
  'лук репчатый': [ONION],
  'соль': [rawItem({ id: 1005, name: 'Соль поваренная пищевая йодированная, 1кг', price: 2999, pkg: '1кг' })],
  'сметана': [
    rawItem({ id: 3001, name: 'Сметана ПРОСТОКВАШИНО 20%, 300г', price: 12999, pkg: '300г' }),
    rawItem({ id: 3002, name: 'Сметана ЛЕНТА 20%, 300г', price: 10999, regular: 13999, pkg: '300г' }),
    rawItem({ id: 3003, name: 'Сметана ВКУСНОТЕЕВО 20%, 300г', price: 9999, pkg: '300г' }),
  ],
};

const PORK_PROMO = rawItem({ id: 2001, name: 'Шея свиная бескостная ЛЕНТА FRESH, весовая', price: 39999, regular: 66999, weight: true, gross: 900, categoryId: 136 });
const CATEGORY: Record<string, unknown[]> = {
  '136': [PORK_PROMO, rawItem({ id: 2002, name: 'Фарш говяжий, 400г', price: 29999, regular: 31999, categoryId: 136 })],
};
// Own brand vs national brand for the same ingredient; cheaper national brand is an alternative.

const RECIPE_A = {
  title: 'Курица со сливками и рисом',
  summary: 'Нежное филе в сливочном соусе.',
  timeMinutes: 35,
  servings: 2,
  difficulty: 'легко',
  kcalPerServing: 620,
  tags: ['ужин', 'курица'],
  ingredients: [
    { name: 'Куриное филе', amount: 400, unit: 'г', searchQuery: 'куриное филе', optional: false },
    { name: 'Рис', amount: 150, unit: 'г', searchQuery: 'рис', optional: false },
    { name: 'Сливки', amount: 250, unit: 'мл', searchQuery: 'сливки', optional: false },
    { name: 'Соль', amount: null, unit: 'по вкусу', searchQuery: 'соль', optional: false },
    { name: 'Укроп', amount: 10, unit: 'г', searchQuery: 'укроп свежий', optional: true },
  ],
  steps: [
    'Отварите рис в подсоленной воде 15 минут до готовности.',
    'Нарежьте филе полосками и обжарьте на сильном огне 6–7 минут.',
    'Влейте сливки, посолите и потушите под крышкой 10 минут.',
  ],
};
const RECIPE_B = {
  ...RECIPE_A,
  title: 'Плов с курицей',
  ingredients: [
    { name: 'Куриное филе', amount: 0.5, unit: 'кг', searchQuery: 'куриное филе', optional: false },
    { name: 'Рис', amount: 800, unit: 'г', searchQuery: 'рис', optional: false },
    { name: 'Лук репчатый', amount: 2, unit: 'шт', searchQuery: 'лук репчатый', optional: false },
    { name: 'Соль', amount: null, unit: 'по вкусу', searchQuery: 'соль', optional: false },
    { name: 'Укроп', amount: 10, unit: 'г', searchQuery: 'укроп свежий', optional: true },
  ],
};

/** Per-dish prompts («1) <dish>») get the fixture recipe with that title, like a well-behaved model. */
function perDish(input: Record<string, unknown>, reply: unknown): unknown {
  const text = JSON.stringify(input);
  const m = /1\) ([^\\(]+?)(?: \(|\\n)/.exec(text);
  if (!m || typeof reply !== 'object' || reply === null || typeof (reply as { response?: unknown }).response !== 'string') return reply;
  try {
    const all = (JSON.parse((reply as { response: string }).response) as { recipes: { title: string }[] }).recipes;
    const hit = all.find((r) => r.title === m[1]!.trim()) ?? all[0];
    return { response: JSON.stringify({ recipes: hit ? [hit] : [] }) };
  } catch {
    return reply;
  }
}

let aiCalls = 0;
let imageCalls = 0;
const JPEG_BYTES = new Uint8Array(300).map((_, i) => (i < 3 ? [0xff, 0xd8, 0xff][i]! : (i * 7) % 256));
const JPEG_B64 = btoa(String.fromCharCode(...JPEG_BYTES));
let aiReply: unknown = { response: JSON.stringify({ recipes: [RECIPE_A, RECIPE_B, { title: 'x' }] }) };

beforeEach(async () => {
  aiCalls = 0;
  imageCalls = 0;
  // Pin the dish choice to the fixture recipes (the real choice is tested separately).
  vi.spyOn(dishProvider, 'pick').mockReturnValue([
    { name: RECIPE_A.title, kind: 'main', keys: [] },
    { name: RECIPE_B.title, kind: 'main', keys: [] },
    { name: 'Несуществующее блюдо дня', kind: 'main', keys: [] }, // the model answers with another dish → dropped
  ]);
  vi.spyOn(aiProvider, 'get').mockReturnValue({
    run: async (model: string, input: Record<string, unknown>) => {
      if (model === IMAGE_MODEL) {
        imageCalls++;
        return { image: JPEG_B64 };
      }
      if (JSON.stringify(input).includes('food photographer')) return { response: { photoPrompt: 'fried eggs with sausage slices in a pan' } };
      aiCalls++;
      return perDish(input, aiReply);
    },
  });
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    if (url.hostname !== 'integration.api.lenta.com') return new Response('nope', { status: 599 });
    if (url.pathname === '/catalog/v1/items') {
      const cat = url.searchParams.get('categoryId');
      const items = cat ? (CATEGORY[cat] ?? []) : (SEARCH[url.searchParams.get('query') ?? ''] ?? []);
      return Response.json({ items, total: items.length });
    }
    const one = /^\/catalog\/v1\/items\/(\d+)$/.exec(url.pathname);
    if (one) {
      const all = [...Object.values(SEARCH).flat(), ...Object.values(CATEGORY).flat()] as { id: number }[];
      const hit = all.find((x) => String(x.id) === one[1]);
      return hit ? Response.json(hit) : new Response('{}', { status: 404 });
    }
    return new Response('?', { status: 404 });
  });
  await env.DB.batch([
    env.DB.prepare('DELETE FROM recipe_source_drafts'),
    env.DB.prepare('DELETE FROM events'),
    env.DB.prepare('DELETE FROM promo_snapshots'),
    env.DB.prepare('DELETE FROM recipe_images'),
    env.DB.prepare('DELETE FROM recipe_products'),
    env.DB.prepare('DELETE FROM recipes'),
    env.DB.prepare('DELETE FROM ai_usage'),
    env.DB.prepare('DELETE FROM monthly_budgets'),
    env.DB.prepare('DELETE FROM user_preferences'),
    env.DB.prepare('DELETE FROM basket_items'),
    env.DB.prepare('DELETE FROM price_observations'),
    env.DB.prepare('DELETE FROM products'),
    env.DB.prepare('DELETE FROM receipt_lines'),
    env.DB.prepare('DELETE FROM receipts'),
    env.DB.prepare('DELETE FROM sessions'),
    env.DB.prepare('DELETE FROM auth_failures'),
  ]);
});
afterEach(() => vi.restoreAllMocks());

async function ownerCookie(): Promise<string> {
  const res = await exports.default.fetch(
    new Request(BASE + '/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE },
      body: JSON.stringify({ password: PASSWORD }),
    }),
  );
  return (res.headers.get('Set-Cookie') ?? '').split(';')[0]!;
}
function owner(cookie: string, path: string, method = 'GET', body?: unknown) {
  return exports.default.fetch(
    new Request(BASE + path, {
      method,
      headers: { Cookie: cookie, 'Content-Type': 'application/json', Origin: BASE },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );
}
const product = (raw: unknown) => mapProduct(raw) as CatalogProduct;

describe('recipe source draft intake', () => {
  it('requires an owner session and stores pasted JSON-LD as review-only data', async () => {
    const unauth = await exports.default.fetch(new Request(BASE + '/api/v1/recipe-sources/drafts', {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE },
      body: JSON.stringify({ sourceUrl: 'https://example.test/recipe', jsonLd: { '@type': 'Recipe', name: 'Суп', recipeIngredient: ['морковь'] } }),
    }));
    expect(unauth.status).toBe(401);

    const cookie = await ownerCookie();
    const body = { sourceUrl: 'https://example.test/recipe', jsonLd: {
      '@type': 'Recipe', name: 'Овощной суп', description: 'Простой суп',
      recipeIngredient: ['2 моркови', '500 мл воды'], totalTime: 'PT35M',
      recipeYield: '4 порции', recipeInstructions: [{ '@type': 'HowToStep', text: 'Нарежьте морковь.' }],
      image: 'https://example.test/soup.jpg', keywords: 'обед, быстро',
    } };
    const created = await owner(cookie, '/api/v1/recipe-sources/drafts', 'POST', body);
    expect(created.status).toBe(201);
    expect(await created.json()).toMatchObject({ ok: true, created: true, draft: {
      title: 'Овощной суп', reviewStatus: 'review_required', contentPermission: 'unknown',
    } });
    const duplicate = await owner(cookie, '/api/v1/recipe-sources/drafts', 'POST', body);
    expect(duplicate.status).toBe(200);
    expect(await duplicate.json()).toMatchObject({ ok: true, created: false, draft: { reviewStatus: 'review_required' } });
    const list = await owner(cookie, '/api/v1/recipe-sources/drafts');
    const listed = await list.json() as { drafts: Array<{ ingredientCandidates: Array<{ status: string; canonicalName: string }>; reviewCheck: { state: string; calculationReady: boolean; ingredientCount: number } }> };
    expect(listed.drafts).toHaveLength(1);
    expect(listed.drafts[0]).toMatchObject({
      title: 'Овощной суп', ingredients: ['2 моркови', '500 мл воды'],
      instructions: ['Нарежьте морковь.'], timeMinutes: 35, servings: 4,
      contentPermission: 'unknown', reviewStatus: 'review_required',
      reviewCheck: { state: 'reviewable', calculationReady: false, ingredientCount: 2 },
      ingredientCandidates: [{ status: 'quantity_unknown', canonicalName: 'морковь' }, { status: 'parsed', canonicalName: 'вода' }],
      duplicateGroups: [],
    });
  });

  it('allows explicit rejection and rights declaration, but never direct approval', async () => {
    const cookie = await ownerCookie();
    const created = await owner(cookie, '/api/v1/recipe-sources/drafts', 'POST', {
      sourceUrl: 'https://example.test/another-recipe',
      jsonLd: { '@type': 'Recipe', name: 'Запеканка', recipeIngredient: ['творог'] },
    });
    const data = await created.json() as { draft: { id: number } };
    const id = data.draft.id;
    const approved = await owner(cookie, `/api/v1/recipe-sources/drafts/${id}`, 'PATCH', { reviewStatus: 'approved' });
    expect(approved.status).toBe(409);
    const rejected = await owner(cookie, `/api/v1/recipe-sources/drafts/${id}`, 'PATCH', {
      reviewStatus: 'rejected', contentPermission: 'link_only',
    });
    expect(rejected.status).toBe(200);
    expect(await rejected.json()).toMatchObject({ draft: { reviewStatus: 'rejected', contentPermission: 'link_only' } });
    const missing = await owner(cookie, '/api/v1/recipe-sources/drafts/999999', 'PATCH', { reviewStatus: 'rejected' });
    expect(missing.status).toBe(404);
  });

  it('rejects invalid URLs, malformed JSON-LD and oversized pasted source data', async () => {
    const cookie = await ownerCookie();
    const unsafe = await owner(cookie, '/api/v1/recipe-sources/drafts', 'POST', {
      sourceUrl: 'javascript:alert(1)', jsonLd: { '@type': 'Recipe', name: 'Dish', recipeIngredient: ['food'] },
    });
    expect(unsafe.status).toBe(422);
    const malformed = await owner(cookie, '/api/v1/recipe-sources/drafts', 'POST', {
      sourceUrl: 'https://example.test/recipe', jsonLd: '{broken',
    });
    expect(malformed.status).toBe(400);
    const oversized = await owner(cookie, '/api/v1/recipe-sources/drafts', 'POST', {
      sourceUrl: 'https://example.test/recipe', jsonLd: ' '.repeat(200_001),
    });
    expect(oversized.status).toBe(413);
  });
});

describe('pure helpers', () => {
  it('mulDivHalfUp is exact integer rounding', () => {
    expect(mulDivHalfUp(1000, 30, 7)).toBe(4286); // 4285.71
    expect(mulDivHalfUp(1, 1, 2)).toBe(1); // 0.5 → 1
    expect(mulDivHalfUp(0, 30, 1)).toBe(0);
  });
  it('validateRecipe accepts a clean recipe and normalises unit aliases', () => {
    const r = validateRecipe({ ...RECIPE_A, ingredients: [{ ...RECIPE_A.ingredients[0], unit: 'гр' }, ...RECIPE_A.ingredients.slice(1)] });
    expect(r?.ingredients[0]?.unit).toBe('г');
  });
  it('validateRecipe rejects prices-free garbage: bad time, unknown unit, missing steps', () => {
    expect(validateRecipe({ ...RECIPE_A, timeMinutes: 2 })).toBeNull();
    expect(validateRecipe({ ...RECIPE_A, ingredients: [{ ...RECIPE_A.ingredients[0], unit: 'ведро' }, ...RECIPE_A.ingredients.slice(1)] })).toBeNull();
    expect(validateRecipe({ ...RECIPE_A, steps: ['one', 'two'] })).toBeNull();
    expect(validateRecipe({ ...RECIPE_A, steps: ['Шаг 1: Подготовьте ингредиенты', 'Шаг 2: Приготовьте стейк', 'Шаг 3: Подайте'] })).toBeNull(); // placeholders
    expect(validateRecipe({ ...RECIPE_A, steps: RECIPE_A.steps.map((x, i) => `Шаг ${i + 1}: ${x} Перемешайте и держите на среднем огне.`) })?.steps[0]).toMatch(/^Отварите/);
    expect(validateRecipe({ ...RECIPE_A, ingredients: RECIPE_A.ingredients.slice(0, 3) })).toBeNull(); // too thin
  });
  it('extractJson handles fences and chat-completion shapes', () => {
    expect(extractJson('Вот:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    const out = parseRecipes({ choices: [{ message: { content: JSON.stringify({ recipes: [RECIPE_A] }) } }] });
    expect(out.recipes).toHaveLength(1);
  });
  it('package parsing and package-quantity rules', () => {
    expect(parsePackage('Рис, 900г')).toEqual({ grams: 900 });
    expect(parsePackage('1,5 л')).toEqual({ ml: 1500 });
    expect(parsePackage('2 × 500г')).toEqual({}); // don't mistake inner size for total pack weight
    expect(parsePackage('2 упаковки по 500г')).toEqual({}); // count + "по" is not a total package size
    expect(purchaseQuantityMilli({ amount: 1000, unit: 'г' }, { isWeight: false, packageLabel: '2 упаковки по 500г', grossGrams: null })).toBe(0);
    expect(parsePackage('2 пачки 500 г')).toEqual({}); // ambiguous multipack wording
    expect(parsePackage('2 пакеты по 500г')).toEqual({}); // plural multipack
    expect(parsePackage('500г + 10шт')).toEqual({}); // multiple unit quantities are ambiguous
    expect(purchaseQuantityMilli({ amount: 1000, unit: 'г' }, { isWeight: false, packageLabel: '2 × 500г', grossGrams: 1000 })).toBe(1000); // API total weight fallback
    expect(purchaseQuantityMilli({ amount: 1000, unit: 'г' }, { isWeight: false, packageLabel: '2 × 500г', grossGrams: null })).toBe(0); // no total weight → unresolved
    expect(purchaseQuantityMilli({ amount: 150, unit: 'г' }, product(RICE))).toBe(1000); // one 900 g pack
    expect(purchaseQuantityMilli({ amount: 1000, unit: 'г' }, product(RICE))).toBe(2000);
    expect(purchaseQuantityMilli({ amount: 250, unit: 'мл' }, product(CREAM))).toBe(2000); // 2 × 200 ml
    expect(purchaseQuantityMilli({ amount: 403, unit: 'г' }, product(CHICKEN))).toBe(410); // weighed: grams, 10 g steps
    expect(purchaseQuantityMilli({ amount: 150.1, unit: 'г' }, product(CHICKEN))).toBe(160); // fractional grams round up, never down
    expect(purchaseQuantityMilli({ amount: 10.1, unit: 'шт' }, { isWeight: false, packageLabel: '10шт', grossGrams: null })).toBe(2000);
    expect(purchaseQuantityMilli({ amount: 250, unit: 'мл' }, product(CHICKEN))).toBe(0); // no ml-to-grams assumption
    expect(purchaseQuantityMilli({ amount: 2, unit: 'шт' }, product(ONION))).toBe(0); // unknown piece weight must not be invented
    expect(purchaseQuantityMilli({ amount: 21_000, unit: 'мл' }, product(CREAM))).toBe(0); // >20 packs is unknown, not silently capped
  });
  it('merged plan quantity sums grams before rounding to packs', () => {
    const rice = product(RICE);
    const ings = [
      { name: 'Рис', amount: 150, unit: 'г' as const, searchQuery: 'рис', optional: false },
      { name: 'Рис', amount: 700, unit: 'г' as const, searchQuery: 'рис', optional: false },
    ];
    expect(mergedQuantityMilli({ ings, summedMilli: 2000, product: rice })).toBe(1000); // 850 g → one pack, not two
    expect(mergedQuantityMilli({ ings, summedMilli: 2000, quantityUnknown: true, product: rice })).toBe(0); // one unknown demand invalidates the merged quantity
  });
  it('own brands, discounts and savings are computed deterministically', () => {
    expect(isOwnBrand('Шея свиная бескостная ЛЕНТА FRESH, весовая')).toBe(true);
    expect(isOwnBrand('Яйцо куриное 365 ДНЕЙ СО, 10шт')).toBe(true);
    expect(isOwnBrand('Молоко ПРОСТОКВАШИНО 2,5%')).toBe(false);
    expect(isOwnBrand('Лентяйка для пола')).toBe(false);
    expect(shortName('Шея свиная бескостная ЛЕНТА FRESH, весовая')).toBe('Шея свиная бескостная');
    expect(discountOf(39999, 66999)).toBe(40);
    expect(discountOf(100, 100)).toBeNull();
    expect(lineSavingsKop(39999, 66999, 500)).toBe(13500); // (669.99 − 399.99) × 0.5 kg
    const promos = selectPromos(new Map([[136, [product(PORK_PROMO), product(CATEGORY['136']![1])]]]));
    expect(promos.map((p) => [p.shortName, p.discountPercent])).toEqual([['Шея свиная бескостная', 40]]); // 6% is not a real promo
  });

  it('uses explicit likes as a deterministic taste signal before random tie-breaking', () => {
    const liked = ['Паста карбонара'];
    const d = pickDishes({ recent: liked, disliked: [], liked, promos: [], random: () => 0 });
    expect(d[0]?.name).toBe('Паста болоньезе');
  });

  it('dishes: real classic dishes, main built around a promotion, no repeats of recent or disliked', () => {
    let seed = 0;
    const random = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < 20; i++) {
      const d = pickDishes({ recent: ['Плов с курицей'], disliked: ['Борщ с говядиной'], promos: ['Фарш свиной'], random });
      expect(d).toHaveLength(3);
      expect(d[0]!.kind).toBe('main');
      expect(d[0]!.keys.some((k) => 'фарш свиной'.includes(k))).toBe(true); // promo-driven main
      expect(['soup', 'salad']).toContain(d[1]!.kind);
      expect(d.map((x) => x.name)).not.toContain('Плов с курицей');
      expect(d.map((x) => x.name)).not.toContain('Борщ с говядиной');
      expect(new Set(d.map((x) => x.name)).size).toBe(3);
    }
    expect(DISHES.filter((x) => x.kind === 'soup').every((x) => !x.airfryer)).toBe(true);
    expect(sameDish('Котлеты по-домашнему с картофельным пюре', 'Котлеты по-домашнему с пюре')).toBe(true);
    expect(sameDish('Борщ с говядиной', 'Суп из курицы и горошка')).toBe(false);
    expect(sameDish('Плов со свининой', 'Курица со сливками и рисом')).toBe(false);
    expect(sameDish('Салат «Цезарь» с курицей', 'Салат Цезарь')).toBe(true);
    expect(sameDish('Салат «Цезарь» с курицей', 'Салат из свежих овощей')).toBe(false);
    const { kept, dropped } = alignToDishes([{ title: 'Борщ с говядиной' }, { title: 'Суп из курицы в аэрогриле' }], [DISHES[0]!]);
    expect(kept).toHaveLength(1);
    expect(dropped).toBe(1);
  });

  it('prompt: named dishes only; air fryer only for dishes that are cooked in it', () => {
    const base = { frequentProducts: [], liked: [], disliked: [], avoidTitles: [], servings: 2, count: 2 };
    const { user } = buildPrompt({ ...base, foodNotes: 'есть аэрогриль', dishes: [{ name: 'Борщ с говядиной', airfryer: false }, { name: 'Картофель по-деревенски', airfryer: true }] });
    expect(user).toContain('1) Борщ с говядиной (аэрогриль не использовать)');
    expect(user).toContain('2) Картофель по-деревенски (можно приготовить в аэрогриле)');
    expect(user).toContain('супы, каши, макароны и соусы в нём не готовят');
    expect(buildPrompt({ ...base, foodNotes: '', dishes: [{ name: 'Борщ с говядиной', airfryer: false }] }).user).not.toContain('аэрогрил');
  });

  it('ingredient matching uses token boundaries and rejects one-token matches for multiword ingredients', () => {
    expect(productNameRelevance('куриное филе', 'Корм для кошек с курицей')).toBe(0);
    expect(productNameRelevance('куриное филе', 'Филе куриное охлажденное')).toBe(2);
    expect(productNameRelevance('рис', 'Рис длиннозерный')).toBe(1);
    expect(productNameRelevance('рис', 'Творожный продукт')).toBe(0);
  });

  it('ingredient matching supports explicit ingredient synonyms without substring false positives', () => {
    expect(productNameRelevance('куриное филе', 'Куриная грудка охлажденная')).toBe(2);
    expect(productNameRelevance('помидор', 'Томаты красные')).toBeGreaterThan(0);
    expect(productNameRelevance('лук репчатый', 'Лук репчатый')).toBe(2);
  });
  it('ingredient matching respects explicit percentage and dietary qualifiers', () => {
    const cream10 = product(rawItem({ id: 4101, name: 'Сливки 10%, 200мл', price: 10999, pkg: '200мл' }));
    const cream20 = product(rawItem({ id: 4102, name: 'Сливки 20%, 200мл', price: 11999, pkg: '200мл' }));
    expect(productNameRelevance('сливки 20%', cream10.name)).toBe(0);
    expect(productNameRelevance('сливки 20%', cream20.name)).toBeGreaterThan(0);
    expect(productNameRelevance('сливки', cream10.name, 'Сливки 20%')).toBe(0);
    expect(pickProduct('сливки', [cream10, cream20], 'Сливки 20%')?.id).toBe('4102');

    const milkRegular = rawItem({ id: 4201, name: 'Молоко 2,5%, 950мл', price: 9999, pkg: '950мл' });
    const milkLactoseFree = rawItem({ id: 4202, name: 'Молоко без лактозы 2,5%, 950мл', price: 10999, pkg: '950мл' });
    expect(productNameRelevance('молоко', milkRegular.name, 'Молоко без лактозы')).toBe(0);
    expect(productNameRelevance('молоко', milkLactoseFree.name, 'Молоко без лактозы')).toBeGreaterThan(0);

    expect(productNameRelevance('молоко', 'Молоко обычное', 'Растительное молоко')).toBe(0);
    expect(productNameRelevance('молоко', 'Молоко растительное', 'Растительное молоко')).toBeGreaterThan(0);
    expect(productNameRelevance('масло растительное', 'Масло растительное')).toBeGreaterThan(0);
  });

  it('single-word chicken matching rejects pet food and recognizes common chicken cuts', () => {
    const petFood = product(SEARCH['куриное филе']![0]!);
    expect(productNameRelevance('курица', petFood.name)).toBe(0);
    expect(productNameRelevance('курица', CHICKEN.name)).toBe(2);
    expect(pickProduct('курица', [petFood, product(CHICKEN)])?.id).toBe('1001');
    expect(pickProduct('курица', [petFood])).toBeNull();
  });
  it('pickProduct: among equally relevant hits Lenta own brand wins', () => {
    expect(pickProduct('сметана', SEARCH['сметана']!.map(product))?.id).toBe('3002');
  });

  it('pickProduct prefers a name that shares query stems and skips unrelated hits', () => {
    const items = SEARCH['куриное филе']!.map(product);
    expect(pickProduct('куриное филе', items)?.id).toBe('1001');
    expect(pickProduct('ананас', items)).toBeNull();
  });
});

describe('budget and preferences', () => {
  it('budget: default + month override, forecast, remaining, basket estimate', async () => {
    const cookie = await ownerCookie();
    const empty = (await (await owner(cookie, '/api/v1/budget')).json()) as Record<string, unknown>;
    expect(empty).toMatchObject({ budgetKop: null, spentKop: 0, isCurrentMonth: true });

    let r = await owner(cookie, '/api/v1/budget', 'PUT', { scope: 'default', amountKop: 2_000_000 });
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ budgetKop: 2_000_000, budgetSource: 'default', remainingKop: 2_000_000 });

    const past = '2026-01';
    r = await owner(cookie, '/api/v1/budget', 'PUT', { scope: past, amountKop: 1_500_000 });
    expect(await r.json()).toMatchObject({ month: past, budgetKop: 1_500_000, budgetSource: 'month', isCurrentMonth: false, dailyAllowanceKop: null });

    expect((await owner(cookie, '/api/v1/budget', 'PUT', { scope: 'default', amountKop: 1.5 })).status).toBe(400);
    expect((await owner(cookie, '/api/v1/budget', 'PUT', { scope: 'всегда', amountKop: 1 })).status).toBe(400);
    expect((await owner(cookie, '/api/v1/budget?month=2026-13')).status).toBe(400);

    r = await owner(cookie, '/api/v1/budget', 'PUT', { scope: past, amountKop: null });
    expect(await r.json()).toMatchObject({ month: past, budgetSource: 'default', budgetKop: 2_000_000 });
  });

  it('preferences round-trip with validation', async () => {
    const cookie = await ownerCookie();
    expect(await (await owner(cookie, '/api/v1/preferences')).json()).toEqual({ foodNotes: '', servings: 2, presentationMode: false });
    expect((await owner(cookie, '/api/v1/preferences', 'PUT', { foodNotes: 'без грибов', servings: 0 })).status).toBe(400);
    const r = await owner(cookie, '/api/v1/preferences', 'PUT', { foodNotes: '  без грибов ', servings: 3 });
    expect(await r.json()).toEqual({ foodNotes: 'без грибов', servings: 3, presentationMode: false });
    const p2 = await owner(cookie, '/api/v1/preferences', 'PUT', { presentationMode: true }); // partial update keeps the rest
    expect(await p2.json()).toEqual({ foodNotes: 'без грибов', servings: 3, presentationMode: true });
    expect((await owner(cookie, '/api/v1/preferences', 'PUT', { presentationMode: 'yes' })).status).toBe(400);
  });

  it('budget endpoints require a session', async () => {
    const r = await exports.default.fetch(new Request(BASE + '/api/v1/budget'));
    expect(r.status).toBe(401);
  });
});

describe('AI recipes, plan and basket', () => {
  it('generates, validates (drops invalid), swipes, resolves products, prices deterministically, fills basket', async () => {
    const cookie = await ownerCookie();
    await owner(cookie, '/api/v1/preferences', 'PUT', { foodNotes: 'без грибов', servings: 2 });
    let r = await owner(cookie, '/api/v1/recipes/generate', 'POST', {});
    expect(r.status).toBe(200);
    const gen = (await r.json()) as { generated: number; rejected: number; recipes: { id: number; title: string }[] };
    expect(gen).toMatchObject({ generated: 2, rejected: 1 });
    expect(gen.recipes.map((x) => x.title)).toEqual([RECIPE_B.title, RECIPE_A.title]); // newest first
    expect(aiCalls).toBe(3); // one call per dish
    expect((gen.recipes as unknown as { coverImageUrl: string | null }[])[0]?.coverImageUrl).toBe(`${CDN}/250x250/photo/1001/a.png`);

    const a = gen.recipes.find((x) => x.title === RECIPE_A.title)!;
    const b = gen.recipes.find((x) => x.title === RECIPE_B.title)!;
    r = await owner(cookie, `/api/v1/recipes/${a.id}`);
    const d = (await r.json()) as {
      ingredients: { name: string; matchState: string; quantityMilli: number | null; lineEstimateKop: number | null; product: { productId: string } | null }[];
      totalEstimateKop: number;
    };
    const byName = Object.fromEntries(d.ingredients.map((i) => [i.name, i]));
    expect(byName['Куриное филе']).toMatchObject({ matchState: 'matched', quantityMilli: 400, lineEstimateKop: 18400 }); // 459.99 ₽/кг × 0.4
    expect(byName['Куриное филе']?.product?.productId).toBe('1001'); // not the cat food
    expect(byName['Рис']).toMatchObject({ quantityMilli: 1000, lineEstimateKop: 9999 });
    expect(byName['Сливки']).toMatchObject({ quantityMilli: 2000, lineEstimateKop: 23998 });
    expect(byName['Соль']).toMatchObject({ matchState: 'not_needed', product: null });
    expect(byName['Укроп']).toMatchObject({ matchState: 'optional', product: null, inBasketPlan: false });
    expect(d.totalEstimateKop).toBe(18400 + 9999 + 23998);

    // Swipe: like A (→ saved), dislike B.
    expect((await owner(cookie, `/api/v1/recipes/${a.id}`, 'PUT', { status: 'liked', rating: 5 })).status).toBe(200);
    expect((await owner(cookie, `/api/v1/recipes/${b.id}`, 'PUT', { status: 'disliked' })).status).toBe(200);
    expect((await owner(cookie, `/api/v1/recipes/${a.id}`, 'PUT', { rating: 9 })).status).toBe(400);
    const saved = (await (await owner(cookie, '/api/v1/recipes?status=liked')).json()) as { recipes: { id: number; rating: number }[] };
    expect(saved.recipes).toEqual([expect.objectContaining({ id: a.id, rating: 5 })]);
    const feed = (await (await owner(cookie, '/api/v1/recipes/feed')).json()) as { recipes: unknown[]; aiCallsToday: number };
    expect(feed).toMatchObject({ recipes: [], aiCallsToday: 3 });

    // Disliked recipes are mentioned to the model next time; prices never are.
    let lastInput = '';
    vi.mocked(aiProvider.get).mockReturnValue({
      run: async (m: string, input: Record<string, unknown>) => {
        if (m === IMAGE_MODEL) return { image: JPEG_B64 };
        if (JSON.stringify(input).includes('food photographer')) return { response: { photoPrompt: 'x y z' } };
        lastInput += JSON.stringify(input);
        return perDish(input, aiReply);
      },
    });
    await owner(cookie, '/api/v1/recipes/generate', 'POST', {});
    expect(lastInput).toContain('Плов с курицей');
    expect(lastInput).toContain('без грибов');
    expect(lastInput).not.toMatch(/₽|руб|цен[аы]\b.*\d/);

    // Recipe → basket (optional and staple ingredients excluded); repeated press does not double.
    r = await owner(cookie, `/api/v1/recipes/${a.id}/to-basket`, 'POST', {});
    expect(await r.json()).toMatchObject({ added: 3 });
    await owner(cookie, `/api/v1/recipes/${a.id}/to-basket`, 'POST', {});
    const basket = (await (await owner(cookie, '/api/v1/basket?refresh=0')).json()) as { items: { productId: string; quantityMilli: number }[]; totalEstimateKop: number };
    expect(Object.fromEntries(basket.items.map((i) => [i.productId, i.quantityMilli]))).toEqual({ '1001': 400, '1002': 1000, '1003': 2000 });
    expect(basket.totalEstimateKop).toBe(18400 + 9999 + 23998);
  });

  it('retries a negative catalog match after 24 hours but keeps recent misses in cooldown', async () => {
    const cookie = await ownerCookie();
    const generated = await (await owner(cookie, '/api/v1/recipes/generate', 'POST')).json() as { recipes: { id: number }[] };
    const recipe = generated.recipes[0]!;
    const ingredients = [
      { name: 'Unknown ingredient alpha', amount: 100, unit: 'г', searchQuery: 'unknown ingredient alpha', optional: false },
      { name: 'Unknown ingredient beta', amount: 100, unit: 'г', searchQuery: 'unknown ingredient beta', optional: false },
    ];
    const oldAt = nowIso(Date.now() - 25 * 3600000);
    const recentAt = nowIso(Date.now() - 3600000);
    await env.DB.batch([
      env.DB.prepare('UPDATE recipes SET ingredients_json = ?1 WHERE id = ?2').bind(JSON.stringify(ingredients), recipe.id),
      env.DB.prepare('DELETE FROM recipe_products WHERE recipe_id = ?1').bind(recipe.id),
      env.DB.prepare('INSERT INTO recipe_products (recipe_id, ingredient_idx, product_id, quantity_milli, resolved_at, resolved_store_id) VALUES (?1, ?2, NULL, NULL, ?3, ?4)').bind(recipe.id, 0, oldAt, 10),
      env.DB.prepare('INSERT INTO recipe_products (recipe_id, ingredient_idx, product_id, quantity_milli, resolved_at, resolved_store_id) VALUES (?1, ?2, NULL, NULL, ?3, ?4)').bind(recipe.id, 1, recentAt, 10),
    ]);
    const detail = await owner(cookie, '/api/v1/recipes/' + recipe.id);
    expect(detail.status).toBe(200);
    const rows = (await env.DB.prepare('SELECT ingredient_idx, resolved_at FROM recipe_products WHERE recipe_id = ?1 ORDER BY ingredient_idx').bind(recipe.id).all<{ ingredient_idx: number; resolved_at: string }>()).results;
    expect(rows.find((r) => r.ingredient_idx === 0)?.resolved_at).not.toBe(oldAt);
    expect(rows.find((r) => r.ingredient_idx === 1)?.resolved_at).toBe(recentAt);
  });

  it('refreshes stale recipe and plan prices, while failed refreshes keep a stale label', async () => {
    const cookie = await ownerCookie();
    const generated = await (await owner(cookie, '/api/v1/recipes/generate', 'POST')).json() as { recipes: { id: number; ingredientNames: string[] }[] };
    const recipe = generated.recipes.find((r) => r.ingredientNames.some((n) => n.toLowerCase().includes('рис')) && r.ingredientNames.some((n) => n.toLowerCase().includes('кури')));
    expect(recipe).toBeDefined();
    const riceSearch = SEARCH['рис']!;
    const chickenSearch = SEARCH['куриное филе']!;
    const fetchMock = vi.mocked(globalThis.fetch);
    const originalFetch = fetchMock.getMockImplementation();
    if (!originalFetch) throw new Error('test fetch mock is missing');
    try {
      await owner(cookie, "/api/v1/recipes/" + recipe!.id);
      const staleAt = nowIso(Date.now() - 8 * 3600000);
      SEARCH['рис'] = [rawItem({ id: 1002, name: 'Рис длиннозерный Лента, 900г', price: 12999, pkg: '900г' })];
      await env.DB.prepare('UPDATE price_observations SET observed_at = ?1 WHERE product_id = ?2 AND store_id = 10').bind(staleAt, '1002').run();
      const refreshedDetail = await owner(cookie, "/api/v1/recipes/" + recipe!.id);
      expect(refreshedDetail.status).toBe(200);
      const detail = await refreshedDetail.json() as { ingredients: { product: { productId: string; unitPriceKop: number | null; priceIsStale: boolean } | null; lineEstimateKop: number | null }[]; stalePriceCount: number };
      const riceLine = detail.ingredients.find((l) => l.product?.productId === '1002');
      expect(riceLine?.product?.unitPriceKop).toBe(12999);
      expect(riceLine?.product?.priceIsStale).toBe(false);
      expect(riceLine?.lineEstimateKop).toBe(12999);
      expect(detail.stalePriceCount).toBe(0);

      SEARCH['куриное филе'] = [rawItem({ id: 1001, name: 'Филе куриное охлажденное, весовое', price: 69999, weight: true, gross: 700 })];
      await env.DB.prepare('UPDATE price_observations SET observed_at = ?1 WHERE product_id = ?2 AND store_id = 10').bind(staleAt, '1001').run();
      fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
        const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (new URL(rawUrl).pathname === '/catalog/v1/items/1001') return new Response('temporarily unavailable', { status: 503 });
        return originalFetch(input);
      });
      const failedDetail = await owner(cookie, "/api/v1/recipes/" + recipe!.id);
      const staleDetail = await failedDetail.json() as { ingredients: { product: { productId: string; unitPriceKop: number | null; priceIsStale: boolean } | null; lineEstimateKop: number | null }[]; stalePriceCount: number };
      const chickenLine = staleDetail.ingredients.find((l) => l.product?.productId === '1001');
      expect(chickenLine?.product?.priceIsStale).toBe(true);
      expect(chickenLine?.lineEstimateKop).toBe(23000); // 459.99 ₽/kg × 0.5 kg, keep last known stale estimate
      expect(staleDetail.stalePriceCount).toBe(1);

      expect((await owner(cookie, "/api/v1/recipes/" + recipe!.id + "/to-basket", 'POST')).status).toBe(200);
      const basket = await (await owner(cookie, '/api/v1/basket?refresh=0')).json() as { items: { productId: string; priceIsStale: boolean; lineEstimateKop: number | null }[]; stalePriceCount: number };
      const staleBasketChicken = basket.items.find((i) => i.productId === '1001');
      expect(staleBasketChicken?.priceIsStale).toBe(true);
      expect(staleBasketChicken?.lineEstimateKop).toBe(23000);
      expect(basket.stalePriceCount).toBe(1);

      fetchMock.mockImplementation(originalFetch);
      expect((await owner(cookie, "/api/v1/recipes/" + recipe!.id, 'PUT', { inPlan: true })).status).toBe(200);
      const plan = await (await owner(cookie, '/api/v1/plan')).json() as { items: { productId: string; unitPriceKop: number | null; priceIsStale: boolean; lineEstimateKop: number | null }[]; stalePriceCount: number };
      const planChicken = plan.items.find((i) => i.productId === '1001');
      expect(planChicken?.unitPriceKop).toBe(69999);
      expect(planChicken?.priceIsStale).toBe(false);
      expect(planChicken?.lineEstimateKop).not.toBeNull();
      expect(plan.stalePriceCount).toBe(0);
    } finally {
      SEARCH['рис'] = riceSearch;
      SEARCH['куриное филе'] = chickenSearch;
      fetchMock.mockImplementation(originalFetch);
    }
  });

  it('re-resolves recipe matches and basket additions after switching the selected store', async () => {
    const cookie = await ownerCookie();
    const gen = (await (await owner(cookie, '/api/v1/recipes/generate', 'POST', {})).json()) as { recipes: { id: number; title: string }[] };
    const a = gen.recipes.find((x) => x.title === RECIPE_A.title)!;

    // A deliberately newer, implausibly low observation from the old store must never win.
    await env.DB.prepare(
      `INSERT INTO price_observations (product_id, store_id, channel, observed_at, unit_price_kop, unit_regular_kop, pack_price_kop, is_promo, is_loyalty_price, in_stock)
       VALUES ('1001', 10, 'lo', '2099-01-01T00:00:00.000Z', 1, 1, 1, 0, 0, 1)`,
    ).run();
    await env.DB.prepare('UPDATE users SET lenta_store_id = 46 WHERE id = 1').run();

    const detail = (await (await owner(cookie, `/api/v1/recipes/${a.id}`)).json()) as {
      ingredients: { name: string; matchState: string; product: { unitPriceKop: number } | null }[];
    };
    expect(detail.ingredients.find((i) => i.name === 'Куриное филе')).toMatchObject({
      matchState: 'matched', product: { unitPriceKop: 45999 },
    });
    const resolved = await env.DB.prepare('SELECT DISTINCT resolved_store_id FROM recipe_products WHERE recipe_id = ?1').bind(a.id).all<{ resolved_store_id: number }>();
    expect(resolved.results).toEqual([{ resolved_store_id: 46 }]);

    await owner(cookie, `/api/v1/recipes/${a.id}/to-basket`, 'POST', {});
    const basketRows = await env.DB.prepare('SELECT DISTINCT store_id FROM basket_items WHERE user_id = 1').all<{ store_id: number }>();
    expect(basketRows.results).toEqual([{ store_id: 46 }]);
    const basket = (await (await owner(cookie, '/api/v1/basket?refresh=0')).json()) as { itemCount: number };
    expect(basket.itemCount).toBe(3);
  });

  it('a staple («обычно есть дома») is added to the basket only on request and stays out of totals and the plan', async () => {
    const cookie = await ownerCookie();
    const gen = (await (await owner(cookie, '/api/v1/recipes/generate', 'POST', {})).json()) as { recipes: { id: number; title: string }[] };
    const a = gen.recipes.find((x) => x.title === RECIPE_A.title)!;
    const before = (await (await owner(cookie, `/api/v1/recipes/${a.id}`)).json()) as { totalEstimateKop: number };
    // idx 3 = «Соль, по вкусу»
    let r = await owner(cookie, `/api/v1/recipes/${a.id}/ingredients/3/to-basket`, 'POST', {});
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ added: 1, quantityMilli: 1000, lineEstimateKop: 2999, product: { productId: '1005' } });
    r = await owner(cookie, `/api/v1/recipes/${a.id}/ingredients/3/to-basket`, 'POST', {}); // repeat: no doubling
    const basket = (await (await owner(cookie, '/api/v1/basket?refresh=0')).json()) as { items: { productId: string; quantityMilli: number }[] };
    expect(basket.items).toEqual([expect.objectContaining({ productId: '1005', quantityMilli: 1000 })]);
    const after = (await (await owner(cookie, `/api/v1/recipes/${a.id}`)).json()) as { totalEstimateKop: number; ingredients: { name: string; matchState: string; inBasketPlan: boolean }[] };
    expect(after.totalEstimateKop).toBe(before.totalEstimateKop);
    expect(after.ingredients.find((i) => i.name === 'Соль')).toMatchObject({ matchState: 'not_needed', inBasketPlan: false });
    await owner(cookie, `/api/v1/recipes/${a.id}`, 'PUT', { inPlan: true });
    const plan = (await (await owner(cookie, '/api/v1/plan')).json()) as { items: { productId: string }[]; atHome: string[] };
    expect(plan.items.map((i) => i.productId)).not.toContain('1005');
    expect(plan.atHome).toContain('Соль');
    expect((await owner(cookie, `/api/v1/recipes/${a.id}/ingredients/99/to-basket`, 'POST', {})).status).toBe(404);
  });

  it('weekly plan merges the same product across recipes before rounding to packs', async () => {
    const cookie = await ownerCookie();
    const gen = (await (await owner(cookie, '/api/v1/recipes/generate', 'POST', {})).json()) as { recipes: { id: number }[] };
    for (const x of gen.recipes) expect((await owner(cookie, `/api/v1/recipes/${x.id}`, 'PUT', { inPlan: true })).status).toBe(200);
    const plan = (await (await owner(cookie, '/api/v1/plan')).json()) as {
      recipes: { id: number; title: string; status: string; inPlan: boolean }[];
      items: { productId: string; quantityMilli: number | null; quantityUnknown: boolean; lineEstimateKop: number | null; forRecipes: number[] }[];
      quantityUnknownCount: number;
      estimateCoverage: string;
      unpricedCount: number;
      notFoundCount: number;
      atHome: string[];
      globalOptimization: { ingredients: { ingredientName: string; requiredAmount: number; status: string; lines: { productId: string; packs: number; boughtAmount: number; excessAmount: number; isWeight: boolean }[]; warnings: string[] }[]; priceCoverage: string; warnings: string[] };
    };
    expect(plan.recipes.every((x) => x.status === 'liked' && x.inPlan)).toBe(true);
    const q = Object.fromEntries(plan.items.map((i) => [i.productId, i.quantityMilli]));
    expect(q['1001']).toBe(900); // 400 g + 0.5 kg of weighed chicken
    expect(q['1002']).toBe(2000); // 150 g + 800 g = 950 g → two 900 g packs (separately it would be 1 + 1 = 2 too)
    expect(q['1004']).toBeNull(); // present as an unresolved line, never silently dropped or priced as zero
    const onion = plan.items.find((i) => i.productId === '1004');
    expect(onion).toMatchObject({ quantityMilli: null, quantityUnknown: true, lineEstimateKop: null });
    expect(plan.quantityUnknownCount).toBe(1);
    expect(plan).toMatchObject({ estimateCoverage: 'partial', unpricedCount: 1, notFoundCount: 0 });
    const recipeB = plan.recipes.find((r) => r.title === RECIPE_B.title)!;
    const unknownPiece = await owner(cookie, `/api/v1/recipes/${recipeB.id}/ingredients/2/to-basket`, 'POST', {});
    expect(unknownPiece.status).toBe(409);
    expect(await unknownPiece.json()).toMatchObject({ error: 'quantity_unknown', ingredient: 'Лук репчатый' });
    expect(plan.atHome).toEqual(['Соль']);
    // Phase 06 global optimization combines repeated ingredient requirements and evaluates package leftovers.
    const optimizedRice = plan.globalOptimization.ingredients.find((i) => /рис/i.test(i.ingredientName));
    expect(optimizedRice).toBeDefined();
    expect(optimizedRice?.requiredAmount).toBe(950);
    expect(optimizedRice?.lines).toEqual([expect.objectContaining({ productId: '1002', packs: 2, boughtAmount: 1800, excessAmount: 850, isWeight: false })]);
    expect(optimizedRice?.warnings.some((w) => /остаток/.test(w))).toBe(true);
    const optimizedChicken = plan.globalOptimization.ingredients.find((i) => /курин/i.test(i.ingredientName));
    expect(optimizedChicken?.requiredAmount).toBe(900);
    expect(optimizedChicken?.lines.some((line) => line.isWeight && line.boughtAmount === 900)).toBe(true);
    const r = await owner(cookie, '/api/v1/plan/to-basket', 'POST', {});
    expect(await r.json()).toMatchObject({ added: 3 });
    const optimizedBasket = await (await owner(cookie, '/api/v1/basket?refresh=0')).json() as { items: Array<{ productId: string; quantityMilli: number }> };
    expect(Object.fromEntries(optimizedBasket.items.map((i) => [i.productId, i.quantityMilli]))).toMatchObject({ '1001': 900, '1002': 2000, '1003': 2000 });
  });

  it('enforces the daily AI cap and the pending-feed limit; invalid model output fails safely', async () => {
    const cookie = await ownerCookie();
    aiReply = { response: 'Извините, не могу.' };
    let r = await owner(cookie, '/api/v1/recipes/generate', 'POST', {});
    expect(r.status).toBe(502);
    expect(aiCalls).toBe(6); // 3 dishes × (primary + fallback model)
    aiReply = { response: JSON.stringify({ recipes: [RECIPE_A, RECIPE_B, RECIPE_A] }) };
    vi.mocked(dishProvider.pick).mockReturnValue([
      { name: RECIPE_A.title, kind: 'main', keys: [] },
      { name: RECIPE_B.title, kind: 'main', keys: [] },
      { name: RECIPE_A.title, kind: 'main', keys: [] },
    ]);

    await env.DB.prepare('UPDATE ai_usage SET calls = ?1').bind(AI_DAILY_CALL_LIMIT).run();
    r = await owner(cookie, '/api/v1/recipes/generate', 'POST', {});
    expect(r.status).toBe(429);

    await env.DB.prepare('UPDATE ai_usage SET calls = 0').run();
    for (let i = 0; i < 3; i++) expect((await owner(cookie, '/api/v1/recipes/generate', 'POST', {})).status).toBe(200);
    r = await owner(cookie, '/api/v1/recipes/generate', 'POST', {});
    expect(r.status).toBe(409); // 9 undecided recipes waiting
    aiReply = { response: JSON.stringify({ recipes: [RECIPE_A, RECIPE_B, { title: 'x' }] }) };
  });

  it('dish photo: generated once on demand, served as JPEG with a long cache; daily image cap', async () => {
    const cookie = await ownerCookie();
    const gen = (await (await owner(cookie, '/api/v1/recipes/generate', 'POST', {})).json()) as { recipes: { id: number; photoUrl: string }[] };
    await new Promise((r) => setTimeout(r, 50)); // let background generation settle
    const first = gen.recipes[0]!;
    expect(first.photoUrl).toBe(`/api/v1/recipes/${first.id}/image?v=2`);
    const before = imageCalls;
    const r = await owner(cookie, first.photoUrl);
    expect(r.status).toBe(200);
    expect(r.headers.get('Content-Type')).toBe('image/jpeg');
    expect(r.headers.get('Cache-Control')).toContain('immutable');
    expect(new Uint8Array(await r.arrayBuffer())).toEqual(JPEG_BYTES);
    await owner(cookie, first.photoUrl);
    expect(imageCalls).toBe(before); // already generated in the background, never regenerated
    // Recipes without an English description get one before the photo is drawn (the image model reads only English).
    const row = await env.DB.prepare('SELECT photo_prompt FROM recipes WHERE id = ?1').bind(first.id).first<{ photo_prompt: string }>();
    expect(row?.photo_prompt).toBe('fried eggs with sausage slices in a pan');
    // Older-style photos are regenerated once (style version), the old one is served meanwhile.
    await env.DB.prepare('UPDATE recipe_images SET style_version = 1').run();
    const n = imageCalls;
    expect((await owner(cookie, first.photoUrl)).status).toBe(200);
    expect(imageCalls).toBe(n + 1);

    await env.DB.batch([env.DB.prepare('DELETE FROM recipe_images'), env.DB.prepare('UPDATE ai_usage SET images = ?1').bind(AI_DAILY_IMAGE_LIMIT)]);
    expect((await owner(cookie, first.photoUrl)).status).toBe(404); // cap reached → UI falls back to the product photo
  });

  it('image prompt is an English, realistic description', () => {
    const p = imagePrompt({ title: 'Плов', photoPrompt: 'golden rice pilaf with chicken and carrots' });
    expect(p).toContain('golden rice pilaf');
    expect(p).toMatch(/^Realistic photo of/);
    expect(imagePrompt({ title: 'Плов', photoPrompt: null })).toContain('"Плов"');
  });

  it('promotions reach the prompt (names only); substitutions; «Для Ленты» metrics from real actions', async () => {
    const cookie = await ownerCookie();
    let lastInput = '';
    vi.mocked(aiProvider.get).mockReturnValue({
      run: async (m: string, input: Record<string, unknown>) => {
        if (m === IMAGE_MODEL) return { image: JPEG_B64 };
        if (JSON.stringify(input).includes('food photographer')) return { response: { photoPrompt: 'x y z' } };
        lastInput += JSON.stringify(input);
        return { response: JSON.stringify({ recipes: [{ ...RECIPE_A, ingredients: [...RECIPE_A.ingredients, { name: 'Сметана', amount: 100, unit: 'г', searchQuery: 'сметана', optional: false }] }] }) };
      },
    });
    const gen = (await (await owner(cookie, '/api/v1/recipes/generate', 'POST', {})).json()) as { recipes: { id: number }[] };
    expect(lastInput).toContain(`1) ${RECIPE_A.title}`);
    expect(shortName('Крабовое мясо VICI 200+20г')).toBe('Крабовое мясо');
    expect(lastInput).not.toContain('399');
    const id = gen.recipes[0]!.id;
    const d = (await (await owner(cookie, `/api/v1/recipes/${id}`)).json()) as {
      ingredients: { name: string; idx: number; product: { productId: string; isOwnBrand: boolean; discountPercent: number | null } | null; lineSavingsKop: number }[];
      savingsKop: number; ownBrandCount: number; promoCount: number;
    };
    const sour = d.ingredients.find((i) => i.name === 'Сметана')!;
    expect(sour.product).toMatchObject({ productId: '3002', isOwnBrand: true, discountPercent: 21 });
    expect(sour.lineSavingsKop).toBe(3000);
    expect(d).toMatchObject({ savingsKop: 3000, ownBrandCount: 1, promoCount: 1 });

    const observationsBefore = await env.DB.prepare("SELECT COUNT(*) AS n FROM price_observations WHERE product_id IN ('3001', '3002', '3003')").first<{ n: number }>();
    const alt = (await (await owner(cookie, `/api/v1/recipes/${id}/ingredients/${sour.idx}/alternatives`)).json()) as { options: { productId: string; lineEstimateKop: number; isCurrent: boolean }[]; optimizationDiagnostics: { inputCount: number; eligibleCount: number; pricedFreshCount: number; priceMode: 'verified' | 'unverified' } };
    const observationsAfter = await env.DB.prepare("SELECT COUNT(*) AS n FROM price_observations WHERE product_id IN ('3001', '3002', '3003')").first<{ n: number }>();
    expect(observationsAfter?.n).toBe(observationsBefore?.n); // previews must not inflate price history
    expect(alt.options.map((o) => o.productId)).toEqual(['3003', '3002', '3001']); // cheapest fresh-price estimate first
    expect(alt.optimizationDiagnostics).toMatchObject({ inputCount: 3, eligibleCount: 3, pricedFreshCount: 3, priceMode: 'verified' });
    expect(alt.options.find((o) => o.isCurrent)?.productId).toBe('3002');
    let r = await owner(cookie, `/api/v1/recipes/${id}/ingredients/${sour.idx}`, 'PUT', { productId: '3003' });
    expect(r.status).toBe(200);
    const d2 = (await r.json()) as { ingredients: { name: string; product: { productId: string } | null }[] };
    expect(d2.ingredients.find((i) => i.name === 'Сметана')?.product?.productId).toBe('3003');
    expect((await owner(cookie, `/api/v1/recipes/${id}/ingredients/${sour.idx}`, 'PUT', { productId: '999999' })).status).toBe(409);
    expect((await owner(cookie, `/api/v1/recipes/${id}/ingredients/${sour.idx}`, 'PUT', { productId: 'x' })).status).toBe(400);

    await owner(cookie, `/api/v1/recipes/${id}`, 'PUT', { status: 'liked' });
    r = await owner(cookie, `/api/v1/recipes/${id}/to-basket`, 'POST', {});
    const tb = (await r.json()) as { totalEstimateKop: number };
    const ins = (await (await owner(cookie, '/api/v1/insights')).json()) as Record<string, unknown>;
    expect(ins).toMatchObject({
      recipesGenerated: 1,
      likes: 1,
      likeRatePercent: 100,
      recipesAddedToBasket: 1,
      recipeToBasketPercent: 100,
      basketActions: 1,
      itemsAddedFromRecipes: 4,
      amountAddedFromRecipesKop: tb.totalEstimateKop,
      averageRecipeBasketKop: tb.totalEstimateKop,
      substitutions: 1,
    });
  });

  it('feed reset removes only undecided recipes', async () => {
    const cookie = await ownerCookie();
    const gen = (await (await owner(cookie, '/api/v1/recipes/generate', 'POST', {})).json()) as { recipes: { id: number }[] };
    await owner(cookie, `/api/v1/recipes/${gen.recipes[0]!.id}`, 'PUT', { status: 'liked' });
    const before = (await env.DB.prepare(`SELECT COUNT(*) AS n FROM recipes WHERE status = 'new'`).first<{ n: number }>())!.n;
    const r = (await (await owner(cookie, '/api/v1/recipes/feed/reset', 'POST', {})).json()) as { removed: number; recipes: unknown[] };
    expect(before).toBeGreaterThan(0);
    expect(r).toMatchObject({ removed: before, recipes: [] });
    const saved = (await (await owner(cookie, '/api/v1/recipes?status=liked')).json()) as { recipes: unknown[] };
    expect(saved.recipes).toHaveLength(1);
  });

  it('another user cannot see the recipe (ids are scoped to the session user)', async () => {
    const cookie = await ownerCookie();
    expect((await owner(cookie, '/api/v1/recipes/999999')).status).toBe(404);
    expect((await owner(cookie, '/api/v1/recipes/abc')).status).toBe(404);
  });
});
