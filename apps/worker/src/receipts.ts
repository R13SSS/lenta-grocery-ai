/**
 * Read API for receipts, monthly spending and sync status (owner session).
 * All sums are computed by SQLite over integer kopecks — exact, no floating point.
 */
import type { Hono } from 'hono';
import { nowIso } from './auth.js';
import { isMonth, localDateOf, shiftMonth, type AppContext, type AppEnv, type Middleware } from './app-env.js';
import { productStatements } from './catalog.js';
import { fetchItem } from './lenta-catalog.js';

/** Receipt lines without an image get one from the catalog (≤ this many lookups per view). */
const MAX_IMAGE_LOOKUPS = 10;

/** The phone syncs at least daily; older than this is shown as stale. */
export const STALE_AFTER_HOURS = 30;

async function currentMonth(c: AppContext, userId: number): Promise<string> {
  const row = await c.env.DB.prepare('SELECT timezone FROM users WHERE id = ?1').bind(userId).first<{ timezone: string }>();
  return localDateOf(Date.now(), row?.timezone ?? 'Europe/Moscow').slice(0, 7);
}

export function registerReceiptRoutes(app: Hono<AppEnv>, requireSession: Middleware): void {
  app.get('/api/v1/sync', requireSession, async (c) => {
    const userId = c.get('session').userId;
    const db = c.env.DB;
    const [state, counts] = await db.batch([
      db
        .prepare(
          `SELECT last_attempt_at, last_success_at, last_status, last_error_code, reauth_required, consecutive_failures,
             last_client_version FROM sync_state WHERE user_id = ?1`,
        )
        .bind(userId),
      db
        .prepare(
          `SELECT
             (SELECT COUNT(*) FROM ingest_tokens WHERE user_id = ?1 AND revoked_at IS NULL) AS tokens,
             (SELECT COUNT(*) FROM receipts WHERE user_id = ?1) AS receipts,
             (SELECT COUNT(*) FROM receipt_conflicts WHERE user_id = ?1) AS conflicts,
             (SELECT COUNT(*) FROM receipt_parse_failures WHERE user_id = ?1) AS failures`,
        )
        .bind(userId),
    ]);
    const s = state?.results[0] as
      | {
          last_attempt_at: string | null;
          last_success_at: string | null;
          last_status: string | null;
          last_error_code: string | null;
          reauth_required: number;
          consecutive_failures: number;
          last_client_version: string | null;
        }
      | undefined;
    const n = counts?.results[0] as { tokens: number; receipts: number; conflicts: number; failures: number };
    const staleBefore = new Date(Date.now() - STALE_AFTER_HOURS * 3600_000).toISOString();
    const lastSuccessAt = s?.last_success_at ?? null;
    return c.json({
      connected: n.tokens > 0,
      lastAttemptAt: s?.last_attempt_at ?? null,
      lastSuccessAt,
      lastStatus: s?.last_status ?? null,
      lastErrorCode: s?.last_error_code ?? null,
      reauthRequired: s?.reauth_required === 1,
      consecutiveFailures: s?.consecutive_failures ?? 0,
      clientVersion: s?.last_client_version ?? null,
      stale: n.tokens > 0 && (lastSuccessAt === null || lastSuccessAt < staleBefore),
      staleAfterHours: STALE_AFTER_HOURS,
      receipts: n.receipts,
      conflicts: n.conflicts,
      parseFailures: n.failures,
    });
  });

  app.get('/api/v1/spending', requireSession, async (c) => {
    const userId = c.get('session').userId;
    const q = c.req.query('month');
    if (q !== undefined && !isMonth(q)) return c.json({ error: 'invalid_month' }, 400);
    const current = await currentMonth(c, userId);
    const month = q ?? current;
    const prev = shiftMonth(month, -1);
    const db = c.env.DB;
    const [totals, prevTotals, byDay] = await db.batch([
      db
        .prepare(
          `SELECT COALESCE(SUM(pay_sum_kop), 0) AS total, COALESCE(SUM(saving_kop), 0) AS saving, COUNT(*) AS n
           FROM receipts WHERE user_id = ?1 AND accounting_month = ?2`,
        )
        .bind(userId, month),
      db
        .prepare('SELECT COALESCE(SUM(pay_sum_kop), 0) AS total, COUNT(*) AS n FROM receipts WHERE user_id = ?1 AND accounting_month = ?2')
        .bind(userId, prev),
      db
        .prepare(
          `SELECT local_date AS date, SUM(pay_sum_kop) AS total FROM receipts
           WHERE user_id = ?1 AND accounting_month = ?2 GROUP BY local_date ORDER BY local_date`,
        )
        .bind(userId, month),
    ]);
    const t = totals?.results[0] as { total: number; saving: number; n: number };
    const p = prevTotals?.results[0] as { total: number; n: number };
    return c.json({
      month,
      isCurrentMonth: month === current,
      totalKop: t.total,
      savingKop: t.saving,
      receiptCount: t.n,
      byDay: (byDay?.results ?? []).map((r) => {
        const row = r as { date: string; total: number };
        return { date: row.date, totalKop: row.total };
      }),
      previous: { month: prev, totalKop: p.total, receiptCount: p.n },
    });
  });

  app.get('/api/v1/months', requireSession, async (c) => {
    const rows = await c.env.DB.prepare(
      `SELECT accounting_month AS month, SUM(pay_sum_kop) AS total, COUNT(*) AS n FROM receipts
       WHERE user_id = ?1 GROUP BY accounting_month ORDER BY accounting_month DESC`,
    )
      .bind(c.get('session').userId)
      .all<{ month: string; total: number; n: number }>();
    return c.json({ months: rows.results.map((r) => ({ month: r.month, totalKop: r.total, receiptCount: r.n })) });
  });

  app.get('/api/v1/receipts', requireSession, async (c) => {
    const userId = c.get('session').userId;
    const q = c.req.query('month');
    if (q !== undefined && !isMonth(q)) return c.json({ error: 'invalid_month' }, 400);
    const month = q ?? (await currentMonth(c, userId));
    const rows = await c.env.DB.prepare(
      `SELECT id, purchased_at_utc, source_datetime, local_date, store_title, store_address, pay_sum_kop, saving_kop, line_count
       FROM receipts WHERE user_id = ?1 AND accounting_month = ?2 ORDER BY purchased_at_utc DESC LIMIT 500`,
    )
      .bind(userId, month)
      .all<{
        id: number;
        purchased_at_utc: string;
        source_datetime: string;
        local_date: string;
        store_title: string;
        store_address: string | null;
        pay_sum_kop: number;
        saving_kop: number;
        line_count: number;
      }>();
    return c.json({
      month,
      receipts: rows.results.map((r) => ({
        id: r.id,
        purchasedAtUtc: r.purchased_at_utc,
        localDate: r.local_date,
        localTime: r.source_datetime.slice(11, 16), // Moscow wall clock (= Lenta UI)
        storeTitle: r.store_title,
        storeAddress: r.store_address,
        paySumKop: r.pay_sum_kop,
        savingKop: r.saving_kop,
        lineCount: r.line_count,
      })),
    });
  });

  app.get('/api/v1/receipts/:id', requireSession, async (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isSafeInteger(id) || id < 1) return c.json({ error: 'not_found' }, 404);
    const userId = c.get('session').userId;
    const db = c.env.DB;
    const [head, lines] = await db.batch([
      db
        .prepare(
          `SELECT id, source_receipt_id, purchased_at_utc, source_datetime, local_date, accounting_month, store_title,
             store_address, store_type, pay_sum_kop, saving_kop, loyalty_applied_centi, loyalty_points_centi, line_count, imported_at
           FROM receipts WHERE id = ?1 AND user_id = ?2`,
        )
        .bind(id, userId),
      db
        .prepare(
          `SELECT l.line_no, l.product_id, l.name, l.is_weighted, l.quantity_milli, l.unit_price_kop, l.position_value_kop,
             COALESCE(l.image_url, p.image_url) AS image_url, p.product_id IS NOT NULL AS known
           FROM receipt_lines l JOIN receipts r ON r.id = l.receipt_id
           LEFT JOIN products p ON p.product_id = l.product_id
           WHERE l.receipt_id = ?1 AND r.user_id = ?2 ORDER BY l.line_no`,
        )
        .bind(id, userId),
    ]);
    const h = head?.results[0] as Record<string, string | number | null> | undefined;
    if (!h) return c.json({ error: 'not_found' }, 404);
    type LineRow = {
      line_no: number;
      product_id: string;
      name: string;
      is_weighted: number;
      quantity_milli: number;
      unit_price_kop: number;
      position_value_kop: number;
      image_url: string | null;
      known: number;
    };
    const lineRows = (lines?.results ?? []) as LineRow[];
    // Fill missing product images from the public catalog once; cached in `products`.
    const missing = [...new Set(lineRows.filter((l) => !l.image_url && !l.known).map((l) => l.product_id))].slice(0, MAX_IMAGE_LOOKUPS);
    if (missing.length > 0) {
      const store = await db.prepare('SELECT lenta_store_id FROM users WHERE id = ?1').bind(userId).first<{ lenta_store_id: number | null }>();
      const storeId = store?.lenta_store_id ?? 10;
      const found = await Promise.allSettled(missing.map((id) => fetchItem(storeId, id)));
      const now = nowIso();
      const images = new Map<string, string>();
      const stmts = found.flatMap((f) => {
        if (f.status !== 'fulfilled' || !f.value) return [];
        if (f.value.imageUrl) images.set(f.value.id, f.value.imageUrl);
        return productStatements(c, f.value, storeId, now);
      });
      if (stmts.length > 0) await db.batch(stmts);
      for (const l of lineRows) if (!l.image_url) l.image_url = images.get(l.product_id) ?? null;
    }
    return c.json({
      receipt: {
        id: h['id'],
        sourceReceiptId: h['source_receipt_id'],
        purchasedAtUtc: h['purchased_at_utc'],
        localDate: h['local_date'],
        localTime: String(h['source_datetime']).slice(11, 16),
        accountingMonth: h['accounting_month'],
        storeTitle: h['store_title'],
        storeAddress: h['store_address'],
        storeType: h['store_type'],
        paySumKop: h['pay_sum_kop'],
        savingKop: h['saving_kop'],
        loyaltyAppliedCenti: h['loyalty_applied_centi'],
        loyaltyPointsCenti: h['loyalty_points_centi'],
        lineCount: h['line_count'],
        importedAt: h['imported_at'],
      },
      lines: lineRows.map((l) => {
        return {
          lineNo: l.line_no,
          productId: l.product_id,
          name: l.name,
          isWeighted: l.is_weighted === 1,
          quantityMilli: l.quantity_milli,
          unitPriceKop: l.unit_price_kop,
          positionValueKop: l.position_value_kop,
          imageUrl: l.image_url,
        };
      }),
    });
  });
}
