import { describe, it, expect } from 'vitest';
import { DAILY_PROMPTS, getPromptForDate } from '../src/lib/prompts';

describe('recurring daily prompt library', () => {
  it('contains exactly 366 unique MM-DD questions covering every calendar day including Feb 29', () => {
    expect(DAILY_PROMPTS.length).toBe(366);
    const ids = new Set(DAILY_PROMPTS.map((p) => p.id));
    expect(ids.size).toBe(366);
    expect(ids.has('02-29')).toBe(true);
    expect(ids.has('01-01')).toBe(true);
    expect(ids.has('12-31')).toBe(true);

    // Every day of leap year 2024 maps to a valid prompt
    const seen = new Set<string>();
    const start = new Date(Date.UTC(2024, 0, 1));
    for (let i = 0; i < 366; i++) {
      const d = new Date(Date.UTC(2024, 0, 1 + i));
      const key = d.toISOString().slice(0, 10);
      seen.add(key.slice(5));
      expect(getPromptForDate(key)?.text.length).toBeGreaterThan(10);
    }
    expect(seen.size).toBe(366);
    void start;
  });

  it('returns the exact same question on the same month-day every year', () => {
    for (const md of ['01-01', '02-14', '07-04', '09-23', '12-31']) {
      const a = getPromptForDate(`2022-${md}`)?.text;
      const b = getPromptForDate(`2027-${md}`)?.text;
      const c = getPromptForDate(`2035-${md}`)?.text;
      expect(a).toBe(b);
      expect(b).toBe(c);
    }
  });

  it('supports custom rotating prompts deterministically and off mode', () => {
    const custom = ['Question A?', 'Question B?', 'Question C?'];
    const a1 = getPromptForDate('2026-05-10', 'custom', custom)?.text;
    const a2 = getPromptForDate('2027-05-10', 'custom', custom)?.text;
    expect(a1).toBe(a2); // repeats yearly on same date
    expect(custom).toContain(a1);
    expect(getPromptForDate('2026-05-10', 'off')).toBeNull();
  });
});
