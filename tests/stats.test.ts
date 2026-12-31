import { describe, it, expect } from 'vitest';
import type { JournalEntry } from '../src/lib/types';
import {
  buildHeatmap,
  calculateStreaks,
  computeSpanProgress,
  computeTagFrequency,
  countWords,
  totalWords,
} from '../src/lib/stats';

function entry(date: string, content = 'A nice day', extra: Partial<JournalEntry> = {}): JournalEntry {
  return {
    id: extra.id || `e-${date}-${Math.random()}`,
    date,
    content,
    mood: null,
    tags: [],
    promptId: null,
    promptText: null,
    createdAt: '2026-01-01T12:00:00.000Z',
    updatedAt: '2026-01-01T12:00:00.000Z',
    ...extra,
  };
}

describe('stats & streaks', () => {
  it('counts words with Unicode-safe whitespace handling', () => {
    expect(countWords('  one   two\nthree\t')).toBe(3);
    expect(countWords('   ')).toBe(0);
    expect(countWords('café — naïve')).toBe(3);
  });

  it('calculates current and longest streaks with same-day grace rule', () => {
    const entries = [
      entry('2026-03-01'),
      entry('2026-03-02'),
      entry('2026-03-03'),
      entry('2026-03-04'),
      // gap on 03-05
      entry('2026-03-06'),
      entry('2026-03-07'),
    ];
    // Yesterday written, today not yet written -> streak preserved at 2, writtenToday false
    const s1 = calculateStreaks(entries, '2026-03-08');
    expect(s1.currentStreak).toBe(2);
    expect(s1.writtenToday).toBe(false);
    expect(s1.longestStreak).toBe(4);
    expect(s1.totalDaysWritten).toBe(6);

    // Today also written -> streak 3, writtenToday true
    const s2 = calculateStreaks([...entries, entry('2026-03-08')], '2026-03-08');
    expect(s2.currentStreak).toBe(3);
    expect(s2.writtenToday).toBe(true);

    // Multiple entries on same day count once
    const s3 = calculateStreaks([entry('2026-03-08'), entry('2026-03-08'), entry('2026-03-07')], '2026-03-08');
    expect(s3.currentStreak).toBe(2);
    expect(s3.longestStreak).toBe(2);
    expect(s3.totalDaysWritten).toBe(2);
  });

  it('never counts future notes toward streaks or totals of written past days', () => {
    const entries = [entry('2026-03-06'), entry('2026-03-07'), entry('2027-03-08', 'Dear future me')];
    const s = calculateStreaks(entries, '2026-03-08');
    expect(s.currentStreak).toBe(2);
    expect(s.totalDaysWritten).toBe(2);
    expect(s.totalEntries).toBe(2);
  });

  it('returns zero streak when both today and yesterday are unwritten', () => {
    const s = calculateStreaks([entry('2026-03-01')], '2026-03-10');
    expect(s.currentStreak).toBe(0);
    expect(s.longestStreak).toBe(1);
  });

  it('builds heatmap grids aligned to weekStart with accurate level buckets', () => {
    const today = '2026-03-31';
    const entries = [
      entry('2026-03-30', 'one two three'), // 3 words -> level 1 in words metric
      entry('2026-03-29', 'word '.repeat(200).trim()), // 200 words -> level 3 in words metric
      entry('2026-04-01', 'future entry'), // outside range endDate = today
    ];
    const { weeks } = buildHeatmap(entries, '2026-03-01', today, 'monday', 'words', today);
    // Grid starts on Monday on or before March 1, 2026 (Mar 1 2026 is Sunday -> grid starts Feb 23)
    expect(weeks[0].days[0].date).toBe('2026-02-23');
    expect(weeks[0].days[0].inRange).toBe(false);

    const flat = weeks.flatMap((w) => w.days);
    const mar29 = flat.find((d) => d.date === '2026-03-29')!;
    const mar30 = flat.find((d) => d.date === '2026-03-30')!;
    expect(mar29.level).toBe(3);
    expect(mar29.words).toBe(200);
    expect(mar30.level).toBe(1);
    expect(mar30.inRange).toBe(true);
  });

  it('computes five-year span progress states', () => {
    const entries = [entry('2026-02-10'), entry('2024-05-01'), entry('2030-01-01')];
    const active = computeSpanProgress(2026, entries, '2026-07-02');
    expect(active.status).toBe('active');
    expect(active.activeYearOfFive).toBe(1);
    expect(active.daysWrittenInSpan).toBe(2); // 2024 outside span, 2026 & 2030 inside span

    const upcoming = computeSpanProgress(2030, entries, '2026-07-02');
    expect(upcoming.status).toBe('upcoming');
    expect(upcoming.percent).toBe(0);

    const completed = computeSpanProgress(2020, entries, '2026-07-02');
    expect(completed.status).toBe('completed');
    expect(completed.percent).toBe(100);
  });

  it('aggregates tag frequencies and total words ignoring blank entries', () => {
    const list = [
      entry('2026-01-01', 'hello world', { tags: ['Family', 'Joy'] }),
      entry('2026-01-02', 'second day', { tags: ['family', ''] }),
      entry('2026-01-03', '   ', { tags: ['family'] }),
    ];
    expect(totalWords(list)).toBe(4);
    const tags = computeTagFrequency(list);
    expect(tags[0]).toEqual(['family', 2]);
  });
});
