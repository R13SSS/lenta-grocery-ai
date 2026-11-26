// Lenta Grocery AI — Phase 03 app shell (vanilla ES modules, no build step).
// Design: docs/DESIGN_SYSTEM.md. Data rule (§12, §16.4): only real backend data is shown;
// sections without data show honest empty states — no fake numbers, charts or buttons.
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
const fmtDateTime = (iso) =>
  new Intl.DateTimeFormat('ru-RU', { timeZone: MSK, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
const fmtDate = (iso) =>
  new Intl.DateTimeFormat('ru-RU', { timeZone: MSK, day: 'numeric', month: 'long' }).format(new Date(iso));


// ---------- state ----------
const state = { health: null, healthCheckedAt: null, me: null };

// ---------- shared components ----------
function emptyState({ iconName, title, text, note, compact = false }) {
  const body = [
    h('h3', { class: 'empty-title' }, title),
    h('p', { class: 'empty-text' }, text),
    note && h('p', { class: 'text-muted' }, note),
  ];
  return h('div', { class: compact ? 'empty empty-compact' : 'empty' },
    icon(iconName, 'empty-icon'),
    compact ? h('div', { class: 'empty-body' }, body) : body,
  );
}

function statusCard({ iconName, tone, title, text, badge }) {
  return h('div', { class: 'card' },
    h('div', { class: 'status-row' },
      icon(iconName, `status-icon ${tone ? `is-${tone}` : ''}`),
      h('div', { class: 'status-text' },
        h('span', { class: 'status-title' }, title),
        h('span', { class: 'body text-secondary' }, text),
      ),
    ),
    badge && h('div', {}, h('span', { class: `badge ${badge.tone ? `badge-${badge.tone}` : ''}` }, badge.text)),
  );
}


function screenIntro(title, subtitle) {
  return h('div', { class: 'screen-intro' },
    h('h1', { class: 'screen-title' }, title),
    subtitle && h('p', { class: 'body text-secondary' }, subtitle),
  );
}

function receiptsSyncCard() {
  // Truthful: receipt ingestion from the iPhone is not connected yet (Phase 04).
  return statusCard({
    iconName: 'sync',
    tone: null,
    title: 'Чеки из Ленты',
    text: 'Загрузка чеков с iPhone ещё не подключена. Траты и покупки появятся после первой синхронизации.',
    badge: { text: 'Не подключено' },
  });
}

// ---------- screens ----------
function homeScreen() {
  const art = h('div', {});
  art.innerHTML = HERO_ART; // trusted constant SVG
  return h('div', { class: 'screen' },
    h('a', { class: 'search', href: '#/catalog', 'aria-label': 'Найти товары, рецепты', icon: 'search' },
      h('span', {}, 'Найти товары, рецепты…')),
    h('section', { class: 'hero', 'aria-label': 'О сервисе' },
      h('div', {},
        h('h2', { class: 'hero-title' }, 'Свежие продукты и умные рекомендации'),
        h('p', { class: 'hero-text' }, 'С заботой о вашем бюджете'),
      ),
      art.firstElementChild,
    ),
    h('div', { class: 'home-grid' },
      h('div', { class: 'screen' },
        // Expenses: real value only from receipts (Phase 04/05). Until then — explicit "no data".
        h('a', { class: 'card money-card', href: '#/finance' },
          h('div', { class: 'card-head' }, h('h2', { class: 'card-title' }, 'Ваши расходы за месяц'), icon('chevron')),
          h('p', { class: 'money-value is-empty' }, 'Нет данных'),
          h('p', { class: 'body text-secondary' }, 'Сумма появится после загрузки первых чеков'),
        ),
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
  finance: () =>
    h('div', { class: 'screen' },
      screenIntro('Финансы'),
      receiptsSyncCard(),
      emptyState({ iconName: 'receipt', title: 'Пока нет загруженных покупок', text: 'Как только чеки начнут приходить, здесь появятся траты за месяц, бюджет и история покупок.' }),
    ),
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
      ['Схема базы данных', hlt?.schemaVersion ?? '—'],
      ['Проверено', state.healthCheckedAt ? fmtDateTime(state.healthCheckedAt) : '—'],
      ['Сессия до', state.me ? fmtDate(state.me.sessionExpiresAt) : '—'],
    ];
    return h('div', { class: 'screen' },
      screenIntro('Профиль'),
      h('div', { class: 'card' },
        h('h2', { class: 'card-title' }, 'Состояние'),
        h('dl', { class: 'list' }, rows.map(([k, v]) => h('div', { class: 'list-row' }, h('dt', {}, k), h('dd', {}, v)))),
      ),
      receiptsSyncCard(),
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
const TITLES = { home: 'Главная', catalog: 'Каталог', basket: 'Корзина', finance: 'Финансы', recipes: 'Рецепты', plan: 'План', profile: 'Профиль' };
// Recipes/Plan highlight the closest tab (none), Profile none.
const NAV_PARENT = { recipes: null, plan: null, profile: null };

function currentRoute() {
  const r = location.hash.replace(/^#\/?/, '');
  return r in SCREENS ? r : 'home';
}

// ---------- layouts ----------
function renderShell() {
  const route = currentRoute();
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
  main.append(SCREENS[route]());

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
