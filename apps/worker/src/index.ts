import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import type { AppEnv, Middleware } from './app-env.js';
import { SESSION_COOKIE, SESSION_TTL_SECONDS, clearedSessionCookie, login, logout, readSession, sessionCookie } from './auth.js';
import type { Env } from './env.js';
import { registerBudgetRoutes } from './budget.js';
import { registerCatalogRoutes } from './catalog.js';
import { registerIngestRoutes } from './ingest.js';
import { registerReceiptRoutes } from './receipts.js';
import { registerRecipeRoutes } from './recipes.js';
import { registerRecipeSourceRoutes } from './recipe-sources.js';
import { SECURITY_HEADERS } from './security-headers.js';

const app = new Hono<AppEnv>();

app.use('*', async (c, next) => {
  await next();
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) c.res.headers.set(k, v);
  if (c.req.path.startsWith('/api/') && !c.res.headers.has('Cache-Control')) c.res.headers.set('Cache-Control', 'no-store');
});

/**
 * Mutations must be same-origin JSON (defence in depth on top of SameSite=Strict cookies).
 * Exception: /api/v1/ingest/* is called by the iPhone script (no browser, no Origin header) and
 * authenticates with a bearer token only — cookies are never accepted there, so CSRF does not apply.
 */
app.use('/api/*', async (c, next) => {
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
    const isIngest = c.req.path.startsWith('/api/v1/ingest/');
    const origin = c.req.header('Origin');
    const host = new URL(c.req.url).host;
    if (!isIngest && (!origin || new URL(origin).host !== host)) return c.json({ error: 'forbidden_origin' }, 403);
    if (!(c.req.header('Content-Type') ?? '').toLowerCase().startsWith('application/json')) {
      return c.json({ error: 'json_required' }, 415);
    }
  }
  await next();
});

app.get('/api/v1/health', async (c) => {
  let db = 'ok';
  let schemaVersion: string | null = null;
  try {
    const row = await c.env.DB.prepare("SELECT value FROM app_meta WHERE key = 'schema_version'").first<{ value: string }>();
    schemaVersion = row?.value ?? null;
  } catch {
    db = 'error';
  }
  return c.json({
    ok: db === 'ok',
    service: 'lenta-grocery-ai',
    version: c.env.APP_VERSION ?? 'dev',
    db,
    schemaVersion,
    authConfigured: Boolean(c.env.OWNER_PASSWORD_SHA256),
    time: new Date().toISOString(),
  });
});

app.post('/api/v1/auth/login', async (c) => {
  let password: unknown;
  try {
    password = ((await c.req.json()) as { password?: unknown }).password;
  } catch {
    return c.json({ error: 'invalid_json' }, 400);
  }
  if (typeof password !== 'string' || password.length < 1 || password.length > 256) {
    return c.json({ error: 'invalid_request' }, 400);
  }
  const result = await login(c.env, password, c.req.header('User-Agent') ?? null);
  switch (result.kind) {
    case 'ok':
      c.header('Set-Cookie', sessionCookie(result.token, SESSION_TTL_SECONDS));
      return c.json({ ok: true, expiresAt: result.expiresAt });
    case 'not_configured':
      return c.json({ error: 'auth_not_configured' }, 503);
    case 'throttled':
      c.header('Retry-After', String(result.retryAfterSeconds));
      return c.json({ error: 'too_many_attempts', retryAfterSeconds: result.retryAfterSeconds }, 429);
    case 'invalid':
      return c.json({ error: 'invalid_credentials' }, 401);
  }
});

const requireSession: Middleware = async (c, next) => {
  const session = await readSession(c.env, getCookie(c, SESSION_COOKIE));
  if (!session) return c.json({ error: 'unauthenticated' }, 401);
  c.set('session', session);
  await next();
  return undefined;
};

app.post('/api/v1/auth/logout', async (c) => {
  await logout(c.env, getCookie(c, SESSION_COOKIE));
  c.header('Set-Cookie', clearedSessionCookie());
  return c.json({ ok: true });
});

app.get('/api/v1/me', requireSession, async (c) => {
  const s = c.get('session');
  const user = await c.env.DB.prepare('SELECT id, display_name, timezone, currency, lenta_store_id, city FROM users WHERE id = ?1')
    .bind(s.userId)
    .first<{ id: number; display_name: string; timezone: string; currency: string; lenta_store_id: number | null; city: string | null }>();
  return c.json({
    user: user && {
      id: user.id,
      displayName: user.display_name,
      timezone: user.timezone,
      currency: user.currency,
      lentaStoreId: user.lenta_store_id,
      city: user.city,
    },
    sessionExpiresAt: s.expiresAt,
  });
});

registerIngestRoutes(app, requireSession);
registerReceiptRoutes(app, requireSession);
registerCatalogRoutes(app, requireSession);
registerBudgetRoutes(app, requireSession);
registerRecipeRoutes(app, requireSession);
registerRecipeSourceRoutes(app, requireSession);

app.all('/api/*', (c) => c.json({ error: 'not_found' }, 404));

// In production non-/api paths never reach the Worker (run_worker_first only covers /api/*);
// static responses get their headers from apps/web/public/_headers. This fallback serves
// assets when the Worker is invoked directly (tests, or a future routing change).
app.all('*', async (c) => {
  const res = await c.env.ASSETS.fetch(c.req.raw);
  return new Response(res.body, res); // mutable copy so security headers can be added
});

export default {
  fetch: app.fetch,
} satisfies ExportedHandler<Env>;
