// Lenta Grocery AI — app shell (vanilla ES modules, no build step).
// Design: docs/DESIGN_SYSTEM.md. Data rule (§12, §16.4): only real backend data is shown;
// sections without data show honest empty states — no fake numbers, charts or buttons.
// Money arrives as integer kopecks and is only formatted here (no arithmetic on floats).
import { BRAND_MARK, HERO_ART, ICONS } from './icons.js';

const root = document.getElementById('root');

// ---------- tiny DOM helper (text is always set via textContent) ----------
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') Object.assign(el.style, v); // CSSOM — allowed by the strict CSP (no style attributes)
    else if (k === 'icon') el.insertAdjacentHTML('afterbegin', ICONS[v]); // trusted constant SVG
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

const icon = (name, cls) => h('span', { class: cls, icon: name });

// ---------- API ----------
async function api(path, options = {}) {
  try {
    const res = await fetch(path, {
      credentials: 'same-origin',
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    });
    let body = null;
    try { body = await res.json(); } catch { /* no body */ }
    return { status: res.status, body };
  } catch {
    return { status: 0, body: null };
  }
}

// ---------- formatting (presentation layer only) ----------
const MSK = 'Europe/Moscow';
const NBSP = ' ';
const fmtDateTime = (iso) =>
  new Intl.DateTimeFormat('ru-RU', { timeZone: MSK, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const fmtDate = (iso) =>
  new Intl.DateTimeFormat('ru-RU', { timeZone: MSK, day: 'numeric', month: 'long' }).format(new Date(iso));

/** Integer kopecks → "1 643,03 ₽" (thousands with NBSP, comma decimals, minus sign "−"). */
function rub(kop, { cents = true } = {}) {
  const neg = kop < 0;
  // Without kopecks the amount is rounded half-up in integer arithmetic (display only).
  const abs = cents ? Math.abs(kop) : Math.trunc((Math.abs(kop) + 50) / 100) * 100;
  const r = String(Math.trunc(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  const k = String(abs % 100).padStart(2, '0');
  return `${neg ? '−' : ''}${r}${cents ? `,${k}` : ''}${NBSP}₽`;
}

/** Integer milli-units → "0,53 кг" / "2 шт". */
function qty(milli, weighted) {
  if (!weighted) return `${Math.trunc(milli / 1000)}${NBSP}шт`;
  const whole = Math.trunc(milli / 1000);
  const frac = String(milli % 1000).padStart(3, '0').replace(/0+$/, '');
  return `${whole}${frac ? `,${frac}` : ''}${NBSP}кг`;
}

const ymd = (s) => [Number(s.slice(0, 4)), Number(s.slice(5, 7)), Number(s.slice(8, 10) || '1')];
const calendarDate = (s) => { const [y, m, d] = ymd(s); return new Date(Date.UTC(y, m - 1, d, 12)); };
function monthTitle(month) {
  const t = new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(calendarDate(month));
  return t.charAt(0).toUpperCase() + t.slice(1).replace(/\s?г\.$/, '');
}
const capitalize = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const dayTitle = (date) =>
  capitalize(new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(calendarDate(date)));
function shiftMonth(month, delta) {
  const [y, m] = ymd(month);
  const idx = y * 12 + (m - 1) + delta;
  return `${Math.trunc(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
}
const daysInMonth = (month) => { const [y, m] = ymd(month); return new Date(Date.UTC(y, m, 0)).getUTCDate(); };
function plural(n, one, few, many) {
  const a = n % 100; const b = n % 10;
  if (a >= 11 && a <= 14) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}
function ago(iso) {
  const min = Math.trunc((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'только что';
  if (min < 60) return `${min} мин назад`;
  const hrs = Math.trunc(min / 60);
  if (hrs < 24) return `${hrs} ${plural(hrs, 'час', 'часа', 'часов')} назад`;
  return fmtDateTime(iso);
}

// ---------- state ----------
const state = { health: null, healthCheckedAt: null, me: null, sync: null, newSetup: null, prefs: null, networkOffline: !navigator.onLine };

/** Presentation mode hides technical notes (sync warnings, AI limits) for demos. */
async function loadPrefs() {
  const r = await api('/api/v1/preferences');
  if (r.status !== 200) return;
  state.prefs = r.body;
  document.body.classList.toggle('is-presentation', !!r.body.presentationMode);
}
let renderSeq = 0;

// ---------- shared components ----------
function emptyState({ iconName, title, text, note, compact = false, action = null }) {
  const body = [
    h('h3', { class: 'empty-title' }, title),
    h('p', { class: 'empty-text' }, text),
    note && h('p', { class: 'text-muted' }, note),
    action,
  ];
  return h('div', { class: compact ? 'empty empty-compact' : 'empty' },
    icon(iconName, 'empty-icon'),
    compact ? h('div', { class: 'empty-body' }, body) : body,
  );
}

function screenIntro(title, subtitle) {
  return h('div', { class: 'screen-intro' },
    h('h1', { class: 'screen-title' }, title),
    subtitle && h('p', { class: 'body text-secondary' }, subtitle),
  );
}

function skeleton(n = 2) {
  return h('div', { class: 'screen', 'aria-busy': 'true' },
    Array.from({ length: n }, () => h('div', { class: 'skeleton skeleton-card' })));
}

function loadError(retry) {
  return h('div', { class: 'notice notice-danger', role: 'alert', icon: 'alert' },
    h('span', {}, 'Не удалось загрузить данные. '),
    h('button', { class: 'link-button', type: 'button', onclick: retry }, 'Повторить'));
}

/** Async screen: renders a skeleton, then the content (ignored if the user navigated away). */
function asyncScreen(load, fallbackSkeleton = 2) {
  const box = h('div', { class: 'screen' }, skeleton(fallbackSkeleton));
  const seq = renderSeq;
  const run = async () => {
    let content;
    try { content = await load(); } catch { content = loadError(run); }
    if (seq !== renderSeq) return;
    box.replaceChildren(content);
  };
  run();
  return box;
}

/** Sync warnings shown on Home and Finance. */
function syncNotice(sync) {
  if (!sync || !sync.connected) return null;
  if (sync.reauthRequired) {
    return h('a', { class: 'notice notice-warning notice-link tech-note', href: '#/profile', role: 'alert', icon: 'alert' },
      h('span', {}, 'Войдите в Ленту на iPhone — чеки перестали загружаться.'));
  }
  if (sync.stale) {
    const when = sync.lastSuccessAt ? `с ${fmtDateTime(sync.lastSuccessAt)}` : 'ещё ни разу';
    return h('a', { class: 'notice notice-warning notice-link tech-note', href: '#/profile', role: 'status', icon: 'clock' },
      h('span', {}, `Чеки не обновлялись ${when}.`));
  }
  return null;
}

function sparkline(byDay, month, isCurrent) {
  const days = daysInMonth(month);
  const today = isCurrent ? Number(new Intl.DateTimeFormat('en-CA', { timeZone: MSK, day: '2-digit' }).format(new Date())) : days;
  const perDay = new Map(byDay.map((d) => [Number(d.date.slice(8, 10)), d.totalKop]));
  let acc = 0;
  const points = [];
  for (let d = 1; d <= today; d++) { acc += perDay.get(d) ?? 0; points.push([d, acc]); }
  if (acc === 0) return null;
  const W = 300; const H = 56; const pad = 4;
  const x = (d) => pad + ((d - 1) / Math.max(1, days - 1)) * (W - 2 * pad);
  const y = (v) => H - pad - (v / acc) * (H - 2 * pad);
  const r1 = (n) => Math.trunc(n * 10) / 10;
  const path = points.map(([d, v], i) => `${i ? 'L' : 'M'}${r1(x(d))} ${r1(y(v))}`).join(' ');
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'sparkline');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('preserveAspectRatio', 'none');
  const area = document.createElementNS(ns, 'path');
  const last = points[points.length - 1];
  area.setAttribute('d', `${path} L${r1(x(last[0]))} ${H} L${r1(x(1))} ${H} Z`);
  area.setAttribute('class', 'sparkline-area');
  const line = document.createElementNS(ns, 'path');
  line.setAttribute('d', path);
  line.setAttribute('class', 'sparkline-line');
  svg.append(area, line);
  return svg;
}

// ---------- screens ----------
function homeScreen() {
  const art = h('div', {});
  art.innerHTML = HERO_ART; // trusted constant SVG
  const notice = h('div', { class: 'notice-slot' });
  const money = asyncScreen(async () => {
    const [sp, sy, bu] = await Promise.all([api('/api/v1/spending'), api('/api/v1/sync'), api('/api/v1/budget')]);
    if (sp.status !== 200 || sy.status !== 200) throw new Error('load');
    state.sync = sy.body;
    const n = syncNotice(sy.body);
    if (n) notice.replaceChildren(n);
    const s = sp.body;
    const budget = bu.status === 200 ? budgetCard(bu.body, { href: '#/finance' }) : null;
    if (!sy.body.connected && s.receiptCount === 0) {
      return h('div', { class: 'screen' }, h('a', { class: 'card money-card', href: '#/profile' },
        h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'Ваши расходы за месяц'), icon('chevron')),
        h('p', { class: 'money-value is-empty' }, 'Нет данных'),
        h('p', { class: 'body text-secondary' }, 'Подключите iPhone, чтобы чеки Ленты загружались сами')), budget);
    }
    return h('div', { class: 'screen' }, h('a', { class: 'card money-card', href: '#/finance' },
      h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, `Расходы · ${monthTitle(s.month).split(' ')[0]}`), icon('chevron')),
      h('p', { class: 'money-value' }, rub(s.totalKop, { cents: false })),
      h('p', { class: 'body text-secondary' },
        `${s.receiptCount} ${plural(s.receiptCount, 'чек', 'чека', 'чеков')}`,
        s.savingKop > 0 ? ` · экономия ${rub(s.savingKop, { cents: false })}` : '',
      ),
      sparkline(s.byDay, s.month, s.isCurrentMonth),
    ), budget);
  }, 1);
  return h('div', { class: 'screen' },
    h('a', { class: 'search', href: '#/catalog', 'aria-label': 'Найти товары, рецепты', icon: 'search' },
      h('span', {}, 'Найти товары, рецепты…')),
    notice,
    h('section', { class: 'hero', 'aria-label': 'О сервисе' },
      h('div', {},
        h('h2', { class: 'hero-title' }, 'Свежие продукты и умные рекомендации'),
        h('p', { class: 'hero-text' }, 'С заботой о вашем бюджете'),
      ),
      art.firstElementChild,
    ),
    h('div', { class: 'home-grid' },
      h('div', { class: 'screen' },
        money,
        h('nav', { class: 'tiles', 'aria-label': 'Быстрые действия' },
          h('a', { class: 'tile', href: '#/basket', icon: 'list' }, h('span', {}, 'Список покупок')),
          h('a', { class: 'tile', href: '#/recipes', icon: 'chef' }, h('span', {}, 'Рецепты')),
          h('a', { class: 'tile', href: '#/plan', icon: 'plan' }, h('span', {}, 'План')),
          h('a', { class: 'tile', href: '#/insights', icon: 'finance' }, h('span', {}, 'Эффект для Ленты')),
        ),
      ),
      h('section', { class: 'section' },
        h('div', { class: 'section-header' },
          h('h2', { class: 'section-title-sm' }, 'Рецепты для вас'),
          h('a', { class: 'link-more', href: '#/recipes' }, 'Все рецепты', icon('chevron')),
        ),
        homeRecipes(),
      ),
    ),
  );
}

function financeScreen(param) {
  return asyncScreen(async () => {
    const q = param && /^\d{4}-\d{2}$/.test(param) ? `?month=${param}` : '';
    const [sp, rc, sy, bu] = await Promise.all([api(`/api/v1/spending${q}`), api(`/api/v1/receipts${q}`), api('/api/v1/sync'), api(`/api/v1/budget${q}`)]);
    if (sp.status !== 200 || rc.status !== 200 || sy.status !== 200) throw new Error('load');
    state.sync = sy.body;
    const s = sp.body;
    const month = s.month;
    const switcher = h('div', { class: 'month-switch' },
      h('a', { class: 'btn btn-icon', href: `#/finance/${shiftMonth(month, -1)}`, 'aria-label': 'Предыдущий месяц', icon: 'back' }),
      h('h1', { class: 'screen-title' }, monthTitle(month)),
      s.isCurrentMonth
        ? h('span', { class: 'btn btn-icon is-disabled', 'aria-hidden': 'true' })
        : h('a', { class: 'btn btn-icon', href: `#/finance/${shiftMonth(month, 1)}`, 'aria-label': 'Следующий месяц', icon: 'chevron' }),
    );

    const parts = [switcher, syncNotice(sy.body)];
    if (!sy.body.connected && sy.body.receipts === 0) {
      parts.push(emptyState({
        iconName: 'phone',
        title: 'Чеки пока не загружаются',
        text: 'Подключите iPhone: он будет сам забирать чеки из вашего аккаунта Ленты и присылать их сюда.',
        action: h('a', { class: 'btn btn-primary', href: '#/profile' }, 'Подключить iPhone'),
      }));
      if (bu.status === 200) parts.push(budgetCard(bu.body, { editable: true }));
      return h('div', { class: 'screen' }, parts);
    }

    const diff = s.previous.receiptCount > 0 ? s.totalKop - s.previous.totalKop : null;
    parts.push(h('div', { class: 'card' },
      h('p', { class: 'text-secondary body' }, s.isCurrentMonth ? 'Потрачено в этом месяце' : 'Потрачено за месяц'),
      h('p', { class: 'money-value' }, rub(s.totalKop)),
      h('div', { class: 'kv-row' },
        h('span', { class: 'badge' }, `${s.receiptCount} ${plural(s.receiptCount, 'чек', 'чека', 'чеков')}`),
        s.savingKop > 0 && h('span', { class: 'badge badge-success' }, `Экономия ${rub(s.savingKop)}`),
        diff !== null && !s.isCurrentMonth && h('span', { class: 'badge' }, `${diff > 0 ? '+' : ''}${rub(diff)} к ${monthTitle(s.previous.month).split(' ')[0].toLowerCase()}`),
      ),
      sparkline(s.byDay, month, s.isCurrentMonth),
    ));
    if (bu.status === 200) parts.push(budgetCard(bu.body, { editable: true }));

    const receipts = rc.body.receipts;
    if (receipts.length === 0) {
      parts.push(emptyState({ iconName: 'receipt', title: 'Покупок нет', text: 'В этом месяце чеков из Ленты пока не было.', compact: true }));
      return h('div', { class: 'screen' }, parts);
    }
    const groups = new Map();
    for (const r of receipts) {
      if (!groups.has(r.localDate)) groups.set(r.localDate, []);
      groups.get(r.localDate).push(r);
    }
    for (const [date, list] of groups) {
      parts.push(h('section', { class: 'day-group' },
        h('h2', { class: 'day-title' }, dayTitle(date)),
        h('div', { class: 'card card-list' },
          list.map((r) => h('a', { class: 'receipt-row', href: `#/receipt/${r.id}` },
            icon('receipt', 'receipt-icon'),
            h('span', { class: 'receipt-main' },
              h('span', { class: 'receipt-store' }, r.storeTitle),
              h('span', { class: 'text-secondary caption' }, `${r.localTime} · ${r.lineCount} ${plural(r.lineCount, 'позиция', 'позиции', 'позиций')}`),
            ),
            h('span', { class: 'receipt-sum' }, rub(r.paySumKop)),
          ))),
      ));
    }
    return h('div', { class: 'screen' }, parts);
  });
}

function receiptScreen(id) {
  if (!basketState.loaded) loadBasket();
  return asyncScreen(async () => {
    const r = await api(`/api/v1/receipts/${encodeURIComponent(id ?? '')}`);
    if (r.status === 404) {
      return emptyState({ iconName: 'receipt', title: 'Чек не найден', text: 'Возможно, ссылка устарела.', action: h('a', { class: 'btn btn-secondary', href: '#/finance' }, 'К покупкам') });
    }
    if (r.status !== 200) throw new Error('load');
    const { receipt: c, lines } = r.body;
    return h('div', { class: 'screen' },
      h('a', { class: 'back-link', href: `#/finance/${c.accountingMonth}`, icon: 'back' }, h('span', {}, monthTitle(c.accountingMonth))),
      h('div', { class: 'card' },
        h('p', { class: 'text-secondary body' }, `${dayTitle(c.localDate)}, ${c.localTime}`),
        h('h1', { class: 'screen-title' }, c.storeTitle),
        c.storeAddress && h('p', { class: 'text-secondary caption' }, c.storeAddress),
        h('p', { class: 'money-value' }, rub(c.paySumKop)),
        h('div', { class: 'kv-row' },
          h('span', { class: 'badge' }, `${lines.length} ${plural(lines.length, 'позиция', 'позиции', 'позиций')}`),
          c.savingKop > 0 && h('span', { class: 'badge badge-success' }, `Экономия ${rub(c.savingKop)}`),
        ),
      ),
      h('div', { class: 'card card-list' },
        lines.map((l) => h('div', { class: 'line-row' },
          lentaLink(l.productId, l.name, productImage(l.imageUrl, '', 'thumb')),
          h('span', { class: 'line-main' },
            lentaLink(l.productId, l.name, h('span', { class: 'line-name' }, l.name)),
            h('span', { class: 'text-secondary caption' }, `${qty(l.quantityMilli, l.isWeighted)} × ${rub(l.unitPriceKop)}${l.isWeighted ? '/кг' : ''}`),
            basketControl({ id: l.productId, name: l.name, isWeight: l.isWeighted, grossGrams: l.isWeighted ? l.quantityMilli : null }, { compact: true }),
          ),
          h('span', { class: 'line-sum' }, rub(l.positionValueKop)),
        )),
        h('div', { class: 'line-row line-total' }, h('span', {}, 'Итого'), h('span', { class: 'line-sum' }, rub(c.paySumKop))),
      ),
      h('p', { class: 'text-muted caption' }, `Чек Ленты ${c.sourceReceiptId}`),
    );
  });
}

function syncSection() {
  return asyncScreen(async () => {
    const [sy, tk] = await Promise.all([api('/api/v1/sync'), api('/api/v1/ingest-tokens')]);
    if (sy.status !== 200 || tk.status !== 200) throw new Error('load');
    const s = sy.body;
    state.sync = s;
    const active = tk.body.tokens.filter((t) => !t.revokedAt);

    const statusText =
      !s.connected ? ['Не подключено', null] :
      s.reauthRequired ? ['Нужно войти в Ленту на iPhone', 'warning'] :
      s.lastStatus === 'error' ? ['Ошибка синхронизации', 'danger'] :
      s.stale ? ['Давно не обновлялось', 'warning'] :
      s.lastStatus === 'ok' ? ['Работает', 'success'] :
      ['Ожидает первой синхронизации', 'info'];

    const rows = [
      ['Статус', h('span', { class: `badge ${statusText[1] ? `badge-${statusText[1]}` : ''}` }, statusText[0])],
      ['Последняя синхронизация', s.lastSuccessAt ? ago(s.lastSuccessAt) : '—'],
      ['Последняя попытка', s.lastAttemptAt ? ago(s.lastAttemptAt) : '—'],
      ['Чеков загружено', String(s.receipts)],
    ];
    if (s.lastStatus === 'error' && s.lastErrorCode) rows.push(['Код ошибки', s.lastErrorCode]);
    if (s.conflicts > 0) rows.push(['Расхождения в чеках', String(s.conflicts)]);
    if (s.parseFailures > 0) rows.push(['Не удалось разобрать', String(s.parseFailures)]);

    const scriptStatus = h('span', { class: 'text-secondary caption', role: 'status' });
    const card = h('div', { class: 'card' },
      h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'Чеки из Ленты'), icon('sync', 'card-head-icon')),
      h('dl', { class: 'list' }, rows.map(([k, v]) => h('div', { class: 'list-row' }, h('dt', {}, k), h('dd', {}, v)))),
      s.connected && h('div', { class: 'kv-row' }, copyButton('Скопировать скрипт для Scriptable', fetchScript, scriptStatus), scriptStatus),
    );

    const setup = state.newSetup ? setupCard(state.newSetup) : null;
    const devices = active.length > 0 && h('div', { class: 'card' },
      h('h2', { class: 'card-title' }, 'Подключённые устройства'),
      h('div', { class: 'list' }, active.map((t) => h('div', { class: 'list-row' },
        h('span', {}, h('span', { class: 'line-name' }, t.label), h('br'),
          h('span', { class: 'text-secondary caption' }, t.lastUsedAt ? `Активно ${ago(t.lastUsedAt)}` : 'Ещё не подключалось')),
        h('button', { class: 'btn btn-secondary btn-sm', type: 'button', onclick: () => onRevoke(t) }, 'Отключить'),
      ))),
    );
    const connect = !setup && h('button', { class: 'btn btn-primary btn-block', type: 'button', icon: 'phone', onclick: onConnect },
      active.length ? 'Подключить ещё одно устройство' : 'Подключить iPhone');
    return h('div', { class: 'screen' }, card, setup, devices, connect);
  }, 1);
}

function copyButton(label, getText, status) {
  return h('button', { class: 'btn btn-secondary btn-sm', type: 'button', icon: 'copy', onclick: async () => {
    status.textContent = '';
    try {
      // Safari allows async clipboard writes only via ClipboardItem with a promise.
      if (window.ClipboardItem && navigator.clipboard?.write) {
        const blob = Promise.resolve(getText()).then((t) => new Blob([t], { type: 'text/plain' }));
        await navigator.clipboard.write([new window.ClipboardItem({ 'text/plain': blob })]);
      } else {
        await navigator.clipboard.writeText(await getText());
      }
      status.textContent = 'Скопировано';
    } catch {
      status.textContent = 'Не получилось скопировать — выделите текст вручную';
    }
  } }, label);
}

async function fetchScript() {
  const r = await fetch('/lga-sync.js', { cache: 'no-store' });
  if (!r.ok) throw new Error('script');
  return r.text();
}

function setupCard({ setupCode, label }) {
  const codeBox = h('textarea', { class: 'input setup-code', readonly: true, rows: '4', 'aria-label': 'Код подключения', spellcheck: 'false' });
  codeBox.value = setupCode;
  const scriptStatus = h('span', { class: 'text-secondary caption', role: 'status' });
  const codeStatus = h('span', { class: 'text-secondary caption', role: 'status' });
  return h('div', { class: 'card setup' },
    h('h2', { class: 'card-title' }, `Подключение: ${label}`),
    h('div', { class: 'notice notice-warning', icon: 'lock' },
      h('span', {}, 'Код показывается один раз. Он даёт право только загружать чеки — не передавайте его другим.')),
    h('ol', { class: 'steps' },
      h('li', {}, 'Установите на iPhone бесплатное приложение Scriptable из App Store.'),
      h('li', {}, 'Скопируйте скрипт, в Scriptable нажмите «+», вставьте текст и назовите скрипт «Lenta Sync».',
        h('div', { class: 'kv-row step-actions' }, copyButton('Скопировать скрипт', fetchScript, scriptStatus), scriptStatus)),
      h('li', {}, 'Скопируйте код подключения и запустите скрипт — он сам предложит вставить код.',
        codeBox,
        h('div', { class: 'kv-row step-actions' }, copyButton('Скопировать код', () => setupCode, codeStatus), codeStatus)),
      h('li', {}, 'В меню скрипта выберите «Войти в Ленту» (номер и SMS вводите сами), затем «Синхронизировать».'),
      h('li', {}, '«Команды» → «Автоматизация» → «Время суток», каждый день → действие «Запустить скрипт: Lenta Sync», «Запускать сразу».'),
    ),
    h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: () => { state.newSetup = null; renderShell(); } }, 'Готово'),
  );
}

// ---------- catalog & basket ----------
// Prices are Lenta Online (delivery) catalog estimates for the owner's store; receipts hold paid prices.
const basketState = { loaded: false, items: new Map(), summary: null };

async function loadBasket(refresh = false) {
  const r = await api(`/api/v1/basket${refresh ? '' : '?refresh=0'}`);
  if (r.status === 200) applyBasket(r.body);
  return r;
}

function applyBasket(b) {
  basketState.loaded = true;
  basketState.summary = b;
  basketState.items = new Map(b.items.map((i) => [i.productId, i.quantityMilli]));
  const badge = document.getElementById('basket-badge');
  if (badge) {
    badge.textContent = b.itemCount > 0 ? String(b.itemCount) : '';
    badge.hidden = b.itemCount === 0;
  }
}

/** Quantity step: 1 piece, or 100 g for weighed goods. */
const stepOf = (p) => (p.isWeight ? 100 : 1000);
/** First add: one piece, or the typical pack weight (rounded to 10 g) for weighed goods. */
const firstQty = (p) => (p.isWeight ? Math.max(100, Math.trunc((p.grossGrams || 1000) / 10) * 10) : 1000);

async function setQty(productId, quantityMilli) {
  const r = await api(`/api/v1/basket/items/${encodeURIComponent(productId)}`, { method: 'PUT', body: JSON.stringify({ quantityMilli }) });
  if (r.status === 200) { applyBasket(r.body); return true; }
  alertNotice(r.status === 502 || r.status === 504 ? 'Каталог Ленты сейчас не отвечает. Попробуйте ещё раз.' : 'Не удалось изменить корзину.');
  return false;
}

/** "+" button or "− 2 шт +" stepper; re-renders itself after each change. */
function basketControl(p, { compact = false } = {}) {
  const box = h('div', { class: compact ? 'qty-box qty-box-compact' : 'qty-box' });
  let busy = false;
  const render = () => {
    const q = basketState.items.get(p.id ?? p.productId) ?? 0;
    const id = p.id ?? p.productId;
    const change = async (next) => {
      if (busy) return;
      busy = true;
      box.classList.add('is-busy');
      await setQty(id, Math.max(0, next));
      busy = false;
      box.classList.remove('is-busy');
      render();
      if (box.isConnected && typeof box.onchange === 'function') box.onchange();
    };
    box.classList.toggle('is-in', q > 0);
    if (q === 0) {
      box.replaceChildren(h('button', { class: 'btn-add', type: 'button', 'aria-label': `Добавить «${p.name}» в корзину`, icon: 'basket', onclick: () => change(firstQty(p)) }));
    } else {
      box.replaceChildren(h('div', { class: 'stepper' },
        h('button', { type: 'button', 'aria-label': 'Меньше', onclick: () => change(q - stepOf(p)) }, '−'),
        h('span', { class: 'stepper-value', 'aria-live': 'polite' }, qty(q, p.isWeight)),
        h('button', { type: 'button', 'aria-label': 'Больше', onclick: () => change(q + stepOf(p)) }, '+'),
      ));
    }
  };
  render();
  return box;
}

/** Lenta-style price: "123⁰⁹ ₽" (kopecks as superscript, omitted when 00). */
function priceNode(kop, cls) {
  const r = String(Math.trunc(kop / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  const k = kop % 100;
  return h('span', { class: cls }, r, k ? h('sup', {}, String(k).padStart(2, '0')) : null, `${NBSP}₽`);
}

/** Product page on lenta.com (Lenta redirects /product/{id}/ to the canonical URL; opens the Lenta app on iPhone if installed). */
const lentaUrl = (id) => `https://lenta.com/product/${encodeURIComponent(String(id))}/`;
const lentaLink = (id, label, ...children) =>
  h('a', { class: 'lenta-link', href: lentaUrl(id), target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${label} — открыть на lenta.com` }, ...children);

/** Display-only half-up of price per kg × grams (same rule as the server). */
const perPack = (perKg, grams) => Math.trunc((perKg * grams + 500) / 1000);

function productImage(url, alt, cls = 'product-img') {
  return url
    ? h('img', { class: cls, src: url, alt, loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' })
    : h('span', { class: `${cls} is-empty`, icon: 'basket', 'aria-hidden': 'true' });
}

function productCard(p) {
  // Weighed goods: show the typical pack like lenta.com ("0,5 кг · 28 ₽", "55⁹⁹ ₽ за 1 кг").
  const pack = p.isWeight && p.grossGrams && p.grossGrams !== 1000 ? p.grossGrams : null;
  const main = pack ? p.packPriceKop : p.unitPriceKop;
  const regular = pack ? perPack(p.unitRegularPriceKop, pack) : p.unitRegularPriceKop;
  const promo = regular > main;
  const meta = pack ? `≈ ${qty(pack, true)}` : p.isWeight ? 'Цена за 1 кг' : (p.packageLabel ?? '');
  return h('article', { class: 'product-card' },
    lentaLink(p.id, p.name,
      h('div', { class: 'product-media' },
        productImage(p.imageUrl, ''),
        !p.inStock && h('span', { class: 'stock-badge' }, 'Нет в наличии'),
      ),
    ),
    h('div', { class: 'product-body' },
      lentaLink(p.id, p.name, h('h3', { class: 'product-name' }, p.name)),
      h('p', { class: 'product-meta' }, meta),
      pack && h('span', { class: 'price-unit' }, priceNode(p.unitPriceKop, ''), ' за 1 кг'),
      h('div', { class: 'product-footer' },
        h('div', { class: 'price-block' },
          priceNode(main, promo ? 'price is-promo' : 'price'),
          promo && h('span', { class: 'price-old-row' },
            priceNode(regular, 'price-old'),
            p.discountPercent && h('span', { class: 'discount-badge' }, `−${p.discountPercent}%`)),
        ),
        basketControl(p),
      ),
    ),
  );
}

function searchForm(value = '') {
  const input = h('input', { class: 'input search-input', type: 'search', name: 'q', placeholder: 'Найти в Ленте', value, enterkeyhint: 'search', 'aria-label': 'Поиск товаров', maxlength: '100' });
  return h('form', { class: 'search search-form', role: 'search', icon: 'search', onsubmit: (e) => {
    e.preventDefault();
    const q = input.value.trim();
    if (q) location.hash = `#/catalog/s/${encodeURIComponent(q)}`;
  } }, input);
}

const catNames = new Map();

function productGrid(loadPage) {
  const grid = h('div', { class: 'product-grid' });
  const more = h('div', { class: 'more-row' });
  const status = h('p', { class: 'text-secondary caption' });
  let offset = 0;
  const next = async () => {
    more.replaceChildren(h('span', { class: 'text-secondary caption' }, 'Загружаем…'));
    const r = await loadPage(offset);
    if (r.status !== 200) {
      more.replaceChildren(h('div', { class: 'notice notice-danger', role: 'alert', icon: 'alert' },
        h('span', {}, 'Каталог Ленты не ответил. '), h('button', { class: 'link-button', type: 'button', onclick: next }, 'Повторить')));
      return;
    }
    const { items, total, pageSize } = r.body;
    grid.append(...items.map(productCard));
    offset += pageSize;
    status.textContent = total ? `${total} ${plural(total, 'товар', 'товара', 'товаров')}` : '';
    if (grid.children.length === 0) {
      more.replaceChildren(emptyState({ iconName: 'search', title: 'Ничего не нашлось', text: 'Попробуйте другое слово или посмотрите категории.', compact: true }));
    } else if (offset < total) {
      more.replaceChildren(h('button', { class: 'btn btn-secondary btn-block', type: 'button', onclick: next }, 'Показать ещё'));
    } else {
      more.replaceChildren();
    }
  };
  next();
  return h('div', { class: 'screen' }, status, grid, more);
}

function catalogScreen(mode, rest = []) {
  if (!basketState.loaded) loadBasket();
  if (mode === 's') {
    const q = decodeURIComponent(rest[1] ?? '');
    return h('div', { class: 'screen' },
      h('a', { class: 'back-link', href: '#/catalog', icon: 'back' }, h('span', {}, 'Каталог')),
      searchForm(q),
      h('h1', { class: 'screen-title' }, `«${q}»`),
      productGrid((offset) => api(`/api/v1/catalog/items?q=${encodeURIComponent(q)}&offset=${offset}`)),
    );
  }
  if (mode === 'c') {
    const id = Number(rest[1]);
    const sub = rest[2] ? Number(rest[2]) : null;
    const title = h('h1', { class: 'screen-title' }, catNames.get(id) ?? '');
    if (!catNames.has(id)) {
      api('/api/v1/catalog/categories').then((r) => {
        if (r.status !== 200) return;
        r.body.categories.forEach((cc) => catNames.set(cc.id, cc.name));
        title.textContent = catNames.get(id) ?? 'Каталог';
      });
    }
    const chips = h('div', { class: 'chips', role: 'list' });
    api(`/api/v1/catalog/categories?parentId=${id}`).then((r) => {
      if (r.status !== 200 || !r.body.categories.length) return;
      r.body.categories.forEach((cc) => catNames.set(cc.id, cc.name));
      chips.replaceChildren(
        h('a', { class: 'chip', href: `#/catalog/c/${id}`, role: 'listitem', 'aria-current': sub ? false : 'true' }, 'Все'),
        ...r.body.categories.map((cc) => h('a', { class: 'chip', role: 'listitem', href: `#/catalog/c/${id}/${cc.id}`, 'aria-current': sub === cc.id ? 'true' : false }, cc.name)),
      );
    });
    return h('div', { class: 'screen' },
      h('a', { class: 'back-link', href: '#/catalog', icon: 'back' }, h('span', {}, 'Каталог')),
      title,
      chips,
      productGrid((offset) => api(`/api/v1/catalog/items?categoryId=${sub ?? id}&offset=${offset}`)),
    );
  }
  return asyncScreen(async () => {
    const r = await api('/api/v1/catalog/categories');
    if (r.status !== 200) throw new Error('load');
    r.body.categories.forEach((cc) => catNames.set(cc.id, cc.name));
    return h('div', { class: 'screen' },
      screenIntro('Каталог', 'Цены и наличие как на lenta.com для вашего гипермаркета'),
      searchForm(),
      h('div', { class: 'category-grid' },
        r.body.categories.map((cc) => h('a', { class: 'category-tile', href: `#/catalog/c/${cc.id}` },
          h('span', { class: 'category-name' }, cc.name),
          cc.imageUrl && h('img', { class: 'category-img', src: cc.imageUrl, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' }),
        ))),
    );
  });
}

function basketScreen() {
  return asyncScreen(async () => {
    const r = await loadBasket(true);
    if (r.status !== 200) throw new Error('load');
    const b = r.body;
    if (b.itemCount === 0) {
      return h('div', { class: 'screen' },
        screenIntro('Корзина'),
        emptyState({ iconName: 'basket', title: 'Корзина пока пустая', text: 'Добавляйте товары из каталога или из своих чеков — здесь будет список покупок и примерная сумма.',
          action: h('a', { class: 'btn btn-primary', href: '#/catalog' }, 'В каталог') }),
      );
    }
    const total = h('p', { class: 'money-value' });
    const meta = h('p', { class: 'text-secondary caption' });
    const bu = await api('/api/v1/budget');
    const remaining = bu.status === 200 && bu.body.budgetKop !== null ? bu.body.remainingKop : null;
    const budgetLine = h('p', { class: 'caption' });
    const refreshTotals = () => {
      const s = basketState.summary;
      if (remaining !== null) {
        if (s.unpricedCount > 0 || s.stalePriceCount > 0) {
          budgetLine.className = 'caption text-secondary';
          budgetLine.textContent = `Сравнение с бюджетом ${s.stalePriceCount ? 'ориентировочное' : 'неполное'}: ${[s.unpricedCount ? `без цены ${s.unpricedCount}` : '', s.stalePriceCount ? `устаревшие цены ${s.stalePriceCount}` : ''].filter(Boolean).join(' · ')}`;
        } else {
          const after = remaining - s.totalEstimateKop;
          budgetLine.className = `caption ${after < 0 ? 'text-danger' : 'text-secondary'}`;
          budgetLine.textContent = after < 0
            ? `Превысит остаток бюджета на ${rub(-after, { cents: false })}`
            : `После покупки останется ${rub(after, { cents: false })} из бюджета месяца`;
        }
      }
      total.textContent = s.unpricedCount === 0 && s.stalePriceCount === 0 ? `≈ ${rub(s.totalEstimateKop)}` : s.totalEstimateKop > 0 ? `Оценено: ${rub(s.totalEstimateKop)}${s.unpricedCount ? ` · без цены ${s.unpricedCount}` : ''}${s.stalePriceCount ? ` · устаревшие ${s.stalePriceCount}` : ''}` : `Нет полной оценки · без цены ${s.unpricedCount}${s.stalePriceCount ? ` · устаревшие ${s.stalePriceCount}` : ''}`;
      meta.textContent = `${s.itemCount} ${plural(s.itemCount, 'товар', 'товара', 'товаров')}` +
        (s.unpricedCount ? ` · без цены: ${s.unpricedCount}` : '') +
        (s.stalePriceCount ? ` · устаревшие цены: ${s.stalePriceCount}` : '') +
        (s.pricesObservedSince ? ` · цены от ${fmtDateTime(s.pricesObservedSince)}` : '');
    };
    refreshTotals();
    const list = h('div', { class: 'card card-list' },
      b.items.map((i) => {
        const line = h('span', { class: 'line-sum' }, i.lineEstimateKop === null ? '—' : rub(i.lineEstimateKop));
        const ctl = basketControl({ ...i, id: i.productId }, { compact: true });
        const row = h('div', { class: 'basket-row' },
          lentaLink(i.productId, i.name, productImage(i.imageUrl, '', 'thumb')),
          h('span', { class: 'line-main' },
            lentaLink(i.productId, i.name, h('span', { class: 'line-name' }, i.name)),
            h('span', { class: 'text-secondary caption' }, i.priceIsStale ? (i.unitPriceKop === null ? 'Нет актуальной цены' : `${rub(i.unitPriceKop)}${i.isWeight ? '/кг' : ''} · цена устарела${i.inStock === false ? ' · нет в наличии' : ''}`) : i.unitPriceKop === null ? 'Нет цены' : `${rub(i.unitPriceKop)}${i.isWeight ? '/кг' : ''}${i.inStock === false ? ' · нет в наличии' : ''}`),
            ctl,
          ),
          line,
        );
        ctl.onchange = () => {
          const now = basketState.summary.items.find((x) => x.productId === i.productId);
          if (!now) row.remove(); else line.textContent = now.lineEstimateKop === null ? '—' : rub(now.lineEstimateKop);
          refreshTotals();
          if (basketState.summary.itemCount === 0) renderShell();
        };
        return row;
      }));
    return h('div', { class: 'screen' },
      h('div', { class: 'section-header' },
        h('h1', { class: 'screen-title' }, 'Корзина'),
        h('button', { class: 'link-more', type: 'button', onclick: async () => {
          const ok = await confirmDialog({ title: 'Очистить корзину?', text: 'Все товары будут удалены из списка.', confirm: 'Очистить' });
          if (!ok) return;
          const c = await api('/api/v1/basket/clear', { method: 'POST', body: '{}' });
          if (c.status === 200) applyBasket(c.body);
          renderShell();
        } }, 'Очистить'),
      ),
      list,
      h('div', { class: 'card basket-total' },
        h('p', { class: 'text-secondary body' }, 'Примерная сумма'),
        total,
        meta,
        remaining !== null && budgetLine,
        h('p', { class: 'text-muted caption' }, 'По ценам сайта Ленты для вашего гипермаркета. Акции «по Карте №1» с лимитом и цена на кассе могут отличаться — точную сумму покажет чек.'),
      ),
      handoffCard(b.items),
      h('a', { class: 'btn btn-secondary btn-block', href: '#/catalog', icon: 'plus' }, 'Добавить товары'),
    );
  });
}

// ---------- budget ----------
/** "15 000,50" → 1500050 kopecks with string arithmetic (no floats); null when invalid. */
function parseRub(text) {
  const t = String(text).replace(/[\s\u00A0₽]/g, '').replace('.', ',');
  const m = /^(\d{1,9})(?:,(\d{1,2}))?$/.exec(t);
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}
const rubInput = (kop) => (kop % 100 === 0 ? String(kop / 100) : rub(kop).replace(/\u00A0₽$/, '').replace(/\u00A0/g, ''));

/** Display-only percentage for the progress bar (integer arithmetic, capped at 100). */
const pct = (part, whole) => (whole > 0 ? Math.min(100, Math.trunc((Math.max(0, part) * 100) / whole)) : 0);

function budgetForm(b, onSaved, onCancel) {
  const input = h('input', { class: 'input', inputmode: 'decimal', autocomplete: 'off', placeholder: 'Например, 25 000', value: b.budgetKop === null ? '' : rubInput(b.budgetKop), 'aria-label': 'Бюджет в рублях', maxlength: '16' });
  const scopeAll = h('input', { type: 'radio', name: 'scope', value: 'default', checked: b.budgetSource !== 'month' });
  const scopeMonth = h('input', { type: 'radio', name: 'scope', value: 'month', checked: b.budgetSource === 'month' });
  const err = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const save = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Сохранить');
  const submit = async (e) => {
    e.preventDefault();
    const amountKop = parseRub(input.value);
    if (amountKop === null) { err.textContent = 'Введите сумму в рублях, например 25 000'; err.hidden = false; input.setAttribute('aria-invalid', 'true'); return; }
    save.disabled = true;
    const scope = scopeMonth.checked ? b.month : 'default';
    const r = await api('/api/v1/budget', { method: 'PUT', body: JSON.stringify({ scope, amountKop }) });
    save.disabled = false;
    if (r.status !== 200) { err.textContent = 'Не удалось сохранить. Попробуйте ещё раз.'; err.hidden = false; return; }
    onSaved(scope === 'default' ? (await api(`/api/v1/budget?month=${b.month}`)).body ?? r.body : r.body);
  };
  return h('form', { class: 'budget-form', onsubmit: submit },
    h('div', { class: 'field' }, h('label', {}, 'Сколько хотите тратить на продукты в месяц, ₽'), input),
    h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': 'Для какого месяца' },
      h('label', {}, scopeAll, h('span', {}, 'Каждый месяц')),
      h('label', {}, scopeMonth, h('span', {}, `Только ${monthTitle(b.month).toLowerCase()}`)),
    ),
    err,
    h('div', { class: 'kv-row' }, save, h('button', { class: 'btn btn-secondary', type: 'button', onclick: onCancel }, 'Отмена')),
  );
}

/** Budget card: Home (link to Finance) or Finance (editable). All numbers come from the server. */
function budgetCard(initial, { href = null, editable = false } = {}) {
  const box = h(href ? 'a' : 'section', { class: 'card budget-card', href, 'aria-label': 'Бюджет месяца' });
  const fill = (...kids) => box.replaceChildren(...kids.filter((k) => k != null && k !== false));
  const render = (b, editing = false) => {
    const monthName = monthTitle(b.month).split(' ')[0].toLowerCase();
    if (editing) {
      fill(h('h2', { class: 'card-title' }, 'Бюджет на продукты'), budgetForm(b, (nb) => render(nb), () => render(b)));
      return;
    }
    const editBtn = editable && h('button', { class: 'link-more', type: 'button', onclick: () => render(b, true) }, b.budgetKop === null ? 'Задать' : 'Изменить');
    if (b.budgetKop === null) {
      fill(
        h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'Бюджет месяца'), href ? icon('chevron', 'card-head-icon') : editBtn),
        h('p', { class: 'body text-secondary' }, 'Задайте лимит — покажем, сколько осталось, прогноз до конца месяца и сколько можно тратить в день.'),
        !href && h('button', { class: 'btn btn-primary', type: 'button', onclick: () => render(b, true) }, 'Задать бюджет'),
      );
      return;
    }
    const over = b.remainingKop < 0;
    const risk = !over && b.forecastOverKop > 0;
    const tone = over ? 'is-danger' : risk ? 'is-warning' : '';
    const afterBasket = b.isCurrentMonth && b.basketEstimateKop > 0 ? b.remainingKop - b.basketEstimateKop : null;
    fill(
      h('div', { class: 'card-head' },
        h('h2', { class: 'card-title' }, `Бюджет · ${monthName}`),
        href ? icon('chevron', 'card-head-icon') : editBtn),
      h('p', { class: `money-value ${over ? 'text-danger' : ''}` }, rub(b.remainingKop, { cents: false })),
      h('p', { class: 'caption text-secondary' }, over ? 'перерасход' : b.isCurrentMonth ? 'осталось' : 'осталось в конце месяца'),
      h('div', { class: `progress ${tone}`, role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(pct(b.spentKop, b.budgetKop)), 'aria-label': 'Потрачено от бюджета' },
        h('span', { class: 'progress-bar', style: { width: `${pct(b.spentKop, b.budgetKop)}%` } }),
        b.isCurrentMonth && b.daysElapsed > 0 && h('span', { class: 'progress-today', style: { left: `${pct(b.daysElapsed, b.daysInMonth)}%` }, title: 'Сегодня' }),
      ),
      h('p', { class: 'caption text-secondary' }, `Потрачено ${rub(b.spentKop, { cents: false })} из ${rub(b.budgetKop, { cents: false })}`),
      b.isCurrentMonth && h('dl', { class: 'budget-facts' },
        h('div', {}, h('dt', {}, 'Прогноз на месяц'), h('dd', { class: risk || over ? 'text-danger' : '' }, rub(b.forecastKop, { cents: false }))),
        b.dailyAllowanceKop !== null && h('div', {}, h('dt', {}, 'Можно в день'), h('dd', {}, rub(b.dailyAllowanceKop, { cents: false }))),
        afterBasket !== null && h('div', {}, h('dt', {}, 'После корзины'), h('dd', { class: afterBasket < 0 ? 'text-danger' : '' }, rub(afterBasket, { cents: false }))),
      ),
      (risk || over) && b.isCurrentMonth && h('p', { class: 'caption text-danger' }, over
        ? 'Бюджет уже превышен.'
        : `При таком темпе к концу месяца бюджет будет превышен на ${rub(b.forecastOverKop, { cents: false })}.`),
      b.isCurrentMonth && h('p', { class: 'text-muted' }, 'Прогноз — текущий темп трат, растянутый на весь месяц.'),
    );
  };
  render(initial);
  return box;
}

// ---------- recipes (text by a third-party model; products & prices from the Lenta catalog) ----------
const recipeState = { generating: null };
const amountText = (i) => (i.unit === 'по вкусу' ? 'по вкусу' : `${String(i.amount).replace('.', ',')}${NBSP}${i.unit}`);
const recipeMeta = (r) => [`${r.timeMinutes} мин`, r.kcalPerServing ? `${r.kcalPerServing} ккал/порц.` : null, r.difficulty].filter(Boolean).join(' · ');

/** Dish photo (AI-generated, made on first request); falls back to a Lenta product photo, then to an icon. */
function recipeCover(r, cls = 'recipe-cover') {
  const box = h('div', { class: `${cls} is-loading` });
  const fallback = () => {
    box.classList.remove('is-loading');
    if (r.coverImageUrl && !box.classList.contains('is-product')) {
      box.classList.add('is-product');
      img.src = r.coverImageUrl;
      return;
    }
    box.replaceChildren(icon('chef', 'recipe-cover-icon'));
  };
  const img = h('img', { src: r.photoUrl ?? r.coverImageUrl ?? '', alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer',
    onload: () => box.classList.remove('is-loading'), onerror: fallback });
  if (!r.photoUrl && !r.coverImageUrl) return h('div', { class: cls }, icon('chef', 'recipe-cover-icon'));
  if (!r.photoUrl) box.classList.add('is-product');
  box.append(img);
  return box;
}

function metaChips(r, { servings = false } = {}) {
  return h('div', { class: 'meta-chips' },
    h('span', { class: 'meta-chip', icon: 'clock' }, h('span', {}, `${r.timeMinutes} мин`)),
    r.kcalPerServing && h('span', { class: 'meta-chip' }, `${r.kcalPerServing} ккал`),
    h('span', { class: 'meta-chip' }, r.difficulty),
    servings && h('span', { class: 'meta-chip' }, `${r.servings} ${plural(r.servings, 'порция', 'порции', 'порций')}`),
  );
}

async function decideRecipe(id, patch) {
  const r = await api(`/api/v1/recipes/${id}`, { method: 'PUT', body: JSON.stringify(patch) });
  if (r.status !== 200) alertNotice('Не удалось сохранить выбор. Попробуйте ещё раз.');
  return r.status === 200 ? r.body.recipe : null;
}

async function generateRecipes() {
  if (!recipeState.generating) {
    recipeState.generating = api('/api/v1/recipes/generate', { method: 'POST', body: '{}' }).finally(() => { recipeState.generating = null; });
  }
  return recipeState.generating;
}

const GEN_ERRORS = {
  429: 'Лимит бесплатного ИИ на сегодня исчерпан. Новые рецепты — завтра.',
  502: 'ИИ не смог подобрать рецепты. Попробуйте ещё раз.',
  503: 'ИИ-помощник ещё не подключён.',
};

function swipeDeck(initial) {
  const box = h('div', { class: 'deck-wrap' });
  let cards = [...initial.recipes];
  const status = h('div', { class: 'deck-status' });
  const deck = h('div', { class: 'deck' });
  const actions = h('div', { class: 'deck-actions' });

  const loadMore = async () => {
    deck.replaceChildren(h('div', { class: 'deck-loading card', 'aria-busy': 'true' },
      icon('spark', 'deck-loading-icon'),
      h('p', { class: 'card-title' }, 'Подбираем рецепты…'),
      h('p', { class: 'body text-secondary' }, 'ИИ учитывает ваши покупки и что вам понравилось. Обычно 30–60 секунд.')));
    actions.replaceChildren();
    const r = await generateRecipes();
    if (!box.isConnected) return;
    if (r.status === 200 || r.status === 409) {
      cards = r.body.recipes;
      render();
    } else {
      render(GEN_ERRORS[r.status] ?? 'Нет связи с сервисом. Попробуйте ещё раз.');
    }
  };

  const decide = async (status, el) => {
    const card = cards.shift();
    if (!card) return;
    el?.classList.add(status === 'liked' ? 'is-gone-right' : 'is-gone-left');
    setTimeout(render, 180);
    const saved = await decideRecipe(card.id, { status });
    if (saved && status === 'liked') toast('Сохранено в «Мои рецепты»');
  };

  const attachDrag = (el, card) => {
    let x0 = null; let dx = 0;
    el.addEventListener('pointerdown', (e) => { x0 = e.clientX; dx = 0; el.setPointerCapture(e.pointerId); el.classList.add('is-dragging'); });
    el.addEventListener('pointermove', (e) => {
      if (x0 === null) return;
      dx = e.clientX - x0;
      el.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
      el.dataset.hint = dx > 40 ? 'like' : dx < -40 ? 'nope' : '';
    });
    const end = () => {
      if (x0 === null) return;
      x0 = null;
      el.classList.remove('is-dragging');
      if (dx > 90) decide('liked', el);
      else if (dx < -90) decide('disliked', el);
      else { el.style.transform = ''; el.dataset.hint = ''; if (Math.abs(dx) < 6) location.hash = `#/recipe/${card.id}`; }
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', () => { x0 = null; el.style.transform = ''; el.classList.remove('is-dragging'); });
  };

  function render(error = null) {
    status.replaceChildren(error ? h('div', { class: 'notice notice-warning', role: 'status', icon: 'alert' }, h('span', {}, error)) : '');
    if (cards.length === 0) {
      deck.replaceChildren(emptyState({
        iconName: 'chef',
        title: initial.aiConfigured ? 'Подберём рецепты для вас' : 'ИИ-помощник не подключён',
        text: 'Смахивайте вправо то, что нравится, влево — что нет. Рецепты будут всё точнее, а продукты для них — сразу с ценами Ленты.',
        action: initial.aiConfigured && h('button', { class: 'btn btn-primary', type: 'button', icon: 'spark', onclick: loadMore }, 'Подобрать рецепты'),
      }));
      actions.replaceChildren();
      return;
    }
    deck.replaceChildren(...cards.slice(0, 3).reverse().map((r, i, arr) => {
      const top = i === arr.length - 1;
      const el = h('article', { class: `recipe-card${top ? ' is-top' : ''}`, 'data-depth': String(arr.length - 1 - i), tabindex: top ? '0' : '-1', 'aria-label': r.title },
        recipeCover(r),
        h('div', { class: 'recipe-card-shade' }),
        h('span', { class: 'swipe-hint swipe-like' }, 'Нравится'),
        h('span', { class: 'swipe-hint swipe-nope' }, 'Не то'),
        h('div', { class: 'recipe-card-body' },
          metaChips(r),
          h('h2', { class: 'recipe-title' }, r.title),
          r.summary && h('p', { class: 'recipe-summary' }, r.summary),
          h('p', { class: 'recipe-ings' }, r.ingredientNames.slice(0, 5).join(' · ') + (r.ingredientNames.length > 5 ? ` · ещё ${r.ingredientNames.length - 5}` : '')),
        ));
      if (top) {
        attachDrag(el, r);
        el.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowRight') decide('liked', el);
          if (e.key === 'ArrowLeft') decide('disliked', el);
          if (e.key === 'Enter') location.hash = `#/recipe/${r.id}`;
        });
      }
      return el;
    }));
    actions.replaceChildren(
      h('button', { class: 'deck-btn deck-nope', type: 'button', 'aria-label': 'Не нравится', icon: 'close', onclick: () => decide('disliked', deck.lastElementChild) }),
      h('a', { class: 'btn btn-secondary', href: `#/recipe/${cards[0].id}` }, 'Подробнее'),
      h('button', { class: 'deck-btn deck-like', type: 'button', 'aria-label': 'Нравится', icon: 'heart', onclick: () => decide('liked', deck.lastElementChild) }),
    );
  }
  render();
  box.append(status, deck, actions,
    h('p', { class: 'text-muted deck-note' }, 'Рецепты подбирает ИИ по вашим покупкам и вкусам. Цены и товары — только из каталога Ленты.'),
    h('button', { class: 'link-inline deck-reset', type: 'button', onclick: async (e) => {
      e.currentTarget.disabled = true;
      const r = await api('/api/v1/recipes/feed/reset', { method: 'POST', body: '{}' });
      if (r.status === 200) { cards = []; render(); } else toast('Не удалось обновить подборку');
    } }, 'Обновить подборку'),
    h('p', { class: 'text-muted deck-note tech-note' }, `Бесплатный лимит ИИ: ${initial.aiCallsToday}/${initial.aiDailyLimit} подборок сегодня.`));
  return box;
}

function starRating(recipe, onChange) {
  const box = h('div', { class: 'stars', role: 'radiogroup', 'aria-label': 'Оценка' });
  const render = (value) => box.replaceChildren(...[1, 2, 3, 4, 5].map((n) =>
    h('button', { type: 'button', class: `star${value && n <= value ? ' is-on' : ''}`, role: 'radio', 'aria-checked': value === n ? 'true' : 'false', 'aria-label': `${n} из 5`, icon: 'star',
      onclick: async () => { const next = value === n ? null : n; const r = await decideRecipe(recipe.id, { rating: next }); if (r) { render(r.rating); onChange?.(r); } } })));
  render(recipe.rating);
  return box;
}

function savedRecipeRow(r) {
  const planBtn = h('button', { class: `chip${r.inPlan ? ' is-on' : ''}`, type: 'button', 'aria-pressed': r.inPlan ? 'true' : 'false' });
  const setPlan = (v) => { planBtn.textContent = v ? 'В плане ✓' : 'В план'; planBtn.classList.toggle('is-on', v); planBtn.setAttribute('aria-pressed', v ? 'true' : 'false'); };
  setPlan(r.inPlan);
  planBtn.onclick = async () => { const u = await decideRecipe(r.id, { inPlan: !r.inPlan }); if (u) { r.inPlan = u.inPlan; setPlan(u.inPlan); } };
  return h('div', { class: 'recipe-row' },
    h('a', { class: 'recipe-row-link', href: `#/recipe/${r.id}` },
      recipeCover(r, 'recipe-thumb'),
      h('span', { class: 'line-main' },
        h('span', { class: 'line-name' }, r.title),
        h('span', { class: 'caption text-secondary' }, recipeMeta(r) + (r.rating ? ` · ${'★'.repeat(r.rating)}` : '')),
      )),
    planBtn);
}

function recipesScreen(param) {
  const tab = param === 'saved' ? 'saved' : 'feed';
  const tabs = h('div', { class: 'chips', role: 'tablist' },
    h('a', { class: 'chip', href: '#/recipes', role: 'tab', 'aria-current': tab === 'feed' ? 'true' : false }, 'Подборка'),
    h('a', { class: 'chip', href: '#/recipes/saved', role: 'tab', 'aria-current': tab === 'saved' ? 'true' : false }, 'Мои рецепты'),
    h('a', { class: 'chip', href: '#/plan', role: 'tab' }, 'План'),
  );
  return h('div', { class: 'screen' },
    screenIntro('Рецепты'),
    tabs,
    asyncScreen(async () => {
      if (tab === 'feed') {
        const [r, pr] = await Promise.all([api('/api/v1/recipes/feed'), api('/api/v1/promos')]);
        if (r.status !== 200) throw new Error('load');
        return h('div', { class: 'feed' }, pr.status === 200 && pr.body.promos.length > 0 && promoStrip(pr.body.promos), swipeDeck(r.body));
      }
      const r = await api('/api/v1/recipes?status=liked');
      if (r.status !== 200) throw new Error('load');
      if (r.body.recipes.length === 0) {
        return emptyState({ iconName: 'heart', title: 'Пока ничего не сохранено', text: 'Смахните понравившийся рецепт вправо — он появится здесь.', action: h('a', { class: 'btn btn-primary', href: '#/recipes' }, 'К подборке') });
      }
      return h('div', { class: 'card card-list' }, r.body.recipes.map(savedRecipeRow));
    }, 1),
  );
}

function productBadges(p) {
  if (!p) return null;
  const b = [
    p.discountPercent ? h('span', { class: 'badge badge-promo' }, `−${p.discountPercent}%`) : null,
    p.isOwnBrand ? h('span', { class: 'badge badge-brand' }, 'Марка Ленты') : null,
    p.priceIsStale ? h('span', { class: 'badge badge-warning' }, 'Цена устарела') : null,
  ].filter(Boolean);
  return b.length ? h('span', { class: 'badge-row' }, b) : null;
}

/** Bottom sheet with alternatives for one ingredient (cheapest first); choosing one re-renders the recipe. */
async function openAlternatives(recipeId, l) {
  const list = h('div', { class: 'sheet-list', 'aria-busy': 'true' }, h('div', { class: 'skeleton skeleton-card' }));
  const dlg = h('dialog', { class: 'dialog sheet', 'aria-label': `Замена: ${l.name}` },
    h('div', { class: 'sheet-head' },
      h('div', {}, h('h2', { class: 'card-title' }, `Заменить: ${l.name}`), h('p', { class: 'caption text-secondary' }, `Нужно ${amountText(l)} · цены Ленты для вашего магазина`)),
      h('button', { class: 'btn-icon btn-icon-sm', type: 'button', 'aria-label': 'Закрыть', icon: 'close', onclick: () => dlg.close() })),
    list);
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  const r = await api(`/api/v1/recipes/${recipeId}/ingredients/${l.idx}/alternatives`);
  list.removeAttribute('aria-busy');
  if (r.status !== 200 || r.body.options.length === 0) {
    list.replaceChildren(h('p', { class: 'body text-secondary' }, r.status === 200 ? 'Других подходящих товаров в наличии нет.' : 'Каталог Ленты сейчас недоступен.'));
    return;
  }
  list.replaceChildren(...r.body.options.map((o) => h('button', { class: `sheet-option${o.isCurrent ? ' is-current' : ''}`, type: 'button', disabled: o.isCurrent,
    onclick: async () => {
      list.setAttribute('aria-busy', 'true');
      const u = await api(`/api/v1/recipes/${recipeId}/ingredients/${l.idx}`, { method: 'PUT', body: JSON.stringify({ productId: o.productId }) });
      dlg.close();
      if (u.status === 200) { toast('Товар заменён'); renderShell(); } else toast('Не удалось заменить товар');
    } },
    productImage(o.imageUrl, '', 'thumb'),
    h('span', { class: 'line-main' },
      h('span', { class: 'line-name' }, o.name),
      h('span', { class: 'caption text-secondary' }, `купить ${qty(o.quantityMilli, o.isWeight)}${o.isCurrent ? ' · выбран сейчас' : ''}`),
      productBadges(o)),
    h('span', { class: 'line-sum' }, rub(o.lineEstimateKop)))));
}

function ingredientRow(l, recipeId) {
  const p = l.product;
  const right = l.lineEstimateKop !== null && l.inBasketPlan ? h('span', { class: 'line-sum' }, rub(l.lineEstimateKop)) : null;
  const note =
    l.matchState === 'not_needed' ? h('span', { class: 'badge' }, 'Обычно есть дома') :
    l.matchState === 'not_found' ? h('span', { class: 'badge badge-warning' }, 'Не нашли в Ленте') :
    l.matchState === 'pending' ? h('span', { class: 'badge' }, 'Подбираем товар…') :
    l.matchState === 'quantity_unknown' ? h('span', { class: 'badge badge-warning' }, 'Количество нужно уточнить') :
    l.optional ? h('span', { class: 'badge' }, 'По желанию — не в корзину') : null;
  return h('div', { class: 'basket-row' },
    p ? lentaLink(p.productId, p.name, productImage(p.imageUrl, '', 'thumb')) : h('span', { class: 'thumb is-empty', icon: l.matchState === 'not_needed' ? 'check' : 'basket', 'aria-hidden': 'true' }),
    h('span', { class: 'line-main' },
      h('span', { class: 'line-name' }, l.name, h('span', { class: 'line-amount' }, ` · ${amountText(l)}`)),
      p && lentaLink(p.productId, p.name, h('span', { class: 'caption text-secondary' }, l.quantityMilli ? `${p.name} · купить ${qty(l.quantityMilli, p.isWeight)}` : `${p.name} · количество не рассчитано`)),
      productBadges(p),
      note,
      recipeId && l.matchState !== 'not_needed' && l.matchState !== 'pending' &&
        h('button', { class: 'link-inline', type: 'button', onclick: () => openAlternatives(recipeId, l) }, p ? 'Заменить' : 'Подобрать вручную'),
    ),
    right);
}

/** «Обычно есть дома» chip: tap → the product is found in Lenta and one pack goes to the basket. */
function homeChip(recipeId, l) {
  const label = `${l.name}${l.unit === 'по вкусу' ? '' : ` · ${amountText(l)}`}`;
  const btn = h('button', { class: 'home-chip', type: 'button' });
  const set = (state, text) => {
    btn.dataset.state = state;
    btn.disabled = state === 'busy' || state === 'in';
    btn.setAttribute('aria-label', state === 'in' ? `${l.name} в корзине` : `Добавить ${l.name} в корзину`);
    btn.replaceChildren(h('span', { class: 'home-chip-icon', icon: state === 'in' ? 'check' : 'plus', 'aria-hidden': 'true' }), h('span', {}, text ?? label));
  };
  const inBasket = l.product && basketState.items.has(l.product.productId);
  set(inBasket ? 'in' : 'idle');
  btn.onclick = async () => {
    set('busy');
    const r = await api(`/api/v1/recipes/${recipeId}/ingredients/${l.idx}/to-basket`, { method: 'POST', body: '{}' });
    if (r.status === 200) {
      await loadBasket();
      set('in');
      const p = r.body.product;
      toast(`${p.name} — ${qty(r.body.quantityMilli, p.isWeight)}${r.body.lineEstimateKop !== null ? ` · ${rub(r.body.lineEstimateKop)}` : ''} в корзине`);
      return;
    }
    set('idle');
    toast(r.status === 404 ? `Не нашли «${l.name}» в Ленте` : 'Не удалось добавить. Попробуйте ещё раз.');
  };
  return btn;
}

function recipeDetailScreen(id) {
  return asyncScreen(async () => {
    let r = await api(`/api/v1/recipes/${encodeURIComponent(id ?? '')}`);
    if (r.status === 200 && r.body.pendingCount > 0) r = await api(`/api/v1/recipes/${encodeURIComponent(id)}`); // finish matching
    if (r.status === 404) return emptyState({ iconName: 'chef', title: 'Рецепт не найден', text: 'Возможно, ссылка устарела.', action: h('a', { class: 'btn btn-primary', href: '#/recipes' }, 'К рецептам') });
    if (r.status !== 200) throw new Error('load');
    const d = r.body;
    const rec = d.recipe;
    const likeLabel = h('span', {});
    const planLabel = h('span', {});
    const likeBtn = h('button', { class: 'btn btn-secondary', type: 'button', icon: 'heart' }, likeLabel);
    const planBtn = h('button', { class: 'btn btn-secondary', type: 'button', icon: 'plan' }, planLabel);
    const sync = (u) => {
      Object.assign(rec, u);
      likeLabel.textContent = rec.status === 'liked' ? 'Сохранён' : 'Сохранить';
      likeBtn.classList.toggle('is-on', rec.status === 'liked');
      planLabel.textContent = rec.inPlan ? 'В плане' : 'В план';
      planBtn.classList.toggle('is-on', rec.inPlan);
    };
    sync({});
    likeBtn.onclick = async () => { const u = await decideRecipe(rec.id, { status: rec.status === 'liked' ? 'new' : 'liked', inPlan: rec.status === 'liked' ? false : rec.inPlan }); if (u) sync(u); };
    planBtn.onclick = async () => { const u = await decideRecipe(rec.id, { inPlan: !rec.inPlan }); if (u) sync(u); };
    const addBtn = h('button', { class: 'btn btn-primary btn-block', type: 'button', icon: 'basket' }, 'Добавить в корзину');
    addBtn.onclick = async () => {
      addBtn.disabled = true;
      const a = await api(`/api/v1/recipes/${rec.id}/to-basket`, { method: 'POST', body: '{}' });
      addBtn.disabled = false;
      if (a.status !== 200) { alertNotice('Не удалось добавить в корзину.'); return; }
      await loadBasket();
      toast(`В корзине: ${a.body.added} ${plural(a.body.added, 'товар', 'товара', 'товаров')} для рецепта`);
    };
    const toBuy = d.ingredients.filter((l) => l.inBasketPlan).length;
    const buyable = d.ingredients.filter((l) => l.inBasketPlan && l.quantityMilli).length;
    const atHome = d.ingredients.filter((l) => l.matchState === 'not_needed');
    const buyRows = d.ingredients.filter((l) => l.matchState !== 'not_needed');
    const servingsText = `${rec.servings} ${plural(rec.servings, 'порцию', 'порции', 'порций')}`;
    const perServing = d.estimateCoverage === 'complete' && rec.servings > 0 ? Math.trunc((d.totalEstimateKop + Math.trunc(rec.servings / 2)) / rec.servings) : null;
    return h('div', { class: 'screen recipe-page' },
      h('a', { class: 'back-link', href: rec.status === 'liked' ? '#/recipes/saved' : '#/recipes', icon: 'back' }, h('span', {}, 'Рецепты')),
      h('header', { class: 'recipe-head' },
        recipeCover(rec, 'recipe-hero'),
        h('div', { class: 'recipe-head-body' },
          metaChips(rec, { servings: true }),
          h('h1', { class: 'recipe-page-title' }, rec.title),
          rec.summary && h('p', { class: 'body text-secondary' }, rec.summary),
          h('div', { class: 'recipe-actions' }, likeBtn, planBtn, starRating(rec, sync)),
          h('div', { class: 'recipe-price' },
            h('div', {},
              h('p', { class: 'caption text-secondary' }, d.estimateCoverage === 'complete' ? `Продукты на ${servingsText} в Ленте` : `Частичная оценка · ${servingsText}`),
              h('p', { class: 'recipe-price-value' }, d.estimateCoverage === 'complete' ? `≈ ${rub(d.totalEstimateKop, { cents: false })}` : d.estimateCoverage === 'partial' ? `от ${rub(d.totalEstimateKop, { cents: false })}` : 'Нет оценки'),
              d.unpricedCount > 0 && h('p', { class: 'caption text-secondary' }, `Не учтено позиций: ${d.unpricedCount}. Уточните количество или цену перед покупкой.`),
              d.stalePriceCount > 0 && h('p', { class: 'caption text-secondary' }, `Не удалось обновить цены ${d.stalePriceCount} ${plural(d.stalePriceCount, 'товара', 'товаров', 'товаров')}; использованы последние известные цены.`),
              perServing !== null && h('p', { class: 'caption text-secondary' }, `≈ ${rub(perServing, { cents: false })} за порцию · ${toBuy} ${plural(toBuy, 'товар', 'товара', 'товаров')}`),
              (d.savingsKop > 0 || d.ownBrandCount > 0) && h('div', { class: 'badge-row' },
                d.savingsKop > 0 && h('span', { class: 'badge badge-promo' }, `Выгода по акциям ${rub(d.savingsKop, { cents: false })}`),
                d.ownBrandCount > 0 && h('span', { class: 'badge badge-brand' }, `Марка Ленты: ${d.ownBrandCount}`)),
            ),
            toBuy > 0 && addBtn,
          ),
        ),
      ),
      h('div', { class: 'recipe-columns' },
        h('section', { class: 'card' },
          h('h2', { class: 'card-title' }, 'Ингредиенты'),
          h('div', { class: 'card-list' }, buyRows.map((l) => ingredientRow(l, rec.id))),
          atHome.length > 0 && h('div', { class: 'at-home' },
            h('p', { class: 'caption text-secondary' }, 'Обычно есть дома — нажмите, если нужно купить'),
            h('div', { class: 'kv-row' }, atHome.map((l) => homeChip(rec.id, l)))),
          d.pendingCount > 0 && h('p', { class: 'text-muted' }, `Ещё подбираем товары: ${d.pendingCount}. Обновите страницу через пару секунд.`),
          h('p', { class: 'text-muted' }, 'Количество — ближайшая упаковка Ленты, округлённая вверх. Цены — каталог Ленты для вашего магазина; на кассе могут отличаться.'),
        ),
        h('section', { class: 'card' },
          h('h2', { class: 'card-title' }, 'Приготовление'),
          h('ol', { class: 'recipe-steps' }, rec.steps.map((s, i) => h('li', {}, h('span', { class: 'step-num' }, String(i + 1)), h('p', {}, s)))),
        ),
      ),
      h('p', { class: 'text-muted' }, 'Рецепт и фото блюда созданы ИИ — время и температуру проверяйте по своему опыту.'),
      buyable > 0 && h('div', { class: 'sticky-cta' },
        h('span', { class: 'sticky-cta-sum' }, d.estimateCoverage === 'complete' ? `≈ ${rub(d.totalEstimateKop, { cents: false })}` : d.estimateCoverage === 'partial' ? `от ${rub(d.totalEstimateKop, { cents: false })}` : 'Цена не рассчитана'),
        h('button', { class: 'btn btn-primary', type: 'button', icon: 'basket', onclick: () => addBtn.click() }, 'В корзину')),
    );
  });
}

function planScreen() {
  return asyncScreen(async () => {
    const [p, b] = await Promise.all([api('/api/v1/plan'), api('/api/v1/budget')]);
    if (p.status !== 200) throw new Error('load');
    const plan = p.body;
    const head = h('div', { class: 'screen-intro' }, h('h1', { class: 'screen-title' }, 'План'), h('p', { class: 'body text-secondary' }, 'Блюда на ближайшие дни и один общий список покупок'));
    if (plan.recipes.length === 0) {
      return h('div', { class: 'screen' }, head, emptyState({ iconName: 'plan', title: 'В плане пока пусто', text: 'Откройте сохранённый рецепт и нажмите «В план» — продукты из всех блюд соберутся в один список без дублей.', action: h('a', { class: 'btn btn-primary', href: '#/recipes/saved' }, 'Мои рецепты') }));
    }
    const remaining = b.status === 200 && b.body.budgetKop !== null && b.body.isCurrentMonth ? b.body.remainingKop : null;
    const addBtn = h('button', { class: 'btn btn-primary btn-block', type: 'button', icon: 'basket' }, 'Всё в корзину');
    addBtn.onclick = async () => {
      addBtn.disabled = true;
      const a = await api('/api/v1/plan/to-basket', { method: 'POST', body: '{}' });
      addBtn.disabled = false;
      if (a.status !== 200) { alertNotice('Не удалось добавить в корзину.'); return; }
      await loadBasket();
      toast(`В корзине: ${a.body.added} ${plural(a.body.added, 'товар', 'товара', 'товаров')} по плану`);
    };
    return h('div', { class: 'screen' },
      head,
      h('div', { class: 'card card-list' }, plan.recipes.map((r) => {
        const row = h('div', { class: 'recipe-row' },
          h('a', { class: 'recipe-row-link', href: `#/recipe/${r.id}` }, recipeCover(r, 'recipe-thumb'),
            h('span', { class: 'line-main' }, h('span', { class: 'line-name' }, r.title), h('span', { class: 'caption text-secondary' }, recipeMeta(r)))),
          h('button', { class: 'btn-icon btn-icon-sm', type: 'button', 'aria-label': `Убрать «${r.title}» из плана`, icon: 'close', onclick: async () => { if (await decideRecipe(r.id, { inPlan: false })) renderShell(); } }));
        return row;
      })),
      h('section', { class: 'card' },
        h('h2', { class: 'card-title' }, 'Список покупок'),
        plan.items.length === 0
          ? h('p', { class: 'body text-secondary' }, plan.pendingCount > 0 ? 'Подбираем товары в каталоге Ленты…' : plan.notFoundCount > 0 ? 'Не удалось подобрать часть товаров. Попробуйте заменить ингредиенты.' : 'Пока нет товаров для покупки.')
          : h('div', { class: 'card-list' }, plan.items.map((i) => h('div', { class: 'basket-row' },
            lentaLink(i.productId, i.name, productImage(i.imageUrl, '', 'thumb')),
            h('span', { class: 'line-main' },
              lentaLink(i.productId, i.name, h('span', { class: 'line-name' }, i.name)),
              h('span', { class: 'caption text-secondary' }, `${i.quantityMilli ? qty(i.quantityMilli, i.isWeight) : 'Количество нужно уточнить'} · для: ${i.ingredientNames.join(', ').toLowerCase()}${i.forRecipes.length > 1 ? ` (${i.forRecipes.length} блюда)` : ''}`),
              productBadges(i),
            ),
            h('span', { class: 'line-sum' }, i.lineEstimateKop === null ? '—' : rub(i.lineEstimateKop))))),
        h('div', { class: 'line-total kv-row' }, h('span', {}, 'Итого'), h('span', {}, plan.estimateCoverage === 'complete' ? `≈ ${rub(plan.totalEstimateKop)}` : plan.estimateCoverage === 'partial' ? `от ${rub(plan.totalEstimateKop)}` : 'Нет оценки')),
        (plan.savingsKop > 0 || plan.ownBrandCount > 0) && h('div', { class: 'badge-row' },
          plan.savingsKop > 0 && h('span', { class: 'badge badge-promo' }, `Выгода по акциям ${rub(plan.savingsKop, { cents: false })}`),
          plan.ownBrandCount > 0 && h('span', { class: 'badge badge-brand' }, `Марка Ленты: ${plan.ownBrandCount}`)),
        remaining !== null && (plan.estimateCoverage === 'complete'
          ? h('p', { class: `caption ${remaining - plan.totalEstimateKop < 0 ? 'text-danger' : 'text-secondary'}` },
            remaining - plan.totalEstimateKop < 0
              ? `Превысит остаток бюджета на ${rub(plan.totalEstimateKop - remaining, { cents: false })}`
              : `После покупки останется ${rub(remaining - plan.totalEstimateKop, { cents: false })} из бюджета`)
          : h('p', { class: 'caption text-secondary' }, 'Сравнение с бюджетом неполное: есть позиции без цены или количества.')),
        plan.atHome.length > 0 && h('p', { class: 'caption text-secondary' }, `Проверьте дома: ${plan.atHome.join(', ').toLowerCase()}.`),
        plan.pendingCount > 0 && h('p', { class: 'text-muted' }, `Ещё подбираем товары: ${plan.pendingCount}. Обновите экран.`),
        plan.notFoundCount > 0 && h('p', { class: 'text-muted' }, `Не нашли подходящий товар в каталоге: ${plan.notFoundCount}. Эти позиции нужно подобрать вручную.`),
        plan.unpricedCount > 0 && h('p', { class: 'text-muted' }, `Нет достоверной цены или количества для ${plan.unpricedCount} позиций. Они не включены в оценку.`),
        plan.stalePriceCount > 0 && h('p', { class: 'text-muted' }, `Не удалось обновить цены ${plan.stalePriceCount} ${plural(plan.stalePriceCount, 'товара', 'товаров', 'товаров')}; использованы последние известные цены.`),
        plan.quantityUnknownCount > 0 && h('p', { class: 'text-muted' }, `Для ${plan.quantityUnknownCount} позиций найден товар, но не хватает данных для безопасного расчёта количества. Они не попадут в корзину автоматически.`),
        plan.items.some((i) => i.quantityMilli !== null) && addBtn,
      ),
    );
  });
}

function preferencesCard() {
  const box = h('section', { class: 'card' }, h('h2', { class: 'card-title' }, 'Вкусы для рецептов'), skeleton(1));
  api('/api/v1/preferences').then((r) => {
    if (r.status !== 200) { box.replaceChildren(h('h2', { class: 'card-title' }, 'Вкусы для рецептов'), loadError(() => renderShell())); return; }
    const notes = h('textarea', { class: 'input textarea', rows: '3', maxlength: '500', placeholder: 'Например: без грибов, меньше жареного, люблю курицу и гречку', id: 'food-notes' });
    notes.value = r.body.foodNotes;
    const servings = h('select', { class: 'input', id: 'servings' }, [1, 2, 3, 4, 5, 6, 8].map((n) => h('option', { value: String(n), selected: n === r.body.servings }, String(n))));
    const save = h('button', { class: 'btn btn-primary', type: 'submit' }, 'Сохранить');
    box.replaceChildren(
      h('h2', { class: 'card-title' }, 'Вкусы для рецептов'),
      h('form', { class: 'auth-form', onsubmit: async (e) => {
        e.preventDefault();
        save.disabled = true;
        const s = await api('/api/v1/preferences', { method: 'PUT', body: JSON.stringify({ foodNotes: notes.value, servings: Number(servings.value) }) });
        save.disabled = false;
        toast(s.status === 200 ? 'Сохранено — учтём в следующих рецептах' : 'Не удалось сохранить');
      } },
      h('div', { class: 'field' }, h('label', { for: 'food-notes' }, 'Пожелания и ограничения'), notes),
      h('div', { class: 'field' }, h('label', { for: 'servings' }, 'Порций в рецепте'), servings),
      save),
      h('p', { class: 'text-muted' }, 'Уходит в ИИ вместе с названиями частых покупок — без цен, чеков и личных данных.'),
    );
  });
  return box;
}

function toast(text) {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast', role: 'status' }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}

/** Home: up to 3 recipes (saved first, then fresh feed) or a call to action. */
function homeRecipes() {
  const box = h('div', { class: 'home-recipes' }, h('div', { class: 'skeleton skeleton-card' }));
  Promise.all([api('/api/v1/recipes?status=liked'), api('/api/v1/recipes/feed')]).then(([s, f]) => {
    const list = [...(s.body?.recipes ?? []), ...(f.body?.recipes ?? [])].slice(0, 3);
    if (list.length === 0) {
      box.replaceChildren(h('a', { class: 'recipe-placeholder', href: '#/recipes' },
        icon('chef', 'empty-icon'),
        h('p', { class: 'recipe-placeholder-title' }, 'Подобрать рецепты под ваши покупки'),
        h('p', { class: 'body text-secondary' }, 'Смахивайте понравившиеся — продукты для них сразу попадут в корзину с ценами Ленты.')));
      return;
    }
    box.replaceChildren(...list.map((r) => h('a', { class: 'recipe-mini', href: `#/recipe/${r.id}` },
      recipeCover(r, 'recipe-mini-cover'),
      h('span', { class: 'recipe-mini-title' }, r.title),
      h('span', { class: 'caption text-secondary' }, recipeMeta(r)))));
  });
  return box;
}


/** «Акции недели»: strong current discounts that the recipe AI is asked to use (names only; prices stay deterministic). */
function promoStrip(promos) {
  return h('section', { class: 'promo-strip', 'aria-label': 'Акции недели в рецептах' },
    h('p', { class: 'caption text-secondary' }, 'Учитываем акции вашей Ленты'),
    h('div', { class: 'promo-chips' }, promos.slice(0, 6).map((p) =>
      h('a', { class: 'promo-chip', href: lentaUrl(p.productId), target: '_blank', rel: 'noopener noreferrer' },
        h('span', { class: 'promo-chip-pct' }, `−${p.discountPercent}%`), h('span', {}, p.shortName)))));
}

/** Basket → Lenta: the basket already consists of Lenta SKUs, so the pilot hand-off is a single API call. */
function handoffCard(items) {
  if (!items || items.length === 0) return null;
  const lines = items.map((i) => `${i.productId}\t${qty(i.quantityMilli, i.isWeight)}\t${i.name}`);
  const btn = h('button', { class: 'btn btn-primary btn-block', type: 'button', icon: 'copy' }, 'Скопировать список SKU');
  btn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(['SKU\tКоличество\tТовар', ...lines].join('\n'));
      toast(`Скопировано: ${items.length} SKU`);
    } catch {
      toast('Не удалось скопировать');
    }
  };
  return h('section', { class: 'card handoff' },
    h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'Передать в Ленту'), h('span', { class: 'badge badge-brand' }, `${items.length} SKU`)),
    h('p', { class: 'body text-secondary' }, 'Корзина собрана из реальных товаров Ленты по их артикулам. В пилоте она уходит в корзину приложения Ленты одним запросом — без ручного поиска товаров.'),
    btn);
}

function kpi(label, value, hint) {
  return h('div', { class: 'kpi' },
    h('p', { class: 'kpi-value' }, value ?? '—'),
    h('p', { class: 'kpi-label' }, label),
    hint && h('p', { class: 'caption text-secondary' }, hint));
}

/** «Эффект для Ленты»: honest metrics from this account's real actions (no invented numbers). */
function insightsScreen() {
  return asyncScreen(async () => {
    const r = await api('/api/v1/insights');
    if (r.status !== 200) throw new Error('load');
    const m = r.body;
    const pctText = (v) => (v === null ? '—' : `${v}%`);
    return h('div', { class: 'screen insights' },
      screenIntro('Эффект для Ленты', 'Что технология делает с корзиной покупателя'),
      h('section', { class: 'kpi-grid' },
        kpi('Рецепт → корзина', pctText(m.recipeToBasketPercent), `${m.recipesAddedToBasket} из ${m.likedRecipes} сохранённых рецептов`),
        kpi('Средняя корзина из рецепта', m.averageRecipeBasketKop === null ? '—' : rub(m.averageRecipeBasketKop, { cents: false }), `${m.basketActions} ${plural(m.basketActions, 'добавление', 'добавления', 'добавлений')}`),
        kpi('Добавлено в корзину', rub(m.amountAddedFromRecipesKop, { cents: false }), `${m.itemsAddedFromRecipes} ${plural(m.itemsAddedFromRecipes, 'товар', 'товара', 'товаров')} из рецептов`),
        kpi('Доля марки Ленты', pctText(m.ownBrandSharePercent), 'среди товаров из рецептов'),
        kpi('Доля акционных товаров', pctText(m.promoSharePercent), 'рецепты строятся вокруг акций'),
        kpi('Выгода покупателя', rub(m.customerSavingsKop, { cents: false }), 'по акциям в добавленных товарах'),
        kpi('Одобрение рецептов', pctText(m.likeRatePercent), `${m.likes} из ${m.swipes} свайпов — вправо`),
        kpi('Докупки «есть дома»', String(m.extraItems), `замен товара: ${m.substitutions}`),
      ),
      h('section', { class: 'card' },
        h('h2', { class: 'card-title' }, 'Как это работает в пилоте'),
        h('ol', { class: 'recipe-steps' }, [
          'Модуль встраивается в приложение Ленты: подборка рецептов → корзина из реальных SKU с ценами магазина.',
          'Рецепты учитывают историю покупок по карте, текущие акции и приоритет собственной марки.',
          'Эффект меряется A/B-тестом: те же метрики у группы с модулем и у контрольной группы.',
        ].map((t, i) => h('li', {}, h('span', { class: 'step-num' }, String(i + 1)), h('p', {}, t))))),
      h('p', { class: 'text-muted' }, `${m.note}${m.since ? ` Учёт с ${fmtDate(m.since)}.` : ''}`),
    );
  });
}

function presentationCard() {
  const on = !!state.prefs?.presentationMode;
  const input = h('input', { type: 'checkbox', role: 'switch', id: 'presentation', checked: on });
  input.onchange = async () => {
    const r = await api('/api/v1/preferences', { method: 'PUT', body: JSON.stringify({ presentationMode: input.checked }) });
    if (r.status !== 200) { input.checked = !input.checked; toast('Не удалось сохранить'); return; }
    state.prefs = r.body;
    document.body.classList.toggle('is-presentation', r.body.presentationMode);
    toast(r.body.presentationMode ? 'Режим презентации включён' : 'Режим презентации выключен');
  };
  return h('section', { class: 'card' },
    h('label', { class: 'switch-row', for: 'presentation' },
      h('span', {}, h('span', { class: 'card-title' }, 'Режим презентации'),
        h('span', { class: 'caption text-secondary switch-hint' }, 'Скрывает технические плашки: синхронизацию iPhone, лимиты ИИ')),
      input),
    h('a', { class: 'btn btn-secondary btn-block', href: '#/insights', icon: 'finance' }, 'Эффект для Ленты'));
}

const SCREENS = {
  home: homeScreen,
  catalog: catalogScreen,
  basket: basketScreen,
  finance: financeScreen,
  receipt: receiptScreen,
  recipes: recipesScreen,
  recipe: recipeDetailScreen,
  plan: planScreen,
  insights: insightsScreen,
  profile: () => {
    const hlt = state.health;
    const u = state.me?.user;
    const rows = [
      ['Магазин', u?.city ? `Лента · ${u.city}` : '—'],
      ['Сервис', hlt?.ok ? 'Работает' : 'Недоступен'],
      ['Версия', hlt?.version ?? '—'],
      ['Проверено', state.healthCheckedAt ? fmtDateTime(state.healthCheckedAt) : '—'],
      ['Сессия до', state.me ? fmtDate(state.me.sessionExpiresAt) : '—'],
    ];
    return h('div', { class: 'screen' },
      screenIntro('Профиль'),
      presentationCard(),
      syncSection(),
      preferencesCard(),
      h('div', { class: 'card tech-note' },
        h('h2', { class: 'card-title' }, 'Состояние'),
        h('dl', { class: 'list' }, rows.map(([k, v]) => h('div', { class: 'list-row' }, h('dt', {}, k), h('dd', {}, v)))),
      ),
      h('button', { class: 'btn btn-secondary btn-block', type: 'button', icon: 'logout', onclick: onLogout }, 'Выйти'),
    );
  },
};

// Primary navigation per the owner's reference mockup (4 tabs); Recipes and Plan are reached from Home tiles.
const NAV = [
  ['home', 'Главная', 'home'],
  ['catalog', 'Каталог', 'catalog'],
  ['basket', 'Корзина', 'basket'],
  ['finance', 'Финансы', 'finance'],
];
const TITLES = { home: 'Главная', catalog: 'Каталог', basket: 'Корзина', finance: 'Финансы', receipt: 'Чек', recipes: 'Рецепты', recipe: 'Рецепт', plan: 'План', insights: 'Эффект для Ленты', profile: 'Профиль' };
const NAV_PARENT = { recipes: null, recipe: null, plan: null, insights: null, profile: null, receipt: 'finance' };

function currentRoute() {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const name = parts[0] ?? '';
  return name in SCREENS ? { name, param: parts[1], rest: parts.slice(1) } : { name: 'home', param: undefined, rest: [] };
}

// ---------- layouts ----------
function renderShell() {
  renderSeq++;
  const { name: route, param, rest } = currentRoute();
  const city = state.me?.user?.city;
  const header = h('header', { class: 'app-header' },
    city
      ? h('span', { class: 'location' }, icon('pin', 'location-icon'), h('span', {}, city))
      : h('a', { class: 'brand', href: '#/home', 'aria-label': 'Lenta Grocery AI — на главную' }, h('span', { class: 'brand-name' }, 'Lenta Grocery AI')),
    h('div', { class: 'spacer' }),
    h('a', { class: 'btn btn-icon', href: '#/profile', 'aria-label': 'Профиль', icon: 'user', 'aria-current': route === 'profile' ? 'page' : false }),
  );

  const active = route in NAV_PARENT ? NAV_PARENT[route] : route;
  const nav = h('nav', { class: 'nav', 'aria-label': 'Основные разделы' },
    NAV.map(([id, label, iconName]) =>
      h('a', { class: 'nav-item', href: `#/${id}`, 'aria-current': active === id ? 'page' : false },
        icon(iconName, 'nav-icon'),
        h('span', {}, label),
        id === 'basket' && h('span', { class: 'nav-badge', id: 'basket-badge', hidden: !basketState.summary?.itemCount }, basketState.summary?.itemCount ? String(basketState.summary.itemCount) : ''),
      )),
  );

  const main = h('main', { class: 'main', id: 'main' });
  if (state.networkOffline) {
    main.append(h('div', { class: 'notice notice-warning', role: 'status', icon: 'alert' },
      h('span', {}, 'Нет подключения к интернету. Данные не обновляются.')));
  } else if (state.health && !state.health.ok) {
    main.append(h('div', { class: 'notice notice-danger', role: 'alert', icon: 'alert' },
      h('span', {}, 'Сервис сейчас недоступен. Данные могут быть неактуальны.')));
  }
  main.append(SCREENS[route](param, rest));

  root.replaceChildren(h('div', { class: 'app' }, header, nav, main));
  document.title = route === 'home' ? 'Lenta Grocery AI' : `${TITLES[route]} — Lenta Grocery AI`;
}

function renderLogin({ error = null, notConfigured = false, busy = false } = {}) {
  const input = h('input', {
    class: 'input', id: 'password', name: 'password', type: 'password',
    autocomplete: 'current-password', required: true, maxlength: '256',
    'aria-invalid': error ? 'true' : false, 'aria-describedby': error ? 'login-error' : false,
  });
  const submit = h('button', { class: 'btn btn-primary btn-block', type: 'submit', disabled: busy || notConfigured }, busy ? 'Входим…' : 'Войти');
  const form = h('form', { class: 'auth-form', onsubmit: (e) => onLogin(e, input) },
    h('div', { class: 'field' }, h('label', { for: 'password' }, 'Пароль'), input),
    error && h('div', { class: 'notice notice-danger', id: 'login-error', role: 'alert', icon: 'alert' }, h('span', {}, error)),
    notConfigured && h('div', { class: 'notice notice-info', role: 'status', icon: 'info' },
      h('span', {}, 'Вход ещё не настроен: владелец должен задать пароль в настройках деплоя.')),
    submit,
  );
  const head = h('div', { class: 'auth-head' },
    h('h1', { class: 'screen-title' }, 'Lenta Grocery AI'),
    h('p', { class: 'body text-secondary' }, 'Личный помощник для продуктов, рецептов и расходов'),
  );
  head.insertAdjacentHTML('afterbegin', BRAND_MARK);
  root.replaceChildren(h('div', { class: 'auth' }, h('div', { class: 'card auth-card' }, head, form)));
  if (!busy && !notConfigured) input.focus();
}

function renderUnavailable() {
  const offline = !navigator.onLine;
  const retry = h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: boot, disabled: offline }, 'Повторить');
  const status = h('p', { class: 'text-muted offline-status', role: 'status' },
    offline ? 'Сейчас нет подключения к интернету. Повтор станет доступен, когда связь восстановится.' :
      'Сеть доступна, но сервис пока не отвечает. Попробуй повторить чуть позже.');
  const head = h('div', { class: 'auth-head offline-head' },
    h('h1', { class: 'screen-title' }, 'Lenta Grocery AI'),
    h('p', { class: 'body text-secondary' }, 'Личный помощник для продуктов, рецептов и расходов'));
  head.insertAdjacentHTML('afterbegin', BRAND_MARK);
  root.replaceChildren(h('div', { class: 'auth' },
    h('div', { class: 'card auth-card offline-card' },
      head,
      h('div', { class: 'notice notice-danger', role: 'alert', icon: 'alert' },
        h('span', {}, 'Не удалось связаться с сервисом.')),
      status,
      retry,
    )));
}

// ---------- actions ----------
async function onLogin(e, input) {
  e.preventDefault();
  const password = input.value;
  if (!password) return;
  renderLogin({ busy: true });
  const r = await api('/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ password }) });
  if (r.status === 200) return boot();
  const error =
    r.status === 401 ? 'Неверный пароль' :
    r.status === 429 ? `Слишком много попыток. Попробуй через ${Math.max(1, Math.ceil((r.body?.retryAfterSeconds ?? 900) / 60))} мин.` :
    r.status === 503 ? null :
    'Не удалось войти. Попробуй ещё раз.';
  renderLogin({ error, notConfigured: r.status === 503 });
}

async function onConnect() {
  const r = await api('/api/v1/ingest-tokens', { method: 'POST', body: JSON.stringify({ label: 'iPhone' }) });
  if (r.status !== 201) {
    alertNotice(r.status === 409 ? 'Подключено слишком много устройств. Отключите лишнее.' : 'Не удалось создать код подключения.');
    return;
  }
  state.newSetup = { setupCode: r.body.setupCode, label: r.body.label };
  renderShell();
}

async function onRevoke(t) {
  const ok = await confirmDialog({
    title: `Отключить «${t.label}»?`,
    text: 'Это устройство больше не сможет загружать чеки. Уже загруженные чеки останутся.',
    confirm: 'Отключить',
  });
  if (!ok) return;
  await api(`/api/v1/ingest-tokens/${t.id}/revoke`, { method: 'POST', body: '{}' });
  renderShell();
}

function alertNotice(text) {
  const main = document.getElementById('main');
  main?.prepend(h('div', { class: 'notice notice-danger', role: 'alert', icon: 'alert' }, h('span', {}, text)));
}

async function onLogout() {
  const ok = await confirmDialog({
    title: 'Выйти из аккаунта?',
    text: 'На этом устройстве нужно будет снова ввести пароль.',
    confirm: 'Выйти',
  });
  if (!ok) return;
  await api('/api/v1/auth/logout', { method: 'POST', body: '{}' });
  state.me = null;
  location.hash = '#/home';
  renderLogin();
}

function confirmDialog({ title, text, confirm }) {
  const dlg = document.getElementById('confirm-dialog');
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-text').textContent = text;
  document.getElementById('confirm-ok').textContent = confirm;
  return new Promise((resolve) => {
    dlg.addEventListener('close', () => resolve(dlg.returnValue === 'confirm'), { once: true });
    dlg.returnValue = '';
    dlg.showModal();
  });
}

// ---------- boot ----------
async function boot() {
  state.networkOffline = !navigator.onLine;
  if (state.networkOffline) return renderUnavailable();
  const [health, me] = await Promise.all([api('/api/v1/health'), api('/api/v1/me')]);
  if (health.status === 0 && me.status === 0) return renderUnavailable();
  state.health = health.body;
  state.healthCheckedAt = health.body?.time ?? null;
  if (me.status === 200) {
    state.me = me.body;
    renderShell();
    loadBasket();
    loadPrefs();
  } else {
    state.me = null;
    renderLogin({ notConfigured: health.body ? !health.body.authConfigured : false });
  }
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
window.addEventListener('hashchange', () => { if (state.me) { renderShell(); window.scrollTo(0, 0); } });
window.addEventListener('offline', () => { state.networkOffline = true; if (state.me) renderShell(); else renderUnavailable(); });
window.addEventListener('online', () => { state.networkOffline = false; boot(); });
boot();
