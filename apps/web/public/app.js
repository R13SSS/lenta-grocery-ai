// Phase 03 placeholder UI: health + owner login. The React PWA replaces this in a later phase.
const $ = (id) => document.getElementById(id);

async function api(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  let body = null;
  try { body = await res.json(); } catch { /* empty */ }
  return { status: res.status, body };
}

function fmt(iso) {
  return new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', dateStyle: 'long', timeStyle: 'short' }).format(new Date(iso));
}

async function refresh() {
  const h = await api('/api/v1/health');
  $('health').textContent = h.status === 200 && h.body && h.body.ok
    ? `Сервис работает · версия ${h.body.version} · схема БД ${h.body.schemaVersion}`
    : 'Сервис недоступен';

  const me = await api('/api/v1/me');
  const loggedIn = me.status === 200;
  $('login-section').hidden = loggedIn;
  $('me-section').hidden = !loggedIn;
  if (loggedIn) $('session-until').textContent = fmt(me.body.sessionExpiresAt);
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('login-error');
  err.hidden = true;
  const r = await api('/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ password: $('password').value }) });
  $('password').value = '';
  if (r.status === 200) return refresh();
  err.textContent =
    r.status === 401 ? 'Неверный пароль' :
    r.status === 429 ? `Слишком много попыток. Повторите через ${Math.ceil((r.body?.retryAfterSeconds ?? 900) / 60)} мин.` :
    r.status === 503 ? 'Пароль владельца ещё не настроен (см. DEPLOYMENT_GUIDE).' :
    'Ошибка входа';
  err.hidden = false;
});

$('logout').addEventListener('click', async () => {
  await api('/api/v1/auth/logout', { method: 'POST', body: '{}' });
  refresh();
});

refresh();
