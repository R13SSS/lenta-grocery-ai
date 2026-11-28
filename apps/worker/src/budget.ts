/**
 * Monthly budget, spending forecast and food preferences (owner session).
 * All arithmetic is integer kopecks; forecasts are deterministic (linear pace), never AI.
 */
import type { Hono } from 'hono';
import { nowIso } from './auth.js';
import { isMonth, isRecord, localDateOf, readJsonBody, type AppContext, type AppEnv, type Middleware } from './app-env.js';

export interface BudgetView {
  month: string;
  isCurrentMonth: boolean;
  budgetKop: number | null;
  budgetSource: 'month' | 'default' | null;
  spentKop: number;
  remainingKop: number | null;
  daysInMonth: number;
  daysElapsed: number;
  forecastKop: number;
  forecastOverKop: number | null;
  dailyAllowanceKop: number | null;
  basketEstimateKop: number;
}

const daysIn = (month: string): number => {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

/** a × b / c rounded half-up, integers only (a, b, c ≥ 0, c > 0). */
export function mulDivHalfUp(a: number, b: number, c: number): number {
  const n = a * b * 2 + c;
  if (!Number.isSafeInteger(n)) throw new Error('overflow');
  return (n - (n % (2 * c))) / (2 * c);
}

export async function budgetView(c: AppContext, userId: number, monthArg?: string): Promise<BudgetView> {
  const db = c.env.DB;
  const tzRow = await db.prepare('SELECT timezone FROM users WHERE id = ?1').bind(userId).first<{ timezone: string }>();
  const today = localDateOf(Date.now(), tzRow?.timezone ?? 'Europe/Moscow');
  const current = today.slice(0, 7);
  const month = monthArg ?? current;
  const [b, spent, basket] = await db.batch([
    db
      .prepare(
        `SELECT amount_kop, month FROM monthly_budgets WHERE user_id = ?1 AND month IN (?2, 'default')
         ORDER BY CASE month WHEN 'default' THEN 1 ELSE 0 END LIMIT 1`,
      )
      .bind(userId, month),
    db.prepare('SELECT COALESCE(SUM(pay_sum_kop), 0) AS s FROM receipts WHERE user_id = ?1 AND accounting_month = ?2').bind(userId, month),
    db
      .prepare(
        `SELECT b.quantity_milli AS q, o.unit_price_kop AS p FROM basket_items b JOIN users u ON u.id = b.user_id
         LEFT JOIN price_observations o ON o.id = (SELECT id FROM price_observations WHERE product_id = b.product_id
           AND store_id = COALESCE(u.lenta_store_id, 10) ORDER BY observed_at DESC, id DESC LIMIT 1)
         WHERE b.user_id = ?1 AND b.store_id = COALESCE(u.lenta_store_id, 10)`,
      )
      .bind(userId),
  ]);
  const budgetRow = b?.results[0] as { amount_kop: number; month: string } | undefined;
  const spentKop = (spent?.results[0] as { s: number }).s;
  const basketEstimateKop = ((basket?.results ?? []) as { q: number; p: number | null }[]).reduce(
    (acc, r) => (r.p === null ? acc : acc + mulDivHalfUp(r.p, r.q, 1000)),
    0,
  );
  const days = daysIn(month);
  const isCurrentMonth = month === current;
  const elapsed = month < current ? days : month > current ? 0 : Number(today.slice(8, 10));
  const forecastKop = elapsed === 0 ? spentKop : isCurrentMonth ? mulDivHalfUp(spentKop, days, elapsed) : spentKop;
  const budgetKop = budgetRow?.amount_kop ?? null;
  const remainingKop = budgetKop === null ? null : budgetKop - spentKop;
  const daysLeft = days - elapsed + (isCurrentMonth ? 1 : 0); // today counts as still spendable
  return {
    month,
    isCurrentMonth,
    budgetKop,
    budgetSource: budgetRow ? (budgetRow.month === 'default' ? 'default' : 'month') : null,
    spentKop,
    remainingKop,
    daysInMonth: days,
    daysElapsed: elapsed,
    forecastKop,
    forecastOverKop: budgetKop === null ? null : Math.max(0, forecastKop - budgetKop),
    dailyAllowanceKop:
      remainingKop === null || !isCurrentMonth || daysLeft <= 0 ? null : remainingKop <= 0 ? 0 : Math.trunc(remainingKop / daysLeft),
    basketEstimateKop,
  };
}

export function registerBudgetRoutes(app: Hono<AppEnv>, requireSession: Middleware): void {
  app.get('/api/v1/budget', requireSession, async (c) => {
    const q = c.req.query('month');
    if (q !== undefined && !isMonth(q)) return c.json({ error: 'invalid_month' }, 400);
    return c.json(await budgetView(c, c.get('session').userId, q));
  });

  /** { amountKop, scope: 'default' | 'YYYY-MM' } — amountKop null removes the budget for that scope. */
  app.put('/api/v1/budget', requireSession, async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const b = parsed.body;
    if (!isRecord(b)) return c.json({ error: 'invalid_request' }, 400);
    const scope = b['scope'];
    const amount = b['amountKop'];
    if (scope !== 'default' && !isMonth(scope)) return c.json({ error: 'invalid_scope' }, 400);
    if (amount !== null && (typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount < 0 || amount > 100_000_000_000)) {
      return c.json({ error: 'invalid_amount' }, 400);
    }
    const userId = c.get('session').userId;
    if (amount === null) {
      await c.env.DB.prepare('DELETE FROM monthly_budgets WHERE user_id = ?1 AND month = ?2').bind(userId, scope).run();
    } else {
      await c.env.DB.prepare(
        `INSERT INTO monthly_budgets (user_id, month, amount_kop, updated_at) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(user_id, month) DO UPDATE SET amount_kop = excluded.amount_kop, updated_at = excluded.updated_at`,
      )
        .bind(userId, scope, amount, nowIso())
        .run();
    }
    return c.json(await budgetView(c, userId, scope === 'default' ? undefined : (scope as string)));
  });

  const readPrefs = async (c: AppContext) => {
    const row = await c.env.DB.prepare('SELECT food_notes, servings, presentation_mode FROM user_preferences WHERE user_id = ?1')
      .bind(c.get('session').userId)
      .first<{ food_notes: string; servings: number; presentation_mode: number }>();
    return { foodNotes: row?.food_notes ?? '', servings: row?.servings ?? 2, presentationMode: row?.presentation_mode === 1 };
  };

  app.get('/api/v1/preferences', requireSession, async (c) => c.json(await readPrefs(c)));

  /** Partial update: { foodNotes?, servings?, presentationMode? } (presentation mode hides technical notes for demos). */
  app.put('/api/v1/preferences', requireSession, async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const b = parsed.body;
    if (!isRecord(b)) return c.json({ error: 'invalid_request' }, 400);
    const cur = await readPrefs(c);
    const notes = 'foodNotes' in b ? b['foodNotes'] : cur.foodNotes;
    const servings = 'servings' in b ? b['servings'] : cur.servings;
    const pres = 'presentationMode' in b ? b['presentationMode'] : cur.presentationMode;
    if (
      typeof notes !== 'string' || notes.length > 500 ||
      typeof servings !== 'number' || !Number.isInteger(servings) || servings < 1 || servings > 12 ||
      typeof pres !== 'boolean'
    ) {
      return c.json({ error: 'invalid_request' }, 400);
    }
    await c.env.DB.prepare(
      `INSERT INTO user_preferences (user_id, food_notes, servings, presentation_mode, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT(user_id) DO UPDATE SET food_notes = excluded.food_notes, servings = excluded.servings,
         presentation_mode = excluded.presentation_mode, updated_at = excluded.updated_at`,
    )
      .bind(c.get('session').userId, notes.trim(), servings, pres ? 1 : 0, nowIso())
      .run();
    return c.json({ foodNotes: notes.trim(), servings, presentationMode: pres });
  });
}
