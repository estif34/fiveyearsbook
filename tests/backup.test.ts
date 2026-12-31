import { describe, it, expect } from 'vitest';
import { strFromU8, unzipSync, zipSync, strToU8 } from 'fflate';
import {
  createBackupZip,
  createJsonBackup,
  createMarkdownArchive,
  parseJsonBackup,
  peekBackupEncryption,
  previewBackupArchive,
  readBackupArchive,
} from '../src/lib/backup';
import { JournalDatabase } from '../src/lib/db';

async function sampleDb() {
  const db = await JournalDatabase.createEmpty();
  db.saveEntry({ date: '2024-02-29', content: 'Leap day memory!', tags: ['leap'], mood: 5, promptText: 'Rare days?' });
  db.saveEntry({ date: '2025-12-31', content: 'End of year reflection', tags: ['reflection'] });
  db.saveEntry({ date: '2030-01-01', content: 'Hello future self', tags: ['future'] });
  db.saveSettings({ spanPreset: 'past-ending-this', customStartYear: 2024 });
  return db;
}

describe('Actual Budget style SQLite .zip backups', () => {
  it('creates a zip containing manifest.json, README.txt, and a valid SQLite database with matching checksum', async () => {
    const db = await sampleDb();
    const zipBytes = await createBackupZip(db.exportBytes(), 3, { min: '2024-02-29', max: '2030-01-01' });
    const files = unzipSync(zipBytes);
    expect(Object.keys(files).sort()).toEqual(['README.txt', 'fiveyearsbook.sqlite', 'manifest.json']);

    const manifest = JSON.parse(strFromU8(files['manifest.json']));
    expect(manifest.format).toBe('fiveyearsbook-backup');
    expect(manifest.formatVersion).toBe(1);
    expect(manifest.encrypted).toBe(false);
    expect(manifest.entryCount).toBe(3);
    expect(manifest.files.checksumSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(strFromU8(files['README.txt'])).toContain('sqlite3');

    expect(peekBackupEncryption(zipBytes)).toEqual({ isArchive: true, encrypted: false });

    const restored = await readBackupArchive(zipBytes);
    expect(restored.getAllEntries().length).toBe(3);
    expect(restored.getSettings().customStartYear).toBe(2024);
    expect(restored.getEntriesByDate('2024-02-29')[0].promptText).toBe('Rare days?');
    restored.close();
    db.close();
  });

  it('supports password-encrypted backups: correct password works, wrong password and missing password fail cleanly', async () => {
    const db = await sampleDb();
    const zipBytes = await createBackupZip(db.exportBytes(), 3, { min: '2024-02-29', max: '2030-01-01' }, 'correct-horse-battery');
    expect(peekBackupEncryption(zipBytes)).toEqual({ isArchive: true, encrypted: true });

    const files = unzipSync(zipBytes);
    expect(files['fiveyearsbook.sqlite']).toBeUndefined();
    expect(files['fiveyearsbook.sqlite.enc']).toBeDefined();
    // Plaintext entry content must NOT appear anywhere in the encrypted ciphertext
    expect(Buffer.from(files['fiveyearsbook.sqlite.enc']).includes('Leap day memory')).toBe(false);

    const okPreview = await previewBackupArchive(zipBytes, 'correct-horse-battery');
    expect(okPreview.entries.length).toBe(3);
    expect(okPreview.encrypted).toBe(true);
    expect(okPreview.dateRange).toEqual({ min: '2024-02-29', max: '2030-01-01' });

    await expect(previewBackupArchive(zipBytes, 'wrong-password')).rejects.toThrow(/Incorrect password or damaged encrypted backup/);
    await expect(previewBackupArchive(zipBytes)).rejects.toThrow(/password-protected/);
    db.close();
  });

  it('detects checksum tampering when the sqlite payload is modified', async () => {
    const db = await sampleDb();
    const zipBytes = await createBackupZip(db.exportBytes(), 3, { min: '2024-02-29', max: '2030-01-01' });
    const files = unzipSync(zipBytes);

    // Flip a byte deep inside the SQLite file without breaking zip structure
    const dbCopy = new Uint8Array(files['fiveyearsbook.sqlite']);
    dbCopy[500] ^= 0xff;
    const tamperedZip = zipSync({
      'manifest.json': files['manifest.json'],
      'fiveyearsbook.sqlite': dbCopy,
      'README.txt': files['README.txt'],
    });
    await expect(readBackupArchive(tamperedZip)).rejects.toThrow(/Checksum mismatch|integrity check failed/i);
    db.close();
  });

  it('accepts bare .sqlite files and rejects unrelated zip archives', async () => {
    const db = await sampleDb();
    const bareBytes = db.exportBytes();
    const opened = await readBackupArchive(bareBytes);
    expect(opened.getAllEntries().length).toBe(3);
    opened.close();

    const randomZip = zipSync({ 'notes.txt': strToU8('just some text') });
    await expect(readBackupArchive(randomZip)).rejects.toThrow(/No SQLite database file was found/i);

    const notZip = new TextEncoder().encode('definitely not a zip file at all, padded to be over a hundred bytes long so size checks pass easily............');
    await expect(readBackupArchive(notZip)).rejects.toThrow(/not a valid \.zip archive or SQLite database/i);
    db.close();
  });

  it('round-trips JSON backups and builds human-readable Markdown archives', async () => {
    const db = await sampleDb();
    const entries = db.getAllEntries();
    const settings = db.getSettings();
    const json = createJsonBackup(entries, settings);
    const parsed = parseJsonBackup(json);
    expect(parsed.entries.length).toBe(3);
    expect(parsed.settings?.spanPreset).toBe('past-ending-this');

    expect(() => parseJsonBackup('{ broken json')).toThrow();
    expect(() => parseJsonBackup('{"hello":"world"}')).toThrow(/entries/);

    const mdZip = createMarkdownArchive(entries);
    const mdFiles = unzipSync(mdZip);
    expect(mdFiles['2024/fiveyearsbook-2024.md']).toBeDefined();
    expect(mdFiles['2025/fiveyearsbook-2025.md']).toBeDefined();
    expect(mdFiles['2030/fiveyearsbook-2030.md']).toBeDefined();
    const y2024 = strFromU8(mdFiles['2024/fiveyearsbook-2024.md']);
    expect(y2024).toContain('# Fiveyearsbook — 2024');
    expect(y2024).toContain('February 29, 2024');
    expect(y2024).toContain('> Rare days?');
    expect(y2024).toContain('Leap day memory!');
    expect(y2024).toContain('Mood: Bright');
    expect(y2024).toContain('#leap');
    db.close();
  });
});
