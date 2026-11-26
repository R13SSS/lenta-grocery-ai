/**
 * Security headers for every response.
 *
 * Two delivery paths, one source of truth:
 *  - /api/* runs through the Worker, which sets these headers in middleware;
 *  - static UI files are served by Workers Static Assets *without* invoking the Worker
 *    (run_worker_first only covers /api/*), so the same headers are declared in
 *    apps/web/public/_headers. A worker test asserts that file matches this object.
 */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://cdn.api.lenta.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Strict-Transport-Security': 'max-age=31536000',
};
