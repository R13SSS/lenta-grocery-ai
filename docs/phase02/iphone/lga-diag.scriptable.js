// LGA Phase 02.1 — диагностика на iPhone (Scriptable). Версия 0.6
// Режим 1 «Войти»: показывает lenta.com, вы входите сами (SMS вводите только вы).
// Режим 2 «Диагностика»: БЕЗ окна открывает лёгкую страницу lenta.com/robots.txt
// (нужен только адрес сайта и cookie), при необходимости — главную страницу,
// и запрашивает историю покупок изнутри страницы, так же как сам сайт.
// Никуда, кроме lenta.com, ничего не отправляет. В отчёт попадают только статусы,
// время, количества и признаки «есть/нет» — без значений cookie/токенов и без содержимого чеков.
//
// v0.3: исправлено «результат неподдерживаемого типа» (страница больше не возвращает Promise,
// результат передаётся строкой); вместо тяжёлой главной сначала грузится robots.txt.
// v0.4: cookie Utk_SessionToken живёт только в рамках сеанса браузера. Если его нет, главная страница
// начинает грузиться, и скрипт ждёт только появления cookie (не полной загрузки), затем запрашивает чеки.
// Успех = есть Utk_SessionToken И список чеков вернулся со статусом 200.
// v0.5: скрытое окно не выполняет приложение сайта (v0.4: главная не загрузилась за 45 с).
// По коду сайта токен сеанса приходит с сервера при отдаче HTML-страницы, поэтому со страницы robots.txt
// скрипт сначала скачивает HTML главной (fetch, без выполнения JS сайта), чтобы сервер выставил cookie.
// v0.6: журнал запусков в файле lga-diag-log.jsonl (папка Scriptable на телефоне); пункт меню «Журнал»;
// при неудаче в фоне — уведомление «нужен вход в Ленту». Для проверки запуска по расписанию из «Команд».

const LIGHT_URL = "https://lenta.com/robots.txt";
const HOME_URL = "https://lenta.com/";

function sleep(ms) {
  return new Promise((resolve) => Timer.schedule(ms, false, resolve));
}

function withTimeout(promise, ms, label) {
  return Promise.race([promise, sleep(ms).then(() => ({ __timeout: label + " > " + ms + " ms" }))]);
}

// Выполняется внутри страницы lenta.com. Последняя строка — null, чтобы не возвращать Promise.
const PAGE_JS = `
(async () => {
  const red = (s) => String(s).replace(/[A-Za-z0-9_\\-\\.=+\\/]{24,}/g, "<redacted>").slice(0, 200);
  const out = {};
  try {
    out.path = location.pathname;
    out.qrator_challenge_page = !!document.querySelector('script[src*="__qrator"]');
    const readCk = () => { const m = {}; document.cookie.split(";").forEach((p) => { const i = p.indexOf("="); if (i > 0) m[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return m; };
    let ck = readCk();
    out.session_cookie_initially = !!ck.Utk_SessionToken;
    out.session_steps = [];
    for (const p of ["/", "/my-account/order/"]) {
      if (ck.Utk_SessionToken) break;
      const ts = Date.now();
      try {
        const rh = await fetch(p, { credentials: "include", cache: "no-store", headers: { "Accept": "text/html" } });
        const h = await rh.text();
        ck = readCk();
        out.session_steps.push({ fetch_html: p, status: rh.status, kb: Math.round(h.length / 1024), ms: Date.now() - ts, session_cookie_after: !!ck.Utk_SessionToken });
      } catch (e) {
        out.session_steps.push({ fetch_html: p, error: red(e) });
      }
    }
    out.has_cookie = {
      Utk_SessionToken: !!ck.Utk_SessionToken,
      UserSessionId: !!ck.UserSessionId,
      Utk_DvcGuid: !!ck.Utk_DvcGuid,
      qrator_jsid: !!ck.qrator_jsid,
      PassportExpiresIn: !!ck.PassportExpiresIn,
    };
    const headers = {
      "Accept": "application/json",
      "SessionToken": ck.Utk_SessionToken || "",
      "X-User-Session-Id": ck.UserSessionId || "",
      "Deviceid": ck.Utk_DvcGuid || "",
      "X-Retail-Brand": "lo",
      "X-Platform": "omniweb",
      "Client": "angular_web_0.0.2",
      "App-Version": "0.0.2",
    };
    const end = new Date(), start = new Date(end.getTime() - 90 * 864e5);
    const ymd = (d) => d.toISOString().slice(0, 10);
    const t0 = Date.now();
    const r = await fetch("/api-gateway/v1/purchases?startDate=" + ymd(start) + "&endDate=" + ymd(end) + "&operationType=all&limit=8&offset=0",
      { credentials: "include", headers: headers });
    const txt = await r.text();
    let n = null, firstId = null, newest = null;
    try {
      const j = JSON.parse(txt);
      if (Array.isArray(j.OrderList)) { n = j.OrderList.length; firstId = j.OrderList[0] && j.OrderList[0].Id; newest = j.OrderList[0] && j.OrderList[0].DeliveryDate; }
    } catch (e) {}
    out.list = { status: r.status, ms: Date.now() - t0, receipts_page1: n, newest_receipt_date: newest ? String(newest).slice(0, 10) : null };
    if (n === null) out.list.error_body = red(txt);
    if (firstId) {
      const t1 = Date.now();
      const r2 = await fetch("/api-gateway/v1/purchases/details?id=" + encodeURIComponent(firstId), { credentials: "include", headers: headers });
      let items = null;
      try { const j2 = await r2.json(); const o = j2.OrderList && j2.OrderList[0]; items = o && Array.isArray(o.OrderItemList) ? o.OrderItemList.length : null; } catch (e) {}
      out.details = { status: r2.status, ms: Date.now() - t1, items: items };
    }
  } catch (e) {
    out.fatal = red(e);
  }
  completion(JSON.stringify(out));
})();
null;
`;

async function stage(wv, url, loadTimeoutMs, settleMs) {
  const res = { url: url.replace("https://lenta.com", "") };
  const t0 = Date.now();
  try {
    const r = await withTimeout(wv.loadURL(url), loadTimeoutMs, "loadURL");
    if (r && r.__timeout) res.load_timeout = r.__timeout;
  } catch (e) {
    res.load_error = String(e).slice(0, 200);
  }
  res.load_ms = Date.now() - t0;
  await sleep(settleMs);
  const t1 = Date.now();
  try {
    const raw = await withTimeout(wv.evaluateJavaScript(PAGE_JS, true), 30000, "page");
    if (raw && raw.__timeout) res.page_timeout = raw.__timeout;
    else res.page = JSON.parse(raw);
  } catch (e) {
    res.page_error = String(e).slice(0, 200);
  }
  res.page_ms = Date.now() - t1;
  return res;
}

function ok(s) {
  return !!(s && s.page && s.page.has_cookie && s.page.has_cookie.Utk_SessionToken &&
    s.page.list && s.page.list.status === 200 && s.page.list.receipts_page1 !== null);
}

const COOKIE_CHECK_JS = "(document.location.host === 'lenta.com' && document.cookie.indexOf('Utk_SessionToken=') >= 0) ? 'yes' : 'no'";

// Начать загрузку главной, не дожидаясь её окончания; ждать только появления cookie сеанса.
async function homeUntilSessionCookie(wv, maxMs) {
  const res = { url: "/ (until Utk_SessionToken)" };
  const t0 = Date.now();
  wv.loadURL(HOME_URL).catch((e) => { res.load_error = String(e).slice(0, 200); });
  let found = false;
  while (Date.now() - t0 < maxMs) {
    await sleep(1000);
    try {
      const v = await withTimeout(wv.evaluateJavaScript(COOKIE_CHECK_JS, false), 3000, "cookie-check");
      if (v === "yes") { found = true; break; }
    } catch (e) { /* документ ещё не готов — пробуем снова */ }
  }
  res.session_cookie_after_ms = found ? Date.now() - t0 : null;
  res.session_cookie_timeout = !found;
  const t1 = Date.now();
  try {
    const raw = await withTimeout(wv.evaluateJavaScript(PAGE_JS, true), 30000, "page");
    if (raw && raw.__timeout) res.page_timeout = raw.__timeout;
    else res.page = JSON.parse(raw);
  } catch (e) {
    res.page_error = String(e).slice(0, 200);
  }
  res.page_ms = Date.now() - t1;
  return res;
}


const LOG_NAME = "lga-diag-log.jsonl";

function summary(report) {
  const last = report.stages[report.stages.length - 1] || {};
  const p = last.page || {};
  return {
    t: report.started, ctx: report.run_context, ok: report.success, ms: report.total_ms,
    cookie0: p.session_cookie_initially, html_steps: (p.session_steps || []).length,
    list: p.list ? p.list.status : null, n: p.list ? p.list.receipts_page1 : null,
    newest: p.list ? p.list.newest_receipt_date : null, det: p.details ? p.details.status : null,
    err: last.page_error || last.page_timeout || last.load_error || p.fatal || null,
  };
}

function appendLog(report) {
  try {
    const fm = FileManager.local();
    const path = fm.joinPath(fm.documentsDirectory(), LOG_NAME);
    const prev = fm.fileExists(path) ? fm.readString(path) : "";
    const lines = (prev ? prev.split("\n").filter(Boolean) : []).slice(-199);
    lines.push(JSON.stringify(summary(report)));
    fm.writeString(path, lines.join("\n") + "\n");
  } catch (e) { /* журнал не обязателен */ }
}

async function showLog() {
  const fm = FileManager.local();
  const path = fm.joinPath(fm.documentsDirectory(), LOG_NAME);
  const text = fm.fileExists(path) ? fm.readString(path).split("\n").filter(Boolean).slice(-30).join("\n") : "(журнал пуст)";
  Pasteboard.copy(text);
  await QuickLook.present(text, true);
}

async function login() {
  const wv = new WebView();
  await wv.loadURL(HOME_URL);
  await wv.present(true); // войдите в личный кабинет и закройте окно кнопкой «Готово»
  const a = new Alert();
  a.title = "Готово";
  a.message = "Если вы вошли в личный кабинет, запустите скрипт ещё раз и выберите «Диагностика».";
  a.addAction("OK");
  await a.present();
}

async function diag() {
  const started = new Date();
  const t0 = Date.now();
  const wv = new WebView(); // окно НЕ показывается
  const stages = [];

  // Этап 1: лёгкая страница того же сайта.
  const s1 = await stage(wv, LIGHT_URL, 20000, 1000);
  stages.push(s1);

  // Тяжёлая загрузка главной в скрытом окне не используется (v0.4: не работает в фоне на iOS).

  const report = {
    lga_diag: "0.6",
    started: started.toISOString(),
    device: Device.model() + " iOS " + Device.systemVersion(),
    run_context: config.runsInApp ? "app" : (config.runsWithSiri ? "siri/shortcuts" : (config.runsInWidget ? "widget" : "other")),
    webview_presented: false,
    success: stages.some(ok),
    total_ms: Date.now() - t0,
    stages: stages,
  };
  const text = JSON.stringify(report, null, 2);
  appendLog(report);
  if (!report.success && !config.runsInApp) {
    const n = new Notification();
    n.title = "LGA: чеки не получены";
    n.body = "Откройте скрипт «LGA диагностика» и при необходимости войдите в Ленту заново.";
    await n.schedule();
  }
  Pasteboard.copy(text);
  if (config.runsInApp) await QuickLook.present(text, true);
  Script.setShortcutOutput(text);
  return text;
}

async function main() {
  if (!config.runsInApp) return diag(); // запуск из «Команд» — сразу диагностика без вопросов
  const a = new Alert();
  a.title = "LGA диагностика 0.6";
  a.message = "1) Один раз войдите в Ленту.\n2) Потом запустите «Диагностику» — отчёт скопируется в буфер обмена.";
  a.addAction("Войти в Ленту");
  a.addAction("Диагностика (без окна)");
  a.addAction("Журнал запусков");
  a.addCancelAction("Отмена");
  const c = await a.presentSheet();
  if (c === 0) return login();
  if (c === 1) return diag();
  if (c === 2) return showLog();
}

await main();
Script.complete();
