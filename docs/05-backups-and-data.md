# Backups & data (SQLite .zip)

Fiveyearsbook is designed so you **own your journal outright**. Its primary backup format is modeled on **Actual Budget's export**: a `.zip` file containing a real SQLite database alongside metadata you can inspect yourself.

## Why SQLite inside a .zip?

Many apps only offer proprietary JSON or CSV exports. Fiveyearsbook does offer JSON and Markdown, but SQLite `.zip` is the primary format because:

1. **It is the real database.** Fiveyearsbook runs SQLite on WebAssembly (`sql.js`). Your export is literally the SQLite database file (`db.export()` bytes) zipped up — not a translation into a different schema.
2. **It opens everywhere, forever.** SQLite is one of the most durable file formats ever created. You can open an unencrypted `fiveyearsbook.sqlite` with `sqlite3` on Linux/macOS, DB Browser for SQLite on Windows/Mac/Linux, or any programming language's standard library — decades from now, even if this web app no longer exists.
3. **You get settings and schema versioning too.** Not just entries — your start-year preset, prompt settings, and schema version live inside the same database.
4. **Integrity is verifiable.** SQLite has built-in `PRAGMA integrity_check`, and Fiveyearsbook adds a SHA-256 checksum in `manifest.json`.

> [!TIP]
> Security note: an unencrypted `.sqlite` file is a **plain binary database**. Anyone with access to that file can read your entries with `sqlite3`. Local storage on your machine is protected by your OS user account and disk encryption, but if you email a backup or store it in a shared cloud folder, **turn on password encryption** (below).

## What is inside the .zip?

An unencrypted export named `fiveyearsbook-YYYY-MM-DD-HHmm.zip` contains three files:

```
fiveyearsbook-2026-12-31-1704.zip
├── fiveyearsbook.sqlite     # Standard SQLite 3 database (all entries + settings + meta)
├── manifest.json            # Format version, app version, entry count, date range, SHA-256 checksum
└── README.txt               # Plain-text explanation and sqlite3 CLI examples
```

When you provide an **encryption password**, the plaintext database inside is replaced by an encrypted blob:

```
fiveyearsbook-2026-12-31-1704-encrypted.zip
├── fiveyearsbook.sqlite.enc # AES-256-GCM ciphertext of the entire SQLite file
├── manifest.json            # encrypted: true + cipher parameters (salt, iv, KDF iterations)
└── README.txt
```

Filenames of exported archives follow `fiveyearsbook-<YYYY-MM-DD-HHmm>[-encrypted].zip` using your local time (`formatFileTimestamp()`).

### `manifest.json` example

```json
{
  "format": "fiveyearsbook-backup",
  "formatVersion": 1,
  "appVersion": "1.0.0",
  "exportedAt": "2026-12-31T17:04:12.334Z",
  "entryCount": 412,
  "dateRange": {
    "min": "2022-01-03",
    "max": "2031-12-31"
  },
  "encrypted": false,
  "files": {
    "database": "fiveyearsbook.sqlite",
    "checksumSha256": "9f2c…(64 hex characters)…a1"
  }
}
```

When encrypted, `encrypted` is `true`, `files.database` is `fiveyearsbook.sqlite.enc`, and a `cipher` object is added:

```json
"cipher": {
  "algorithm": "AES-GCM-256",
  "kdf": "PBKDF2-SHA-256",
  "iterations": 310000,
  "saltB64": "base64-encoded-16-byte-random-salt",
  "ivB64": "base64-encoded-12-byte-random-iv"
}
```

Important detail: `files.checksumSha256` is always the **SHA-256 of the decrypted, plaintext SQLite bytes**. After decryption, Fiveyearsbook verifies that hash — guaranteeing you imported the exact database the backup author created.

## The SQLite schema

Database file format: **SQLite 3**, `PRAGMA user_version = 1` (schema migrations in `src/lib/schema.ts`).

```sql
CREATE TABLE meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) WITHOUT ROWID;

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) WITHOUT ROWID;

CREATE TABLE entries (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,                     -- local calendar date YYYY-MM-DD
  content TEXT NOT NULL DEFAULT '',
  mood INTEGER CHECK (mood IS NULL OR (mood >= 1 AND mood <= 5)),
  tags TEXT NOT NULL DEFAULT '[]',        -- JSON array of normalized tag strings
  prompt_id TEXT,
  prompt_text TEXT,
  created_at TEXT NOT NULL,               -- ISO-8601 UTC timestamp
  updated_at TEXT NOT NULL                -- ISO-8601 UTC timestamp
);

CREATE INDEX idx_entries_date ON entries(date);
CREATE INDEX idx_entries_updated_at ON entries(updated_at);
```

### What is stored in each table

- **`meta`:** key-value pairs `app` (`fiveyearsbook`), `app_version`, `schema_version`, and `created_at`.
- **`settings`:** each journal setting stored as a JSON-encoded value under its key (`spanPreset`, `customStartYear`, `entryStyle`, `promptMode`, `customPrompts`, `weekConvention`, `weekStart`, `journalTitle`, `heatmapMetric`).
- **`entries`:** your entries. IDs are UUIDs (`crypto.randomUUID()`). `tags` is a JSON text array of lowercase hyphenated tags (max 12 per entry, each max 40 characters).
  - `prompt_text` is the snapshot of the question at write time.
  - Dates are stored as **`YYYY-MM-DD` local calendar strings**, never converted through UTC midnight — writing at 11 PM never accidentally shifts an entry to the next day in SQLite.

### Inspecting your backup with `sqlite3`

Unzip the archive and query it with any standard SQLite tool:

```bash
unzip fiveyearsbook-2026-12-31-1704.zip

# Check database integrity
sqlite3 fiveyearsbook.sqlite "PRAGMA integrity_check;"
# → ok

# Read entries for December 31 across all years
sqlite3 -header -column fiveyearsbook.sqlite \
  "SELECT substr(date,1,4) AS year, date, substr(content,1,60) AS preview
   FROM entries WHERE substr(date,6,5) = '12-31' ORDER BY date;"

# See your start-year setting
sqlite3 fiveyearsbook.sqlite "SELECT value FROM settings WHERE key = 'spanPreset';"

# Export an entire year to CSV using sqlite3's built-in .mode
sqlite3 -csv -header fiveyearsbook.sqlite \
  "SELECT date, mood, content FROM entries WHERE date LIKE '2026-%' ORDER BY date" > 2026.csv
```

For encrypted backups (`fiveyearsbook.sqlite.enc`), the simplest way to read them is to **import them in Fiveyearsbook** (or decrypt the bytes with any AES-256-GCM tool using PBKDF2-SHA-256, 310,000 iterations, and the base64 `saltB64`/`ivB64` from `manifest.json`).

### One-command verification script

This repository includes a Node script that verifies a `.zip` or `.sqlite` file with the real `sqlite3` CLI — checking zip structure, `manifest.json` SHA-256 checksum, `PRAGMA integrity_check`, and that the actual row count matches `manifest.json`:

```bash
npm run verify:backup -- /path/to/fiveyearsbook-2026-12-31.zip
# or directly:
node scripts/verify-sqlite-export.mjs /path/to/fiveyearsbook-2026-12-31.zip
```

If `sqlite3` is not installed on your machine, the script still verifies the zip structure and SHA-256 checksum and tells you how to install `sqlite3` for full checks. Encrypted `.zip` files are recognized and explained (they must be unlocked with their password in the app, since plaintext never touches the archive).

## How import works (safely)

Import lives in **Settings → Export & import**, or drag-and-drop onto the dropzone. Fiveyearsbook accepts:

- `.zip` archives created by Fiveyearsbook (encrypted or unencrypted).
- **Bare `.sqlite` or `.db` files** (if you unzipped a backup manually or edited your database in DB Browser for SQLite). These are detected by the 16-byte `SQLite format 3\0` file header.
- `.json` files previously exported from Fiveyearsbook.

The import sequence (`previewImport` → modal → `importData` in `JournalContext`) is strictly ordered:

1. **Isolation:** the incoming file is unzipped and decrypted into memory. If it is a SQLite database, it is opened into a **brand-new temporary `Database` object** — never directly into your live database.
2. **Validation:**
   - Minimum size and `"SQLite format 3"` magic header check.
   - `PRAGMA integrity_check` must return `ok`.
   - Required `entries` and `meta` tables must exist, and `meta.app` must be `fiveyearsbook` (so you don't accidentally import an unrelated SQLite database).
   - `manifest.json` format must be `fiveyearsbook-backup`, and the **SHA-256 checksum** must match.
   - Schema migrations run only on this isolated temporary database (`PRAGMA user_version` check rejects databases from a newer, incompatible future schema).
3. **Preview:** the import dialog shows how many entries are in the file, the year span, and **how many calendar days overlap** with dates you currently have entries on.
4. **Safety snapshot:** before any mutation, Fiveyearsbook automatically saves a **local snapshot** of your current database (`"Before replace import"` or `"Before merge import"`) into IndexedDB.
5. **Apply** the chosen mode:

### Merge vs. Replace — exact rules

**Merge into current journal (default, non-destructive):**

- If an incoming entry's `id` already exists locally: compare `updatedAt` ISO timestamps. **The newer version wins** (and its original `updatedAt` is preserved so future merges remain deterministic). If the local one is newer, the incoming one is skipped.
- If the incoming `id` is new, but an existing entry already has the **exact same `date` and identical trimmed `content`**: it is **skipped** (deduplication — so importing the same backup twice never doubles your journal).
- Otherwise the entry is **added** (with a fresh UUID so cross-backup ID collisions can never occur).
- Import runs inside a single SQLite transaction (`BEGIN TRANSACTION` … `COMMIT`, with `ROLLBACK` on any error).
- Journal settings from the backup are also applied via `saveSettings()` (sanitized against defaults).

**Replace current journal entirely:**

- Deletes all current entries and inserts the incoming entries inside a single transaction.
- Restores journal settings from the backup.
- Your previous entries are **not** immediately unrecoverable if you changed your mind — the pre-import local snapshot is listed under **Settings → Local snapshots**, where you can restore it in one click.

## Last-backup tracking & gentle reminders

Fiveyearsbook remembers when you last downloaded a `.zip` backup on that browser (`localStorage` key `fyb.lastBackupAt`, a timestamp):

- **Settings → Export & import** shows a pill like *"Last .zip backup: today"* or *"Last .zip backup: 21 days ago"*.
- A gentle reminder note appears in Settings — and a tiny amber dot appears on the top-bar **Backup .zip** button — only when:
  - your journal is non-empty **and** you haven't exported a `.zip` from that browser after writing 5+ entries, **or**
  - **14 or more days** have passed since your last `.zip` export.
- Once you download a `.zip` (from either Settings or the top-bar button), the reminder clears immediately. This is intentionally calm and never pops up modals.

## Other export formats

### JSON (`.json`)

`fiveyearsbook-YYYY-MM-DD-HHmm.json` contains:

```json
{
  "format": "fiveyearsbook-json",
  "formatVersion": 1,
  "appVersion": "1.0.0",
  "exportedAt": "…",
  "settings": { "spanPreset": "past-ending-this", "customStartYear": 2022 },
  "entries": [ { "id": "…", "date": "2026-12-31", "content": "…", "mood": 4, "tags": ["gratitude"], "promptId": null, "promptText": null, "createdAt": "…", "updatedAt": "…" } ]
}
```

JSON backups are **not encrypted** and do not contain the manifest checksum wrapper. They support the same Merge/Replace import flow and automatic pre-import snapshot.

### Markdown (`.zip`)

Produces `fiveyearsbook-markdown-YYYY-MM-DD-HHmm.zip` with one Markdown file per year that has entries:

```
2022/fiveyearsbook-2022.md
2023/fiveyearsbook-2023.md
…
2026/fiveyearsbook-2026.md
```

Each entry inside a year's file looks like:

```markdown
## Thursday, December 31, 2026

> What do you want to remember about how today felt?

Made soup and called my mom. The rain finally stopped at 4pm.

Mood: Good · Tags: #gratitude #family

---
```

This is ideal for Obsidian vaults, static site generators, or simply reading in Notepad decades from now. Markdown is a one-way export for reading — to restore into Fiveyearsbook, use `.zip` SQLite or JSON.

## Local snapshots

Fiveyearsbook keeps automatic and manual backups inside the same browser using IndexedDB database `fiveyearsbook-storage`:

- Object store `state` holds the current serialized SQLite file (`key = 'sqlite'`) plus its last-saved timestamp in app state.
- Object store `snapshots` (keyed by snapshot `id`, indexed on `createdAt`) stores complete SQLite binary snapshots with a `reason`, `entryCount`, `sizeBytes`, and timestamp.
- Maximum **20 snapshots** (`MAX_SNAPSHOTS`); oldest snapshots are pruned automatically.
- Snapshots are created automatically before: **replace imports, merge imports, snapshot restores (snapshot of your pre-restore state!), loading sample data, removing sample data, and erasing all entries**.
- Click **Snapshot now** in Settings anytime for a manual restore point.

> [!WARNING]
> Local snapshots share the same browser profile and physical device as your live journal. They protect you from *accidental deletion, bad merges, or buggy edits* — they do **not** protect against a lost laptop, SSD failure, or clearing browser storage. For real disaster protection, download `.zip` backups to external storage.
