/**
 * Catalog browsing (proxy to Lenta's public Integration API) and the owner's basket.
 * Basket totals are deterministic estimates from the latest dated price observation:
 *   piece goods: unit price × pieces; weighed goods: price per kg × grams, half-up to kopecks.
 */
import type { Hono } from 'hono';
import { kopecks, mulMilliHalfUp, sum } from '@lga/money';
import { nowIso } from './auth.js';
import { isRecord, readJsonBody, type AppContext, type AppEnv, type Middleware } from './app-env.js';
import { CATALOG_CHANNEL, CatalogError, fetchCategories, fetchItem, fetchItems, type CatalogProduct } from './lenta-catalog.js';

export const PAGE_SIZE = 24;
/** Basket prices older than this are re-checked on read (≤ MAX_REFRESH per request). */
export const PRICE_MAX_AGE_HOURS = 6;
const MAX_REFRESH = 15;
const MAX_BASKET_ITEMS = 200;
const PRODUCT_ID_RE = /^\d{1,12}$/;

async function storeOf(c: AppContext, userId: number): Promise<number> {
  const row = await c.env.DB.prepare('SELECT lenta_store_id FROM users WHERE id = ?1').bind(userId).first<{ lenta_store_id: number | null }>();
  return row?.lenta_store_id ?? 10;
}

function upstreamError(c: AppContext, e: unknown) {
  if (e instanceof CatalogError) return c.json({ error: 'catalog_unavailable', upstreamStatus: e.status }, 502);
  if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) return c.json({ error: 'catalog_timeout' }, 504);
  throw e;
}

/** Statements that cache product metadata and append a price observation. */
export function productStatements(c: AppContext, p: CatalogProduct, storeId: number, now: string): D1PreparedStatement[] {
  const db = c.env.DB;
  return [
    db
      .prepare(
        `INSERT INTO products (product_id, name, image_url, is_weight, package_label, gross_grams, category_id, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
         ON CONFLICT(product_id) DO UPDATE SET name = excluded.name, image_url = COALESCE(excluded.image_url, products.image_url),
           is_weight = excluded.is_weight, package_label = excluded.package_label, gross_grams = excluded.gross_grams,
           category_id = excluded.category_id, updated_at = excluded.updated_at`,
      )
      .bind(p.id, p.name, p.imageUrl, p.isWeight ? 1 : 0, p.packageLabel, p.grossGrams, p.categoryId, now),
    db
      .prepare(
        `INSERT INTO price_observations (product_id, store_id, channel, observed_at, unit_price_kop, unit_regular_kop,
           pack_price_kop, is_promo, is_loyalty_price, in_stock) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`,
      )
      .bind(
        p.id,
        storeId,
        CATALOG_CHANNEL,
        now,
        p.unitPriceKop,
        p.unitRegularPriceKop,
        p.packPriceKop,
        p.isPromo ? 1 : 0,
        p.isLoyaltyPrice ? 1 : 0,
        p.inStock ? 1 : 0,
      ),
  ];
}

interface BasketRow {
  product_id: string;
  quantity_milli: number;
  name: string;
  image_url: string | null;
  is_weight: number;
  package_label: string | null;
  gross_grams: number | null;
  unit_price_kop: number | null;
  unit_regular_kop: number | null;
  in_stock: number | null;
  observed_at: string | null;
}

const BASKET_SQL = `
  SELECT b.product_id, b.quantity_milli, p.name, p.image_url, p.is_weight, p.package_label, p.gross_grams,
         o.unit_price_kop, o.unit_regular_kop, o.in_stock, o.observed_at
  FROM basket_items b
  JOIN products p ON p.product_id = b.product_id
  JOIN users u ON u.id = b.user_id
  LEFT JOIN price_observations o ON o.id = (
    SELECT id FROM price_observations
    WHERE product_id = b.product_id AND store_id = COALESCE(u.lenta_store_id, 10)
    ORDER BY observed_at DESC, id DESC LIMIT 1)
  WHERE b.user_id = ?1 AND b.store_id = COALESCE(u.lenta_store_id, 10)
  ORDER BY b.added_at, b.product_id`;

function basketView(rows: BasketRow[]) {
  const items = rows.map((r) => {
    const isWeight = r.is_weight === 1;
    const unit = r.unit_price_kop;
    const staleBefore = nowIso(Date.now() - PRICE_MAX_AGE_HOURS * 3600000);
    const priceIsStale = r.observed_at === null || r.observed_at < staleBefore;
    // Unit price is per piece or per kg; quantity is in thousandths of that unit → one exact rule.
    const line = unit === null ? null : mulMilliHalfUp(kopecks(unit), r.quantity_milli);
    return {
      productId: r.product_id,
      name: r.name,
      imageUrl: r.image_url,
      isWeight,
      packageLabel: r.package_label,
      grossGrams: r.gross_grams,
      quantityMilli: r.quantity_milli,
      unitPriceKop: unit,
      unitRegularPriceKop: r.unit_regular_kop,
      inStock: r.in_stock === null ? null : r.in_stock === 1,
      priceObservedAt: r.observed_at,
      priceIsStale,
      lineEstimateKop: line,
    };
  });
  const priced = items.filter((i) => i.lineEstimateKop !== null);
  const oldest = priced.reduce<string | null>((m, i) => (m === null || (i.priceObservedAt ?? '') < m ? i.priceObservedAt : m), null);
  return {
    items,
    itemCount: items.length,
    totalEstimateKop: sum(priced.map((i) => kopecks(i.lineEstimateKop as number))),
    unpricedCount: items.length - priced.length,
    stalePriceCount: items.filter((i) => i.priceIsStale && i.unitPriceKop !== null).length,
    pricesObservedSince: oldest,
    priceSource: 'Каталог Ленты для вашего магазина (как на lenta.com); цены по Карте №1 с лимитом могут быть ниже',
  };
}

function validQuantity(q: unknown, isWeight: boolean): q is number {
  if (typeof q !== 'number' || !Number.isSafeInteger(q) || q < 0 || q > 1_000_000) return false;
  return isWeight ? q % 10 === 0 : q % 1000 === 0;
}

export function registerCatalogRoutes(app: Hono<AppEnv>, requireSession: Middleware): void {
  app.get('/api/v1/catalog/categories', requireSession, async (c) => {
    const parent = c.req.query('parentId');
    const parentId = parent === undefined ? undefined : Number(parent);
    if (parentId !== undefined && (!Number.isSafeInteger(parentId) || parentId <= 0)) return c.json({ error: 'invalid_request' }, 400);
    try {
      const categories = await fetchCategories(await storeOf(c, c.get('session').userId), parentId);
      c.header('Cache-Control', 'private, max-age=3600');
      return c.json({ categories });
    } catch (e) {
      return upstreamError(c, e);
    }
  });

  app.get('/api/v1/catalog/items', requireSession, async (c) => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 100);
    const cat = c.req.query('categoryId');
    const categoryId = cat === undefined ? undefined : Number(cat);
    const offset = Number(c.req.query('offset') ?? '0');
    if ((categoryId !== undefined && (!Number.isSafeInteger(categoryId) || categoryId <= 0)) || !Number.isSafeInteger(offset) || offset < 0 || offset > 5000) {
      return c.json({ error: 'invalid_request' }, 400);
    }
    if (!q && categoryId === undefined) return c.json({ error: 'query_or_category_required' }, 400);
    try {
      const r = await fetchItems(await storeOf(c, c.get('session').userId), {
        ...(q ? { query: q } : {}),
        ...(categoryId !== undefined ? { categoryId } : {}),
        offset,
        limit: PAGE_SIZE,
      });
      return c.json({ total: r.total, offset, pageSize: PAGE_SIZE, items: r.items });
    } catch (e) {
      return upstreamError(c, e);
    }
  });

  app.get('/api/v1/catalog/items/:id', requireSession, async (c) => {
    const id = c.req.param('id') ?? '';
    if (!PRODUCT_ID_RE.test(id)) return c.json({ error: 'not_found' }, 404);
    try {
      const storeId = await storeOf(c, c.get('session').userId);
      const p = await fetchItem(storeId, id);
      if (!p) return c.json({ error: 'not_found' }, 404);
      await c.env.DB.batch(productStatements(c, p, storeId, nowIso()));
      return c.json({ item: p });
    } catch (e) {
      return upstreamError(c, e);
    }
  });

  app.get('/api/v1/basket', requireSession, async (c) => {
    const userId = c.get('session').userId;
    const db = c.env.DB;
    let rows = (await db.prepare(BASKET_SQL).bind(userId).all<BasketRow>()).results;
    const staleBefore = nowIso(Date.now() - PRICE_MAX_AGE_HOURS * 3_600_000);
    const stale = rows.filter((r) => r.observed_at === null || r.observed_at < staleBefore).slice(0, MAX_REFRESH);
    if (stale.length > 0 && c.req.query('refresh') !== '0') {
      const storeId = await storeOf(c, userId);
      const now = nowIso();
      const fetched = await Promise.allSettled(stale.map((r) => fetchItem(storeId, r.product_id)));
      const stmts = fetched.flatMap((f) => (f.status === 'fulfilled' && f.value ? productStatements(c, f.value, storeId, now) : []));
      if (stmts.length > 0) {
        await db.batch(stmts);
        rows = (await db.prepare(BASKET_SQL).bind(userId).all<BasketRow>()).results;
      }
    }
    return c.json(basketView(rows));
  });

  /** Sets the quantity of one product (0 removes it). Product data and price come from Lenta, not the client. */
  app.put('/api/v1/basket/items/:id', requireSession, async (c) => {
    const id = c.req.param('id') ?? '';
    if (!PRODUCT_ID_RE.test(id)) return c.json({ error: 'not_found' }, 404);
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const quantity = isRecord(parsed.body) ? parsed.body['quantityMilli'] : undefined;
    const userId = c.get('session').userId;
    const db = c.env.DB;
    const now = nowIso();
    const storeId = await storeOf(c, userId);

    if (quantity === 0) {
      const storeId = await storeOf(c, userId);
      await db.prepare('DELETE FROM basket_items WHERE user_id = ?1 AND product_id = ?2 AND store_id = ?3').bind(userId, id, storeId).run();
      return c.json(basketView((await db.prepare(BASKET_SQL).bind(userId).all<BasketRow>()).results));
    }

    let known = await db
      .prepare(
        `SELECT p.is_weight, (SELECT MAX(observed_at) FROM price_observations o
           WHERE o.product_id = p.product_id AND o.store_id = (SELECT COALESCE(lenta_store_id, 10) FROM users WHERE id = ?2)) AS observed_at
         FROM products p WHERE p.product_id = ?1`,
      )
      .bind(id, userId)
      .first<{ is_weight: number; observed_at: string | null }>();
    const stmts: D1PreparedStatement[] = [];
    if (!known || !known.observed_at || known.observed_at < nowIso(Date.now() - PRICE_MAX_AGE_HOURS * 3_600_000)) {
      try {
        const storeId = await storeOf(c, userId);
        const p = await fetchItem(storeId, id);
        if (!p && !known) return c.json({ error: 'not_found' }, 404);
        if (p) {
          stmts.push(...productStatements(c, p, storeId, now));
          known = { is_weight: p.isWeight ? 1 : 0, observed_at: now };
        }
      } catch (e) {
        if (!known) return upstreamError(c, e);
      }
    }
    if (!known || !validQuantity(quantity, known.is_weight === 1)) return c.json({ error: 'invalid_quantity' }, 400);

    const count = await db.prepare('SELECT COUNT(*) AS n FROM basket_items WHERE user_id = ?1 AND store_id = ?2 AND product_id != ?3').bind(userId, storeId, id).first<{ n: number }>();
    if ((count?.n ?? 0) >= MAX_BASKET_ITEMS) return c.json({ error: 'basket_full' }, 409);

    stmts.push(
      db
        .prepare(
          `INSERT INTO basket_items (user_id, product_id, quantity_milli, added_at, updated_at, store_id) VALUES (?1, ?2, ?3, ?4, ?4, ?5)
           ON CONFLICT(user_id, product_id, store_id) DO UPDATE SET quantity_milli = excluded.quantity_milli, updated_at = excluded.updated_at`,
        )
        .bind(userId, id, quantity, now, storeId),
    );
    await db.batch(stmts);
    return c.json(basketView((await db.prepare(BASKET_SQL).bind(userId).all<BasketRow>()).results));
  });

  app.post('/api/v1/basket/clear', requireSession, async (c) => {
    const userId = c.get('session').userId;
    const storeId = await storeOf(c, userId);
    await c.env.DB.prepare('DELETE FROM basket_items WHERE user_id = ?1 AND store_id = ?2').bind(userId, storeId).run();
    return c.json(basketView([]));
  });
}
