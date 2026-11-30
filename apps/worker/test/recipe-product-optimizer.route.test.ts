import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const BASE = 'https://lga.example';
const PASSWORD = 'test-owner-password-0123456789';
const CDN = 'https://cdn.api.lenta.com/resample/webp';

const ingredients = [
  { name: 'молоко', amount: 500, unit: 'г', searchQuery: 'молоко', optional: false },
  { name: 'бананы', amount: 300, unit: 'г', searchQuery: 'бананы', optional: false },
  { name: 'яйцо', amount: 2, unit: 'шт', searchQuery: 'яйца', optional: false },
  { name: 'соль', amount: null, unit: 'по вкусу', searchQuery: 'соль', optional: false },
  { name: 'помидоры', amount: 2, unit: 'шт', searchQuery: 'помидоры', optional: false },
  { name: 'макароны', amount: 200, unit: 'г', searchQuery: 'макароны', optional: false },
];

function item(id: number, name: string, price: number, pkg: string, gross: number) {
  return {
    categoryId: 3, count: 10, id,
    images: [{ id, pathPreview: `${CDN}/250x250/photo/${id}/catalog-image/a.png`, pathMedium: `${CDN}/500x500/photo/${id}/catalog-image/a.png`, position: 1 }],
    isWeight: false, name,
    prices: { cost: price, costRegular: price, discount: 0, discountPercentage: 0, isLoyaltyCardPrice: false, isPromoactionPrice: false, price, priceRegular: price },
    slug: 'fixture', storeId: 10, weight: { gross, net: 0, package: pkg },
  };
}

const milkSmall = item(1001, 'Молоко 2,5% 450г', 5990, '450г', 450);
const milkLarge = item(1002, 'Молоко 2,5% 900г', 9900, '900г', 900);
const bananas = item(2001, 'Бананы фасованные 950г', 4500, '950г', 950);
const eggs = item(3001, 'Яйца куриные С1 10шт', 12900, '10шт', 10);

let calls: string[] = [];
let catalogItems: Record<string, unknown>[] = [];
beforeEach(async () => {
  calls = [];
  catalogItems = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    calls.push(url.pathname + url.search);
    if (url.hostname !== 'integration.api.lenta.com') return new Response('bad host', { status: 599 });
    if (url.pathname === '/catalog/v1/items') return Response.json({ items: catalogItems, total: catalogItems.length });
    return new Response('not found', { status: 404 });
  });
  await env.DB.batch([
    env.DB.prepare('DELETE FROM basket_items'),
    env.DB.prepare('DELETE FROM recipe_products'),
    env.DB.prepare('DELETE FROM recipes'),
    env.DB.prepare('DELETE FROM price_observations'),
    env.DB.prepare('DELETE FROM products'),
    env.DB.prepare('DELETE FROM sessions'),
    env.DB.prepare('DELETE FROM auth_failures'),
    env.DB.prepare('UPDATE users SET lenta_store_id = 10 WHERE id = 1'),
  ]);
  await env.DB.prepare(`INSERT INTO recipes (user_id, created_at, source, title, summary, time_minutes, servings, difficulty, kcal_per_serving, tags_json, ingredients_json, steps_json, status, in_plan, rating, decided_at)
    VALUES (1, '2026-11-30T12:00:00.000Z', 'test', 'Тестовый рецепт', 'Описание', 20, 2, 'легко', NULL, '[]', ?1, '[]', 'new', 0, NULL, NULL`).bind(JSON.stringify(ingredients)).run();
});

async function cookie() {
  const res = await exports.default.fetch(new Request(BASE + '/api/v1/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: BASE }, body: JSON.stringify({ password: PASSWORD }),
  }));
  expect(res.status).toBe(200);
  return (res.headers.get('Set-Cookie') ?? '').split(';')[0]!;
}

function owner(cookie: string, path: string) {
  return exports.default.fetch(new Request(BASE + path, { headers: { Cookie: cookie, Origin: BASE } }));
}

describe('recipe product optimization route', () => {
  it('searches live catalog alternatives, picks lowest fresh-price cost, and stores observations', async () => {
    catalogItems = [milkSmall, milkLarge];
    const c = await cookie();
    const res = await owner(c, '/api/v1/recipes/1/optimize-products');
    expect(res.status).toBe(200);
    const body = await res.json() as { ingredients: { ingredientIndex: number; optimization: { status: string; selected: { productId: string; lineEstimateKop: number } | null; options: unknown[] }[]; nextStart: number | null };
    expect(body.ingredients).toHaveLength(3);
    const milk = body.ingredients[0]!.optimization;
    expect(milk.status).toBe('optimized-priced');
    expect(milk.selected).toMatchObject({ productId: '1002', lineEstimateKop: 9900 });
    expect(milk.options).toHaveLength(2);
    expect(body.nextStart).toBe(3);
    expect(calls).toHaveLength(3);
    expect(calls.every(x => x.includes('stores=10') && x.includes('channel=lo'))).toBe(true);
    const rows = await env.DB.prepare('SELECT COUNT(*) AS n FROM price_observations').first<{ n: number }>();
    expect(rows?.n).toBe(4);
  });

  it('paginates ingredient searches in a bounded batch of at most three', async () => {
    catalogItems = [milkLarge, bananas, eggs];
    const c = await cookie();
    const first = await (await owner(c, '/api/v1/recipes/1/optimize-products?start=0')).json() as { ingredients: { ingredientIndex: number }[]; nextStart: number | null; totalEligibleIngredients: number };
    expect(first.ingredients.map(x => x.ingredientIndex)).toEqual([0, 1, 2]);
    expect(first.nextStart).toBe(3); // cursor for the remaining bounded batch
    expect(first.totalEligibleIngredients).toBe(5);
    expect(calls).toHaveLength(3);
    const next = await (await owner(c, '/api/v1/recipes/1/optimize-products?start=3')).json() as { ingredients: { ingredientIndex: number }[]; nextStart: number | null };
    expect(next.ingredients.map(x => x.ingredientIndex)).toEqual([4, 5]);
    expect(next.nextStart).toBeNull();
    expect(calls).toHaveLength(5);
  });


  it('rejects invalid pagination and isolates recipe IDs to the owner', async () => {
    const c = await cookie();
    expect((await owner(c, '/api/v1/recipes/1/optimize-products?start=-1')).status).toBe(400);
    expect((await owner(c, '/api/v1/recipes/999/optimize-products')).status).toBe(404);
    expect((await exports.default.fetch(new Request(BASE + '/api/v1/recipes/1/optimize-products'))).status).toBe(401);
  });
});
