/**
 * Receipt ingestion from the owner's iPhone (ADR-021, ADR-024). Protocol: docs/API_SPECIFICATION.md.
 *
 *   GET  /api/v1/ingest/config   → which date window to list
 *   POST /api/v1/ingest/list     → list items; server answers which receipts need details
 *   POST /api/v1/ingest/details  → list item + details pairs (≤ 10 per call); parsed and stored
 *   POST /api/v1/ingest/finish   → run outcome (ok / reauth_required / error)
 *
 * Authentication: `Authorization: Bearer lgai_…` (write-only ingest token, stored hashed).
 * The phone never sends Lenta credentials; it sends only the JSON Lenta returned to it.
 */
import type { Hono } from 'hono';
import { randomToken, sha256Hex, tokenHash } from '@lga/infra-crypto';
import {
  PARSER_VERSION,
  ReceiptParseError,
  canonicalReceiptString,
  parseLentaReceipt,
  receiptIdOf,
  summarizeListItem,
  type ParsedReceipt,
} from '@lga/lenta-receipts';
import { nowIso } from './auth.js';
import { isIsoDate, isRecord, localDateOf, readJsonBody, shiftMonth, type AppContext, type AppEnv, type Middleware } from './app-env.js';
import { STALE_AFTER_HOURS } from './receipts.js';

export const INGEST_TOKEN_PREFIX = 'lgai_';
const INGEST_TOKEN_RE = /^Bearer (lgai_[A-Za-z0-9_-]{43})$/;
const CLIENT_VERSION_RE = /^[0-9A-Za-z.+-]{1,20}$/;
const ERROR_CODE_RE = /^[A-Z0-9_]{1,40}$/;
const CLIENT_CONTEXT_RE = /^(app|shortcuts|widget|other)$/;
/** Phone diagnostics: technical tokens only (cookie names, flags, numbers); never cookie values. */
const DIAG_RE = /^[A-Za-z0-9_.,:;=+\- ]{0,300}$/;
export const MAX_LIST_ITEMS = 1000;
/** D1 on Workers Free allows 50 queries per invocation (a batch counts as one): ≤ 1 batch per receipt. */
export const MAX_DETAILS_PER_CALL = 10;
export const DETAILS_BATCH_SIZE = 10;
/** First sync looks back this far; later syncs re-list this many days (late corrections, gaps). */
export const FIRST_SYNC_DAYS = 400;
/** A run whose window spans at least this many days counts as a completed full-history sync. */
const FULL_SYNC_MIN_SPAN_DAYS = FIRST_SYNC_DAYS - 2;
export const REGULAR_SYNC_DAYS = 45;
const LAST_USED_UPDATE_MS = 10 * 60_000;

type Outcome = 'imported' | 'unchanged' | 'conflict' | 'failed';

async function userTimeZone(c: AppContext, userId: number): Promise<string> {
  const row = await c.env.DB.prepare('SELECT timezone FROM users WHERE id = ?1').bind(userId).first<{ timezone: string }>();
  return row?.timezone ?? 'Europe/Moscow';
}

export const requireIngestToken: Middleware = async (c, next) => {
  const m = INGEST_TOKEN_RE.exec(c.req.header('Authorization') ?? '');
  if (!m) return c.json({ error: 'invalid_token' }, 401);
  const hash = await tokenHash(m[1]!);
  const row = await c.env.DB.prepare(
    'SELECT id, user_id, last_used_at FROM ingest_tokens WHERE token_hash = ?1 AND revoked_at IS NULL',
  )
    .bind(hash)
    .first<{ id: number; user_id: number; last_used_at: string | null }>();
  if (!row) return c.json({ error: 'invalid_token' }, 401);
  const now = Date.now();
  if (!row.last_used_at || row.last_used_at < nowIso(now - LAST_USED_UPDATE_MS)) {
    await c.env.DB.prepare('UPDATE ingest_tokens SET last_used_at = ?2 WHERE id = ?1').bind(row.id, nowIso(now)).run();
  }
  c.set('ingest', { tokenId: row.id, userId: row.user_id });
  await next();
  return undefined;
};

async function loadRun(c: AppContext, runId: unknown) {
  if (typeof runId !== 'number' || !Number.isSafeInteger(runId)) return null;
  const p = c.get('ingest');
  return c.env.DB.prepare('SELECT id, status FROM ingest_runs WHERE id = ?1 AND user_id = ?2 AND token_id = ?3')
    .bind(runId, p.userId, p.tokenId)
    .first<{ id: number; status: string }>();
}

function failureStatement(c: AppContext, userId: number, id: string, code: string, message: string, now: string) {
  return c.env.DB.prepare(
    `INSERT INTO receipt_parse_failures (user_id, source_receipt_id, code, message, parser_version, first_seen_at, last_seen_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
     ON CONFLICT(user_id, source_receipt_id) DO UPDATE SET
       code = excluded.code, message = excluded.message, parser_version = excluded.parser_version,
       last_seen_at = excluded.last_seen_at, attempts = attempts + 1`,
  ).bind(userId, id, code, message.slice(0, 300), PARSER_VERSION, now);
}

function insertReceiptStatements(c: AppContext, userId: number, r: ParsedReceipt, fingerprint: string, runId: number, now: string) {
  const db = c.env.DB;
  const stmts = [
    db
      .prepare(
        `INSERT INTO receipts (user_id, source, source_receipt_id, fingerprint, parser_version, purchased_at_utc,
           source_datetime, source_date, local_date, accounting_month, store_title, store_address, store_type, market_type,
           pay_sum_kop, saving_kop, saving_lenta_kop, loyalty_applied_centi, loyalty_points_centi, line_count,
           imported_at, ingest_run_id)
         VALUES (?1, 'lenta', ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19, ?20, ?21)
         ON CONFLICT(user_id, source, source_receipt_id) DO NOTHING`,
      )
      .bind(
        userId,
        r.sourceReceiptId,
        fingerprint,
        PARSER_VERSION,
        r.purchasedAtUtc,
        r.sourceDateTime,
        r.sourceDate,
        r.localDate,
        r.accountingMonth,
        r.storeTitle,
        r.storeAddress,
        r.storeType,
        r.marketType,
        r.paySumKop,
        r.savingKop,
        r.savingLentaKop,
        r.loyaltyAppliedCenti,
        r.loyaltyPointsCenti,
        r.lines.length,
        now,
        runId,
      ),
  ];
  for (const l of r.lines) {
    stmts.push(
      db
        .prepare(
          `INSERT INTO receipt_lines (receipt_id, line_no, product_id, name, is_weighted, quantity_milli,
             unit_price_kop, unit_price_weight_kop, position_value_kop, image_url)
           SELECT id, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12 FROM receipts
           WHERE user_id = ?1 AND source = 'lenta' AND source_receipt_id = ?2 AND fingerprint = ?3
           ON CONFLICT(receipt_id, line_no) DO NOTHING`,
        )
        .bind(
          userId,
          r.sourceReceiptId,
          fingerprint,
          l.lineNo,
          l.productId,
          l.name,
          l.isWeighted ? 1 : 0,
          l.quantityMilli,
          l.unitPriceKop,
          l.unitPriceWeightKop,
          l.positionValueKop,
          l.imageUrl,
        ),
    );
  }
  stmts.push(
    db.prepare('DELETE FROM receipt_parse_failures WHERE user_id = ?1 AND source_receipt_id = ?2').bind(userId, r.sourceReceiptId),
  );
  return stmts;
}

export function registerIngestRoutes(app: Hono<AppEnv>, requireSession: Middleware): void {
  // ---------- iPhone (ingest token) ----------

  /**
   * Home-screen widget (ADR-024 amendment): the phone token may read the current month's aggregate
   * and sync health — never receipts or lines.
   */
  app.get('/api/v1/ingest/summary', requireIngestToken, async (c) => {
    const p = c.get('ingest');
    const tz = await userTimeZone(c, p.userId);
    const now = Date.now();
    const month = localDateOf(now, tz).slice(0, 7);
    const prev = shiftMonth(month, -1);
    const db = c.env.DB;
    const [cur, before, state] = await db.batch([
      db
        .prepare(
          `SELECT COALESCE(SUM(pay_sum_kop), 0) AS total, COALESCE(SUM(saving_kop), 0) AS saving, COUNT(*) AS n,
             MAX(purchased_at_utc) AS last FROM receipts WHERE user_id = ?1 AND accounting_month = ?2`,
        )
        .bind(p.userId, month),
      db.prepare('SELECT COALESCE(SUM(pay_sum_kop), 0) AS total FROM receipts WHERE user_id = ?1 AND accounting_month = ?2').bind(p.userId, prev),
      db.prepare('SELECT last_success_at, last_status, reauth_required FROM sync_state WHERE user_id = ?1').bind(p.userId),
    ]);
    const t = cur?.results[0] as { total: number; saving: number; n: number; last: string | null };
    const b = before?.results[0] as { total: number };
    const s = state?.results[0] as { last_success_at: string | null; last_status: string | null; reauth_required: number } | undefined;
    const lastSuccessAt = s?.last_success_at ?? null;
    return c.json({
      month,
      totalKop: t.total,
      savingKop: t.saving,
      receiptCount: t.n,
      lastPurchaseAtUtc: t.last,
      previousMonth: prev,
      previousTotalKop: b.total,
      lastSuccessAt,
      lastStatus: s?.last_status ?? null,
      reauthRequired: s?.reauth_required === 1,
      stale: lastSuccessAt === null || lastSuccessAt < nowIso(now - STALE_AFTER_HOURS * 3_600_000),
    });
  });

  app.get('/api/v1/ingest/config', requireIngestToken, async (c) => {
    const p = c.get('ingest');
    const tz = await userTimeZone(c, p.userId);
    const now = Date.now();
    // Until one long-window sync has finished cleanly, keep listing the long window: receipts that a
    // failed first sync missed (e.g. Lenta HTTP 500 on details) are older than the regular window.
    const st = await c.env.DB.prepare('SELECT full_sync_completed_at FROM sync_state WHERE user_id = ?1')
      .bind(p.userId)
      .first<{ full_sync_completed_at: string | null }>();
    const full = !!st?.full_sync_completed_at;
    const days = full ? REGULAR_SYNC_DAYS : FIRST_SYNC_DAYS;
    return c.json({
      windowStart: localDateOf(now - days * 86_400_000, tz),
      windowEnd: localDateOf(now + 86_400_000, tz),
      listPageSize: 20,
      detailsBatchSize: DETAILS_BATCH_SIZE,
      firstSync: !full,
    });
  });

  app.post('/api/v1/ingest/list', requireIngestToken, async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const b = parsed.body;
    if (
      !isRecord(b) ||
      typeof b['clientVersion'] !== 'string' ||
      !CLIENT_VERSION_RE.test(b['clientVersion']) ||
      !isIsoDate(b['windowStart']) ||
      !isIsoDate(b['windowEnd']) ||
      b['windowStart'] > b['windowEnd'] ||
      typeof b['sessionTokenPresent'] !== 'boolean' ||
      !Array.isArray(b['items']) ||
      (b['clientContext'] !== undefined && (typeof b['clientContext'] !== 'string' || !CLIENT_CONTEXT_RE.test(b['clientContext']))) ||
      (b['diag'] !== undefined && (typeof b['diag'] !== 'string' || !DIAG_RE.test(b['diag'])))
    ) {
      return c.json({ error: 'invalid_request' }, 400);
    }
    const items = b['items'] as unknown[];
    if (items.length > MAX_LIST_ITEMS) return c.json({ error: 'too_many_items' }, 413);
    const p = c.get('ingest');
    const now = nowIso();
    const db = c.env.DB;

    const run = await db
      .prepare(
        `INSERT INTO ingest_runs (user_id, token_id, client_version, started_at, status, window_start, window_end, listed,
           client_context, diag)
         VALUES (?1, ?2, ?3, ?4, 'running', ?5, ?6, ?7, ?8, ?9) RETURNING id`,
      )
      .bind(
        p.userId,
        p.tokenId,
        b['clientVersion'],
        now,
        b['windowStart'],
        b['windowEnd'],
        items.length,
        (b['clientContext'] as string | undefined) ?? null,
        (b['diag'] as string | undefined) || null,
      )
      .first<{ id: number }>();
    const runId = run!.id;
    await db
      .prepare('UPDATE sync_state SET last_attempt_at = ?2, last_status = ?3, last_client_version = ?4 WHERE user_id = ?1')
      .bind(p.userId, now, 'running', b['clientVersion'])
      .run();

    // Known receipts in (and around) the window, to detect missing ones and changes.
    const known = await db
      .prepare(
        `SELECT source_receipt_id, pay_sum_kop, source_datetime FROM receipts
         WHERE user_id = ?1 AND source = 'lenta' AND source_date >= ?2`,
      )
      .bind(p.userId, b['windowStart'])
      .all<{ source_receipt_id: string; pay_sum_kop: number; source_datetime: string }>();
    const knownById = new Map(known.results.map((r) => [r.source_receipt_id, r]));

    // R36: a missing session token, or an empty list where we already hold receipts inside the
    // window, is "Lenta login needed" — never "no purchases".
    const windowEnd = b['windowEnd'] as string;
    const heldInWindow = known.results.some((r) => r.source_datetime.slice(0, 10) <= windowEnd);
    if (!b['sessionTokenPresent'] || (items.length === 0 && heldInWindow)) {
      const reason = b['sessionTokenPresent'] ? 'EMPTY_LIST_WITH_KNOWN_RECEIPTS' : 'NO_SESSION_TOKEN';
      await db.batch([
        db
          .prepare("UPDATE ingest_runs SET status = 'reauth_required', finished_at = ?2, error_code = ?3 WHERE id = ?1")
          .bind(runId, now, reason),
        db
          .prepare(
            `UPDATE sync_state SET reauth_required = 1, last_status = 'reauth_required', last_error_code = ?2,
               consecutive_failures = consecutive_failures + 1 WHERE user_id = ?1`,
          )
          .bind(p.userId, reason),
      ]);
      return c.json({ runId, reauthRequired: true, reason, need: [] });
    }

    const failures = await db
      .prepare('SELECT source_receipt_id FROM receipt_parse_failures WHERE user_id = ?1')
      .bind(p.userId)
      .all<{ source_receipt_id: string }>();
    const failed = new Set(failures.results.map((r) => r.source_receipt_id));

    const need = new Set<string>();
    const stmts: D1PreparedStatement[] = [];
    let invalid = 0;
    for (const item of items) {
      try {
        const s = summarizeListItem(item);
        const k = knownById.get(s.sourceReceiptId);
        if (!k || failed.has(s.sourceReceiptId) || k.pay_sum_kop !== s.paySumKop || k.source_datetime !== s.sourceDateTime) {
          need.add(s.sourceReceiptId);
        }
      } catch (e) {
        if (!(e instanceof ReceiptParseError)) throw e;
        invalid++;
        const id = receiptIdOf(item);
        if (id) stmts.push(failureStatement(c, p.userId, id, e.code, `list: ${e.message}`, now));
      }
    }
    stmts.push(
      db.prepare('UPDATE ingest_runs SET requested = ?2, failed = ?3 WHERE id = ?1').bind(runId, need.size, invalid),
    );
    await db.batch(stmts);
    return c.json({ runId, reauthRequired: false, need: [...need], detailsBatchSize: DETAILS_BATCH_SIZE });
  });

  app.post('/api/v1/ingest/details', requireIngestToken, async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const b = parsed.body;
    if (!isRecord(b) || !Array.isArray(b['receipts'])) return c.json({ error: 'invalid_request' }, 400);
    const pairs = b['receipts'] as unknown[];
    if (pairs.length === 0 || pairs.length > MAX_DETAILS_PER_CALL) return c.json({ error: 'invalid_batch_size' }, 400);
    const run = await loadRun(c, b['runId']);
    if (!run) return c.json({ error: 'unknown_run' }, 404);
    if (run.status !== 'running') return c.json({ error: 'run_finished' }, 409);

    const p = c.get('ingest');
    const tz = await userTimeZone(c, p.userId);
    const db = c.env.DB;
    const now = nowIso();
    const results: { id: string | null; result: Outcome; code?: string }[] = [];
    const counts = { imported: 0, unchanged: 0, conflicts: 0, failed: 0 };
    const tail: D1PreparedStatement[] = [];
    const conflict = (id: string, existingFp: string, incomingFp: string) => {
      tail.push(
        db
          .prepare(
            `INSERT INTO receipt_conflicts (user_id, source_receipt_id, existing_fingerprint, incoming_fingerprint, detected_at, ingest_run_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT DO NOTHING`,
          )
          .bind(p.userId, id, existingFp, incomingFp, now, run.id),
      );
      counts.conflicts++;
      results.push({ id, result: 'conflict' });
    };

    // Parse everything first (pure, no I/O).
    const parsedPairs = pairs.map((pair) =>
      parseLentaReceipt(isRecord(pair) ? pair['listItem'] : undefined, isRecord(pair) ? pair['details'] : undefined, {
        accountingTimeZone: tz,
      }),
    );
    const ids = [...new Set(parsedPairs.flatMap((r) => (r.ok ? [r.receipt.sourceReceiptId] : [])))];
    const existing = new Map<string, string>();
    if (ids.length > 0) {
      const rows = await db
        .prepare(
          `SELECT source_receipt_id, fingerprint FROM receipts WHERE user_id = ?1 AND source = 'lenta'
           AND source_receipt_id IN (${ids.map((_, i) => `?${i + 2}`).join(', ')})`,
        )
        .bind(p.userId, ...ids)
        .all<{ source_receipt_id: string; fingerprint: string }>();
      for (const r of rows.results) existing.set(r.source_receipt_id, r.fingerprint);
    }

    for (const r of parsedPairs) {
      if (!r.ok) {
        counts.failed++;
        results.push({ id: r.sourceReceiptId, result: 'failed', code: r.code });
        if (r.sourceReceiptId) tail.push(failureStatement(c, p.userId, r.sourceReceiptId, r.code, r.message, now));
        continue;
      }
      const receipt = r.receipt;
      const fingerprint = await sha256Hex(canonicalReceiptString(receipt));
      const known = existing.get(receipt.sourceReceiptId);
      if (known === fingerprint) {
        tail.push(
          db.prepare('DELETE FROM receipt_parse_failures WHERE user_id = ?1 AND source_receipt_id = ?2').bind(p.userId, receipt.sourceReceiptId),
        );
        counts.unchanged++;
        results.push({ id: receipt.sourceReceiptId, result: 'unchanged' });
        continue;
      }
      if (known !== undefined) {
        conflict(receipt.sourceReceiptId, known, fingerprint);
        continue;
      }
      // One atomic batch per receipt: header + lines + failure cleanup.
      const res = await db.batch(insertReceiptStatements(c, p.userId, receipt, fingerprint, run.id, now));
      if (res[0]?.meta.changes === 1) {
        existing.set(receipt.sourceReceiptId, fingerprint);
        counts.imported++;
        results.push({ id: receipt.sourceReceiptId, result: 'imported' });
        continue;
      }
      // Lost a race with a concurrent duplicate delivery: compare with the winner.
      const winner = await db
        .prepare("SELECT fingerprint FROM receipts WHERE user_id = ?1 AND source = 'lenta' AND source_receipt_id = ?2")
        .bind(p.userId, receipt.sourceReceiptId)
        .first<{ fingerprint: string }>();
      existing.set(receipt.sourceReceiptId, winner?.fingerprint ?? fingerprint);
      if (winner && winner.fingerprint !== fingerprint) {
        conflict(receipt.sourceReceiptId, winner.fingerprint, fingerprint);
      } else {
        counts.unchanged++;
        results.push({ id: receipt.sourceReceiptId, result: 'unchanged' });
      }
    }

    tail.push(
      db
        .prepare(
          `UPDATE ingest_runs SET imported = imported + ?2, unchanged = unchanged + ?3, conflicts = conflicts + ?4,
             failed = failed + ?5 WHERE id = ?1`,
        )
        .bind(run.id, counts.imported, counts.unchanged, counts.conflicts, counts.failed),
    );
    await db.batch(tail);
    return c.json({ runId: run.id, results });
  });

  app.post('/api/v1/ingest/finish', requireIngestToken, async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const b = parsed.body;
    const status = isRecord(b) ? b['status'] : undefined;
    if (!isRecord(b) || (status !== 'ok' && status !== 'error' && status !== 'reauth_required')) {
      return c.json({ error: 'invalid_request' }, 400);
    }
    const errorCode = b['errorCode'];
    if (errorCode !== undefined && (typeof errorCode !== 'string' || !ERROR_CODE_RE.test(errorCode))) {
      return c.json({ error: 'invalid_request' }, 400);
    }
    const message = typeof b['message'] === 'string' ? b['message'].slice(0, 300) : null;
    const p = c.get('ingest');
    const db = c.env.DB;
    const now = nowIso();

    // A client may report a failure before `list` (e.g. Lenta is unreachable).
    // An `ok` result, however, must always refer to a real run whose server-side work is complete.
    let runId: number;
    if (b['runId'] === undefined || b['runId'] === null) {
      if (status === 'ok') return c.json({ error: 'run_required' }, 409);
      const clientVersion = typeof b['clientVersion'] === 'string' && CLIENT_VERSION_RE.test(b['clientVersion']) ? b['clientVersion'] : 'unknown';
      const created = await db
        .prepare(
          `INSERT INTO ingest_runs (user_id, token_id, client_version, started_at, status) VALUES (?1, ?2, ?3, ?4, 'running') RETURNING id`,
        )
        .bind(p.userId, p.tokenId, clientVersion, now)
        .first<{ id: number }>();
      runId = created!.id;
    } else {
      const run = await loadRun(c, b['runId']);
      if (!run) return c.json({ error: 'unknown_run' }, 404);
      if (run.status !== 'running') return c.json({ ok: true, runId: run.id, alreadyFinished: true });
      runId = run.id;
    }

    if (status === 'ok') {
      const progress = await db
        .prepare('SELECT requested, imported, unchanged, conflicts, failed FROM ingest_runs WHERE id = ?1 AND user_id = ?2 AND token_id = ?3')
        .bind(runId, p.userId, p.tokenId)
        .first<{ requested: number; imported: number; unchanged: number; conflicts: number; failed: number }>();
      if (!progress) return c.json({ error: 'unknown_run' }, 404);
      const completed = progress.imported + progress.unchanged;
      if (progress.failed > 0 || progress.conflicts > 0 || completed !== progress.requested) {
        return c.json({
          error: 'run_incomplete',
          requested: progress.requested,
          imported: progress.imported,
          unchanged: progress.unchanged,
          conflicts: progress.conflicts,
          failed: progress.failed,
          remaining: Math.max(0, progress.requested - completed),
        }, 409);
      }
    }

    const stmts = [
      db
        .prepare('UPDATE ingest_runs SET status = ?2, finished_at = ?3, error_code = ?4, message = ?5 WHERE id = ?1')
        .bind(runId, status, now, (errorCode as string | undefined) ?? null, message),
    ];
    if (status === 'ok') {
      stmts.push(
        db
          .prepare(
            `UPDATE sync_state SET last_status = 'ok', last_success_at = ?2, last_attempt_at = ?2, reauth_required = 0,
               consecutive_failures = 0, last_error_code = NULL,
               full_sync_completed_at = COALESCE(full_sync_completed_at, (
                 SELECT ?2 FROM ingest_runs WHERE id = ?3
                 AND julianday(window_end) - julianday(window_start) >= ?4))
             WHERE user_id = ?1`,
          )
          .bind(p.userId, now, runId, FULL_SYNC_MIN_SPAN_DAYS),
      );
    } else {
      stmts.push(
        db
          .prepare(
            `UPDATE sync_state SET last_status = ?2, last_attempt_at = ?3, last_error_code = ?4,
               reauth_required = CASE WHEN ?2 = 'reauth_required' THEN 1 ELSE reauth_required END,
               consecutive_failures = consecutive_failures + 1 WHERE user_id = ?1`,
          )
          .bind(p.userId, status, now, (errorCode as string | undefined) ?? (status === 'reauth_required' ? 'REAUTH' : 'CLIENT_ERROR')),
      );
    }
    await db.batch(stmts);
    return c.json({ ok: true, runId });
  });

  // ---------- Owner (session) — manage iPhone tokens ----------

  app.get('/api/v1/ingest-tokens', requireSession, async (c) => {
    const rows = await c.env.DB.prepare(
      'SELECT id, label, created_at, last_used_at, revoked_at FROM ingest_tokens WHERE user_id = ?1 ORDER BY id DESC',
    )
      .bind(c.get('session').userId)
      .all<{ id: number; label: string; created_at: string; last_used_at: string | null; revoked_at: string | null }>();
    return c.json({
      tokens: rows.results.map((r) => ({
        id: r.id,
        label: r.label,
        createdAt: r.created_at,
        lastUsedAt: r.last_used_at,
        revokedAt: r.revoked_at,
      })),
    });
  });

  app.post('/api/v1/ingest-tokens', requireSession, async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    const label = isRecord(parsed.body) ? parsed.body['label'] : undefined;
    if (typeof label !== 'string' || label.trim().length < 1 || label.trim().length > 60) {
      return c.json({ error: 'invalid_request' }, 400);
    }
    const userId = c.get('session').userId;
    const active = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM ingest_tokens WHERE user_id = ?1 AND revoked_at IS NULL')
      .bind(userId)
      .first<{ n: number }>();
    if ((active?.n ?? 0) >= 5) return c.json({ error: 'too_many_tokens' }, 409);

    const token = INGEST_TOKEN_PREFIX + randomToken();
    const now = nowIso();
    const row = await c.env.DB.prepare(
      'INSERT INTO ingest_tokens (token_hash, user_id, label, created_at) VALUES (?1, ?2, ?3, ?4) RETURNING id',
    )
      .bind(await tokenHash(token), userId, label.trim(), now)
      .first<{ id: number }>();
    const origin = new URL(c.req.url).origin;
    // One string for the phone: app address + token. Shown once, never stored in plain text.
    const setupCode = 'LGA1.' + base64url(JSON.stringify({ u: origin, t: token }));
    return c.json({ id: row!.id, label: label.trim(), createdAt: now, token, setupCode }, 201);
  });

  app.post('/api/v1/ingest-tokens/:id/revoke', requireSession, async (c) => {
    const id = Number(c.req.param('id'));
    if (!Number.isSafeInteger(id) || id < 1) return c.json({ error: 'not_found' }, 404);
    const res = await c.env.DB.prepare(
      'UPDATE ingest_tokens SET revoked_at = ?3 WHERE id = ?1 AND user_id = ?2 AND revoked_at IS NULL',
    )
      .bind(id, c.get('session').userId, nowIso())
      .run();
    if (!res.meta.changes) return c.json({ error: 'not_found' }, 404);
    return c.json({ ok: true });
  });
}

function base64url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
