/**
 * @lga/lenta-time — dedicated parser for Lenta purchase timestamps (ARCHITECTURE_PROPOSAL §7.3, ADR-018).
 *
 * Observed (VERIFIED, 32/32 receipts, Phase 04 capture 2026-11-26):
 *  - `DeliveryDateTime = "2026-11-25T21:12:34Z"` is Moscow wall-clock time with a misleading `Z`
 *    (Lenta's own UI shows 21:12 for it);
 *  - `DeliveryDate` is the **UTC** calendar date of that instant. For purchases between 00:00 and
 *    03:00 Moscow time it is therefore the previous day (8/32 receipts), e.g.
 *    `DeliveryDateTime = "2026-11-25T00:34:10Z"`, `DeliveryDate = "2026-11-24"`.
 * Generic `Date.parse` / `new Date(string)` would treat the stamp as UTC and shift purchases by
 * 3 hours (and across month boundaries) — forbidden by lint.
 */

export const LENTA_SOURCE_TIME_ZONE = 'Europe/Moscow';
export const DEFAULT_ACCOUNTING_TIME_ZONE = 'Europe/Moscow';

export type LentaTimeErrorCode = 'FORMAT' | 'CALENDAR' | 'INVARIANT' | 'TIME_ZONE';

export class LentaTimeError extends Error {
  override readonly name = 'LentaTimeError';
  constructor(
    readonly code: LentaTimeErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export interface LentaPurchaseTime {
  /** Canonical UTC instant, ISO-8601 with `Z`, millisecond precision. */
  readonly utcInstant: string;
  /** Milliseconds since epoch (for arithmetic). */
  readonly utcEpochMs: number;
  /** Original strings, stored verbatim. */
  readonly sourceDateTime: string;
  readonly sourceDate: string;
  /** Store-local (Moscow) calendar date of the purchase = date part of `DeliveryDateTime`. */
  readonly localDate: string;
  /** `YYYY-MM` of the instant in the accounting time zone (default Europe/Moscow). */
  readonly accountingMonth: string;
}

const DATETIME_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?Z$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseLentaPurchaseTime(
  deliveryDateTime: unknown,
  deliveryDate: unknown,
  options: { accountingTimeZone?: string } = {},
): LentaPurchaseTime {
  if (typeof deliveryDateTime !== 'string' || typeof deliveryDate !== 'string') {
    throw new LentaTimeError('FORMAT', 'DeliveryDateTime and DeliveryDate must be strings');
  }
  const dt = DATETIME_RE.exec(deliveryDateTime);
  if (!dt) {
    throw new LentaTimeError('FORMAT', `Unexpected DeliveryDateTime format: ${JSON.stringify(deliveryDateTime)}`);
  }
  const d = DATE_RE.exec(deliveryDate);
  if (!d) {
    throw new LentaTimeError('FORMAT', `Unexpected DeliveryDate format: ${JSON.stringify(deliveryDate)}`);
  }

  const [, y, mo, da, h, mi, s, frac] = dt as unknown as [string, string, string, string, string, string, string, string | undefined];
  const year = Number(y);
  const month = Number(mo);
  const day = Number(da);
  const hour = Number(h);
  const minute = Number(mi);
  const second = Number(s);
  const millis = Number((frac ?? '').slice(0, 3).padEnd(3, '0'));

  assertCalendar(year, month, day, hour, minute, second);

  const utcEpochMs = wallClockToUtcEpochMs(
    { year, month, day, hour, minute, second, millis },
    LENTA_SOURCE_TIME_ZONE,
  );

  // Invariant: DeliveryDate is the UTC calendar date of the instant. A mismatch means the source
  // semantics changed (e.g. the stamp became real UTC) — fail loudly instead of mis-dating money.
  const utcDate = toIsoUtc(utcEpochMs).slice(0, 10);
  if (utcDate !== deliveryDate) {
    throw new LentaTimeError(
      'INVARIANT',
      `DeliveryDate ${deliveryDate} is not the UTC date ${utcDate} of DeliveryDateTime ${deliveryDateTime} read as Moscow time (source semantics changed?)`,
    );
  }
  const tz = options.accountingTimeZone ?? DEFAULT_ACCOUNTING_TIME_ZONE;
  const local = zonedParts(utcEpochMs, tz);

  return {
    utcInstant: toIsoUtc(utcEpochMs),
    utcEpochMs,
    sourceDateTime: deliveryDateTime,
    sourceDate: deliveryDate,
    localDate: deliveryDateTime.slice(0, 10),
    accountingMonth: `${pad(local.year, 4)}-${pad(local.month, 2)}`,
  };
}

/** `YYYY-MM` for an instant in the given IANA time zone. */
export function accountingMonthOf(utcEpochMs: number, timeZone: string = DEFAULT_ACCOUNTING_TIME_ZONE): string {
  const p = zonedParts(utcEpochMs, timeZone);
  return `${pad(p.year, 4)}-${pad(p.month, 2)}`;
}

interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  millis: number;
}

/** Converts a wall-clock time in an IANA zone to a UTC epoch (two-pass offset resolution). */
export function wallClockToUtcEpochMs(w: WallClock, timeZone: string): number {
  const naive = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second, w.millis);
  const off1 = offsetMs(naive, timeZone);
  let utc = naive - off1;
  const off2 = offsetMs(utc, timeZone);
  if (off2 !== off1) utc = naive - off2;
  return utc;
}

function offsetMs(utcEpochMs: number, timeZone: string): number {
  const p = zonedParts(utcEpochMs, timeZone);
  const asIfUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const wholeSeconds = utcEpochMs - (((utcEpochMs % 1000) + 1000) % 1000);
  return asIfUtc - wholeSeconds;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function zonedParts(utcEpochMs: number, timeZone: string) {
  let f = formatterCache.get(timeZone);
  if (!f) {
    try {
      f = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      throw new LentaTimeError('TIME_ZONE', `Unknown time zone: ${timeZone}`);
    }
    formatterCache.set(timeZone, f);
  }
  const out = { year: 0, month: 0, day: 0, hour: 0, minute: 0, second: 0 };
  for (const part of f.formatToParts(new Date(utcEpochMs))) {
    if (part.type in out) out[part.type as keyof typeof out] = Number(part.value);
  }
  return out;
}

function assertCalendar(year: number, month: number, day: number, hour: number, minute: number, second: number): void {
  const t = Date.UTC(year, month - 1, day, hour, minute, second);
  const back = new Date(t);
  if (
    back.getUTCFullYear() !== year ||
    back.getUTCMonth() !== month - 1 ||
    back.getUTCDate() !== day ||
    back.getUTCHours() !== hour ||
    back.getUTCMinutes() !== minute ||
    back.getUTCSeconds() !== second
  ) {
    throw new LentaTimeError('CALENDAR', 'Impossible calendar date or time');
  }
}

function toIsoUtc(ms: number): string {
  return new Date(ms).toISOString();
}

function pad(n: number, width: number): string {
  return String(n).padStart(width, '0');
}
