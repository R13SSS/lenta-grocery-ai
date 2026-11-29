import { env, exports } from 'cloudflare:workers';
import { PIECES, details, listItem } from '@lga/lenta-receipts/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mapCategory, mapProduct } from '../src/lenta-catalog.js';

const BASE = 'https://lga.example';
const PASSWORD = 'test-owner-password-0123456789';
const CDN = 'https://cdn.api.lenta.com/resample/webp';

/** Synthetic items in the shape returned by integration.api.lenta.com (captured 2026-11-26). */
function rawItem(o: { id: number; name: string; price: number; regular?: number; weight?: boolean; cost?: number; gross?: number; pkg?: string; count?: number }) {
  return {
    categoryId: 3,
    count: o.count ?? 10,
    id: o.id,
    images: [
      { id: o.id, pathPreview: `${CDN}/250x250/photo/${o.id}/catalog-image/b.png`, pathMedium: `${CDN}/500x500/photo/${o.id}/catalog-image/b.png`, position: 2 },
      { id: o.id, pathPreview: `${CDN}/250x250/photo/${o.id}/catalog-image/a.png`, pathMedium: `${CDN}/500x500/photo/${o.id}/catalog-image/a.png`, position: 1 },
    ],
    isWeight: o.weight ?? false,
    name: o.name,
    prices: {
      cost: o.cost ?? o.price,
      costRegular: o.cost ?? o.regular ?? o.price,
      discount: (o.regular ?? o.price) - o.price,
      discountPercentage: o.regular ? Math.trunc(((o.regular - o.price) * 100) / o.regular) : 0,
      isLoyaltyCardPrice: false,
      isPromoactionPrice: !!o.regular,
      price: o.price,
      priceRegular: o.regular ?? o.price,
    },
    slug: 'x',
    storeId: 10,
    weight: { gross: o.gross ?? 950, net: 0, package: o.pkg ?? '' },
  };
}

const MILK = rawItem({ id: 891993, name: 'Молоко NEO 0,5%, 950г', price: 20899, regular: 26599, pkg: '950г' });
const BANANAS = rawItem({ id: 640708, name: 'Бананы, фасованные, весовые', weight: true, cost: 18199, price: 21839, regular: 26879, gross: 1200 });

let calls: string[] = [];
let respond: (url: URL) => Response = () => new Response('{}', { status: 500 });

beforeEach(async () => {
  calls = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    calls.push(url.pathname + url.search);
    return respond(url);
  });
  await env.DB.batch([
    env.DB.prepare('DELETE FROM basket_items'),
    env.DB.prepare('UPDATE users SET lenta_store_id = 10 WHERE id = 1'),
    env.DB.prepare('DELETE FROM price_observations'),
    env.DB.prepare('DELETE FROM products'),
    env.DB.prepare('DELETE FROM receipt_lines'),
    env.DB.prepare('DELETE FROM receipts'),
    env.DB.prepare('DELETE FROM ingest_runs'),
    env.DB.prepare('DELETE FROM ingest_tokens'),
    env.DB.prepare('DELETE FROM sessions'),
    env.DB.prepare('DELETE FROM auth_failures'),
  ]);
});
afterEach(() => vi.restoreAllMocks());

function catalogResponder(items: Record<string, unknown>[]) {
  return (url: URL) => {
    if (url.hostname !== 'integration.api.lenta.com') return new Response('nope', { status: 599 });
    const m = /\/catalog\/v1\/items\/(\d+)$/.exec(url.pathname);
    if (m) {
      const it = items.find((i) => String(i['id']) === m[1]);
      return it ? Response.json(it) : Response.json({ error: 'not found' }, { status: 404 });
    }
    if (url.pathname === '/catalog/v1/items') return Response.json({ categories: [], items, total: 81 });
    if (url.pathname === '/catalog/v1/categories') {
      return Response.json({
        categories: [
          { hasChildren: true, iconUrl: '', id: 3, imageUrl: '', imageWebUrl: `${CDN.replace('/webp', '')}/0x0/category.png`, isAdult: false, level: 1, name: 'Молочные продукты, яйцо', parentId: 0, slug: 'm' },
          { hasChildren: true, iconUrl: '', id: 99, imageUrl: '', imageWebUrl: '', isAdult: true, level: 1, name: 'Алкоголь', parentId: 0, slug: 'a' },
        ],
      });
    }
    return new Response('?', { status: 404 });
  };
}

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

describe('catalog mapping (pure)', () => {
  it('piece goods: price per piece, first image by position, discount', () => {
    expect(mapProduct(MILK)).toMatchObject({
      id: '891993',
      isWeight: false,
      unitPriceKop: 20899,
      unitRegularPriceKop: 26599,
      packPriceKop: 20899,
      discountPercent: 21,
      isPromo: true,
      packageLabel: '950г',
      imageUrl: `${CDN}/250x250/photo/891993/catalog-image/a.png`,
      inStock: true,
    });
  });
  it('weighed goods: unit price is per kg (cost), pack price separate', () => {
    expect(mapProduct(BANANAS)).toMatchObject({ isWeight: true, unitPriceKop: 18199, unitRegularPriceKop: 18199, packPriceKop: 21839, grossGrams: 1200 });
  });
  it('drops items with non-integer or missing prices; ignores foreign image hosts', () => {
    expect(mapProduct({ ...MILK, prices: { ...MILK.prices, price: 208.99 } })).toBeNull();
    expect(mapProduct({ ...MILK, prices: undefined })).toBeNull();
    expect(mapProduct({ ...MILK, images: [{ pathPreview: 'https://evil.example/x.png', position: 1 }] })?.imageUrl).toBeNull();
  });
  it('categories: adult ones are hidden', () => {
    expect(mapCategory({ id: 1, name: 'Алкоголь', isAdult: true })).toBeNull();
    expect(mapCategory({ id: 3, name: 'Молочные', hasChildren: true, imageWebUrl: 'https://cdn.api.lenta.com/x.png' })).toEqual({
      id: 3,
      name: 'Молочные',
      imageUrl: 'https://cdn.api.lenta.com/x.png',
      hasChildren: true,
    });
  });
});

describe('catalog proxy', () => {
  it('lists categories and items for the owner store and channel lo', async () => {
    respond = catalogResponder([MILK, BANANAS]);
    const cookie = await ownerCookie();
    const cats = (await (await owner(cookie, '/api/v1/catalog/categories')).json()) as { categories: { id: number }[] };
    expect(cats.categories.map((x) => x.id)).toEqual([3]);
    const items = (await (await owner(cookie, '/api/v1/catalog/items?categoryId=128&offset=24')).json()) as { total: number; items: unknown[] };
    expect(items.total).toBe(81);
    expect(items.items).toHaveLength(2);
    expect(calls).toContain('/catalog/v1/categories?stores=10&channel=lo&retailBrand=lo&levels=1');
    expect(calls).toContain('/catalog/v1/items?stores=10&channel=lo&retailBrand=lo&categoryId=128&offset=24&limit=24');
  });

  it('validates input, needs the session, maps upstream failures to 502', async () => {
    expect((await exports.default.fetch(new Request(BASE + '/api/v1/catalog/items?q=x'))).status).toBe(401);
    const cookie = await ownerCookie();
    expect((await owner(cookie, '/api/v1/catalog/items')).status).toBe(400);
    expect((await owner(cookie, '/api/v1/catalog/items?categoryId=-1')).status).toBe(400);
    respond = () => new Response('err', { status: 500 });
    const r = await owner(cookie, '/api/v1/catalog/items?q=молоко');
    expect(r.status).toBe(502);
    expect(await r.json()).toEqual({ error: 'catalog_unavailable', upstreamStatus: 500 });
  });
});

describe('basket', () => {
  it('adds piece and weighed goods with prices from Lenta and a deterministic estimate', async () => {
    respond = catalogResponder([MILK, BANANAS]);
    const cookie = await ownerCookie();
    expect((await owner(cookie, '/api/v1/basket/items/891993', 'PUT', { quantityMilli: 2000 })).status).toBe(200);
    const res = await owner(cookie, '/api/v1/basket/items/640708', 'PUT', { quantityMilli: 530 });
    const b = (await res.json()) as { items: Record<string, unknown>[]; totalEstimateKop: number; itemCount: number };
    expect(b.itemCount).toBe(2);
    expect(b.items.map((i) => [i['productId'], i['quantityMilli'], i['unitPriceKop'], i['lineEstimateKop']])).toEqual([
      ['891993', 2000, 20899, 41798],
      ['640708', 530, 18199, 9645], // 181.99 ₽/kg × 0.53 kg = 96.4547 → 96.45
    ]);
    expect(b.totalEstimateKop).toBe(51443);
    expect(b.items[0]).toMatchObject({ name: 'Молоко NEO 0,5%, 950г', imageUrl: `${CDN}/250x250/photo/891993/catalog-image/a.png` });

    // Fresh prices are not re-fetched on read.
    calls = [];
    await owner(cookie, '/api/v1/basket');
    expect(calls).toEqual([]);
  });

  it('rejects invalid quantities, unknown products and foreign origins; 0 removes', async () => {
    respond = catalogResponder([MILK, BANANAS]);
    const cookie = await ownerCookie();
    expect((await owner(cookie, '/api/v1/basket/items/891993', 'PUT', { quantityMilli: 1500 })).status).toBe(400);
    expect((await owner(cookie, '/api/v1/basket/items/640708', 'PUT', { quantityMilli: 505 })).status).toBe(400);
    expect((await owner(cookie, '/api/v1/basket/items/111', 'PUT', { quantityMilli: 1000 })).status).toBe(404);
    expect((await owner(cookie, '/api/v1/basket/items/abc', 'PUT', { quantityMilli: 1000 })).status).toBe(404);
    const foreign = await exports.default.fetch(
      new Request(BASE + '/api/v1/basket/items/891993', {
        method: 'PUT',
        headers: { Cookie: cookie, 'Content-Type': 'application/json', Origin: 'https://evil.example' },
        body: '{"quantityMilli":1000}',
      }),
    );
    expect(foreign.status).toBe(403);
    await owner(cookie, '/api/v1/basket/items/891993', 'PUT', { quantityMilli: 1000 });
    const removed = (await (await owner(cookie, '/api/v1/basket/items/891993', 'PUT', { quantityMilli: 0 })).json()) as { itemCount: number };
    expect(removed.itemCount).toBe(0);
  });

  it('re-checks prices older than 6 hours and keeps the history', async () => {
    respond = catalogResponder([MILK]);
    const cookie = await ownerCookie();
    await owner(cookie, '/api/v1/basket/items/891993', 'PUT', { quantityMilli: 1000 });
    await env.DB.prepare("UPDATE price_observations SET observed_at = '2026-01-01T00:00:00.000Z'").run();
    respond = catalogResponder([{ ...MILK, prices: { ...MILK.prices, price: 19999 } }]);
    const b = (await (await owner(cookie, '/api/v1/basket')).json()) as { totalEstimateKop: number };
    expect(b.totalEstimateKop).toBe(19999);
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM price_observations').first<{ n: number }>();
    expect(n?.n).toBe(2);
  });

  it('uses only price observations of the owner store', async () => {
    respond = catalogResponder([MILK]);
    const cookie = await ownerCookie();
    await owner(cookie, '/api/v1/basket/items/891993', 'PUT', { quantityMilli: 1000 });
    // A newer observation from another store (e.g. the old delivery hub 46) must be ignored.
    await env.DB.prepare(
      `INSERT INTO price_observations (product_id, store_id, channel, observed_at, unit_price_kop, unit_regular_kop, pack_price_kop, is_promo, is_loyalty_price, in_stock)
       VALUES ('891993', 46, 'lo', '2099-01-01T00:00:00.000Z', 1, 1, 1, 0, 0, 1)`,
    ).run();
    const b = (await (await owner(cookie, '/api/v1/basket?refresh=0')).json()) as { totalEstimateKop: number };
    expect(b.totalEstimateKop).toBe(20899);
  });

  it('isolates basket contents by selected store and restores a product when re-added there', async () => {
    respond = catalogResponder([MILK]);
    const cookie = await ownerCookie();
    await owner(cookie, '/api/v1/basket/items/891993', 'PUT', { quantityMilli: 1000 });
    const before = (await (await owner(cookie, '/api/v1/basket?refresh=0')).json()) as { itemCount: number };
    expect(before.itemCount).toBe(1);

    await env.DB.prepare('UPDATE users SET lenta_store_id = 46 WHERE id = 1').run();
    const switched = (await (await owner(cookie, '/api/v1/basket?refresh=0')).json()) as { itemCount: number; totalEstimateKop: number };
    expect(switched).toMatchObject({ itemCount: 0, totalEstimateKop: 0 });

    await owner(cookie, '/api/v1/basket/items/891993', 'PUT', { quantityMilli: 2000 });
    const rows = await env.DB.prepare('SELECT store_id, quantity_milli FROM basket_items WHERE user_id = 1 AND product_id = ?1 ORDER BY store_id').bind('891993').all<{ store_id: number; quantity_milli: number }>();
    expect(rows.results).toEqual([{ store_id: 10, quantity_milli: 1000 }, { store_id: 46, quantity_milli: 2000 }]);
    const current = (await (await owner(cookie, '/api/v1/basket?refresh=0')).json()) as { itemCount: number; items: { quantityMilli: number }[] };
    expect(current).toMatchObject({ itemCount: 1, items: [{ quantityMilli: 2000 }] });

    // Clearing the active store must not erase the other store's saved basket.
    await owner(cookie, '/api/v1/basket/clear', 'POST', {});
    expect(await (await owner(cookie, '/api/v1/basket?refresh=0')).json()).toMatchObject({ itemCount: 0 });
    await env.DB.prepare('UPDATE users SET lenta_store_id = 10 WHERE id = 1').run();
    const restored = (await (await owner(cookie, '/api/v1/basket?refresh=0')).json()) as { itemCount: number; items: { quantityMilli: number }[] };
    expect(restored).toMatchObject({ itemCount: 1, items: [{ quantityMilli: 1000 }] });
  });

  it('keeps working with the last known price when Lenta is down', async () => {
    respond = catalogResponder([MILK]);
    const cookie = await ownerCookie();
    await owner(cookie, '/api/v1/basket/items/891993', 'PUT', { quantityMilli: 1000 });
    await env.DB.prepare("UPDATE price_observations SET observed_at = '2026-01-01T00:00:00.000Z'").run();
    respond = () => new Response('down', { status: 503 });
    const r = await owner(cookie, '/api/v1/basket');
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ totalEstimateKop: 20899, pricesObservedSince: '2026-01-01T00:00:00.000Z' });
  });
});

describe('receipt images', () => {
  it('fills missing line images from the catalog once and caches them', async () => {
    const cookie = await ownerCookie();
    const tok = (await (await owner(cookie, '/api/v1/ingest-tokens', 'POST', { label: 'iPhone' })).json()) as { token: string };
    const phone = (path: string, body: unknown) =>
      exports.default.fetch(
        new Request(BASE + path, { method: 'POST', headers: { Authorization: `Bearer ${tok.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      );
    const l = (await (await phone('/api/v1/ingest/list', { clientVersion: '1', windowStart: '2026-09-01', windowEnd: '2026-12-31', sessionTokenPresent: true, items: [listItem(PIECES)] })).json()) as { runId: number };
    await phone('/api/v1/ingest/details', { runId: l.runId, receipts: [{ listItem: listItem(PIECES), details: details(PIECES) }] });
    const id = (await env.DB.prepare('SELECT id FROM receipts').first<{ id: number }>())!.id;

    // PIECES lines 123456 and 98765 have no image; 555001 has one from the receipt.
    respond = catalogResponder([rawItem({ id: 123456, name: 'Молоко', price: 8999 })]);
    calls = [];
    const r1 = (await (await owner(cookie, `/api/v1/receipts/${id}`)).json()) as { lines: { productId: string; imageUrl: string | null }[] };
    expect(r1.lines.map((x) => x.imageUrl)).toEqual([
      `${CDN}/250x250/photo/123456/catalog-image/a.png`,
      null,
      'https://cdn.example.test/img/1x1/small',
    ]);
    expect(calls.filter((c) => c.startsWith('/catalog/v1/items/')).sort()).toEqual([
      '/catalog/v1/items/123456?stores=10&channel=lo&retailBrand=lo',
      '/catalog/v1/items/98765?stores=10&channel=lo&retailBrand=lo',
    ]);
    calls = [];
    await owner(cookie, `/api/v1/receipts/${id}`);
    expect(calls).toEqual(['/catalog/v1/items/98765?stores=10&channel=lo&retailBrand=lo']); // unknown one retried, found one cached
  });
});
