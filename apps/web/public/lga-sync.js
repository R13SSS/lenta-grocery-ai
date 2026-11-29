// Lenta Sync — загрузка чеков Ленты в Lenta Grocery AI (Scriptable, iPhone). Версия 1.3.0
//
// Как это работает (ADR-021):
//  1. Скрипт без окна открывает лёгкую страницу lenta.com/robots.txt в WebView — с вашими cookie Ленты,
//     как обычный браузер на этом телефоне. Никакой обход защиты не используется.
//  2. Изнутри страницы запрашивает историю покупок и чеки — так же, как это делает сам сайт.
//  3. Отправляет полученные данные в ваше приложение по ключу подключения (он умеет только загружать чеки).
// Пароль, SMS и cookie Ленты никуда не передаются и не сохраняются скриптом.
//
// Настройка: в приложении «Профиль → Подключить iPhone» → скопировать код → запустить этот скрипт.
// Запуск по расписанию: «Команды» → «Автоматизация» → «Время суток» → «Запустить скрипт: Lenta Sync».
// Виджет: добавьте на экран «Домой» виджет Scriptable и выберите в нём скрипт «Lenta Sync».
// Когда iOS обновляет виджет (телефон разблокирован), он сам забирает новые чеки и показывает расходы.
// Обновления: при каждом запуске скрипт сверяет версию с приложением и при необходимости
// заменяет сам себя новой версией (код берётся только с адреса вашего приложения).

const VERSION = "1.3.2";
const SETUP_KEY = "lga.sync.setup";
const NOTIFY_KEY = "lga.sync.lastNotify";
const LOG_NAME = "lga-sync-log.jsonl";
const LIGHT_URL = "https://lenta.com/robots.txt";
const HOME_URL = "https://lenta.com/";
const NOTIFY_EVERY_MS = 12 * 3600 * 1000;
const WIDGET_SYNC_KEY = "lga.sync.lastWidgetSync";
const WIDGET_SYNC_EVERY_MS = 20 * 60 * 1000;
const WIDGET_SYNC_BUDGET_MS = 25000;

function sleep(ms) {
  return new Promise((resolve) => Timer.schedule(ms, false, resolve));
}

function withTimeout(promise, ms, label) {
  return Promise.race([promise, sleep(ms).then(() => { throw new Error("TIMEOUT:" + label); })]);
}

class SyncError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

// ---------- настройка ----------
function loadSetup() {
  if (!Keychain.contains(SETUP_KEY)) return null;
  try {
    const s = JSON.parse(Keychain.get(SETUP_KEY));
    return s && s.u && s.t ? s : null;
  } catch { return null; }
}

function parseSetupCode(code) {
  const c = String(code || "").trim();
  if (!c.startsWith("LGA1.")) return null;
  let b64 = c.slice(5).replace(/-/g, "+").replace(/_/g, "/");
  while (b64.length % 4) b64 += "=";
  try {
    const s = JSON.parse(Data.fromBase64String(b64).toRawString());
    if (typeof s.u !== "string" || !/^https:\/\/[^/]+$/.test(s.u)) return null;
    if (typeof s.t !== "string" || !/^lgai_[A-Za-z0-9_-]{43}$/.test(s.t)) return null;
    return { u: s.u, t: s.t };
  } catch { return null; }
}

async function askSetup() {
  const a = new Alert();
  a.title = "Код подключения";
  a.message = "Вставьте код из приложения: Профиль → Подключить iPhone.";
  a.addTextField("LGA1.…", Pasteboard.pasteString() && Pasteboard.pasteString().startsWith("LGA1.") ? Pasteboard.pasteString() : "");
  a.addAction("Сохранить");
  a.addCancelAction("Отмена");
  if ((await a.present()) === -1) return null;
  const s = parseSetupCode(a.textFieldValue(0));
  if (!s) {
    await info("Код не подошёл", "Скопируйте код в приложении ещё раз целиком.");
    return null;
  }
  Keychain.set(SETUP_KEY, JSON.stringify(s));
  return s;
}

// ---------- API приложения ----------
async function appApi(setup, method, path, body) {
  const r = new Request(setup.u + path);
  r.method = method;
  r.timeoutInterval = 60;
  r.headers = { "Authorization": "Bearer " + setup.t, "Content-Type": "application/json", "Accept": "application/json" };
  if (body !== undefined) r.body = JSON.stringify(body);
  let json = null;
  try {
    json = await r.loadJSON();
  } catch (e) {
    const status = r.response && r.response.statusCode;
    if (!status) throw new SyncError("APP_UNREACHABLE", String(e).slice(0, 200));
  }
  const status = r.response ? r.response.statusCode : 0;
  if (status === 401) throw new SyncError("APP_TOKEN_REJECTED");
  if (status < 200 || status >= 300) throw new SyncError("APP_HTTP_" + status, json && json.error ? String(json.error) : "");
  return json;
}

// ---------- страница Ленты ----------
// Код ниже выполняется внутри lenta.com. Возвращает строку через completion(); последняя строка — null.
function pageScript(body) {
  return `
(async () => {
  const out = {};
  try {
    const readCk = () => { const m = {}; document.cookie.split(";").forEach((p) => { const i = p.indexOf("="); if (i > 0) m[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return m; };
    let ck = readCk();
    if (!ck.Utk_SessionToken) {
      // Токен сеанса выставляет сервер вместе с HTML страницы (без выполнения JS сайта).
      try { await (await fetch("/", { credentials: "include", cache: "no-store", headers: { "Accept": "text/html" } })).text(); } catch (e) {}
      ck = readCk();
    }
    out.session = !!ck.Utk_SessionToken;
    // Диагностика: только ИМЕНА cookie и срок доступа Ленты в минутах — без значений.
    const pe = Number(ck.PassportExpiresIn);
    out.diag = "ck=" + Object.keys(ck).filter((n) => /^[A-Za-z0-9_]{1,40}$/.test(n)).sort().join(",").slice(0, 200) +
      ";pexp=" + (pe > 1e12 ? Math.trunc((pe - Date.now()) / 60000) : "na");
    const H = {
      "Accept": "application/json",
      "SessionToken": ck.Utk_SessionToken || "",
      "X-User-Session-Id": ck.UserSessionId || "",
      "Deviceid": ck.Utk_DvcGuid || "",
      "X-Retail-Brand": "lo",
      "X-Platform": "omniweb",
      "Client": "angular_web_0.0.2",
      "App-Version": "0.0.2",
    };
    ${body}
  } catch (e) {
    out.fatal = String(e).slice(0, 200);
  }
  completion(JSON.stringify(out));
})();
null;`;
}

function listScript(windowStart, windowEnd, pageSize) {
  return pageScript(`
    out.items = [];
    if (out.session) {
      // The ingest API accepts at most 1000 list items. Detect overflow based on the
      // actual page size returned by the app, not an assumed 20-item page.
      const size = Math.max(1, Math.min(100, Number(${pageSize}) || 20));
      for (let page = 0; page <= Math.ceil(1000 / size); page++) {
        const url = "/api-gateway/v1/purchases?startDate=${windowStart}&endDate=${windowEnd}&operationType=all&limit=" + size + "&offset=" + page * size;
        const r = await fetch(url, { credentials: "include", headers: H });
        out.status = r.status;
        if (r.status !== 200) break;
        const j = await r.json();
        const L = Array.isArray(j.OrderList) ? j.OrderList : null;
        if (!L) { out.status = -1; break; }
        if (out.items.length + L.length > 1000) { out.truncated = true; break; }
        out.items.push(...L);
        if (L.length < size) break;
      }
    }`);
}

function detailsScript(ids) {
  return pageScript(`
    out.details = [];
    for (const id of ${JSON.stringify(ids)}) {
      let status = 0, body = null;
      // Лента иногда отвечает 500 на отдельные чеки: до 3 попыток с паузой.
      for (const wait of [0, 1500, 4000]) {
        if (wait) await new Promise((res) => setTimeout(res, wait));
        try {
          const r = await fetch("/api-gateway/v1/purchases/details?id=" + encodeURIComponent(id), { credentials: "include", headers: H });
          status = r.status;
          if (r.status === 200) { try { body = await r.json(); } catch (e) { status = -1; } }
        } catch (e) { status = 0; }
        if (body || (status >= 400 && status < 500 && ![408, 425, 429].includes(status))) break;
      }
      out.details.push({ id: id, status: status, body: body });
      await new Promise((res) => setTimeout(res, 150));
    }`);
}

async function runInPage(wv, js, timeoutMs) {
  const raw = await withTimeout(wv.evaluateJavaScript(js, true), timeoutMs, "page");
  const out = JSON.parse(raw);
  if (out.fatal) throw new SyncError("LENTA_PAGE_ERROR", out.fatal);
  return out;
}

// ---------- синхронизация ----------
async function sync(setup) {
  const t0 = Date.now();
  const res = { t: new Date().toISOString(), v: VERSION, ctx: runContext(), status: "error" };
  let runId = null;
  try {
    const cfg = await appApi(setup, "GET", "/api/v1/ingest/config");
    res.window = cfg.windowStart + ".." + cfg.windowEnd;

    const wv = new WebView(); // окно не показывается
    try {
      await withTimeout(wv.loadURL(LIGHT_URL), 25000, "load");
    } catch (e) {
      throw new SyncError(String(e).includes("TIMEOUT") ? "LENTA_LOAD_TIMEOUT" : "LENTA_UNREACHABLE", String(e).slice(0, 200));
    }

    const listed = await runInPage(wv, listScript(cfg.windowStart, cfg.windowEnd, cfg.listPageSize || 20), 90000);
    res.session = listed.session;
    res.diag = listed.diag;
    if (listed.truncated) throw new SyncError("LENTA_LIST_LIMIT_EXCEEDED", "В истории больше 1000 чеков за период; список не был импортирован частично.");
    if (listed.session && listed.status !== 200) throw new SyncError("LENTA_HTTP_" + listed.status);
    res.listed = listed.items.length;

    const l = await appApi(setup, "POST", "/api/v1/ingest/list", {
      clientVersion: VERSION,
      windowStart: cfg.windowStart,
      windowEnd: cfg.windowEnd,
      sessionTokenPresent: !!listed.session,
      items: listed.items,
      clientContext: runContext(),
      diag: ((listed.diag || "") + ";ver=" + VERSION).replace(/[^A-Za-z0-9_.,:;=+\- ]/g, "").slice(0, 300),
    });
    runId = l.runId;
    if (l.reauthRequired) {
      res.status = "reauth_required";
      res.err = l.reason;
      return res;
    }

    const byId = new Map(listed.items.map((it) => [it.Id, it]));
    const batch = Math.min(l.detailsBatchSize || 10, cfg.detailsBatchSize || 10);
    res.need = l.need.length;
    res.imported = 0; res.unchanged = 0; res.conflicts = 0; res.failed = 0;
    let detailsError = null;
    for (let i = 0; i < l.need.length; i += batch) {
      const ids = l.need.slice(i, i + batch);
      const got = await runInPage(wv, detailsScript(ids), 120000);
      const pairs = [];
      for (const d of got.details) {
        if (d.status === 200 && d.body && byId.has(d.id)) pairs.push({ listItem: byId.get(d.id), details: d.body });
        else detailsError = detailsError || ("LENTA_DETAILS_HTTP_" + d.status);
      }
      if (pairs.length === 0) continue;
      const r = await appApi(setup, "POST", "/api/v1/ingest/details", { runId: runId, receipts: pairs });
      for (const x of r.results) {
        if (x.result === "imported") res.imported++;
        else if (x.result === "unchanged") res.unchanged++;
        else if (x.result === "conflict") res.conflicts++;
        else res.failed++;
      }
    }
    if (detailsError) throw new SyncError(detailsError);
    await appApi(setup, "POST", "/api/v1/ingest/finish", { runId: runId, status: "ok" });
    res.status = "ok";
    return res;
  } catch (e) {
    res.err = e.code || "SCRIPT_ERROR";
    res.msg = String(e.message || e).slice(0, 200);
    if (res.err !== "APP_UNREACHABLE" && res.err !== "APP_TOKEN_REJECTED") {
      try {
        await appApi(setup, "POST", "/api/v1/ingest/finish", {
          runId: runId, status: "error", errorCode: /^[A-Z0-9_]{1,40}$/.test(res.err) ? res.err : "SCRIPT_ERROR",
          message: res.msg, clientVersion: VERSION,
        });
      } catch { /* приложение недоступно — останется в журнале */ }
    }
    return res;
  } finally {
    res.ms = Date.now() - t0;
    appendLog(res);
  }
}

// ---------- самообновление ----------
function newer(a, b) {
  const x = a.split(".").map(Number), y = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

async function selfUpdate(setup) {
  try {
    const r = new Request(setup.u + "/lga-sync.js");
    r.timeoutInterval = 15;
    const code = await r.loadString();
    if (!r.response || r.response.statusCode !== 200) return null;
    const m = /const VERSION = "(\d+\.\d+\.\d+)";/.exec(code);
    if (!m || !code.startsWith("// Lenta Sync") || code.length < 5000 || !newer(m[1], VERSION)) return null;
    const path = module.filename;
    const icloud = FileManager.iCloud();
    const fm = icloud.isFileStoredIniCloud(path) ? icloud : FileManager.local();
    fm.writeString(path, code);
    appendLog({ t: new Date().toISOString(), v: VERSION, ctx: runContext(), status: "updated", to: m[1] });
    return m[1];
  } catch {
    return null;
  }
}

// ---------- вход в Ленту (вручную, вы вводите номер и SMS сами) ----------
async function hasLentaSession() {
  const wv = new WebView();
  try {
    await withTimeout(wv.loadURL(LIGHT_URL), 20000, "load");
    const v = await withTimeout(wv.evaluateJavaScript("document.cookie.indexOf('Utk_SessionToken=') >= 0 ? 'yes' : 'no'", false), 5000, "check");
    return v === "yes";
  } catch {
    return false;
  }
}

async function lentaLogin(setup) {
  const wv = new WebView();
  await wv.loadURL(HOME_URL);
  await wv.present(true);
  if (await hasLentaSession()) {
    const r = await sync(setup);
    await info(r.status === "ok" ? "Вход выполнен" : "Вход выполнен, но синхронизация не удалась", describe(r));
  } else {
    await info("Вход не найден", "Похоже, вход в Ленту не завершён. Откройте «Войти в Ленту» ещё раз и войдите по номеру телефона.");
  }
}

// ---------- журнал и уведомления ----------
function runContext() {
  return config.runsInApp ? "app" : (config.runsWithSiri ? "shortcuts" : (config.runsInWidget ? "widget" : "other"));
}

function appendLog(entry) {
  try {
    const fm = FileManager.local();
    const path = fm.joinPath(fm.documentsDirectory(), LOG_NAME);
    const prev = fm.fileExists(path) ? fm.readString(path) : "";
    const lines = (prev ? prev.split("\n").filter(Boolean) : []).slice(-299);
    lines.push(JSON.stringify(entry));
    fm.writeString(path, lines.join("\n") + "\n");
  } catch { /* журнал не обязателен */ }
}

async function showLog() {
  const fm = FileManager.local();
  const path = fm.joinPath(fm.documentsDirectory(), LOG_NAME);
  const text = fm.fileExists(path) ? fm.readString(path).split("\n").filter(Boolean).slice(-30).join("\n") : "(журнал пуст)";
  Pasteboard.copy(text);
  await QuickLook.present(text, true);
}

async function notifyOnce(title, body) {
  const last = Keychain.contains(NOTIFY_KEY) ? Number(Keychain.get(NOTIFY_KEY)) : 0;
  if (Date.now() - last < NOTIFY_EVERY_MS) return;
  Keychain.set(NOTIFY_KEY, String(Date.now()));
  const n = new Notification();
  n.title = title;
  n.body = body;
  await n.schedule();
}

async function info(title, message) {
  const a = new Alert();
  a.title = title;
  a.message = message;
  a.addAction("OK");
  await a.present();
}

function describe(r) {
  if (r.status === "ok") {
    return r.imported > 0
      ? "Новых чеков: " + r.imported + (r.conflicts ? ", расхождений: " + r.conflicts : "") + (r.failed ? ", не разобрано: " + r.failed : "")
      : "Новых чеков нет. Всё актуально.";
  }
  if (r.status === "reauth_required") return "Нужно войти в Ленту: откройте Lenta Sync и выберите «Войти в Ленту».";
  if (r.err === "APP_TOKEN_REJECTED") return "Код подключения отключён. Создайте новый в приложении и введите его заново.";
  if (r.err === "APP_UNREACHABLE") return "Нет связи с приложением. Проверьте интернет.";
  return "Ошибка: " + r.err + (r.msg && r.msg !== r.err ? " — " + r.msg : "");
}


// ---------- виджет ----------
const C = {
  brand: new Color("#003C96"),
  brandSoft: new Color("#E5EDF8"),
  text: Color.dynamic(new Color("#242424"), new Color("#F5F5F5")),
  secondary: Color.dynamic(new Color("#6E727A"), new Color("#A7AAB1")),
  bg: Color.dynamic(new Color("#FFFFFF"), new Color("#1C1C1E")),
  warning: new Color("#D98B18"),
};
const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];

/** Целые копейки → «1 823 ₽» (округление половины вверх целочисленно). */
function rubles(kop) {
  const r = Math.trunc((Math.abs(kop) + 50) / 100);
  return (kop < 0 ? "−" : "") + String(r).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0") + "\u00a0₽";
}

function hhmm(iso) {
  const d = new Date(iso);
  const f = new DateFormatter();
  f.locale = "ru_RU";
  const sameDay = new Date().toDateString() === d.toDateString();
  f.dateFormat = sameDay ? "HH:mm" : "d MMM, HH:mm";
  return f.string(d);
}

async function widgetSyncIfDue(setup) {
  const last = Keychain.contains(WIDGET_SYNC_KEY) ? Number(Keychain.get(WIDGET_SYNC_KEY)) : 0;
  if (Date.now() - last < WIDGET_SYNC_EVERY_MS) return null;
  try {
    // Record the attempt only after sync has actually settled. A widget timeout must remain
    // retryable on the next iOS refresh instead of suppressing attempts for another 20 minutes.
    const result = await withTimeout(sync(setup), WIDGET_SYNC_BUDGET_MS, "widget-sync");
    Keychain.set(WIDGET_SYNC_KEY, String(Date.now()));
    return result;
  } catch (e) {
    appendLog({ t: new Date().toISOString(), v: VERSION, ctx: runContext(), status: "widget_sync_timeout", msg: String(e).slice(0, 120) });
    return null;
  }
}

function buildWidget(sum, problem) {
  const w = new ListWidget();
  w.backgroundColor = C.bg;
  w.setPadding(14, 14, 14, 14);
  w.url = "scriptable:///run/" + encodeURIComponent(Script.name());
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  const small = config.widgetFamily === "small" || !config.widgetFamily;

  const head = w.addStack();
  head.centerAlignContent();
  const dot = head.addStack();
  dot.size = new Size(10, 10);
  dot.cornerRadius = 5;
  dot.backgroundColor = C.brand;
  head.addSpacer(6);
  const title = head.addText(sum ? "Лента · " + MONTHS[Number(sum.month.slice(5, 7)) - 1] : "Лента");
  title.font = Font.semiboldSystemFont(13);
  title.textColor = C.secondary;
  w.addSpacer(small ? 8 : 6);

  if (!sum) {
    const t = w.addText(problem || "Нет связи с приложением");
    t.font = Font.mediumSystemFont(14);
    t.textColor = C.text;
    w.addSpacer();
    return w;
  }

  const amount = w.addText(rubles(sum.totalKop));
  amount.font = Font.boldRoundedSystemFont(small ? 26 : 30);
  amount.textColor = C.text;
  amount.minimumScaleFactor = 0.6;
  amount.lineLimit = 1;
  w.addSpacer(2);
  const cnt = w.addText(sum.receiptCount + " " + (sum.receiptCount % 10 === 1 && sum.receiptCount % 100 !== 11 ? "чек" : (sum.receiptCount % 10 >= 2 && sum.receiptCount % 10 <= 4 && (sum.receiptCount % 100 < 12 || sum.receiptCount % 100 > 14) ? "чека" : "чеков")) +
    (sum.savingKop > 0 && !small ? " · экономия " + rubles(sum.savingKop) : ""));
  cnt.font = Font.systemFont(12);
  cnt.textColor = C.secondary;
  if (!small && sum.previousTotalKop > 0) {
    const pv = w.addText(MONTHS[Number(sum.previousMonth.slice(5, 7)) - 1] + ": " + rubles(sum.previousTotalKop));
    pv.font = Font.systemFont(12);
    pv.textColor = C.secondary;
  }
  w.addSpacer();

  const foot = w.addText(
    sum.reauthRequired ? "⚠︎ Войдите в Ленту" :
    problem ? "⚠︎ " + problem :
    sum.lastSuccessAt ? (sum.stale ? "⚠︎ " : "") + "Обновлено " + hhmm(sum.lastSuccessAt) : "Ещё не синхронизировано",
  );
  foot.font = Font.mediumSystemFont(11);
  foot.textColor = sum.reauthRequired || problem || sum.stale ? C.warning : C.secondary;
  foot.lineLimit = 2;
  return w;
}

async function widgetMain(setup) {
  if (!setup) {
    Script.setWidget(buildWidget(null, "Откройте Lenta Sync и вставьте код подключения"));
    return;
  }
  const r = await widgetSyncIfDue(setup);
  let sum = null;
  try {
    sum = await appApi(setup, "GET", "/api/v1/ingest/summary");
  } catch {
    sum = null;
  }
  const problem = r && r.status === "error" ? "Ошибка: " + r.err : null;
  Script.setWidget(buildWidget(sum, sum ? problem : "Нет связи с приложением"));
}

// ---------- точка входа ----------
async function main() {
  let setup = loadSetup();
  if (setup) await selfUpdate(setup); // новая версия начнёт работать со следующего запуска
  if (config.runsInWidget) {
    await widgetMain(setup);
    return;
  }
  if (!config.runsInApp) {
    if (!setup) {
      await notifyOnce("Lenta Sync не настроен", "Откройте скрипт Lenta Sync и вставьте код подключения из приложения.");
      Script.setShortcutOutput("not configured");
      return;
    }
    const r = await sync(setup);
    if (r.status !== "ok") await notifyOnce("Чеки Ленты не загрузились", describe(r));
    Script.setShortcutOutput(describe(r));
    return;
  }

  if (!setup) {
    setup = await askSetup();
    if (!setup) return;
  }
  const a = new Alert();
  a.title = "Lenta Sync " + VERSION;
  a.message = "Чеки Ленты → " + setup.u.replace("https://", "");
  a.addAction("Синхронизировать");
  a.addAction("Войти в Ленту");
  a.addAction("Журнал");
  a.addAction("Показать виджет");
  a.addAction("Другой код подключения");
  a.addCancelAction("Отмена");
  const c = await a.presentSheet();
  if (c === 0) {
    const r = await sync(setup);
    if (r.status === "reauth_required") {
      const q = new Alert();
      q.title = "Нужно войти в Ленту";
      q.message = "Сеанс Ленты на этом iPhone закончился. Войти сейчас? Номер и код из SMS вводите сами.";
      q.addAction("Войти");
      q.addCancelAction("Позже");
      if ((await q.present()) === 0) await lentaLogin(setup);
    } else {
      await info(r.status === "ok" ? "Готово" : "Не получилось", describe(r));
    }
  } else if (c === 1) {
    await lentaLogin(setup);
  } else if (c === 2) {
    await showLog();
  } else if (c === 3) {
    let sum = null;
    try { sum = await appApi(setup, "GET", "/api/v1/ingest/summary"); } catch { sum = null; }
    await buildWidget(sum, sum ? null : "Нет связи с приложением").presentSmall();
  } else if (c === 4) {
    await askSetup();
  }
}

await main();
Script.complete();
