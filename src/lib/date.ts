import type { SpanPreset, WeekStart } from './types';

const KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/** Format a Date as local calendar YYYY-MM-DD (never uses UTC). */
export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** Parse YYYY-MM-DD into a local Date at midnight. Returns null if invalid. */
export function parseDateKey(key: string): Date | null {
  if (!KEY_RE.test(key)) return null;
  const [y, m, d] = key.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d, 0, 0, 0, 0);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return dt;
}

export function isValidDateKey(key: unknown): key is string {
  return typeof key === 'string' && parseDateKey(key) !== null;
}

export function todayKey(now: Date = new Date()): string {
  return toDateKey(now);
}

export function yearOf(key: string): number {
  return Number(key.slice(0, 4));
}

export function monthOf(key: string): number {
  return Number(key.slice(5, 7));
}

export function monthDayOf(key: string): string {
  return key.slice(5);
}

export function makeDateKey(year: number, monthDay: string): string {
  // Handle Feb 29 gracefully on non-leap years when viewing grid pages.
  const candidate = `${year}-${monthDay}`;
  if (parseDateKey(candidate)) return candidate;
  if (monthDay === '02-29') return `${year}-02-28`;
  return candidate;
}

export function addDays(key: string, amount: number): string {
  const d = parseDateKey(key);
  if (!d) throw new Error(`Invalid date key: ${key}`);
  d.setDate(d.getDate() + amount);
  return toDateKey(d);
}

export function diffDays(a: string, b: string): number {
  const da = parseDateKey(a);
  const db = parseDateKey(b);
  if (!da || !db) throw new Error('Invalid date key in diffDays');
  const msPerDay = 24 * 60 * 60 * 1000;
  // Use UTC midnight of the calendar components to avoid DST 23/25-hour day drift.
  const ua = Date.UTC(da.getFullYear(), da.getMonth(), da.getDate());
  const ub = Date.UTC(db.getFullYear(), db.getMonth(), db.getDate());
  return Math.round((ua - ub) / msPerDay);
}

export function compareDateKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}

export function dayOfYear(key: string): number {
  const d = parseDateKey(key);
  if (!d) throw new Error(`Invalid date key: ${key}`);
  return diffDays(key, `${d.getFullYear()}-01-01`) + 1;
}

export interface YearProgress {
  year: number;
  daysInYear: number;
  dayOfYear: number;
  elapsedDays: number;
  remainingDays: number;
  /** Smooth percentage (0-100) including fraction of today elapsed. */
  percent: number;
}

export function getYearProgress(year: number, now: Date = new Date()): YearProgress {
  const start = new Date(year, 0, 1, 0, 0, 0, 0);
  const end = new Date(year + 1, 0, 1, 0, 0, 0, 0);
  const total = end.getTime() - start.getTime();
  const elapsedMs = Math.min(Math.max(now.getTime() - start.getTime(), 0), total);
  const totalDays = daysInYear(year);
  const elapsedDaysFloat = elapsedMs / (24 * 60 * 60 * 1000);
  const completedDays = Math.min(totalDays, Math.floor(elapsedDaysFloat));
  const currentDayOfYear = Math.min(totalDays, completedDays + 1);
  const remainingDays = now.getTime() >= end.getTime() ? 0 : totalDays - currentDayOfYear;
  return {
    year,
    daysInYear: totalDays,
    dayOfYear: now.getTime() < start.getTime() ? 0 : currentDayOfYear,
    elapsedDays: completedDays,
    remainingDays,
    percent: Math.round((elapsedMs / total) * 10000) / 100,
  };
}

export interface WeekInfo {
  week: number;
  totalWeeks: number;
  convention: 'iso' | 'simple';
  label: string;
}

/** ISO-8601 week number: Monday-start, week 1 contains the year's first Thursday. */
export function getISOWeek(key: string): { week: number; weeksInYear: number; isoYear: number } {
  const local = parseDateKey(key);
  if (!local) throw new Error(`Invalid date key: ${key}`);
  // Construct in UTC to perform pure calendar arithmetic.
  const target = new Date(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()));
  // Thursday of the current week determines the ISO week-year.
  const dayNum = target.getUTCDay() || 7; // Sunday -> 7
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const isoYear = target.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);

  // Weeks in an ISO year: 53 if Jan 1 is Thursday, or leap year where Jan 1 is Wednesday.
  const jan1 = new Date(Date.UTC(isoYear, 0, 1)).getUTCDay();
  const weeksInYear = jan1 === 4 || (jan1 === 3 && isLeapYear(isoYear)) ? 53 : 52;

  return { week, weeksInYear, isoYear };
}

/** Simple week: W1 always begins Jan 1, each following week starts after 7 days (aligned to weekStart when desired). */
export function getSimpleWeek(key: string, weekStart: WeekStart = 'monday'): { week: number; totalWeeks: number } {
  const year = yearOf(key);
  const doy = dayOfYear(key);
  const jan1 = parseDateKey(`${year}-01-01`)!;
  const jan1Dow = jan1.getDay(); // 0 Sun .. 6 Sat
  const startOffset = weekStart === 'monday' ? (jan1Dow + 6) % 7 : jan1Dow;
  const week = Math.floor((doy - 1 + startOffset) / 7) + 1;
  const totalWeeks = Math.floor((daysInYear(year) - 1 + startOffset) / 7) + 1;
  return { week, totalWeeks };
}

export function getWeekInfo(key: string, convention: 'iso' | 'simple', weekStart: WeekStart = 'monday'): WeekInfo {
  if (convention === 'iso') {
    const iso = getISOWeek(key);
    return { week: iso.week, totalWeeks: iso.weeksInYear, convention: 'iso', label: `W${iso.week}` };
  }
  const sw = getSimpleWeek(key, weekStart);
  return { week: sw.week, totalWeeks: sw.totalWeeks, convention: 'simple', label: `W${sw.week}` };
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function formatMonthDay(key: string): string {
  const m = Number(key.slice(5, 7)) - 1;
  const d = Number(key.slice(8, 10));
  return `${MONTHS_LONG[m]} ${d}`;
}

export function formatShortDate(key: string): string {
  const m = Number(key.slice(5, 7)) - 1;
  const d = Number(key.slice(8, 10));
  return `${MONTHS_SHORT[m]} ${d}`;
}

export function formatFullDate(key: string): string {
  const dt = parseDateKey(key);
  if (!dt) return key;
  return `${WEEKDAYS_LONG[dt.getDay()]}, ${formatMonthDay(key)}, ${yearOf(key)}`;
}

export function formatWeekday(key: string, long = false): string {
  const dt = parseDateKey(key)!;
  return long ? WEEKDAYS_LONG[dt.getDay()] : WEEKDAYS_SHORT[dt.getDay()];
}

export function getMonthDays(year: number, month1to12: number): string[] {
  const count = new Date(year, month1to12, 0).getDate();
  const out: string[] = [];
  for (let d = 1; d <= count; d++) out.push(`${year}-${pad2(month1to12)}-${pad2(d)}`);
  return out;
}

/** Number of leading blank cells for a month grid given weekStart. */
export function monthLeadingBlanks(year: number, month1to12: number, weekStart: WeekStart): number {
  const dow = new Date(year, month1to12 - 1, 1).getDay(); // 0 Sun..6 Sat
  return weekStart === 'monday' ? (dow + 6) % 7 : dow;
}

export function weekdayOrder(weekStart: WeekStart): string[] {
  return weekStart === 'monday'
    ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
}

export interface SpanCalculation {
  preset: SpanPreset;
  startYear: number;
  endYear: number;
  years: number[];
  label: string;
}

/**
 * Anchor year for the five-years-back / five-years-ahead perspective comparison.
 * On New Year's Eve the current year is effectively over, so we anchor to the year
 * starting tomorrow (e.g. Dec 31, 2026 -> anchor 2027 -> 2022 and 2032), matching Jan 1 seamlessly.
 */
export function getPerspectiveAnchor(now: Date = new Date()): { baseYear: number; isNewYearsEve: boolean } {
  const isNewYearsEve = now.getMonth() === 11 && now.getDate() === 31;
  return { baseYear: now.getFullYear() + (isNewYearsEve ? 1 : 0), isNewYearsEve };
}

export function computeSpan(preset: SpanPreset, customStartYear: number, now: Date = new Date()): SpanCalculation {
  const current = now.getFullYear();
  let startYear: number;
  switch (preset) {
    case 'past-ending-this':
      startYear = current - 4;
      break;
    case 'past-complete':
      startYear = current - 5;
      break;
    case 'next-starting-this':
      startYear = current;
      break;
    case 'next-starting-next':
      startYear = current + 1;
      break;
    case 'custom':
      startYear = Math.min(9999, Math.max(100, Math.round(customStartYear) || current));
      break;
    default:
      startYear = current - 4;
  }
  const endYear = startYear + 4;
  return {
    preset,
    startYear,
    endYear,
    years: [0, 1, 2, 3, 4].map((i) => startYear + i),
    label: `${startYear} – ${endYear}`,
  };
}
