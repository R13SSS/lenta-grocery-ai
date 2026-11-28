import type { Context } from 'hono';
import type { SessionInfo } from './auth.js';
import type { Env } from './env.js';

export interface IngestPrincipal {
  tokenId: number;
  userId: number;
}

export type AppEnv = { Bindings: Env; Variables: { session: SessionInfo; ingest: IngestPrincipal } };

export type AppContext = Context<AppEnv>;

export type Middleware = (c: AppContext, next: () => Promise<void>) => Promise<Response | undefined>;

/** Largest JSON body accepted from the iPhone (list of a year of purchases ≈ 0.3 MB). */
export const MAX_BODY_CHARS = 1_000_000;

export async function readJsonBody(c: AppContext): Promise<{ ok: true; body: unknown } | { ok: false; res: Response }> {
  const declared = Number(c.req.header('Content-Length') ?? '0');
  if (declared > MAX_BODY_CHARS * 4) return { ok: false, res: c.json({ error: 'payload_too_large' }, 413) };
  const text = await c.req.text();
  if (text.length > MAX_BODY_CHARS) return { ok: false, res: c.json({ error: 'payload_too_large' }, 413) };
  try {
    return { ok: true, body: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, res: c.json({ error: 'invalid_json' }, 400) };
  }
}

export function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isIsoDate(v: unknown): v is string {
  return typeof v === 'string' && DATE_RE.test(v);
}

export function isMonth(v: unknown): v is string {
  return typeof v === 'string' && MONTH_RE.test(v);
}

const dateFormatters = new Map<string, Intl.DateTimeFormat>();

/** `YYYY-MM-DD` of an instant in an IANA time zone. */
export function localDateOf(nowMs: number, timeZone: string): string {
  let f = dateFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    dateFormatters.set(timeZone, f);
  }
  return f.format(new Date(nowMs));
}

/** `YYYY-MM` shifted by whole months (pure string arithmetic). */
export function shiftMonth(month: string, delta: number): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7)) - 1 + delta;
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${String(yy).padStart(4, '0')}-${String(mm + 1).padStart(2, '0')}`;
}
