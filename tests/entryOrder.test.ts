import { describe, expect, it } from 'vitest';
import { sortEntriesNewestFirst } from '../src/lib/entryOrder';
import { DEFAULT_JOURNAL_SETTINGS, sanitizeSettings } from '../src/lib/db';
import { computeSpan } from '../src/lib/date';
import type { JournalEntry } from '../src/lib/types';

function entry(id: string, createdAt: string, content = 'note'): JournalEntry {
  return { id, date: '2027-01-01', content, mood: null, tags: [], promptId: null, promptText: null, createdAt, updatedAt: createdAt };
}

describe('default start-year span', () => {
  it('defaults to starting this year so current year is Year 1', () => {
    expect(DEFAULT_JOURNAL_SETTINGS.spanPreset).toBe('next-starting-this');
    const now = new Date('2027-01-01T12:00:00');
    const span = computeSpan(DEFAULT_JOURNAL_SETTINGS.spanPreset, DEFAULT_JOURNAL_SETTINGS.customStartYear, now);
    expect(span.years).toEqual([2027, 2028, 2029, 2030, 2031]);
    expect(span.years[0]).toBe(now.getFullYear());
  });

  it('keeps explicit user span choices intact in sanitizeSettings', () => {
    const s = sanitizeSettings({ spanPreset: 'past-ending-this' });
    expect(s.spanPreset).toBe('past-ending-this');
  });
});

describe('sortEntriesNewestFirst', () => {
  it('puts most recently added entries first and leaves the input array untouched', () => {
    const oldest = entry('a', '2027-01-01T08:00:00.000Z', 'morning');
    const middle = entry('b', '2027-01-01T12:00:00.000Z', 'lunch');
    const newest = entry('c', '2027-01-01T20:00:00.000Z', 'evening');
    const input = [oldest, middle, newest];
    const sorted = sortEntriesNewestFirst(input);
    expect(sorted.map((e) => e.content)).toEqual(['evening', 'lunch', 'morning']);
    expect(input.map((e) => e.content)).toEqual(['morning', 'lunch', 'evening']);
  });

  it('breaks identical createdAt timestamps deterministically by id descending', () => {
    const t = '2027-01-01T12:00:00.000Z';
    const sorted = sortEntriesNewestFirst([entry('id-1', t), entry('id-3', t), entry('id-2', t)]);
    expect(sorted.map((e) => e.id)).toEqual(['id-3', 'id-2', 'id-1']);
  });

  it('handles empty and single-element lists safely', () => {
    expect(sortEntriesNewestFirst([])).toEqual([]);
    expect(sortEntriesNewestFirst([entry('x', '2027-01-01T00:00:00.000Z')])).toHaveLength(1);
  });
});
