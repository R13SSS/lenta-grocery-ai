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
const state = { health: null, healthCheckedAt: null, me: null, sync: null, newSetup: null };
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
    return h('a', { class: 'notice notice-warning notice-link', href: '#/profile', role: 'alert', icon: 'alert' },
      h('span', {}, 'Войдите в Ленту на iPhone — чеки перестали загружаться.'));
  }
  if (sync.stale) {
    const when = sync.lastSuccessAt ? `с ${fmtDateTime(sync.lastSuccessAt)}` : 'ещё ни разу';
    return h('a', { class: 'notice notice-warning notice-link', href: '#/profile', role: 'status', icon: 'clock' },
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
    const [sp, sy] = await Promise.all([api('/api/v1/spending'), api('/api/v1/sync')]);
    if (sp.status !== 200 || sy.status !== 200) throw new Error('load');
    state.sync = sy.body;
    const n = syncNotice(sy.body);
    if (n) notice.replaceChildren(n);
    const s = sp.body;
    if (!sy.body.connected && s.receiptCount === 0) {
      return h('a', { class: 'card money-card', href: '#/profile' },
        h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'Ваши расходы за месяц'), icon('chevron')),
        h('p', { class: 'money-value is-empty' }, 'Нет данных'),
        h('p', { class: 'body text-secondary' }, 'Подключите iPhone, чтобы чеки Ленты загружались сами'));
    }
    return h('a', { class: 'card money-card', href: '#/finance' },
      h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, `Расходы · ${monthTitle(s.month).split(' ')[0]}`), icon('chevron')),
      h('p', { class: 'money-value' }, rub(s.totalKop, { cents: false })),
      h('p', { class: 'body text-secondary' },
        `${s.receiptCount} ${plural(s.receiptCount, 'чек', 'чека', 'чеков')}`,
        s.savingKop > 0 ? ` · экономия ${rub(s.savingKop, { cents: false })}` : '',
      ),
      sparkline(s.byDay, s.month, s.isCurrentMonth),
    );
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
          h('a', { class: 'tile', href: '#/finance', icon: 'finance' }, h('span', {}, 'Аналитика')),
        ),
      ),
      h('section', { class: 'section' },
        h('div', { class: 'section-header' },
          h('h2', { class: 'section-title-sm' }, 'Рецепты для вас'),
          h('a', { class: 'link-more', href: '#/recipes' }, 'Все рецепты', icon('chevron')),
        ),
        h('div', { class: 'recipe-placeholder' },
          icon('chef', 'empty-icon'),
          h('p', { class: 'recipe-placeholder-title' }, 'Подборка рецептов скоро появится'),
          h('p', { class: 'body text-secondary' }, 'Будем предлагать блюда под ваши вкусы и то, что уже есть дома.'),
        ),
      ),
    ),
  );
}

function financeScreen(param) {
  return asyncScreen(async () => {
    const q = param && /^\d{4}-\d{2}$/.test(param) ? `?month=${param}` : '';
    const [sp, rc, sy] = await Promise.all([api(`/api/v1/spending${q}`), api(`/api/v1/receipts${q}`), api('/api/v1/sync')]);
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
          h('span', { class: 'line-main' },
            h('span', { class: 'line-name' }, l.name),
            h('span', { class: 'text-secondary caption' }, `${qty(l.quantityMilli, l.isWeighted)} × ${rub(l.unitPriceKop)}${l.isWeighted ? '/кг' : ''}`),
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

const SCREENS = {
  home: homeScreen,
  catalog: () =>
    h('div', { class: 'screen' },
      screenIntro('Каталог'),
      emptyState({ iconName: 'catalog', title: 'Каталог Ленты скоро будет здесь', text: 'Поиск товаров и актуальные цены вашего магазина появятся в одном из следующих обновлений.', note: 'Раздел в разработке' }),
    ),
  basket: () =>
    h('div', { class: 'screen' },
      screenIntro('Корзина'),
      emptyState({ iconName: 'basket', title: 'Корзина пока пустая', text: 'Добавляйте продукты и ингредиенты из рецептов — здесь будет список покупок с ценами.', note: 'Раздел в разработке' }),
    ),
  finance: financeScreen,
  receipt: receiptScreen,
  recipes: () =>
    h('div', { class: 'screen' },
      screenIntro('Рецепты'),
      emptyState({ iconName: 'chef', title: 'Пока здесь пусто', text: 'Скоро здесь можно будет подбирать рецепты и отмечать, что понравилось.', note: 'Раздел в разработке' }),
    ),
  plan: () =>
    h('div', { class: 'screen' },
      screenIntro('План'),
      emptyState({ iconName: 'plan', title: 'Здесь появятся блюда на неделю', text: 'Добавляйте рецепты в план — ингредиенты сами соберутся в корзину.', note: 'Раздел в разработке' }),
    ),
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
      syncSection(),
      h('div', { class: 'card' },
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
const TITLES = { home: 'Главная', catalog: 'Каталог', basket: 'Корзина', finance: 'Финансы', receipt: 'Чек', recipes: 'Рецепты', plan: 'План', profile: 'Профиль' };
const NAV_PARENT = { recipes: null, plan: null, profile: null, receipt: 'finance' };

function currentRoute() {
  const [name, param] = location.hash.replace(/^#\/?/, '').split('/');
  return name in SCREENS ? { name, param } : { name: 'home', param: undefined };
}

// ---------- layouts ----------
function renderShell() {
  renderSeq++;
  const { name: route, param } = currentRoute();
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
      )),
  );

  const main = h('main', { class: 'main', id: 'main' });
  if (state.health && !state.health.ok) {
    main.append(h('div', { class: 'notice notice-danger', role: 'alert', icon: 'alert' },
      h('span', {}, 'Сервис сейчас недоступен. Данные могут быть неактуальны.')));
  }
  main.append(SCREENS[route](param));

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
  root.replaceChildren(h('div', { class: 'auth' },
    h('div', { class: 'card auth-card' },
      h('div', { class: 'notice notice-danger', role: 'alert', icon: 'alert' },
        h('span', {}, 'Не удалось связаться с сервисом. Проверь интернет или VPN и попробуй ещё раз.')),
      h('button', { class: 'btn btn-primary btn-block', type: 'button', onclick: boot }, 'Повторить'),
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
  const [health, me] = await Promise.all([api('/api/v1/health'), api('/api/v1/me')]);
  if (health.status === 0 && me.status === 0) return renderUnavailable();
  state.health = health.body;
  state.healthCheckedAt = health.body?.time ?? null;
  if (me.status === 200) {
    state.me = me.body;
    renderShell();
  } else {
    state.me = null;
    renderLogin({ notConfigured: health.body ? !health.body.authConfigured : false });
  }
}

window.addEventListener('hashchange', () => { if (state.me) { renderShell(); window.scrollTo(0, 0); } });
boot();
