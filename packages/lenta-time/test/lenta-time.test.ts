import { describe, expect, it } from 'vitest';
import { LentaTimeError, accountingMonthOf, parseLentaPurchaseTime } from '../src/index.js';

describe('parseLentaPurchaseTime — table from ARCHITECTURE_PROPOSAL §7.3', () => {
  it.each([
    ['2026-11-25T21:12:34Z', '2026-11-25', '2026-11-25T18:12:34.000Z', '2026-11-25', '2026-11'],
    // Generic UTC parsing would put this into 2026-12 in Moscow — must stay in November.
    ['2026-11-30T23:59:59Z', '2026-11-30', '2026-11-30T20:59:59.000Z', '2026-11-30', '2026-11'],
    // 00:00–03:00 Moscow: DeliveryDate is the UTC date = previous day (VERIFIED 8/32 receipts).
    ['2026-12-01T00:00:00Z', '2026-11-30', '2026-11-30T21:00:00.000Z', '2026-12-01', '2026-12'],
    ['2026-12-31T23:30:00Z', '2026-12-31', '2026-12-31T20:30:00.000Z', '2026-12-31', '2026-12'],
    ['2027-01-01T02:59:59Z', '2026-12-31', '2026-12-31T23:59:59.000Z', '2027-01-01', '2027-01'],
    ['2026-11-25T00:34:10Z', '2026-11-24', '2026-11-24T21:34:10.000Z', '2026-11-25', '2026-11'],
    ['2026-11-25T03:00:00Z', '2026-11-25', '2026-11-25T00:00:00.000Z', '2026-11-25', '2026-11'],
    ['2026-11-25T21:12:34.5Z', '2026-11-25', '2026-11-25T18:12:34.500Z', '2026-11-25', '2026-11'],
  ])('%s / %s', (dateTime, date, utc, localDate, month) => {
    const r = parseLentaPurchaseTime(dateTime, date);
    expect(r.utcInstant).toBe(utc);
    expect(r.localDate).toBe(localDate);
    expect(r.accountingMonth).toBe(month);
    expect(r.sourceDateTime).toBe(dateTime);
    expect(r.sourceDate).toBe(date);
  });

  it('UI reconciliation: 21:12 in the Lenta UI equals local wall-clock 21:12 MSK', () => {
    const r = parseLentaPurchaseTime('2026-11-25T21:12:34Z', '2026-11-25');
    const local = new Intl.DateTimeFormat('ru-RU', {
      timeZone: 'Europe/Moscow',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(new Date(r.utcEpochMs));
    expect(local).toBe('21:12');
  });

  it.each([
    ['2026-11-25T21:12:34Z', '2026-11-26', 'INVARIANT'],
    ['2026-11-25T21:12:34Z', '2026-11-24', 'INVARIANT'],
    // Night purchase with DeliveryDate equal to the stamp's date: contradicts observed semantics.
    ['2026-11-25T00:34:10Z', '2026-11-25', 'INVARIANT'],
    ['2026-11-25T02:59:59Z', '2026-11-25', 'INVARIANT'],
    ['2026-11-25T21:12:34+03:00', '2026-11-25', 'FORMAT'],
    ['2026-11-25 21:12:34', '2026-11-25', 'FORMAT'],
    ['2026-11-25T21:12Z', '2026-11-25', 'FORMAT'],
    ['2026-02-30T10:00:00Z', '2026-02-30', 'CALENDAR'],
    ['2026-11-25T24:00:00Z', '2026-11-25', 'CALENDAR'],
    ['2026-11-25T21:12:34Z', '25.11.2026', 'FORMAT'],
  ])('%s / %s → %s', (dateTime, date, code) => {
    try {
      parseLentaPurchaseTime(dateTime, date);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(LentaTimeError);
      expect((e as LentaTimeError).code).toBe(code);
    }
  });

  it('rejects non-string inputs', () => {
    expect(() => parseLentaPurchaseTime(1764094354000, '2026-11-25')).toThrow(LentaTimeError);
    expect(() => parseLentaPurchaseTime('2026-11-25T21:12:34Z', null)).toThrow(LentaTimeError);
  });

  it('accounting month follows the configured time zone', () => {
    // 23:30 Moscow on Nov 30 = 20:30Z; in Asia/Yekaterinburg (UTC+5) it is already Dec 1, 01:30.
    const r = parseLentaPurchaseTime('2026-11-30T23:30:00Z', '2026-11-30', {
      accountingTimeZone: 'Asia/Yekaterinburg',
    });
    expect(r.localDate).toBe('2026-11-30');
    expect(r.accountingMonth).toBe('2026-12');
  });

  it('rejects unknown accounting time zones', () => {
    expect(() =>
      parseLentaPurchaseTime('2026-11-25T21:12:34Z', '2026-11-25', { accountingTimeZone: 'Mars/Olympus' }),
    ).toThrow(LentaTimeError);
  });
});

describe('accountingMonthOf', () => {
  it('month boundary in Moscow', () => {
    expect(accountingMonthOf(Date.UTC(2026, 10, 30, 20, 59, 59))).toBe('2026-11');
    expect(accountingMonthOf(Date.UTC(2026, 10, 30, 21, 0, 0))).toBe('2026-12');
  });
});
