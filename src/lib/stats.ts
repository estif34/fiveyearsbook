import type { JournalEntry, WeekStart } from './types';
import { addDays, dayOfYear, daysInYear, diffDays, parseDateKey } from './date';

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/u).length;
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  totalDaysWritten: number;
  totalEntries: number;
  writtenToday: boolean;
  lastEntryDate: string | null;
}

/**
 * Streaks only count entries dated on or before `today`.
 * Future notes / letters to future self never inflate (or break) reflection streaks.
 */
export function calculateStreaks(entries: JournalEntry[], today: string): StreakStats {
  const pastDates = new Set<string>();
  for (const e of entries) {
    if (e.content.trim().length > 0 && e.date <= today) pastDates.add(e.date);
  }
  const sorted = Array.from(pastDates).sort();
  let longestStreak = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    if (prev && diffDays(d, prev) === 1) run += 1;
    else run = 1;
    longestStreak = Math.max(longestStreak, run);
    prev = d;
  }

  let currentStreak = 0;
  let cursor = pastDates.has(today) ? today : addDays(today, -1);
  while (pastDates.has(cursor)) {
    currentStreak += 1;
    cursor = addDays(cursor, -1);
  }

  return {
    currentStreak,
    longestStreak,
    totalDaysWritten: sorted.length,
    totalEntries: entries.filter((e) => e.content.trim().length > 0 && e.date <= today).length,
    writtenToday: pastDates.has(today),
    lastEntryDate: sorted.length ? sorted[sorted.length - 1] : null,
  };
}

export interface HeatmapDay {
  date: string;
  entries: number;
  words: number;
  level: 0 | 1 | 2 | 3 | 4;
  isFuture: boolean;
  isToday: boolean;
  inRange: boolean;
}

export interface HeatmapWeek {
  days: HeatmapDay[];
}

/**
 * Build a GitHub-style heatmap grid whose columns are weeks.
 * Range starts on the week-start day on or before `startDate` and ends on `endDate`.
 */
export function buildHeatmap(
  entries: JournalEntry[],
  startDate: string,
  endDate: string,
  weekStart: WeekStart,
  metric: 'activity' | 'words' = 'activity',
  today: string = endDate,
): { weeks: HeatmapWeek[]; monthLabels: { label: string; colIndex: number }[]; maxWords: number } {
  const byDate = new Map<string, { entries: number; words: number }>();
  for (const e of entries) {
    if (!e.content.trim()) continue;
    const cur = byDate.get(e.date) || { entries: 0, words: 0 };
    cur.entries += 1;
    cur.words += countWords(e.content);
    byDate.set(e.date, cur);
  }

  const startDt = parseDateKey(startDate)!;
  const dow = startDt.getDay();
  const back = weekStart === 'monday' ? (dow + 6) % 7 : dow;
  const gridStart = addDays(startDate, -back);

  const weeks: HeatmapWeek[] = [];
  const monthLabels: { label: string; colIndex: number }[] = [];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  let cursor = gridStart;
  let lastLabeledMonth = -1;
  while (cursor <= endDate || (weeks.length === 0 && cursor <= endDate)) {
    const colIndex = weeks.length;
    const days: HeatmapDay[] = [];
    let firstInRangeMonth = -1;
    for (let i = 0; i < 7; i++) {
      const d = cursor;
      const rec = byDate.get(d) || { entries: 0, words: 0 };
      const inRange = d >= startDate && d <= endDate;
      const isFuture = d > endDate;
      const level: 0 | 1 | 2 | 3 | 4 =
        rec.entries === 0
          ? 0
          : metric === 'words'
            ? rec.words >= 300
              ? 4
              : rec.words >= 150
                ? 3
                : rec.words >= 50
                  ? 2
                  : 1
            : rec.entries >= 4
              ? 4
              : rec.entries >= 3
                ? 3
                : rec.entries === 2
                  ? 2
                  : 1;
      days.push({
        date: d,
        entries: inRange ? rec.entries : 0,
        words: inRange ? rec.words : 0,
        level: inRange ? level : 0,
        isFuture: d > today,
        isToday: d === today,
        inRange,
      });
      if (inRange && firstInRangeMonth === -1) {
        firstInRangeMonth = Number(d.slice(5, 7)) - 1;
      }
      if (d > endDate && i >= 6) break;
      cursor = addDays(cursor, 1);
    }
    if (firstInRangeMonth !== -1 && firstInRangeMonth !== lastLabeledMonth) {
      monthLabels.push({ label: MONTHS[firstInRangeMonth], colIndex });
      lastLabeledMonth = firstInRangeMonth;
    }
    weeks.push({ days });
    if (cursor > endDate) break;
    // Safety guard against infinite loops.
    if (weeks.length > 200) break;
  }

  let maxWords = 0;
  for (const w of weeks) for (const d of w.days) if (d.inRange) maxWords = Math.max(maxWords, d.words);

  return { weeks, monthLabels, maxWords };
}

function isFutureOrOut(date: string, endDate: string): boolean {
  return date > endDate;
}

export interface YearBreakdown {
  year: number;
  entries: number;
  daysWritten: number;
  words: number;
  avgWordsPerDay: number;
}

export function entriesByYear(entries: JournalEntry[]): Map<number, JournalEntry[]> {
  const map = new Map<number, JournalEntry[]>();
  for (const e of entries) {
    if (!e.content.trim()) continue;
    const y = Number(e.date.slice(0, 4));
    const list = map.get(y) || [];
    list.push(e);
    map.set(y, list);
  }
  for (const list of map.values()) list.sort((a, b) => (a.date < b.date ? 1 : -1));
  return map;
}

export function computeYearBreakdown(entries: JournalEntry[], years: number[]): YearBreakdown[] {
  return years.map((year) => {
    let count = 0;
    const days = new Set<string>();
    let words = 0;
    for (const e of entries) {
      if (!e.content.trim() || !e.date.startsWith(`${year}-`)) continue;
      count += 1;
      days.add(e.date);
      words += countWords(e.content);
    }
    return {
      year,
      entries: count,
      daysWritten: days.size,
      words,
      avgWordsPerDay: days.size ? Math.round(words / days.size) : 0,
    };
  });
}

export function computeTagFrequency(entries: JournalEntry[], limit = 12): [string, number][] {
  const counts = new Map<string, number>();
  for (const e of entries) {
    if (!e.content.trim()) continue;
    for (const raw of e.tags) {
      const t = raw.trim().toLowerCase();
      if (!t) continue;
      counts.set(t, (counts.get(t) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit);
}

export function computeMoodDistribution(entries: JournalEntry[]): { mood: number; count: number }[] {
  const out = [1, 2, 3, 4, 5].map((mood) => ({ mood, count: 0 }));
  for (const e of entries) {
    if (!e.content.trim() || e.mood == null) continue;
    if (e.mood >= 1 && e.mood <= 5) out[e.mood - 1].count += 1;
  }
  return out;
}

export interface MoodDaySummary {
  date: string;
  /** Rounded average mood 1..5 for days with at least one mood logged, otherwise null. */
  level: number | null;
  avgMood: number | null;
  moodCount: number;
  entryCount: number;
}

export interface MoodLandscapeStats {
  byDate: Map<string, MoodDaySummary>;
  avgMood: number | null;
  ratedEntries: number;
  prevAvgMood: number | null;
  delta: number | null;
  okayOrBetterPct: number | null;
  daysWithMood: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Per-day and window mood aggregates for the Mood heatmap.
 * Never includes future entries outside [startDate, endDate] in window averages.
 */
export function computeMoodLandscape(
  entries: JournalEntry[],
  startDate: string,
  endDate: string,
  prevStartDate: string,
  prevEndDate: string,
): MoodLandscapeStats {
  const dayEntries = new Map<string, JournalEntry[]>();
  let curSum = 0;
  let curRated = 0;
  let curOkayPlus = 0;
  let prevSum = 0;
  let prevRated = 0;
  const daysWithMoodSet = new Set<string>();

  for (const e of entries) {
    if (!e.content.trim()) continue;
    const mood = e.mood !== null && e.mood >= 1 && e.mood <= 5 ? e.mood : null;

    if (e.date >= startDate && e.date <= endDate) {
      const list = dayEntries.get(e.date) || [];
      list.push(e);
      dayEntries.set(e.date, list);
      if (mood !== null) {
        curSum += mood;
        curRated += 1;
        if (mood >= 3) curOkayPlus += 1;
        daysWithMoodSet.add(e.date);
      }
    } else if (e.date >= prevStartDate && e.date <= prevEndDate) {
      if (mood !== null) {
        prevSum += mood;
        prevRated += 1;
      }
    }
  }

  const byDate = new Map<string, MoodDaySummary>();
  for (const [date, list] of dayEntries) {
    let mSum = 0;
    let mCount = 0;
    for (const e of list) {
      if (e.mood !== null && e.mood >= 1 && e.mood <= 5) {
        mSum += e.mood;
        mCount += 1;
      }
    }
    const avg = mCount > 0 ? mSum / mCount : null;
    const level = avg !== null ? Math.max(1, Math.min(5, Math.round(avg))) : null;
    byDate.set(date, { date, level, avgMood: avg !== null ? round2(avg) : null, moodCount: mCount, entryCount: list.length });
  }

  const avgMood = curRated > 0 ? round2(curSum / curRated) : null;
  const prevAvgMood = prevRated > 0 ? round2(prevSum / prevRated) : null;
  const delta = avgMood !== null && prevAvgMood !== null ? round2(avgMood - prevAvgMood) : null;

  return {
    byDate,
    avgMood,
    ratedEntries: curRated,
    prevAvgMood,
    delta,
    okayOrBetterPct: curRated > 0 ? Math.round((curOkayPlus / curRated) * 100) : null,
    daysWithMood: daysWithMoodSet.size,
  };
}

export function computeWeekdayRhythm(entries: JournalEntry[]): { day: number; label: string; count: number }[] {
  const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const e of entries) {
    if (!e.content.trim()) continue;
    const d = parseDateKey(e.date);
    if (d) counts[d.getDay()] += 1;
  }
  return labels.map((label, day) => ({ day, label, count: counts[day] }));
}

export function computeMonthRhythm(entries: JournalEntry[], year: number): number[] {
  const months = Array(12).fill(0) as number[];
  for (const e of entries) {
    if (!e.content.trim() || !e.date.startsWith(`${year}-`)) continue;
    const m = Number(e.date.slice(5, 7));
    if (m >= 1 && m <= 12) months[m - 1] += 1;
  }
  return months;
}

export function totalWords(entries: JournalEntry[]): number {
  let sum = 0;
  for (const e of entries) if (e.content.trim()) sum += countWords(e.content);
  return sum;
}

export interface SpanProgress {
  startYear: number;
  endYear: number;
  label: string;
  status: 'upcoming' | 'active' | 'completed';
  /** 1..5 when active, 0 when upcoming, 5 when completed. */
  activeYearOfFive: number;
  percent: number;
  daysWrittenInSpan: number;
}

export function computeSpanProgress(startYear: number, entries: JournalEntry[], today: string): SpanProgress {
  const endYear = startYear + 4;
  const startKey = `${startYear}-01-01`;
  const endKey = `${endYear}-12-31`;
  const totalDays = diffDays(endKey, startKey) + 1;
  const spanDays = new Set<string>();
  for (const e of entries) {
    if (e.content.trim() && e.date >= startKey && e.date <= endKey) spanDays.add(e.date);
  }
  if (today < startKey) {
    return {
      startYear,
      endYear,
      label: `${startYear} – ${endYear}`,
      status: 'upcoming',
      activeYearOfFive: 0,
      percent: 0,
      daysWrittenInSpan: spanDays.size,
    };
  }
  if (today > endKey) {
    return {
      startYear,
      endYear,
      label: `${startYear} – ${endYear}`,
      status: 'completed',
      activeYearOfFive: 5,
      percent: 100,
      daysWrittenInSpan: spanDays.size,
    };
  }
  const elapsed = diffDays(today, startKey) + 1;
  const currentYear = Number(today.slice(0, 4));
  return {
    startYear,
    endYear,
    label: `${startYear} – ${endYear}`,
    status: 'active',
    activeYearOfFive: currentYear - startYear + 1,
    percent: Math.round((elapsed / totalDays) * 1000) / 10,
    daysWrittenInSpan: spanDays.size,
  };
}

export { dayOfYear, daysInYear };
