import { describe, expect, it } from 'vitest';
import { computeMoodLandscape } from '../src/lib/stats';
import type { JournalEntry } from '../src/lib/types';

function e(date: string, mood: number | null, content = 'entry'): JournalEntry {
  return {
    id: `${date}-${mood}-${content}`,
    date,
    content,
    mood,
    tags: [],
    promptId: null,
    promptText: null,
    createdAt: `${date}T10:00:00.000Z`,
    updatedAt: `${date}T10:00:00.000Z`,
  };
}

describe('computeMoodLandscape', () => {
  it('computes per-day average mood levels and keeps unrated written days distinct from empty days', () => {
    const entries = [
      e('2027-01-02', 4),
      e('2027-01-02', 5), // avg 4.5 -> level 5 (Bright)
      e('2027-01-03', null), // wrote without mood -> level null, entryCount 1
    ];
    const res = computeMoodLandscape(entries, '2027-01-01', '2027-01-07', '2026-12-25', '2026-12-31');

    expect(res.byDate.get('2027-01-01')).toBeUndefined(); // no entry that day
    expect(res.byDate.get('2027-01-02')?.level).toBe(5);
    expect(res.byDate.get('2027-01-02')?.avgMood).toBe(4.5);
    expect(res.byDate.get('2027-01-02')?.moodCount).toBe(2);
    expect(res.byDate.get('2027-01-03')?.level).toBeNull();
    expect(res.byDate.get('2027-01-03')?.entryCount).toBe(1);
  });

  it('computes window average, previous-period delta, and okay-or-better share from mood-logged entries only', () => {
    const entries = [
      // Previous equal-length window (2027-01-01..02): avg (1+2)/2 = 1.5
      e('2027-01-01', 1),
      e('2027-01-02', 2),
      e('2027-01-02', null), // unrated — ignored in mood averages
      // Current window (2027-01-03..04): avg (4+5)/2 = 4.5, 100% >= 3
      e('2027-01-03', 4),
      e('2027-01-04', 5),
      e('2027-01-04', null),
    ];
    const res = computeMoodLandscape(entries, '2027-01-03', '2027-01-04', '2027-01-01', '2027-01-02');
    expect(res.avgMood).toBe(4.5);
    expect(res.ratedEntries).toBe(2);
    expect(res.prevAvgMood).toBe(1.5);
    expect(res.delta).toBe(3);
    expect(res.okayOrBetterPct).toBe(100);
    expect(res.daysWithMood).toBe(2);
  });

  it('returns null averages/delta and 0 unrated impact when no moods are logged', () => {
    const res = computeMoodLandscape([e('2027-01-03', null)], '2027-01-03', '2027-01-04', '2027-01-01', '2027-01-02');
    expect(res.avgMood).toBeNull();
    expect(res.prevAvgMood).toBeNull();
    expect(res.delta).toBeNull();
    expect(res.okayOrBetterPct).toBeNull();
    expect(res.daysWithMood).toBe(0);
  });

  it('never counts blank entries or future/outside days in window averages', () => {
    const entries = [
      e('2027-01-03', 5, '   '),
      e('2027-01-10', 1),
      e('2027-01-03', 3),
    ];
    const res = computeMoodLandscape(entries, '2027-01-03', '2027-01-04', '2027-01-01', '2027-01-02');
    expect(res.avgMood).toBe(3);
    expect(res.byDate.get('2027-01-03')?.entryCount).toBe(1);
  });
});
