import { describe, it, expect } from 'vitest';
import {
  addDays,
  computeSpan,
  getPerspectiveAnchor,
  dayOfYear,
  daysInYear,
  diffDays,
  getISOWeek,
  getSimpleWeek,
  getWeekInfo,
  getYearProgress,
  isLeapYear,
  isValidDateKey,
  makeDateKey,
  monthDayOf,
  parseDateKey,
  toDateKey,
  todayKey,
} from '../src/lib/date';

describe('date utilities', () => {
  it('formats and parses local calendar dates without UTC drift', () => {
    const d = new Date(2026, 11, 31, 23, 45, 0); // Dec 31 at 23:45 local
    expect(toDateKey(d)).toBe('2026-12-31');
    expect(todayKey(d)).toBe('2026-12-31');
    const parsed = parseDateKey('2026-12-31')!;
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(11);
    expect(parsed.getDate()).toBe(31);
    expect(parsed.getHours()).toBe(0);
  });

  it('rejects invalid calendar dates strictly', () => {
    expect(isValidDateKey('2026-02-30')).toBe(false);
    expect(isValidDateKey('2025-02-29')).toBe(false); // 2025 not leap
    expect(isValidDateKey('2024-02-29')).toBe(true); // 2024 leap
    expect(isValidDateKey('2026-13-01')).toBe(false);
    expect(isValidDateKey('2026-00-10')).toBe(false);
    expect(isValidDateKey('not-a-date')).toBe(false);
    expect(isValidDateKey('2026-1-5')).toBe(false);
    expect(parseDateKey('2026-02-30')).toBeNull();
  });

  it('handles leap years per Gregorian rules', () => {
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);
    expect(isLeapYear(2100)).toBe(false);
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(daysInYear(2024)).toBe(366);
    expect(daysInYear(2026)).toBe(365);
  });

  it('computes exact day differences and additions across DST and leap boundaries', () => {
    expect(diffDays('2024-03-01', '2024-02-28')).toBe(2);
    expect(diffDays('2023-03-01', '2023-02-28')).toBe(1);
    expect(addDays('2024-02-28', 2)).toBe('2024-03-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    // US spring forward day has 23 hours, must still count as 1 calendar day
    expect(diffDays('2026-03-09', '2026-03-08')).toBe(1);
  });

  it('computes dayOfYear and monthDayOf', () => {
    expect(dayOfYear('2026-01-01')).toBe(1);
    expect(dayOfYear('2026-12-31')).toBe(365);
    expect(dayOfYear('2024-12-31')).toBe(366);
    expect(dayOfYear('2024-03-01')).toBe(61);
    expect(monthDayOf('2026-07-04')).toBe('07-04');
  });

  it('maps Feb 29 gracefully on non-leap years via makeDateKey', () => {
    expect(makeDateKey(2028, '02-29')).toBe('2028-02-29');
    expect(makeDateKey(2026, '02-29')).toBe('2026-02-28');
    expect(makeDateKey(2026, '12-31')).toBe('2026-12-31');
  });

  it('computes ISO-8601 week numbers including W53 years (2026 has 53 ISO weeks)', () => {
    // 2026 Jan 1 is a Thursday → 53-week ISO year
    expect(getISOWeek('2026-01-01')).toEqual({ week: 1, weeksInYear: 53, isoYear: 2026 });
    expect(getISOWeek('2026-12-31').week).toBe(53);
    expect(getISOWeek('2026-12-31').weeksInYear).toBe(53);

    // 2025 Jan 1 is Wednesday (non-leap) → 52-week ISO year; Jan 1 2027 belongs to ISO W53 of 2026
    expect(getISOWeek('2025-01-01').weeksInYear).toBe(52);
    expect(getISOWeek('2027-01-01')).toMatchObject({ week: 53, isoYear: 2026 });
    // Jan 1 2021 belongs to ISO week 53 of 2020
    expect(getISOWeek('2021-01-01').week).toBe(53);
    expect(getISOWeek('2021-01-01').isoYear).toBe(2020);

    // Known middle-of-year ISO week
    expect(getISOWeek('2026-08-10').week).toBe(33);
    expect(getWeekInfo('2026-08-10', 'iso').label).toBe('W33');
  });

  it('computes simple calendar weeks for Monday and Sunday starts', () => {
    // Jan 1 2026 is Thursday
    expect(getSimpleWeek('2026-01-01', 'monday').week).toBe(1);
    const wMon = getWeekInfo('2026-01-05', 'simple', 'monday'); // Monday Jan 5 2026
    expect(wMon.convention).toBe('simple');
    expect(wMon.week).toBe(2);
    const wSun = getWeekInfo('2026-01-04', 'simple', 'sunday'); // Sunday Jan 4 2026
    expect(wSun.week).toBe(2);
    expect(getWeekInfo('2026-12-31', 'simple').week).toBeGreaterThanOrEqual(52);
  });

  it('computes smooth year progress and remaining days', () => {
    const mid = new Date(2026, 6, 2, 0, 0, 0); // July 2 2026 (after 181 days + start of day 183)
    const p = getYearProgress(2026, mid);
    expect(p.daysInYear).toBe(365);
    expect(p.percent).toBeGreaterThan(49);
    expect(p.percent).toBeLessThan(51);
    expect(p.dayOfYear + p.remainingDays).toBe(365);

    const dec31Late = new Date(2026, 11, 31, 23, 59, 0);
    const endP = getYearProgress(2026, dec31Late);
    expect(endP.percent).toBeCloseTo(99.99, 1);
    expect(endP.remainingDays).toBe(0);
  });

  it('anchors the perspective comparison on the incoming year on New Year’s Eve (2022 ↔ 2032 on Dec 31, 2026)', () => {
    const nye2026 = new Date(2026, 11, 31, 18, 0, 0);
    const anchorNye = getPerspectiveAnchor(nye2026);
    expect(anchorNye).toEqual({ baseYear: 2027, isNewYearsEve: true });
    expect(`${anchorNye.baseYear - 5}`).toBe('2022');
    expect(`${anchorNye.baseYear + 5}`).toBe('2032');

    // After midnight on Jan 1, 2027 the anchor stays 2027 (no jarring jump at midnight).
    const newYear = new Date(2027, 0, 1, 0, 5, 0);
    expect(getPerspectiveAnchor(newYear)).toEqual({ baseYear: 2027, isNewYearsEve: false });

    // Ordinary day uses current year.
    expect(getPerspectiveAnchor(new Date(2028, 5, 15))).toEqual({ baseYear: 2028, isNewYearsEve: false });
  });

  it('computes all five-year span presets for 2026', () => {
    const now = new Date(2026, 5, 15); // June 15, 2026
    expect(computeSpan('past-ending-this', 0, now).years).toEqual([2022, 2023, 2024, 2025, 2026]);
    expect(computeSpan('past-complete', 0, now).years).toEqual([2021, 2022, 2023, 2024, 2025]);
    expect(computeSpan('next-starting-this', 0, now).years).toEqual([2026, 2027, 2028, 2029, 2030]);
    expect(computeSpan('next-starting-next', 0, now).years).toEqual([2027, 2028, 2029, 2030, 2031]);
    expect(computeSpan('custom', 2019, now)).toMatchObject({ startYear: 2019, endYear: 2023, label: '2019 – 2023' });
    // Clamp crazy custom start years
    expect(computeSpan('custom', 50, now).startYear).toBe(100);
    expect(computeSpan('custom', 99999, now).startYear).toBe(9999);
  });
});
