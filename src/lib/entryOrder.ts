import type { JournalEntry } from './types';

/**
 * Sorts entries newest-first (most recently added by createdAt on top, tie-broken by id desc
 * so simultaneous saves have a deterministic order). Never mutates the input array.
 */
export function sortEntriesNewestFirst(entries: readonly JournalEntry[]): JournalEntry[] {
  return [...entries].sort((a, b) => {
    const byCreated = (b.createdAt || '').localeCompare(a.createdAt || '');
    if (byCreated !== 0) return byCreated;
    return (b.id || '').localeCompare(a.id || '');
  });
}
