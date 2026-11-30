import { env, exports } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const BASE = 'https://lga.example';
const PASSWORD = 'test-owner-password-0123456789';

function rawItem(id: number, name: string, price: number, grams: number) {
  return {
    categoryId: 3,
    count: 10,
    id,
    images: [],
    isWeight: false,
    name,
    prices: {
      cost: price, costRegular: price, discount: 0, discountPercentage: 0,
      isLoyaltyCardPrice: false, isPromoactionPrice: false,
      price, priceRegular: price,
    },
    slug: 'fixture',
    storeId: 10,
    weight: { gross: grams, net: 0, package: `${grams}г` },
  };
}

const milk450 = rawItem(10, 'Молоко 2,5% 450г', 5990, 450);
const milk900 = rawItem(20, 'Молоко 2,5% 900г', 9900, 900);
const beef = rawItem(30, 'Говядина для тушения 500г', 18500, 500);
const onion = rawItem(40, 'Лук репчат весовой', 3999, 1000);
const flour = rawItem(50, 'Мука пшеничная 1кг', 7990, 1000);
const SEARCH: Record<string, unknown[]> = {
  'молоко': [milk450, milk900],
  'говядина': [beef],
  'лук': [onion],
  'мука': [flour],
};
let calls: string[] = [];
let failQuery: string | null = null;

beforeEach(async () => {
  calls = [];
  failQuery = null;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    calls.push(url.searchParams.get('query') ?? '');
    if (url.hostname !== 'integration.api.lenta.com') return new Response('unexpected host', { status: 599 });
    if (failQuery && url.searchParams.get('query') === failQuery) return new Response('upstream error', { status: 500 });
    if (url.pathname === '/catalog/v1/items') {
      const q = url.searchParams.get('query') ?? '';
      const items = SEARCH[q] ?? [];
      return Response.json({ items, total: items.length });
    }
    return new Response('not found', { status: 404 });
  });
  await env.DB.batch([
    env.DB.prepare('DELETE FROM price_observations'),
    env.DB.prepare('DELETE FROM receipt_lines'),
    env.DB.prepare('DELETE FROM receipts'),
    env.DB.prepare('DELETE FROM products'),
    env.DB.prepare('DELETE FROM recipe_products'),
    env.DB.prepare('DELETE FROM recipes'),
    env.DB.prepare('DELETE FROM basket_items'),
    env.DB.prepare('DELETE FROM sessions'),
    env.DB.prepare('DELETE FROM auth_failures'),
    env.DB.prepare('UPDATE users SET lenta_store_id = 10 WHERE id = 1'),
  ]);
});
afterEach(() => vi.restoreAllMocks());

async function ownerCookie(): Promise<string> {
  const res = await exports.default.fetch(new Request(BASE + '/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE },
    body: JSON.stringify({ password: PASSWORD }),
  }));
  return (res.headers.get('Set-Cookie') ?? '').split(';')[0]!;
}

function owner(cookie: string, path: string) {
  return exports.default.fetch(new Request(BASE + path, {
    headers: { Cookie: cookie, Origin: BASE },
  }));
}

async function seedRecipe(): Promise<number> {
  const ingredients = [
    { name: 'молоко', amount: 500, unit: 'г', searchQuery: 'молоко', optional: false },
    { name: 'говядина', amount: 300, unit: 'г', searchQuery: 'говядина', optional: false },
    { name: 'лук', amount: 100, unit: 'г', searchQuery: 'лук', optional: false },
    { name: 'мука', amount: 200, unit: 'г', searchQuery: 'мука', optional: false },
  ];
  const result = await env.DB.prepare(
    `INSERT INTO recipes (user_id, created_at, source, title, summary, time_minutes, servings, difficulty, kcal_per_serving, tags_json, ingredients_json, steps_json, photo_prompt)
     VALUES (1, '2026-11-30T12:00:00.000Z', 'test', 'Тестовый рецепт', 'Проверка подбора', 30, 2, 'легко', 500, '[]', ?1, '[]', NULL) RETURNING id`,
  ).bind(JSON.stringify(ingredients)).first<{ id: number }>();
  return result!.id;
}

describe('bounded live SKU alternatives endpoint', () => {
  it('requires an owner session', async () => {
    const res = await exports.default.fetch(new Request(BASE + '/api/v1/recipes/1/optimize-products'));
    expect(res.status).toBe(401);
  });

  it('returns a fresh-price optimized SKU for a paginated ingredient batch without changing recipe matches', async () => {
    const id = await seedRecipe();
    const cookie = await ownerCookie();
    const res = await owner(cookie, `/api/v1/recipes/${id}/optimize-products?start=0`);
    expect(res.status).toBe(200);
    const body = await res.json() as { ingredients: { ingredientIndex: number; optimization: { selected: { productId: string; lineEstimateKop: number } | null } }[]; nextStart: number | null; totalEligibleIngredients: number };
    expect(body.totalEligibleIngredients).toBe(4);
    expect(body.ingredients).toHaveLength(3);
    expect(body.ingredients[0]?.optimization.selected).toMatchObject({ productId: '20', lineEstimateKop: 9900 });
    expect(body.nextStart).toBe(3);
    expect(calls).toEqual(['молоко', 'говядина', 'лук']);
    const persistedMatches = await env.DB.prepare('SELECT COUNT(*) AS n FROM recipe_products WHERE recipe_id = ?1').bind(id).first<{ n: number }>();
    expect(persistedMatches?.n).toBe(0);
    const observations = await env.DB.prepare('SELECT COUNT(*) AS n FROM price_observations').first<{ n: number }>();
    expect(observations?.n).toBeGreaterThan(0);

    const next = await owner(cookie, `/api/v1/recipes/${id}/optimize-products?start=3`);
    expect(next.status).toBe(200);
    const nextBody = await next.json() as { ingredients: { ingredientIndex: number }[]; nextStart: number | null };
    expect(nextBody.ingredients.map(x => x.ingredientIndex)).toEqual([3]);
    expect(nextBody.nextStart).toBeNull();
    expect(calls).toEqual(['молоко', 'говядина', 'лук', 'мука']);
  });

  it('returns an empty result for failed upstream query without blocking successful siblings', async () => {
    const id = await seedRecipe();
    const cookie = await ownerCookie();
    failQuery = 'говядина';
    const res = await owner(cookie, `/api/v1/recipes/${id}/optimize-products?start=0`);
    expect(res.status).toBe(200);
    const body = await res.json() as { ingredients: { ingredientIndex: number; searchFailed: boolean; optimization: { status: string } }[] };
    expect(body.ingredients.find(x => x.ingredientIndex === 1)).toMatchObject({ searchFailed: true, optimization: { status: 'no-candidate' } });
    expect(body.ingredients.find(x => x.ingredientIndex === 0)?.searchFailed).toBe(false);
  });

  it('rejects invalid pagination offset', async () => {
    const id = await seedRecipe();
    const cookie = await ownerCookie();
    expect((await owner(cookie, `/api/v1/recipes/${id}/optimize-products?start=-1`)).status).toBe(400);
    expect((await owner(cookie, `/api/v1/recipes/${id}/optimize-products?start=999`)).status).toBe(400);
    expect((await owner(cookie, `/api/v1/recipes/${id}/optimize-products?start=5`)).status).toBe(400);
    const end = await owner(cookie, `/api/v1/recipes/${id}/optimize-products?start=4`);
    expect(end.status).toBe(200);
    expect(await end.json()).toMatchObject({ ingredients: [], nextStart: null, start: 4 });
    expect(calls).toEqual([]);
  });
});
