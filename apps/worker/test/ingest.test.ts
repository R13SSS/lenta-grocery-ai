import { env, exports } from 'cloudflare:workers';
import { NIGHT, PIECES, WEIGHED, clone, details, listItem, type ReceiptSpec } from '@lga/lenta-receipts/testing';
import { beforeEach, describe, expect, it } from 'vitest';

const BASE = 'https://lga.example';
const PASSWORD = 'test-owner-password-0123456789';
const WINDOW = { windowStart: '2026-09-01', windowEnd: '2026-12-31' };

function req(path: string, init: RequestInit = {}): Promise<Response> {
  return exports.default.fetch(new Request(BASE + path, init));
}

async function ownerCookie(): Promise<string> {
  const res = await req('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE },
    body: JSON.stringify({ password: PASSWORD }),
  });
  expect(res.status).toBe(200);
  return (res.headers.get('Set-Cookie') ?? '').split(';')[0]!;
}

function owner(cookie: string, path: string, body?: unknown): Promise<Response> {
  return req(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json', Origin: BASE },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function newToken(cookie: string): Promise<{ id: number; token: string; setupCode: string }> {
  const res = await owner(cookie, '/api/v1/ingest-tokens', { label: 'iPhone' });
  expect(res.status).toBe(201);
  return (await res.json()) as { id: number; token: string; setupCode: string };
}

/** The iPhone script: bearer token, no Origin header, no cookies. */
function phone(token: string, path: string, body?: unknown): Promise<Response> {
  return req(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function list(token: string, specs: ReceiptSpec[], extra: Record<string, unknown> = {}) {
  const res = await phone(token, '/api/v1/ingest/list', {
    clientVersion: '1.0.0',
    ...WINDOW,
    sessionTokenPresent: true,
    items: specs.map(listItem),
    ...extra,
  });
  expect(res.status).toBe(200);
  return (await res.json()) as { runId: number; reauthRequired: boolean; need: string[]; reason?: string };
}

async function send(token: string, runId: number, specs: ReceiptSpec[]) {
  const res = await phone(token, '/api/v1/ingest/details', {
    runId,
    receipts: specs.map((s) => ({ listItem: listItem(s), details: details(s) })),
  });
  expect(res.status).toBe(200);
  return ((await res.json()) as { results: { id: string; result: string; code?: string }[] }).results;
}

async function finish(token: string, body: Record<string, unknown>) {
  const res = await phone(token, '/api/v1/ingest/finish', body);
  expect(res.status).toBe(200);
  return res.json();
}

async function syncState(cookie: string) {
  return (await (await owner(cookie, '/api/v1/sync')).json()) as Record<string, unknown>;
}

beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM receipt_lines'),
    env.DB.prepare('DELETE FROM receipt_conflicts'),
    env.DB.prepare('DELETE FROM receipt_parse_failures'),
    env.DB.prepare('DELETE FROM receipts'),
    env.DB.prepare('DELETE FROM ingest_runs'),
    env.DB.prepare('DELETE FROM ingest_tokens'),
    env.DB.prepare(
      "UPDATE sync_state SET last_attempt_at = NULL, last_success_at = NULL, last_status = NULL, last_error_code = NULL, reauth_required = 0, consecutive_failures = 0, last_client_version = NULL, full_sync_completed_at = NULL",
    ),
    env.DB.prepare('DELETE FROM sessions'),
    env.DB.prepare('DELETE FROM auth_failures'),
  ]);
});

describe('iPhone tokens', () => {
  it('created once, stored hashed, setup code carries origin + token, revocable', async () => {
    const cookie = await ownerCookie();
    const t = await newToken(cookie);
    expect(t.token).toMatch(/^lgai_[A-Za-z0-9_-]{43}$/);
    const decoded = JSON.parse(atob(t.setupCode.slice(5).replace(/-/g, '+').replace(/_/g, '/'))) as { u: string; t: string };
    expect(t.setupCode.startsWith('LGA1.')).toBe(true);
    expect(decoded).toEqual({ u: BASE, t: t.token });

    const stored = await env.DB.prepare('SELECT token_hash FROM ingest_tokens').all<{ token_hash: string }>();
    expect(JSON.stringify(stored.results)).not.toContain(t.token.slice(5));
    const listed = await (await owner(cookie, '/api/v1/ingest-tokens')).text();
    expect(listed).not.toContain(t.token.slice(5));

    expect((await phone(t.token, '/api/v1/ingest/config')).status).toBe(200);
    expect((await owner(cookie, `/api/v1/ingest-tokens/${t.id}/revoke`, {})).status).toBe(200);
    expect((await phone(t.token, '/api/v1/ingest/config')).status).toBe(401);
  });

  it('token management requires the owner session and same origin', async () => {
    expect((await req('/api/v1/ingest-tokens')).status).toBe(401);
    const cookie = await ownerCookie();
    const res = await req('/api/v1/ingest-tokens', {
      method: 'POST',
      headers: { Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'x' }),
    });
    expect(res.status).toBe(403);
  });
});

describe('ingest authentication', () => {
  it('rejects missing, malformed and unknown tokens and owner cookies', async () => {
    const cookie = await ownerCookie();
    expect((await req('/api/v1/ingest/config')).status).toBe(401);
    expect((await req('/api/v1/ingest/config', { headers: { Cookie: cookie } })).status).toBe(401);
    expect((await phone('not-a-token', '/api/v1/ingest/config')).status).toBe(401);
    expect((await phone('lgai_' + 'A'.repeat(43), '/api/v1/ingest/config')).status).toBe(401);
  });

  it('requires JSON bodies and enforces size limits', async () => {
    const { token } = await newToken(await ownerCookie());
    const res = await req('/api/v1/ingest/list', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'text/plain' },
      body: '{}',
    });
    expect(res.status).toBe(415);
    const big = await phone(token, '/api/v1/ingest/list', { pad: 'x'.repeat(1_100_000) });
    expect(big.status).toBe(413);
    expect((await phone(token, '/api/v1/ingest/list', { items: [] })).status).toBe(400);
  });
});

describe('ingest flow', () => {
  it('first sync: config → list → details → finish; exact monthly totals', async () => {
    const cookie = await ownerCookie();
    const { token } = await newToken(cookie);

    const cfg = (await (await phone(token, '/api/v1/ingest/config')).json()) as Record<string, unknown>;
    expect(cfg['firstSync']).toBe(true);
    expect(cfg['detailsBatchSize']).toBe(10);

    const l = await list(token, [PIECES, WEIGHED, NIGHT]);
    expect(l.reauthRequired).toBe(false);
    expect(l.need.sort()).toEqual([PIECES.id, WEIGHED.id, NIGHT.id].sort());

    const results = await send(token, l.runId, [PIECES, WEIGHED, NIGHT]);
    expect(results.map((r) => r.result)).toEqual(['imported', 'imported', 'imported']);
    await finish(token, { runId: l.runId, status: 'ok' });

    const sync = await syncState(cookie);
    expect(sync).toMatchObject({ connected: true, lastStatus: 'ok', reauthRequired: false, stale: false, receipts: 3, conflicts: 0 });

    // November: 643.03 + 268.40 = 911.43 ₽. The 00:34 purchase on Dec 1 belongs to December.
    const nov = (await (await owner(cookie, '/api/v1/spending?month=2026-11')).json()) as Record<string, unknown>;
    expect(nov).toMatchObject({ month: '2026-11', totalKop: 91143, savingKop: 12050, receiptCount: 2 });
    expect(nov['byDay']).toEqual([
      { date: '2026-11-21', totalKop: 26840 },
      { date: '2026-11-25', totalKop: 64303 },
    ]);
    const dec = (await (await owner(cookie, '/api/v1/spending?month=2026-12')).json()) as Record<string, unknown>;
    expect(dec).toMatchObject({ totalKop: 19980, receiptCount: 1, previous: { month: '2026-11', totalKop: 91143 } });

    const months = (await (await owner(cookie, '/api/v1/months')).json()) as { months: unknown[] };
    expect(months.months).toEqual([
      { month: '2026-12', totalKop: 19980, receiptCount: 1 },
      { month: '2026-11', totalKop: 91143, receiptCount: 2 },
    ]);

    const rl = (await (await owner(cookie, '/api/v1/receipts?month=2026-11')).json()) as { receipts: Record<string, unknown>[] };
    expect(rl.receipts.map((r) => [r['localDate'], r['localTime'], r['paySumKop']])).toEqual([
      ['2026-11-25', '21:12', 64303],
      ['2026-11-21', '20:36', 26840],
    ]);
    const detail = (await (await owner(cookie, `/api/v1/receipts/${String(rl.receipts[1]!['id'])}`)).json()) as {
      receipt: Record<string, unknown>;
      lines: Record<string, unknown>[];
    };
    expect(detail.receipt).toMatchObject({ sourceReceiptId: WEIGHED.id, storeTitle: 'СуперЛента', paySumKop: 26840 });
    expect(detail.lines.map((x) => [x['lineNo'], x['isWeighted'], x['quantityMilli'], x['positionValueKop']])).toEqual([
      [1, true, 530, 10653],
      [2, true, 1000, 16187],
    ]);
  });

  it('re-sync is a no-op: nothing needed, forced re-send is unchanged, no duplicates', async () => {
    const { token } = await newToken(await ownerCookie());
    const a = await list(token, [PIECES, NIGHT]);
    await send(token, a.runId, [PIECES, NIGHT]);
    await finish(token, { runId: a.runId, status: 'ok' });

    const b = await list(token, [PIECES, NIGHT]);
    expect(b.need).toEqual([]);
    const again = await send(token, b.runId, [PIECES, NIGHT]);
    expect(again.map((r) => r.result)).toEqual(['unchanged', 'unchanged']);
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM receipts').first<{ n: number }>();
    const lines = await env.DB.prepare('SELECT COUNT(*) AS n FROM receipt_lines').first<{ n: number }>();
    expect(n?.n).toBe(2);
    expect(lines?.n).toBe(5);
  });

  it('duplicate concurrent delivery imports once', async () => {
    const { token } = await newToken(await ownerCookie());
    const l = await list(token, [PIECES]);
    const [x, y] = await Promise.all([send(token, l.runId, [PIECES]), send(token, l.runId, [PIECES])]);
    expect([x[0]!.result, y[0]!.result].sort()).toEqual(['imported', 'unchanged']);
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM receipt_lines').first<{ n: number }>();
    expect(n?.n).toBe(3);
  });

  it('same id with different content → conflict, original kept', async () => {
    const cookie = await ownerCookie();
    const { token } = await newToken(cookie);
    const a = await list(token, [PIECES]);
    await send(token, a.runId, [PIECES]);

    const changed = clone(PIECES);
    changed.lines[1]!.name = 'Хлеб ржаной';
    const b = await list(token, [changed]);
    expect(b.need).toEqual([]); // same amount and time: list cannot tell
    const r = await send(token, b.runId, [changed]);
    expect(r[0]).toMatchObject({ id: PIECES.id, result: 'conflict' });
    const conflictFinish = await phone(token, '/api/v1/ingest/finish', { runId: b.runId, status: 'ok' });
    expect(conflictFinish.status).toBe(409);
    expect(await conflictFinish.json()).toMatchObject({ error: 'run_incomplete', conflicts: 1 });
    const name = await env.DB.prepare('SELECT name FROM receipt_lines WHERE line_no = 2').first<{ name: string }>();
    expect(name?.name).toBe('Хлеб пшеничный');
    expect(await syncState(cookie)).toMatchObject({ conflicts: 1 });

    // Changed amount is visible from the list alone → details are requested again.
    const moreExpensive = clone(PIECES);
    moreExpensive.paySum = 700;
    moreExpensive.lines[2]!.positionValue = 466.02;
    const c2 = await list(token, [moreExpensive]);
    expect(c2.need).toEqual([PIECES.id]);
  });

  it('parse failure is recorded, excluded from totals, retried and cleared', async () => {
    const cookie = await ownerCookie();
    const { token } = await newToken(cookie);
    const broken = clone(PIECES);
    broken.lines[0]!.positionValue = 1;
    const a = await list(token, [broken]);
    const r = await send(token, a.runId, [broken]);
    expect(r[0]).toMatchObject({ id: PIECES.id, result: 'failed', code: 'SUM_MISMATCH' });
    expect(await syncState(cookie)).toMatchObject({ parseFailures: 1, receipts: 0 });
    const nov = (await (await owner(cookie, '/api/v1/spending?month=2026-11')).json()) as Record<string, unknown>;
    expect(nov['totalKop']).toBe(0);

    const b = await list(token, [PIECES]);
    expect(b.need).toEqual([PIECES.id]);
    expect((await send(token, b.runId, [PIECES]))[0]!.result).toBe('imported');
    expect(await syncState(cookie)).toMatchObject({ parseFailures: 0, receipts: 1 });
  });

  it('invalid list items are counted and recorded, never silently dropped', async () => {
    const { token } = await newToken(await ownerCookie());
    const bad = listItem(PIECES);
    bad['PaySum'] = -5;
    const res = await phone(token, '/api/v1/ingest/list', {
      clientVersion: '1.0.0',
      ...WINDOW,
      sessionTokenPresent: true,
      items: [bad, { nonsense: true }],
    });
    const body = (await res.json()) as { need: string[] };
    expect(body.need).toEqual([]);
    const f = await env.DB.prepare('SELECT code FROM receipt_parse_failures').all<{ code: string }>();
    expect(f.results).toEqual([{ code: 'NEGATIVE' }]);
    const run = await env.DB.prepare('SELECT failed FROM ingest_runs').first<{ failed: number }>();
    expect(run?.failed).toBe(2);
  });
});

describe('sync health (R36, watchdog)', () => {
  it('refuses success until every requested receipt has a successful outcome', async () => {
    const cookie = await ownerCookie();
    const { token } = await newToken(cookie);
    const run = await list(token, [PIECES, WEIGHED]);
    expect(run.need).toHaveLength(2);

    await send(token, run.runId, [PIECES]);
    const incomplete = await phone(token, '/api/v1/ingest/finish', { runId: run.runId, status: 'ok' });
    expect(incomplete.status).toBe(409);
    expect(await incomplete.json()).toMatchObject({
      error: 'run_incomplete',
      requested: 2,
      imported: 1,
      unchanged: 0,
      conflicts: 0,
      failed: 0,
      remaining: 1,
    });
    expect(await syncState(cookie)).toMatchObject({ lastStatus: 'running', lastSuccessAt: null });

    await send(token, run.runId, [WEIGHED]);
    await finish(token, { runId: run.runId, status: 'ok' });
    expect(await syncState(cookie)).toMatchObject({ lastStatus: 'ok', receipts: 2 });
  });

  it('does not accept a success signal without a server-created run', async () => {
    const cookie = await ownerCookie();
    const { token } = await newToken(cookie);
    const res = await phone(token, '/api/v1/ingest/finish', { status: 'ok' });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'run_required' });
    expect(await syncState(cookie)).toMatchObject({ lastSuccessAt: null, receipts: 0 });
  });

  it('failed receipt parsing blocks success and remains retryable', async () => {
    const cookie = await ownerCookie();
    const { token } = await newToken(cookie);
    const broken = clone(PIECES);
    broken.lines[0]!.positionValue = 1;
    const run = await list(token, [broken]);
    expect((await send(token, run.runId, [broken]))[0]).toMatchObject({ result: 'failed', code: 'SUM_MISMATCH' });

    const rejected = await phone(token, '/api/v1/ingest/finish', { runId: run.runId, status: 'ok' });
    expect(rejected.status).toBe(409);
    expect(await rejected.json()).toMatchObject({ error: 'run_incomplete', failed: 1 });

    const retry = await list(token, [PIECES]);
    await send(token, retry.runId, [PIECES]);
    await finish(token, { runId: retry.runId, status: 'ok' });
    expect(await syncState(cookie)).toMatchObject({ lastStatus: 'ok', parseFailures: 0, receipts: 1 });
  });
  it('missing Lenta session token → reauth required, cleared by the next successful run', async () => {
    const cookie = await ownerCookie();
    const { token } = await newToken(cookie);
    const l = await list(token, [], { sessionTokenPresent: false });
    expect(l).toMatchObject({ reauthRequired: true, reason: 'NO_SESSION_TOKEN', need: [] });
    expect(await syncState(cookie)).toMatchObject({ reauthRequired: true, lastStatus: 'reauth_required' });
    expect((await phone(token, '/api/v1/ingest/details', { runId: l.runId, receipts: [{}] })).status).toBe(409);

    const ok = await list(token, [PIECES]);
    await send(token, ok.runId, [PIECES]);
    await finish(token, { runId: ok.runId, status: 'ok' });
    expect(await syncState(cookie)).toMatchObject({ reauthRequired: false, lastStatus: 'ok', consecutiveFailures: 0 });
  });

  it('empty list while known receipts exist in the window → reauth, not "no purchases"', async () => {
    const cookie = await ownerCookie();
    const { token } = await newToken(cookie);
    const a = await list(token, [PIECES]);
    await send(token, a.runId, [PIECES]);
    await finish(token, { runId: a.runId, status: 'ok' });

    const b = await list(token, []);
    expect(b).toMatchObject({ reauthRequired: true, reason: 'EMPTY_LIST_WITH_KNOWN_RECEIPTS' });
    expect(await syncState(cookie)).toMatchObject({ reauthRequired: true });
  });

  it('client-side failure before listing is recorded', async () => {
    const cookie = await ownerCookie();
    const { token } = await newToken(cookie);
    await finish(token, { status: 'error', errorCode: 'LENTA_HTTP_429', message: 'rate limited', clientVersion: '1.0.0' });
    await finish(token, { status: 'error', errorCode: 'WEBVIEW_TIMEOUT' });
    expect(await syncState(cookie)).toMatchObject({ lastStatus: 'error', lastErrorCode: 'WEBVIEW_TIMEOUT', consecutiveFailures: 2, stale: true });
    expect((await phone(token, '/api/v1/ingest/finish', { status: 'error', errorCode: 'bad code!' })).status).toBe(400);
  });

  it('not connected → not stale', async () => {
    expect(await syncState(await ownerCookie())).toMatchObject({ connected: false, stale: false, receipts: 0 });
  });

  it('batch limits and run ownership', async () => {
    const cookie = await ownerCookie();
    const { token } = await newToken(cookie);
    const other = await newToken(cookie);
    const l = await list(token, [PIECES]);
    const eleven = Array.from({ length: 11 }, () => ({ listItem: listItem(PIECES), details: details(PIECES) }));
    expect((await phone(token, '/api/v1/ingest/details', { runId: l.runId, receipts: eleven })).status).toBe(400);
    expect((await phone(other.token, '/api/v1/ingest/details', { runId: l.runId, receipts: [{}] })).status).toBe(404);
    expect((await phone(token, '/api/v1/ingest/details', { runId: 999999, receipts: [{}] })).status).toBe(404);
  });
});

describe('full-history backfill and phone diagnostics', () => {
  it('keeps the long window until a long-window sync finishes cleanly', async () => {
    const { token } = await newToken(await ownerCookie());
    const cfg = async () => (await (await phone(token, '/api/v1/ingest/config')).json()) as { firstSync: boolean; windowStart: string; windowEnd: string };

    const c1 = await cfg();
    expect(c1.firstSync).toBe(true);
    // A failed long run (Lenta 500 on some details) does not complete the backfill.
    const a = await list(token, [PIECES], { windowStart: c1.windowStart, windowEnd: c1.windowEnd });
    await send(token, a.runId, [PIECES]);
    await finish(token, { runId: a.runId, status: 'error', errorCode: 'LENTA_DETAILS_HTTP_500' });
    expect((await cfg()).firstSync).toBe(true);

    // A clean short-window run does not complete it either.
    const b = await list(token, [PIECES]);
    await finish(token, { runId: b.runId, status: 'ok' });
    expect((await cfg()).firstSync).toBe(true);

    // A clean long-window run does; later syncs use the regular 45-day window.
    const c = await list(token, [PIECES, WEIGHED], { windowStart: c1.windowStart, windowEnd: c1.windowEnd });
    expect(c.need).toEqual([WEIGHED.id]);
    await send(token, c.runId, [WEIGHED]);
    await finish(token, { runId: c.runId, status: 'ok' });
    const c2 = await cfg();
    expect(c2.firstSync).toBe(false);
    expect(c2.windowStart > c1.windowStart).toBe(true);
  });

  it('stores run context and sanitized diagnostics; rejects anything that is not plain technical text', async () => {
    const cookie = await ownerCookie();
    const { token } = await newToken(cookie);
    const l = await list(token, [], {
      sessionTokenPresent: false,
      clientContext: 'shortcuts',
      diag: 'ck=PassportExpiresIn,UserSessionId,Utk_DvcGuid;pexp=-35;ver=1.1.0',
    });
    expect(l.reauthRequired).toBe(true);
    const run = await env.DB.prepare('SELECT client_context, diag FROM ingest_runs WHERE id = ?1').bind(l.runId).first();
    expect(run).toEqual({ client_context: 'shortcuts', diag: 'ck=PassportExpiresIn,UserSessionId,Utk_DvcGuid;pexp=-35;ver=1.1.0' });
    const bad = (extra: Record<string, unknown>) =>
      phone(token, '/api/v1/ingest/list', { clientVersion: '1.1.0', ...WINDOW, sessionTokenPresent: true, items: [], ...extra });
    expect((await bad({ clientContext: 'evil' })).status).toBe(400);
    expect((await bad({ diag: '<script>' })).status).toBe(400);
    expect((await bad({ diag: 'x'.repeat(301) })).status).toBe(400);
  });
});

describe('widget summary (phone token)', () => {
  it('returns the current month aggregate and sync health, never receipts', async () => {
    const { token } = await newToken(await ownerCookie());
    const empty = (await (await phone(token, '/api/v1/ingest/summary')).json()) as Record<string, unknown>;
    expect(empty).toMatchObject({ totalKop: 0, receiptCount: 0, lastSuccessAt: null, stale: true, reauthRequired: false });
    expect(empty['month']).toMatch(/^\d{4}-\d{2}$/);

    const l = await list(token, [PIECES]);
    await send(token, l.runId, [PIECES]);
    await finish(token, { runId: l.runId, status: 'ok' });
    const s = (await (await phone(token, '/api/v1/ingest/summary')).json()) as Record<string, unknown>;
    expect(s).toMatchObject({ stale: false, lastStatus: 'ok', reauthRequired: false });
    expect(Object.keys(s).sort()).toEqual(
      ['lastPurchaseAtUtc', 'lastStatus', 'lastSuccessAt', 'month', 'previousMonth', 'previousTotalKop', 'reauthRequired', 'receiptCount', 'savingKop', 'stale', 'totalKop'],
    );
    expect(JSON.stringify(s)).not.toContain('Молоко');
    expect((await req('/api/v1/ingest/summary')).status).toBe(401);
  });
});

describe('read API', () => {
  it('requires the owner session and validates months', async () => {
    expect((await req('/api/v1/spending')).status).toBe(401);
    expect((await req('/api/v1/receipts')).status).toBe(401);
    const cookie = await ownerCookie();
    expect((await owner(cookie, '/api/v1/spending?month=2026-13')).status).toBe(400);
    expect((await owner(cookie, '/api/v1/receipts/abc')).status).toBe(404);
    const cur = (await (await owner(cookie, '/api/v1/spending')).json()) as Record<string, unknown>;
    expect(cur).toMatchObject({ isCurrentMonth: true, totalKop: 0, receiptCount: 0 });
  });
});
