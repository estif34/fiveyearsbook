# Backups & data

Fiveyearsbook's primary backup format is a **`.zip` archive containing a real SQLite database**, similar to Actual Budget's portable export. Your entries and journal settings travel together in a standard database file that any SQLite tool can read.

## Why SQLite inside a .zip?

- **Lossless by design:** the live database is SQLite (`sql.js` WASM). Export serializes the database directly via `db.export()` — it does not convert to an intermediate schema.
- **Portable and durable:** an unencrypted `fiveyearsbook.sqlite` opens in `sqlite3`, DB Browser for SQLite, Python's `sqlite3` module, and virtually every programming language.
- **Verifiable:** `manifest.json` records a SHA-256 checksum, and SQLite provides `PRAGMA integrity_check`.

> [!NOTE]
> An **unencrypted** `.sqlite` file is plain SQLite data: anyone with the file can read it. Use the backup password option when storing backups in cloud drives, email, or shared folders.

## Archive structure

Unencrypted export (`fiveyearsbook-YYYY-MM-DD-HHmm.zip`):

```
fiveyearsbook.sqlite     # SQLite 3 database (entries, settings, meta)
manifest.json            # Format version, counts, date range, SHA-256 checksum
README.txt               # Plain-text format notes and sqlite3 examples
```

Encrypted export (`fiveyearsbook-YYYY-MM-DD-HHmm-encrypted.zip`):

```
fiveyearsbook.sqlite.enc # AES-256-GCM ciphertext of the full SQLite file
manifest.json            # encrypted: true, cipher parameters, plaintext checksum
README.txt
```

Timestamps in filenames use local time (`formatFileTimestamp()` in `src/lib/backup.ts`).

### `manifest.json`

```json
{
  "format": "fiveyearsbook-backup",
  "formatVersion": 1,
  "appVersion": "1.0.0",
  "exportedAt": "2026-12-31T17:04:12.334Z",
  "entryCount": 412,
  "dateRange": { "min": "2022-01-03", "max": "2031-12-31" },
  "encrypted": false,
  "files": {
    "database": "fiveyearsbook.sqlite",
    "checksumSha256": "<64-char hex sha256 of the decrypted SQLite file>"
  }
}
```

When `encrypted` is `true`, `files.database` is `"fiveyearsbook.sqlite.enc"` and `cipher` is present:

```json
"cipher": {
  "algorithm": "AES-GCM-256",
  "kdf": "PBKDF2-SHA-256",
  "iterations": 310000,
  "saltB64": "<base64 16-byte salt>",
  "ivB64": "<base64 12-byte IV>"
}
```

`checksumSha256` is always the hash of the **decrypted, plaintext SQLite bytes**. Decryption happens first, then the hash is checked.

## SQLite schema

Current schema version is **1**, tracked in SQLite's native `PRAGMA user_version` (`src/lib/schema.ts`).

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
  date TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  mood INTEGER CHECK (mood IS NULL OR (mood >= 1 AND mood <= 5)),
  tags TEXT NOT NULL DEFAULT '[]',
  prompt_id TEXT,
  prompt_text TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX idx_entries_date ON entries(date);
CREATE INDEX idx_entries_updated_at ON entries(updated_at);
```

### Column and table details

- **`meta`:** `app` (`"fiveyearsbook"`), `app_version`, `schema_version`, `created_at`.
- **`settings`:** JSON-encoded journal settings (`spanPreset`, `customStartYear`, `entryStyle`, `promptMode`, `customPrompts`, `weekConvention`, `weekStart`, `journalTitle`, `heatmapMetric`).
- **`entries`:**
  - `id`: UUID (`crypto.randomUUID()`).
  - `date`: local calendar date `YYYY-MM-DD` (never UTC-shifted).
  - `mood`: integer 1–5 or `NULL`.
  - `tags`: JSON array of normalized strings (lowercase, spaces to hyphens, `#` stripped, max 40 chars each, max 12 tags per entry).
  - `prompt_id`, `prompt_text`: optional question id and question text snapshot.
  - `created_at`, `updated_at`: ISO-8601 UTC timestamps.

## Inspecting with `sqlite3`

```bash
unzip fiveyearsbook-2026-12-31-1704.zip

# Integrity check
sqlite3 fiveyearsbook.sqlite "PRAGMA integrity_check;"
# -> ok

# Five years of December 31 side by side
sqlite3 -header -column fiveyearsbook.sqlite \
  "SELECT substr(date,1,4) AS year, substr(content,1,80) AS entry
   FROM entries WHERE substr(date,6,5) = '12-31' ORDER BY date;"

# Export 2026 to CSV
sqlite3 -csv -header fiveyearsbook.sqlite \
  "SELECT date, mood, content FROM entries WHERE date LIKE '2026-%' ORDER BY date" > 2026.csv
```

Encrypted backups must be imported in Fiveyearsbook with their password (or decrypted with AES-256-GCM using the parameters in `manifest.json`).

### Verification script

The repo includes `scripts/verify-sqlite-export.mjs` (`npm run verify:backup -- <file.zip|.sqlite>`). It checks:

1. Zip structure and `manifest.json` validity
2. SHA-256 checksum against `manifest.json` (for unencrypted files)
3. `sqlite3` `PRAGMA integrity_check` equals `ok`
4. Actual row count matches `manifest.entryCount`

It requires the `sqlite3` CLI for steps 3–4 and prints a clear note if `sqlite3` is not installed. For encrypted archives it verifies zip and manifest structure and explains they must be opened in the app.

## Import flow and safety

Import is available in **Settings → Export & import** (click or drag-and-drop). Accepted formats:

- Fiveyearsbook `.zip` backups (encrypted or plain)
- Bare `.sqlite` or `.db` files (detected by the 16-byte `"SQLite format 3\0"` header)
- `.json` backups exported by Fiveyearsbook

Steps performed (`previewImport` / `importData` in `JournalContext`, reading via `src/lib/backup.ts` and `JournalDatabase` in `src/lib/db.ts`):

1. **Isolated open:** incoming data is unpacked and decrypted in memory, then opened in a **separate temporary SQLite `Database`** — never directly into the live database.
2. **Validation:**
   - SQLite 3 file header and minimum size.
   - `PRAGMA integrity_check` must return `ok`.
   - Required tables `entries` and `meta` must exist and `meta.app` must equal `"fiveyearsbook"`.
   - `manifest.json` `format` must be `"fiveyearsbook-backup"`, and `checksumSha256` must match.
   - Schema migration check via `PRAGMA user_version` — files with a newer schema version than the app supports are rejected with a clear message before any changes occur.
3. **Preview modal:** shows entry count, overlapping calendar days with current data, and years covered. For encrypted files, an incorrect password fails cleanly here with a specific message before any import step runs.
4. **Safety snapshot:** a full local snapshot of the current journal is saved to IndexedDB immediately before applying changes.
5. **Apply** the selected mode inside SQLite transactions.

### Merge (`mergeEntries`) — exact rules

Non-destructive; combines two journals:

- Entry `id` already exists locally: compare `updatedAt` (ISO strings). The newer version wins and keeps its incoming `updatedAt`; older incoming versions are skipped.
- New `id`, but **identical `date` + identical trimmed `content`** already exists: skipped (deduplication — importing the same file twice is idempotent).
- Otherwise: **inserted**, preserving the incoming `id` if not already in use (generating a UUID only on ID collision or missing ID).
- Runs inside a single SQLite transaction with rollback on error.
- Journal settings from the imported file are also applied through `saveSettings()` (passed through `sanitizeSettings`).

Returns counts `{ added, updated, skipped, settingsUpdated }`.

### Replace (`replaceAllData`)

- Deletes all current entries and inserts incoming entries inside a single transaction, and restores settings from the file.
- Recoverable afterwards from the **pre-import snapshot** saved in Settings → Local snapshots.

## Relationship to Encrypted Vault

The Encrypted Vault encrypts how your live database is stored **at rest inside IndexedDB on this browser**. It is independent of `.zip` export encryption:

- Exporting a `.zip` while the vault is unlocked reads the in-memory SQLite database — **`.zip` backups are only encrypted if you enter a backup password in the Export card**. Enter a backup password on `.zip` downloads if you want the exported files encrypted too.
- Enabling or changing the vault passphrase never modifies your previously exported `.zip` files.

## Other export formats

### JSON (`fiveyearsbook-YYYY-MM-DD-HHmm.json`)

```json
{
  "format": "fiveyearsbook-json",
  "formatVersion": 1,
  "appVersion": "1.0.0",
  "exportedAt": "…",
  "settings": { "spanPreset": "past-ending-this", "journalTitle": "…" },
  "entries": [ { "id": "…", "date": "YYYY-MM-DD", "content": "…", "mood": 4, "tags": ["…"], "promptId": null, "promptText": null, "createdAt": "…", "updatedAt": "…" } ]
}
```

JSON is not encrypted. It uses the same Merge / Replace preview flow and automatic pre-import snapshot. On import, entries missing valid dates or non-empty content are skipped rather than crashing.

### Markdown `.zip` (`fiveyearsbook-markdown-YYYY-MM-DD-HHmm.zip`)

One file per year that has entries (`<year>/fiveyearsbook-<year>.md`), chronological ascending, with prompt blockquote, body, mood label, and `#tags` footer. Intended for reading and tools like Obsidian — Markdown is export-only (not imported back). For restoration use `.zip` or `.json`.

## Local snapshots

Snapshots live in IndexedDB (`fiveyearsbook-storage`, object store `snapshots`, key path `id`, index on `createdAt`). When the **Encrypted Vault** is enabled, snapshot `bytes` are stored as encrypted `FYBV1` envelopes using the vault key and are re-encrypted on passphrase change:

- Keep up to **20** (`MAX_SNAPSHOTS`); oldest are pruned automatically.
- Created automatically **before** merge imports, replace imports, snapshot restores (snapshots your pre-restore state first, making restore reversible), loading sample data, removing sample data, and erasing all entries.
- Manual snapshots via **Snapshot now** in Settings; restore and delete buttons per snapshot.

> [!WARNING]
> Snapshots live on the same browser profile and device as your live journal. They protect against accidental edits or bad imports — **not** against device loss, disk failure, or clearing browser site data. Only exported `.zip` files stored elsewhere protect against those.

## Moving data between browsers or devices

Because there is no cloud sync, use export/import:

- **Different browsers or devices:** download `.zip` on source device → import with **Merge** on destination device. IDs and `updatedAt` timestamps allow repeated merges without duplicates.
- **Same device, different domain** (for example moving from a `github.io` preview URL to `yourdomain.com`): storage is per origin, so export `.zip` on the old URL and **Merge** on the new URL.

## Last-backup tracking

`localStorage` key `fyb.lastBackupAt` stores the timestamp of the last `.zip` downloaded from either the Settings export button or the top-bar **Backup .zip** button. JSON and Markdown downloads do not update it because they are secondary formats. Settings displays the label and reminder state via `computeBackupReminder()`.
