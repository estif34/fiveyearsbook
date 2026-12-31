import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { JournalEntry, JournalSettings, ImportPreview, BackupManifest } from './types';
import { APP_VERSION } from './schema';
import { sha256Hex, decryptBytes, encryptBytes } from './crypto';
import { JournalDatabase, sanitizeSettings } from './db';
import { formatFullDate, formatMonthDay, yearOf } from './date';
import { isValidDateKey } from './date';

export const SQLITE_FILENAME = 'fiveyearsbook.sqlite';
export const ENCRYPTED_FILENAME = 'fiveyearsbook.sqlite.enc';

const README_TEXT = `Fiveyearsbook — Journal Backup
================================

This archive contains a standard SQLite 3 database — just like Actual Budget's
.zip backups. Your memories are plain, portable, and not locked into any app.

Files inside:
  - fiveyearsbook.sqlite      Your complete journal database (tables: entries, settings, meta)
  - fiveyearsbook.sqlite.enc  Present instead of .sqlite when password encryption is enabled
  - manifest.json             Format version, entry count, SHA-256 checksum, cipher parameters

To inspect your journal without Fiveyearsbook, install sqlite3 and run:
  sqlite3 fiveyearsbook.sqlite "SELECT date, content FROM entries ORDER BY date;"

Keep at least two copies of your backup on different devices or drives.
Documentation: https://fiveyearsbook.com/docs
`;

export function formatFileTimestamp(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

export async function createBackupZip(
  sqliteBytes: Uint8Array,
  entryCount: number,
  dateRange: { min: string | null; max: string | null },
  password?: string,
): Promise<Uint8Array> {
  const encrypted = Boolean(password && password.trim().length > 0);
  const checksumSha256 = await sha256Hex(sqliteBytes);

  const manifest: BackupManifest = {
    format: 'fiveyearsbook-backup',
    formatVersion: 1,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    entryCount,
    dateRange,
    encrypted,
    files: {
      database: encrypted ? ENCRYPTED_FILENAME : SQLITE_FILENAME,
      checksumSha256,
    },
  };

  let dbPayload: Uint8Array = sqliteBytes;
  if (encrypted && password) {
    const enc = await encryptBytes(sqliteBytes, password);
    dbPayload = enc.data;
    manifest.cipher = enc.cipher;
  }

  const zipped = zipSync(
    {
      'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
      [manifest.files.database]: dbPayload,
      'README.txt': strToU8(README_TEXT),
    },
    { level: 6 },
  );
  return zipped;
}

function looksLikeSqlite(bytes: Uint8Array): boolean {
  if (bytes.length < 16) return false;
  return new TextDecoder('ascii').decode(bytes.slice(0, 15)) === 'SQLite format 3';
}

/** Peek whether a .zip backup is password-encrypted without decrypting or opening SQLite. */
export function peekBackupEncryption(fileBytes: Uint8Array): { isArchive: boolean; encrypted: boolean } {
  if (looksLikeSqlite(fileBytes)) return { isArchive: false, encrypted: false };
  try {
    const entries = unzipSync(fileBytes);
    if (entries['manifest.json']) {
      const manifest = JSON.parse(strFromU8(entries['manifest.json'])) as BackupManifest;
      return { isArchive: true, encrypted: Boolean(manifest.encrypted) };
    }
    const hasEnc = Object.keys(entries).some((k) => k.endsWith('.sqlite.enc'));
    return { isArchive: true, encrypted: hasEnc };
  } catch {
    return { isArchive: false, encrypted: false };
  }
}

interface OpenedArchive {
  database: JournalDatabase;
  manifest: BackupManifest | null;
  wasEncrypted: boolean;
}

async function openArchive(fileBytes: Uint8Array, password?: string): Promise<OpenedArchive> {
  let sqliteBytes: Uint8Array;
  let manifest: BackupManifest | null = null;
  let wasEncrypted = false;

  if (looksLikeSqlite(fileBytes)) {
    // Forgiving path: a bare .sqlite file (e.g. extracted from a zip manually).
    sqliteBytes = fileBytes;
  } else {
    let entries: Record<string, Uint8Array>;
    try {
      entries = unzipSync(fileBytes);
    } catch {
      throw new Error('This file is not a valid .zip archive or SQLite database.');
    }
    if (entries['manifest.json']) {
      try {
        manifest = JSON.parse(strFromU8(entries['manifest.json'])) as BackupManifest;
      } catch {
        throw new Error('The backup manifest.json could not be read — the archive may be incomplete.');
      }
      if (manifest.format !== 'fiveyearsbook-backup') {
        throw new Error('This zip archive is not a Fiveyearsbook backup.');
      }
    }

    const dbName = manifest?.files?.database || Object.keys(entries).find((k) => k.endsWith('.sqlite') || k.endsWith('.db') || k.endsWith('.sqlite.enc'));

    if (!dbName || !entries[dbName]) {
      throw new Error('No SQLite database file was found inside this .zip archive.');
    }

    const payload = entries[dbName];
    if (manifest?.encrypted || dbName.endsWith('.enc')) {
      wasEncrypted = true;
      if (!manifest?.cipher) {
        throw new Error('Encrypted backup is missing cipher parameters in manifest.json.');
      }
      sqliteBytes = await decryptBytes(payload, password || '', manifest.cipher);
    } else {
      sqliteBytes = payload;
    }

    if (manifest?.files?.checksumSha256) {
      const actual = await sha256Hex(sqliteBytes);
      if (actual !== manifest.files.checksumSha256) {
        throw new Error('Checksum mismatch — this backup does not match its manifest and may be corrupted or modified.');
      }
    }
  }

  // Opening via JournalDatabase.fromBytes runs PRAGMA integrity_check, schema validation, and migrations.
  const database = await JournalDatabase.fromBytes(sqliteBytes);
  return { database, manifest, wasEncrypted };
}

export async function readBackupArchive(fileBytes: Uint8Array, password?: string): Promise<JournalDatabase> {
  const opened = await openArchive(fileBytes, password);
  return opened.database;
}

/** Read and validate a backup WITHOUT touching the current live journal. */
export async function previewBackupArchive(fileBytes: Uint8Array, password?: string, currentEntries: JournalEntry[] = []): Promise<ImportPreview> {
  const opened = await openArchive(fileBytes, password);
  const tempDb = opened.database;
  try {
    const entries = tempDb.getAllEntries().filter((e) => e.content.trim().length > 0);
    const settings = tempDb.getSettings();
    const meta = tempDb.getStatsMeta();
    const currentDates = new Set(currentEntries.map((e) => e.date));
    const overlappingDates = new Set(entries.map((e) => e.date).filter((d) => currentDates.has(d))).size;
    return {
      manifest: opened.manifest,
      entries,
      settings,
      dateRange: { min: meta.minDate, max: meta.maxDate },
      encrypted: opened.wasEncrypted,
      overlappingDates,
    };
  } finally {
    tempDb.close();
  }
}

export function createJsonBackup(entries: JournalEntry[], settings: JournalSettings): string {
  return JSON.stringify(
    {
      format: 'fiveyearsbook-json',
      formatVersion: 1,
      appVersion: APP_VERSION,
      exportedAt: new Date().toISOString(),
      settings,
      entries,
    },
    null,
    2,
  );
}

export function parseJsonBackup(text: string): { entries: JournalEntry[]; settings: JournalSettings | null } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('This file is not valid JSON.');
  }
  const rawEntries: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { entries?: unknown }).entries)
      ? ((parsed as { entries: unknown[] }).entries)
      : [];
  if (!Array.isArray(parsed) && (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as { entries?: unknown }).entries))) {
    throw new Error('Expected a Fiveyearsbook JSON backup with an "entries" array.');
  }
  const entries: JournalEntry[] = [];
  for (const item of rawEntries) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (!isValidDateKey(r.date) || typeof r.content !== 'string' || !r.content.trim()) continue;
    entries.push({
      id: typeof r.id === 'string' ? r.id : '',
      date: r.date,
      content: r.content,
      mood: typeof r.mood === 'number' ? r.mood : null,
      tags: Array.isArray(r.tags) ? r.tags.filter((t): t is string => typeof t === 'string') : [],
      promptId: typeof r.promptId === 'string' ? r.promptId : null,
      promptText: typeof r.promptText === 'string' ? r.promptText : null,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
      updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
    });
  }
  const settings =
    parsed && typeof parsed === 'object' && (parsed as { settings?: unknown }).settings
      ? sanitizeSettings((parsed as { settings: Partial<JournalSettings> }).settings)
      : null;
  return { entries, settings };
}

export function createMarkdownArchive(entries: JournalEntry[]): Uint8Array {
  const nonEmpty = entries.filter((e) => e.content.trim().length > 0).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const byYear = new Map<number, JournalEntry[]>();
  for (const e of nonEmpty) {
    const y = yearOf(e.date);
    const list = byYear.get(y) || [];
    list.push(e);
    byYear.set(y, list);
  }
  const files: Record<string, Uint8Array> = {};
  const years = Array.from(byYear.keys()).sort();
  const moods: Record<number, string> = { 1: 'Heavy', 2: 'Low', 3: 'Okay', 4: 'Good', 5: 'Bright' };

  for (const year of years) {
    const list = byYear.get(year)!;
    const lines: string[] = [`# Fiveyearsbook — ${year}`, '', `_${list.length} ${list.length === 1 ? 'entry' : 'entries'}_`, ''];
    for (const e of list) {
      lines.push(`## ${formatFullDate(e.date)}`);
      lines.push('');
      if (e.promptText) lines.push(`> ${e.promptText}`, '');
      lines.push(e.content.trim(), '');
      const meta: string[] = [];
      if (e.mood) meta.push(`Mood: ${moods[e.mood] || e.mood}`);
      if (e.tags.length) meta.push(`Tags: ${e.tags.map((t) => `#${t}`).join(' ')}`);
      if (meta.length) lines.push(meta.join(' · '), '');
      lines.push('---', '');
    }
    files[`${year}/fiveyearsbook-${year}.md`] = strToU8(lines.join('\n'));
  }
  if (years.length === 0) {
    files['fiveyearsbook.md'] = strToU8('# Fiveyearsbook\n\nYour journal is empty.\n');
  }
  return zipSync(files, { level: 6 });
}

export function exportSummaryLabel(min: string | null, max: string | null): string {
  if (!min || !max) return 'No entries yet';
  if (min === max) return formatMonthDay(min) + ', ' + yearOf(min);
  return `${formatMonthDay(min)}, ${yearOf(min)} – ${formatMonthDay(max)}, ${yearOf(max)}`;
}

export function downloadBlob(data: Uint8Array | string, filename: string, mime: string): void {
  const part: BlobPart = typeof data === 'string' ? data : (new Uint8Array(data) as unknown as BlobPart);
  const blob = new Blob([part], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
