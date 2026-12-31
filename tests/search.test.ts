import { describe, it, expect } from 'vitest';
import type { JournalEntry } from '../src/lib/types';
import { fuzzySearchEntries, editDistanceBounded, maxTypoDistance } from '../src/lib/search';
import { sanitizeSettings } from '../src/lib/db';

function entry(id: string, content: string, tags: string[] = []): JournalEntry {
  return {
    id,
    date: '2026-06-15',
    content,
    mood: null,
    tags,
    promptId: null,
    promptText: null,
    createdAt: '2026-06-15T10:00:00.000Z',
    updatedAt: '2026-06-15T10:00:00.000Z',
  };
}

const CORPUS: JournalEntry[] = [
  entry('1', 'Walked by the river with my friend Sam and talked about moving apartments.'),
  entry('2', 'I need to remember to water the plants before leaving for the train.'),
  entry('3', 'Started writing in my journal every morning before work.'),
  entry('4', 'Baked sourdough bread and made soup.'),
];

describe('fuzzy typo-tolerant search', () => {
  it('finds entries despite transposition typos ("freind" -> "friend")', () => {
    const res = fuzzySearchEntries(CORPUS, 'freind');
    expect(res.length).toBe(1);
    expect(res[0].entry.id).toBe('1');
    expect(res[0].matchedTerms).toContain('friend');
  });

  it('finds missing-letter typos ("rember" -> "remember", "jurnal" -> "journal")', () => {
    expect(fuzzySearchEntries(CORPUS, 'jurnal')[0]?.entry.id).toBe('3');
    const rember = fuzzySearchEntries(CORPUS, 'rember');
    expect(rember.some((r) => r.entry.id === '2' || r.matchedTerms.includes('remember'))).toBe(true);
    expect(rember.some((r) => r.matchedTerms.includes('remember'))).toBe(true);
  });

  it('ranks exact phrase matches above fuzzy matches and returns matched words to highlight', () => {
    const res = fuzzySearchEntries(CORPUS, 'river friend');
    expect(res[0].entry.id).toBe('1');
    expect(res[0].score).toBeGreaterThanOrEqual(200);
    expect(fuzzySearchEntries(CORPUS, 'river with my friend')[0].score).toBeGreaterThan(200);
    const exact = fuzzySearchEntries(CORPUS, 'river');
    expect(exact[0].matchedTerms).toContain('river');
  });

  it('uses AND semantics across multiple tokens and returns empty for unrelated queries', () => {
    const res = fuzzySearchEntries(CORPUS, 'friend river');
    expect(res.length).toBe(1);
    expect(fuzzySearchEntries(CORPUS, 'xylophone quantum')).toEqual([]);
  });

  it('handles Damerau-Levenshtein transpositions and distance bounds accurately', () => {
    expect(editDistanceBounded('freind', 'friend', 2)).toBe(1);
    expect(editDistanceBounded('teh', 'the', 1)).toBe(1);
    expect(maxTypoDistance('cat')).toBe(1);
    expect(maxTypoDistance('journal')).toBe(2);
  });
});

describe('journal title rename fix', () => {
  it('preserves spaces and empty strings in journalTitle so controlled input never fights typing', () => {
    expect(sanitizeSettings({ journalTitle: 'My ' }).journalTitle).toBe('My ');
    expect(sanitizeSettings({ journalTitle: 'My New Journal' }).journalTitle).toBe('My New Journal');
    expect(sanitizeSettings({ journalTitle: '' }).journalTitle).toBe('');
    expect(sanitizeSettings({}).journalTitle).toBe('My Five-Year Journal'); // default only when absent
  });
});
