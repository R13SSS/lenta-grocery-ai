// lga-phase02-pipeline — Phase 02 bounded-processing spike (Queue + D1 + Cron) on Workers Free.
// Synthetic, deterministic data only (no Lenta calls, no personal data).
// Bindings expected: DB (D1 lga-phase02-db), Q (Queue producer lga-phase02-queue);
// this Worker is also the queue consumer. Money = integer kopecks, parsed from decimal strings.

const P = "/p-7c1e4b90";            // guarded path prefix; everything else → 404
const MAX_LINES = 200;              // hard cap per synthetic work unit
const CRON_MAX_FIRINGS = 24;        // scheduled handler stops acting after this many firings

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS work_unit (unit_key TEXT PRIMARY KEY, kind TEXT NOT NULL, status TEXT NOT NULL, attempts INTEGER NOT NULL, first_seen_utc TEXT NOT NULL, done_utc TEXT) STRICT`,
  `CREATE TABLE IF NOT EXISTS receipt (unit_key TEXT PRIMARY KEY, lines INTEGER NOT NULL, pay_sum_kop INTEGER NOT NULL, computed_sum_kop INTEGER NOT NULL, sum_ok INTEGER NOT NULL) STRICT`,
  `CREATE TABLE IF NOT EXISTS receipt_line (unit_key TEXT NOT NULL, line_no INTEGER NOT NULL, product_id INTEGER NOT NULL, quantity INTEGER NOT NULL, price_kop INTEGER NOT NULL, value_kop INTEGER NOT NULL, PRIMARY KEY (unit_key, line_no)) STRICT`,
  `CREATE TABLE IF NOT EXISTS event_log (id INTEGER PRIMARY KEY, at_utc TEXT NOT NULL, kind TEXT NOT NULL, unit_key TEXT, detail TEXT) STRICT`,
  `CREATE TABLE IF NOT EXISTS heartbeat (name TEXT PRIMARY KEY, at_utc TEXT NOT NULL, count INTEGER NOT NULL) STRICT`,
];

// ---------- money helpers (no floating point) ----------
function rubStrToKop(s) {
  const m = /^(-?)(\d{1,9})(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) throw new Error("bad money string: " + s);
  const kop = Number(m[2]) * 100 + Number((m[3] || "0").padEnd(2, "0"));
  const v = m[1] ? -kop : kop;
  if (!Number.isSafeInteger(v)) throw new Error("unsafe money");
  return v;
}
function kopToRubStr(k) {
  const neg = k < 0, a = Math.abs(k);
  return (neg ? "-" : "") + Math.floor(a / 100) + "." + String(a % 100).padStart(2, "0");
}

// ---------- deterministic synthetic receipt (shape similar to Lenta OrderItemList) ----------
function syntheticReceipt(unitKey, n) {
  const items = [];
  let total = 0;
  for (let i = 1; i <= n; i++) {
    const priceKop = 10000 + ((i * 3779) % 90000) + ((i * 13) % 100);
    const qty = 1 + (i % 3);
    total += priceKop * qty;
    items.push({ Id: 100000 + i, Name: "SYNTHETIC ITEM " + i, Quantity: String(qty), Price: kopToRubStr(priceKop), PositionValue: kopToRubStr(priceKop * qty) });
  }
  return { Id: unitKey, PaySum: kopToRubStr(total), OrderItemList: items };
}

async function logEvent(env, kind, unitKey, detail) {
  await env.DB.prepare("INSERT INTO event_log (at_utc, kind, unit_key, detail) VALUES (?1, ?2, ?3, ?4)")
    .bind(new Date().toISOString(), kind, unitKey || null, detail ? JSON.stringify(detail).slice(0, 500) : null).run();
}

async function processUnit(env, body, attempts) {
  const now = new Date().toISOString();
  // Idempotency: one row per unit_key; a unit already 'done' is skipped.
  const row = await env.DB.prepare(
    "INSERT INTO work_unit (unit_key, kind, status, attempts, first_seen_utc) VALUES (?1, ?2, 'processing', 1, ?3) " +
    "ON CONFLICT(unit_key) DO UPDATE SET attempts = attempts + 1 RETURNING status, attempts"
  ).bind(body.unit_key, body.kind, now).first();

  if (row.status === "done") {
    await logEvent(env, "duplicate_skipped", body.unit_key, { delivery_attempts: attempts, unit_attempts: row.attempts });
    return "duplicate_skipped";
  }
  if (body.fail) {
    await logEvent(env, "forced_failure", body.unit_key, { delivery_attempts: attempts });
    throw new Error("forced failure for retry test");
  }
  if (body.kind === "watchdog") {
    await env.DB.prepare("UPDATE work_unit SET status='done', done_utc=?2 WHERE unit_key=?1").bind(body.unit_key, now).run();
    await logEvent(env, "watchdog_done", body.unit_key, null);
    return "watchdog_done";
  }

  const n = Math.max(1, Math.min(MAX_LINES, body.lines | 0));
  const r = syntheticReceipt(body.unit_key, n);
  let sum = 0;
  const stmts = [];
  r.OrderItemList.forEach((it, idx) => {
    const price = rubStrToKop(it.Price);
    const value = rubStrToKop(it.PositionValue);
    const qty = Number(it.Quantity);
    if (!Number.isSafeInteger(qty) || price * qty !== value) throw new Error("line invariant failed at " + idx);
    sum += value;
    stmts.push(env.DB.prepare("INSERT OR IGNORE INTO receipt_line (unit_key, line_no, product_id, quantity, price_kop, value_kop) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
      .bind(body.unit_key, idx + 1, it.Id, qty, price, value));
  });
  const paySum = rubStrToKop(r.PaySum);
  const ok = sum === paySum ? 1 : 0;
  stmts.push(env.DB.prepare("INSERT OR REPLACE INTO receipt (unit_key, lines, pay_sum_kop, computed_sum_kop, sum_ok) VALUES (?1, ?2, ?3, ?4, ?5)").bind(body.unit_key, n, paySum, sum, ok));
  stmts.push(env.DB.prepare("UPDATE work_unit SET status='done', done_utc=?2 WHERE unit_key=?1").bind(body.unit_key, now));
  stmts.push(env.DB.prepare("INSERT INTO event_log (at_utc, kind, unit_key, detail) VALUES (?1, 'receipt_done', ?2, ?3)")
    .bind(now, body.unit_key, JSON.stringify({ lines: n, sum_ok: ok, delivery_attempts: attempts })));
  await env.DB.batch(stmts); // atomic
  return "receipt_done";
}

function json(o, status = 200) {
  return new Response(JSON.stringify(o, null, 2), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method !== "GET" || !url.pathname.startsWith(P + "/")) return new Response("Not found", { status: 404 });
    const op = url.pathname.slice(P.length + 1);

    if (op === "init") {
      await env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s)));
      return json({ ok: true, op });
    }
    if (op === "enqueue") {
      const key = (url.searchParams.get("key") || "").replace(/[^A-Za-z0-9_\-]/g, "").slice(0, 64);
      if (!key) return json({ ok: false, error: "key required" }, 400);
      const msg = { unit_key: key, kind: url.searchParams.get("kind") === "watchdog" ? "watchdog" : "receipt_synthetic",
        lines: Number(url.searchParams.get("lines") || "20"), fail: url.searchParams.get("fail") === "1" };
      const copies = Math.min(3, Math.max(1, Number(url.searchParams.get("copies") || "1")));
      for (let i = 0; i < copies; i++) await env.Q.send(msg);
      return json({ ok: true, op, sent: copies, msg });
    }
    if (op === "state") {
      const [units, receipts, lines, events, hb] = await env.DB.batch([
        env.DB.prepare("SELECT unit_key, kind, status, attempts, first_seen_utc, done_utc FROM work_unit ORDER BY first_seen_utc DESC LIMIT 20"),
        env.DB.prepare("SELECT * FROM receipt ORDER BY unit_key LIMIT 20"),
        env.DB.prepare("SELECT unit_key, COUNT(*) AS n, SUM(value_kop) AS sum_kop FROM receipt_line GROUP BY unit_key"),
        env.DB.prepare("SELECT at_utc, kind, unit_key, detail FROM event_log ORDER BY id DESC LIMIT 30"),
        env.DB.prepare("SELECT * FROM heartbeat"),
      ]);
      return json({ units: units.results, receipts: receipts.results, line_totals: lines.results, events: events.results, heartbeat: hb.results,
        d1_meta_last: events.meta });
    }
    return new Response("Not found", { status: 404 });
  },

  async queue(batch, env) {
    for (const message of batch.messages) {
      const started = Date.now();
      try {
        const outcome = await processUnit(env, message.body, message.attempts);
        message.ack();
        console.log(JSON.stringify({ evt: "unit", outcome, unit_key: message.body.unit_key, attempts: message.attempts, wall_ms: Date.now() - started }));
      } catch (e) {
        console.log(JSON.stringify({ evt: "unit_error", unit_key: message.body && message.body.unit_key, attempts: message.attempts, error: String(e).slice(0, 200) }));
        message.retry();
      }
    }
  },

  async scheduled(event, env) {
    const hb = await env.DB.prepare(
      "INSERT INTO heartbeat (name, at_utc, count) VALUES ('cron', ?1, 1) ON CONFLICT(name) DO UPDATE SET at_utc = ?1, count = count + 1 RETURNING count"
    ).bind(new Date(event.scheduledTime).toISOString()).first();
    if (hb.count > CRON_MAX_FIRINGS) return; // self-limiting test cron
    const key = "cron-" + new Date(event.scheduledTime).toISOString().slice(0, 16).replace(/[^0-9]/g, "");
    await env.Q.send({ unit_key: key, kind: "watchdog", lines: 0, fail: false });
    console.log(JSON.stringify({ evt: "cron", cron: event.cron, scheduled_utc: new Date(event.scheduledTime).toISOString(), count: hb.count }));
  },
};
