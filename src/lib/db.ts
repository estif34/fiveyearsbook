import type { Database, SqlJsStatic } from 'sql.js';
import type { JournalEntry, JournalSettings } from './types';
import { getSqlJs } from './sql';
import { applyMigrations, APP_ID, APP_VERSION, CURRENT_SCHEMA_VERSION, SCHEMA_SQL } from './schema';
import { isValidDateKey } from './date';

export const DEFAULT_JOURNAL_SETTINGS: JournalSettings = {
  spanPreset: 'next-starting-this',
  customStartYear: new Date().getFullYear(),
  entryStyle: 'spacious',
  promptMode: 'classic',
  customPrompts: [],
  weekConvention: 'iso',
  weekStart: 'monday',
  journalTitle: 'My Five-Year Journal',
  heatmapMetric: 'activity',
};

export function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return 'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export interface EntryInput {
  id?: string;
  date: string;
  content: string;
  mood?: number | null;
  tags?: string[];
  promptId?: string | null;
  promptText?: string | null;
}

export interface MergeSummary {
  added: number;
  updated: number;
  skipped: number;
  settingsUpdated: boolean;
}

export function normalizeTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of tags) {
    if (typeof t !== 'string') continue;
    const cleaned = t
      .trim()
      .replace(/^#/, '')
      .toLowerCase()
      .replace(/\s+/g, '-')
      .slice(0, 40);
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
  }
  return out.slice(0, 12);
}

export function sanitizeSettings(raw: Partial<JournalSettings> | null | undefined): JournalSettings {
  const merged: JournalSettings = { ...DEFAULT_JOURNAL_SETTINGS, ...(raw || {}) };
  const validPresets = ['past-ending-this', 'past-complete', 'next-starting-this', 'next-starting-next', 'custom'];
  if (!validPresets.includes(merged.spanPreset)) merged.spanPreset = DEFAULT_JOURNAL_SETTINGS.spanPreset;
  if (!Number.isFinite(merged.customStartYear)) merged.customStartYear = DEFAULT_JOURNAL_SETTINGS.customStartYear;
  merged.customStartYear = Math.min(9999, Math.max(100, Math.round(merged.customStartYear)));
  merged.entryStyle = merged.entryStyle === 'compact' ? 'compact' : 'spacious';
  merged.promptMode = ['classic', 'custom', 'off'].includes(merged.promptMode) ? merged.promptMode : 'classic';
  merged.customPrompts = Array.isArray(merged.customPrompts)
    ? merged.customPrompts.filter((p): p is string => typeof p === 'string').slice(0, 100)
    : [];
  merged.weekConvention = merged.weekConvention === 'simple' ? 'simple' : 'iso';
  merged.weekStart = merged.weekStart === 'sunday' ? 'sunday' : 'monday';
  merged.heatmapMetric = merged.heatmapMetric === 'words' ? 'words' : 'activity';
  // Preserve raw text (including spaces and an empty field while editing) so controlled inputs
  // never fight the user's typing. Normalization happens on blur in Settings and display time in UI.
  merged.journalTitle = typeof merged.journalTitle === 'string' ? merged.journalTitle.slice(0, 80) : DEFAULT_JOURNAL_SETTINGS.journalTitle;
  return merged;
}

function rowToEntry(row: Record<string, unknown>): JournalEntry {
  let tags: string[] = [];
  try {
    tags = normalizeTags(JSON.parse(String(row.tags || '[]')));
  } catch {
    tags = [];
  }
  return {
    id: String(row.id),
    date: String(row.date),
    content: String(row.content ?? ''),
    mood: row.mood == null ? null : Number(row.mood),
    tags,
    promptId: row.prompt_id == null ? null : String(row.prompt_id),
    promptText: row.prompt_text == null ? null : String(row.prompt_text),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function queryObjects(db: Database, sql: string, params: (string | number | null)[] = []): Record<string, unknown>[] {
  const stmt = db.prepare(sql);
  try {
    stmt.bind(params);
    const rows: Record<string, unknown>[] = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally {
    stmt.free();
  }
}

/**
 * Wraps a genuine SQLite database (via sql.js WASM).
 * Every mutation runs against SQLite and bumps `revision` so the reactive
 * projection in JournalContext stays consistent with the database file.
 */
export class JournalDatabase {
  readonly db: Database;
  revision = 0;

  constructor(db: Database) {
    this.db = db;
  }

  static async createEmpty(): Promise<JournalDatabase> {
    const SQL = await getSqlJs();
    return JournalDatabase.createWithEngine(SQL);
  }

  private static createWithEngine(SQL: SqlJsStatic): JournalDatabase {
    const db = new SQL.Database();
    db.run(SCHEMA_SQL);
    db.run(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION}`);
    const now = new Date().toISOString();
    const putMeta = db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)');
    putMeta.run(['app', APP_ID]);
    putMeta.run(['app_version', APP_VERSION]);
    putMeta.run(['schema_version', String(CURRENT_SCHEMA_VERSION)]);
    putMeta.run(['created_at', now]);
    putMeta.free();
    return new JournalDatabase(db);
  }

  static async fromBytes(bytes: Uint8Array): Promise<JournalDatabase> {
    if (!bytes || bytes.byteLength < 100) {
      throw new Error('The file is too small to be a valid SQLite database.');
    }
    const header = new TextDecoder('ascii').decode(bytes.slice(0, 15));
    if (header !== 'SQLite format 3') {
      throw new Error('This file is not a SQLite 3 database (missing "SQLite format 3" header).');
    }
    const SQL = await getSqlJs();
    let db: Database;
    try {
      db = new SQL.Database(bytes);
    } catch {
      throw new Error('SQLite could not open this file — it may be damaged or corrupted.');
    }
    try {
      const integrity = db.exec('PRAGMA integrity_check;');
      const checkResult = String(integrity[0]?.values?.[0]?.[0] ?? '');
      if (checkResult !== 'ok') {
        throw new Error(`SQLite integrity check failed: ${checkResult || 'unknown error'}`);
      }
      const tables = queryObjects(
        db,
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('entries', 'meta')",
      ).map((r) => String(r.name));
      if (!tables.includes('entries') || !tables.includes('meta')) {
        throw new Error('This SQLite database is not a Fiveyearsbook journal (missing required tables).');
      }
      applyMigrations(db);
      const appRow = queryObjects(db, "SELECT value FROM meta WHERE key = 'app'");
      const appVal = appRow.length ? String(appRow[0].value) : APP_ID;
      if (appVal !== APP_ID) {
        throw new Error('This database belongs to a different application.');
      }
      db.exec('PRAGMA user_version;');
      return new JournalDatabase(db);
    } catch (err) {
      db.close();
      throw err;
    }
  }

  exportBytes(): Uint8Array {
    return this.db.export();
  }

  close(): void {
    this.db.close();
  }

  private touch(): void {
    this.revision += 1;
  }

  getAllEntries(): JournalEntry[] {
    const rows = queryObjects(this.db, 'SELECT * FROM entries ORDER BY date ASC, created_at ASC');
    return rows.map(rowToEntry);
  }

  getEntriesByDate(date: string): JournalEntry[] {
    const rows = queryObjects(this.db, 'SELECT * FROM entries WHERE date = ? ORDER BY created_at ASC', [date]);
    return rows.map(rowToEntry);
  }

  getEntryById(id: string): JournalEntry | null {
    const rows = queryObjects(this.db, 'SELECT * FROM entries WHERE id = ?', [id]);
    return rows.length ? rowToEntry(rows[0]) : null;
  }

  saveEntry(input: EntryInput): JournalEntry | null {
    if (!isValidDateKey(input.date)) {
      throw new Error(`Invalid calendar date: ${input.date}`);
    }
    const now = new Date().toISOString();
    const content = input.content ?? '';
    const existing = input.id ? this.getEntryById(input.id) : null;

    if (!content.trim()) {
      if (existing) {
        this.deleteEntry(existing.id);
        return null;
      }
      return null;
    }

    const id = existing?.id || input.id || createId();
    const createdAt = existing?.createdAt || now;
    const mood = input.mood !== undefined ? input.mood : existing?.mood ?? null;
    const tags = input.tags !== undefined ? normalizeTags(input.tags) : existing?.tags ?? [];
    const promptId = input.promptId !== undefined ? input.promptId : existing?.promptId ?? null;
    const promptText = input.promptText !== undefined ? input.promptText : existing?.promptText ?? null;

    this.db.run(
      `INSERT INTO entries (id, date, content, mood, tags, prompt_id, prompt_text, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         date = excluded.date,
         content = excluded.content,
         mood = excluded.mood,
         tags = excluded.tags,
         prompt_id = excluded.prompt_id,
         prompt_text = excluded.prompt_text,
         updated_at = excluded.updated_at`,
      [
        id,
        input.date,
        content,
        mood != null && mood >= 1 && mood <= 5 ? Math.round(mood) : null,
        JSON.stringify(tags),
        promptId,
        promptText,
        createdAt,
        now,
      ],
    );
    this.touch();
    return this.getEntryById(id);
  }

  deleteEntry(id: string): void {
    this.db.run('DELETE FROM entries WHERE id = ?', [id]);
    this.touch();
  }

  deleteEntriesByDate(date: string): void {
    this.db.run('DELETE FROM entries WHERE date = ?', [date]);
    this.touch();
  }

  clearAllEntries(): void {
    this.db.run('DELETE FROM entries');
    this.touch();
  }

  getSettings(): JournalSettings {
    const rows = queryObjects(this.db, 'SELECT key, value FROM settings');
    const raw: Record<string, unknown> = {};
    for (const r of rows) {
      try {
        raw[String(r.key)] = JSON.parse(String(r.value));
      } catch {
        raw[String(r.key)] = r.value;
      }
    }
    return sanitizeSettings(raw as Partial<JournalSettings>);
  }

  saveSettings(patch: Partial<JournalSettings>): JournalSettings {
    const current = this.getSettings();
    const next = sanitizeSettings({ ...current, ...patch });
    const stmt = this.db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
    try {
      for (const [k, v] of Object.entries(next)) {
        stmt.run([k, JSON.stringify(v)]);
      }
    } finally {
      stmt.free();
    }
    this.touch();
    return next;
  }

  getStatsMeta(): { entryCount: number; minDate: string | null; maxDate: string | null } {
    const rows = queryObjects(this.db, "SELECT COUNT(*) AS c, MIN(date) AS mn, MAX(date) AS mx FROM entries WHERE TRIM(content) != ''");
    const r = rows[0] || {};
    return {
      entryCount: Number(r.c || 0),
      minDate: r.mn ? String(r.mn) : null,
      maxDate: r.mx ? String(r.mx) : null,
    };
  }

  replaceAllData(entries: JournalEntry[], settings?: JournalSettings | null): void {
    this.db.run('BEGIN TRANSACTION');
    try {
      this.db.run('DELETE FROM entries');
      const stmt = this.db.prepare(
        `INSERT INTO entries (id, date, content, mood, tags, prompt_id, prompt_text, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      const seenIds = new Set<string>();
      for (const raw of entries) {
        if (!isValidDateKey(raw.date) || !String(raw.content ?? '').trim()) continue;
        const id = seenIds.has(raw.id) || !raw.id ? createId() : raw.id;
        seenIds.add(id);
        const now = new Date().toISOString();
        stmt.run([
          id,
          raw.date,
          raw.content,
          raw.mood != null && raw.mood >= 1 && raw.mood <= 5 ? raw.mood : null,
          JSON.stringify(normalizeTags(raw.tags)),
          raw.promptId ?? null,
          raw.promptText ?? null,
          raw.createdAt || now,
          raw.updatedAt || now,
        ]);
      }
      stmt.free();
      this.db.run('COMMIT');
    } catch (err) {
      this.db.run('ROLLBACK');
      throw err;
    }
    if (settings) this.saveSettings(settings);
    this.touch();
  }

  /**
   * Non-destructive merge:
   * - If an entry ID already exists, the version with the newer updatedAt wins.
   * - If the same date + exact content already exists under a different ID, it is skipped (dedupe).
   * - Multiple distinct entries on the same calendar day are allowed and preserved.
   */
  mergeEntries(incoming: JournalEntry[], incomingSettings?: Partial<JournalSettings> | null): MergeSummary {
    let added = 0;
    let updated = 0;
    let skipped = 0;
    const existingById = new Map<string, JournalEntry>();
    const exactContentKeys = new Set<string>();
    for (const e of this.getAllEntries()) {
      existingById.set(e.id, e);
      exactContentKeys.add(`${e.date}::${e.content.trim()}`);
    }

    const assignedIds = new Set<string>(existingById.keys());

    this.db.run('BEGIN TRANSACTION');
    try {
      for (const raw of incoming) {
        if (!isValidDateKey(raw.date) || !String(raw.content ?? '').trim()) {
          skipped++;
          continue;
        }
        const contentKey = `${raw.date}::${raw.content.trim()}`;
        const existing = existingById.get(raw.id);
        if (existing) {
          if (raw.updatedAt > existing.updatedAt) {
            this.saveEntry({
              id: existing.id,
              date: raw.date,
              content: raw.content,
              mood: raw.mood,
              tags: raw.tags,
              promptId: raw.promptId,
              promptText: raw.promptText,
            });
            // Restore historical updatedAt for deterministic conflict resolution.
            this.db.run('UPDATE entries SET updated_at = ? WHERE id = ?', [raw.updatedAt, existing.id]);
            exactContentKeys.add(contentKey);
            updated++;
          } else {
            skipped++;
          }
        } else if (exactContentKeys.has(contentKey)) {
          skipped++;
        } else {
          const now = new Date().toISOString();
          const newId =
            typeof raw.id === 'string' && raw.id.trim().length > 0 && !assignedIds.has(raw.id)
              ? raw.id
              : createId();
          assignedIds.add(newId);
          this.db.run(
            `INSERT INTO entries (id, date, content, mood, tags, prompt_id, prompt_text, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              newId,
              raw.date,
              raw.content,
              raw.mood != null && raw.mood >= 1 && raw.mood <= 5 ? raw.mood : null,
              JSON.stringify(normalizeTags(raw.tags)),
              raw.promptId ?? null,
              raw.promptText ?? null,
              raw.createdAt || now,
              raw.updatedAt || now,
            ],
          );
          exactContentKeys.add(contentKey);
          added++;
        }
      }
      this.db.run('COMMIT');
    } catch (err) {
      this.db.run('ROLLBACK');
      throw err;
    }
    let settingsUpdated = false;
    if (incomingSettings) {
      this.saveSettings(incomingSettings);
      settingsUpdated = true;
    }
    this.touch();
    return { added, updated, skipped, settingsUpdated };
  }
}
