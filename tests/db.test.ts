import { describe, it, expect } from 'vitest';
import { JournalDatabase, normalizeTags, sanitizeSettings } from '../src/lib/db';
import { getSqlJs } from '../src/lib/sql';

describe('JournalDatabase (real SQLite via sql.js WASM)', () => {
  it('creates schema, stores and retrieves entries, and persists across binary export/open', async () => {
    const db = await JournalDatabase.createEmpty();
    const saved = db.saveEntry({ date: '2026-01-15', content: '  Hello five years  ', mood: 4, tags: ['#Family', 'joy', 'joy'] });
    expect(saved).not.toBeNull();
    expect(saved!.content).toBe('  Hello five years  ');
    expect(saved!.tags).toEqual(['family', 'joy']);
    expect(saved!.mood).toBe(4);

    const bytes = db.exportBytes();
    expect(new TextDecoder().decode(bytes.slice(0, 15))).toBe('SQLite format 3');
    db.close();

    const reopened = await JournalDatabase.fromBytes(bytes);
    const all = reopened.getAllEntries();
    expect(all.length).toBe(1);
    expect(all[0].content).toBe('  Hello five years  ');
    expect(all[0].tags).toEqual(['family', 'joy']);

    // Verify PRAGMA user_version is set
    const versionRows = reopened.db.exec('PRAGMA user_version;');
    expect(Number(versionRows[0].values[0][0])).toBe(1);
    reopened.close();
  });

  it('validates dates, handles empty content semantics, and updates existing entries', async () => {
    const db = await JournalDatabase.createEmpty();
    expect(() => db.saveEntry({ date: '2026-02-30', content: 'impossible date' })).toThrow();

    // Empty content on a non-existent entry is a no-op
    expect(db.saveEntry({ date: '2026-01-10', content: '   ' })).toBeNull();
    expect(db.getAllEntries().length).toBe(0);

    const first = db.saveEntry({ date: '2026-01-10', content: 'First version' })!;
    const updated = db.saveEntry({ id: first.id, date: '2026-01-10', content: 'Edited version' })!;
    expect(updated.id).toBe(first.id);
    expect(updated.createdAt).toBe(first.createdAt);
    expect(updated.content).toBe('Edited version');
    expect(db.getEntriesByDate('2026-01-10').length).toBe(1);

    // Saving empty string over existing entry deletes it
    expect(db.saveEntry({ id: first.id, date: '2026-01-10', content: '' })).toBeNull();
    expect(db.getAllEntries().length).toBe(0);
    db.close();
  });

  it('supports multiple distinct entries on the same day and settings persistence', async () => {
    const db = await JournalDatabase.createEmpty();
    db.saveEntry({ date: '2026-05-05', content: 'Morning coffee thought' });
    db.saveEntry({ date: '2026-05-05', content: 'Evening reflection' });
    expect(db.getEntriesByDate('2026-05-05').length).toBe(2);

    db.saveSettings({ spanPreset: 'next-starting-this', customStartYear: 2030, promptMode: 'off' });
    const bytes = db.exportBytes();
    db.close();
    const r = await JournalDatabase.fromBytes(bytes);
    expect(r.getSettings().spanPreset).toBe('next-starting-this');
    expect(r.getSettings().promptMode).toBe('off');
    expect(r.getEntriesByDate('2026-05-05').length).toBe(2);
    r.close();
  });

  it('rejects non-SQLite files and foreign SQLite databases cleanly', async () => {
    await expect(JournalDatabase.fromBytes(new TextEncoder().encode('x'.repeat(256)))).rejects.toThrow(/not a SQLite/i);

    // A valid SQLite database that lacks Fiveyearsbook's meta/entries tables
    const SQL = await getSqlJs();
    const foreign = new SQL.Database();
    foreign.run('CREATE TABLE customers (name TEXT); INSERT INTO customers VALUES (\'Alice\');');
    const bytes = foreign.export();
    foreign.close();
    await expect(JournalDatabase.fromBytes(bytes)).rejects.toThrow(/not a Fiveyearsbook journal/i);
  });

  it('merges intelligently: newer updatedAt wins, duplicates skipped, IDs preserved for unclaimed new entries', async () => {
    const db = await JournalDatabase.createEmpty();
    const base = db.saveEntry({ date: '2026-01-01', content: 'Original thought' })!;
    const newerStamp = new Date(Date.parse(base.updatedAt) + 10_000).toISOString();

    // 1. Older incoming version with same ID is skipped
    const olderSummary = db.mergeEntries([{ ...base, content: 'Stale edit', updatedAt: '2000-01-01T00:00:00.000Z' }]);
    expect(olderSummary.skipped).toBe(1);
    expect(db.getEntryById(base.id)!.content).toBe('Original thought');

    // 2. Newer incoming version with same ID updates content
    const newerSummary = db.mergeEntries([{ ...base, content: 'Fresh edit', updatedAt: newerStamp }]);
    expect(newerSummary.updated).toBe(1);
    expect(db.getEntryById(base.id)!.content).toBe('Fresh edit');

    // 3. Different ID but identical date + current content is deduplicated
    const dupSummary = db.mergeEntries([{ ...base, id: 'different-uuid', content: 'Fresh edit', updatedAt: newerStamp }]);
    expect(dupSummary.skipped).toBe(1);
    expect(db.getEntryById('different-uuid')).toBeNull();
    expect(db.getAllEntries().length).toBe(1);

    // 4. New entry preserves its incoming ID (so fyb-sample- IDs stay removable)
    const sampleSummary = db.mergeEntries([
      { ...base, id: 'fyb-sample-2026-02-02-abc', date: '2026-02-02', content: 'Sample memory' },
    ]);
    expect(sampleSummary.added).toBe(1);
    expect(db.getEntryById('fyb-sample-2026-02-02-abc')).not.toBeNull();

    // 5. Re-importing merge twice is idempotent
    const again = db.mergeEntries([
      { ...base, id: 'fyb-sample-2026-02-02-abc', date: '2026-02-02', content: 'Sample memory' },
    ]);
    expect(again.skipped).toBe(1);
    expect(db.getAllEntries().length).toBe(2);
    db.close();
  });

  it('replaceAllData swaps entries and settings transactionally', async () => {
    const db = await JournalDatabase.createEmpty();
    db.saveEntry({ date: '2026-01-01', content: 'Old life' });
    db.replaceAllData(
      [
        {
          id: 'new-1',
          date: '2025-05-05',
          content: 'Imported life',
          mood: 5,
          tags: ['imported'],
          promptId: null,
          promptText: null,
          createdAt: '2025-05-05T10:00:00.000Z',
          updatedAt: '2025-05-05T10:00:00.000Z',
        },
      ],
      sanitizeSettings({ spanPreset: 'custom', customStartYear: 2025 }),
    );
    expect(db.getAllEntries().length).toBe(1);
    expect(db.getAllEntries()[0].date).toBe('2025-05-05');
    expect(db.getSettings().customStartYear).toBe(2025);
    db.close();
  });

  it('normalizes and sanitizes tags and settings defensively', () => {
    expect(normalizeTags(['#My Tag', 'my tag', '  ', 123, 'UPPER'])).toEqual(['my-tag', 'upper']);
    const s = sanitizeSettings({ spanPreset: 'bogus' as never, customStartYear: -50, customPrompts: ['ok', 123 as never] });
    expect(s.spanPreset).toBe('next-starting-this');
    expect(sanitizeSettings({ spanPreset: 'past-complete' as never }).spanPreset).toBe('next-starting-this');
    expect(sanitizeSettings({ spanPreset: 'next-starting-next' as never }).spanPreset).toBe('next-starting-this');
    expect(s.customStartYear).toBe(100);
    expect(s.customPrompts).toEqual(['ok']);
  });
});
