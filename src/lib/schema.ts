export const CURRENT_SCHEMA_VERSION = 1;
export const APP_VERSION = '1.0.0';
export const APP_ID = 'fiveyearsbook';

export const SCHEMA_SQL = `
PRAGMA journal_mode = DELETE;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS entries (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  mood INTEGER CHECK (mood IS NULL OR (mood >= 1 AND mood <= 5)),
  tags TEXT NOT NULL DEFAULT '[]',
  prompt_id TEXT,
  prompt_text TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_entries_date ON entries(date);
CREATE INDEX IF NOT EXISTS idx_entries_updated_at ON entries(updated_at);
`;

/** Upgrade a database opened from disk to CURRENT_SCHEMA_VERSION. Idempotent. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function applyMigrations(db: any): void {
  const row = db.exec('PRAGMA user_version');
  const version = Number(row[0]?.values?.[0]?.[0] ?? 0);
  if (version > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `This backup uses schema version ${version}, which is newer than this version of Fiveyearsbook supports (${CURRENT_SCHEMA_VERSION}). Please update the app first.`,
    );
  }
  if (version < 1) {
    db.run(SCHEMA_SQL);
  }
  db.run(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION}`);
}
