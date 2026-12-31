# Source code guide

A module-by-module map of the codebase for developers contributing to Fiveyearsbook or auditing how their data is handled.

## `src/lib` — pure domain & data layer

| File | Responsibility | Key exports |
| --- | --- | --- |
| `types.ts` | Shared TypeScript interfaces and union types | `JournalEntry`, `JournalSettings`, `SpanPreset`, `AppearanceSettings`, `BackupManifest`, `ImportPreview`, `SnapshotMeta`, `DailyPrompt` |
| `date.ts` | Local-timezone-safe calendar math (`YYYY-MM-DD` never converted via `toISOString()`), ISO-8601 & simple weeks, year progress, five-year spans, leap years, formatting | `todayKey`, `toDateKey`, `parseDateKey`, `isValidDateKey`, `addDays`, `diffDays`, `getISOWeek`, `getSimpleWeek`, `getWeekInfo`, `getYearProgress`, `computeSpan`, `makeDateKey`, `monthDayOf` |
| `stats.ts` | Pure analytics over entry arrays | `countWords`, `calculateStreaks`, `buildHeatmap`, `computeYearBreakdown`, `computeSpanProgress`, `computeMoodDistribution`, `computeTagFrequency`, `computeWeekdayRhythm`, `entriesByYear`, `totalWords` |
| `prompts.ts` | 366 curated daily questions keyed by `MM-DD` (`01-01`…`12-31` + `02-29`) plus deterministic custom rotation | `DAILY_PROMPTS`, `getPromptForDate(dateKey, mode, customPrompts)` |
| `schema.ts` | SQLite DDL, `APP_ID`, `APP_VERSION`, `CURRENT_SCHEMA_VERSION`, idempotent migration runner | `SCHEMA_SQL`, `applyMigrations(db)` |
| `sql.ts` | Singleton loader for the `sql.js` WASM engine (resolves `sql-wasm.wasm` via Vite `?url` in browser and filesystem path in Node/Vitest) | `getSqlJs()` |
| `db.ts` | `JournalDatabase` class wrapping a `sql.js` `Database` instance. Prepared statements, CRUD, tag normalization, settings sanitization, transactional `replaceAllData` and conflict-aware `mergeEntries` | `JournalDatabase`, `DEFAULT_JOURNAL_SETTINGS`, `normalizeTags`, `sanitizeSettings`, `createId` |
| `storage.ts` | Promise-based IndexedDB wrapper (`fiveyearsbook-storage`) with `state` and `snapshots` stores, automatic snapshot pruning to 20, and an in-memory fallback if IndexedDB is blocked | `loadDatabaseBytes`, `saveDatabaseBytes`, `saveSnapshot`, `listSnapshots`, `getSnapshot`, `deleteSnapshot`, `clearAllLocalData` |
| `crypto.ts` | Web Crypto helpers: PBKDF2-SHA-256 (310k iterations) → AES-256-GCM encryption/decryption and SHA-256 hex digests | `encryptBytes`, `decryptBytes`, `sha256Hex`, `PBKDF2_ITERATIONS` |
| `backup.ts` | `.zip` archive creation and reading (plain & encrypted), bare SQLite file detection, isolated preview, JSON backup parse/create, Markdown archive export, browser file download helper | `createBackupZip`, `readBackupArchive`, `previewBackupArchive`, `peekBackupEncryption`, `createJsonBackup`, `parseJsonBackup`, `createMarkdownArchive`, `downloadBlob`, `formatFileTimestamp` |
| `sampleData.ts` | Deterministic, realistic 5-year sample generator. Every sample ID starts with `fyb-sample-` so sample data can be removed without touching user entries | `buildSampleEntries`, `isSampleEntry`, `isSampleDataPresent` |
| `urls.ts` | Domain & subdomain constants and link target resolution (`{ href, external }`), `BASE_URL` handling | `appTarget`, `appHref`, `homeTarget`, `docsTarget`, `docsHref`, `isAppSubdomain`, `getBasePath`, `GITHUB_URL` |
| `backupReminder.ts` | Pure backup reminder logic (`computeBackupReminder` — 14-day interval, minimum 5 entries for first nudge) and `localStorage` tracking of `fyb.lastBackupAt`. |
| `installPrompt.ts` | Captures `beforeinstallprompt` early, exposes `promptInstall`, `canPromptInstall`, and `isRunningStandalone` for the Settings Install card. |
| `search.ts` | Typo-tolerant fuzzy search (`fuzzySearchEntries` with bounded Damerau-Levenshtein edit distance + transposition support, prefix matching, exact-phrase ranking, `matchedTerms` highlighting) and `editDistanceBounded`. |
| `shortcuts.ts` | Single source of truth for keyboard shortcut metadata (`SHORTCUT_GROUPS`), shared by the `?` modal and the homepage shortcuts section. |
| `hooks.ts` | React hooks that bridge URL/domain helpers with React Router navigation | `useOpenLogDate`, `escapeRegExp` |

## `src/context` — application state

- **`ThemeContext.tsx`:** manages `AppearanceSettings` (`mode`, `accent`, `fontSize`), listens to `prefers-color-scheme` when `mode === 'system'`, and writes `data-theme`, `data-accent`, and `data-font-size` onto `<html>` (which drives all CSS variables in `tokens.css`).
- **`JournalContext.tsx`:** the core `JournalProvider`. Opens IndexedDB bytes on mount via `JournalDatabase.fromBytes()` (or `createEmpty()`), exposes all CRUD, settings, snapshot, export, and import methods, handles debounced persistence, cross-tab `BroadcastChannel` reloads, and safety snapshots before destructive operations.
- **`ToastContext.tsx`:** lightweight accessible toast stack (`role="status"`, `aria-live="polite"`) with auto-dismissal (4 s for info/success, 6.5 s for errors).

## `src/components` — reusable UI

| Component | Purpose |
| --- | --- |
| `Logo.tsx` | `LogoMark` (a slanted **full fountain pen** with a slimmer cap barrel, pocket clip, collar band, and nib — on a high-contrast theme tile `--logo-tile-bg` that works on both light and dark backgrounds), `LogoWordmark`, and `ThemeToggle`. `public/favicon.svg` uses the same pen mark in default Teal. |
| `GithubIcon.tsx` | Inline GitHub mark SVG (lucide-react removed brand icons). |
| `AppLink.tsx` | `SmartLink`, `AppLink`, `DocsLink`, `HomeLink` — render `<a>` for cross-origin targets and React Router `<Link>` for internal targets so subdomain and GitHub Pages base paths never break. |
| `Modal.tsx` | Accessible dialog with Escape handling, Tab focus trap, backdrop click to close, body scroll lock, and focus restoration on close. |
| `EntryEditor.tsx` | Auto-resizing serif editor with mood selector (`MOODS` constant: Heavy/Low/Okay/Good/Bright), tag chips, prompt chip, word counter, `localStorage` draft recovery, and keyboard save shortcuts. |
| `EntryCard.tsx` | Read-only entry display with prompt snapshot, mood label, clickable tag links, edit-in-place toggle, and confirmation modal before deleting. Also exports `highlightText` via query token matching. |
| `TourOverlay.tsx` | Fast 6-step single-spotlight tour (Log, Write, Search, Insights, Start year, `.zip` Backups). Mounted fresh per session, `useLayoutEffect` instant scroll + measurement before paint, text hidden until its spotlight is measured, no position transitions on the spotlight so it stays locked to the target rect during scroll, keyboard (`←` / `→` / `Esc`) support and `?tour=1` deep links. |
| `ShortcutsModal.tsx` | Renders the shared keyboard shortcut reference (`ShortcutsList` and `ShortcutsModal`) from `src/lib/shortcuts.ts`. |
| `Heatmap.tsx` | GitHub-style week-column heatmap with month labels, weekday labels, fixed-position tooltip (never clipped by scroll containers), legend, and click-to-open date callback. |

## `src/pages` — views

- **`LandingPage.tsx`:** hero with interactive spread preview and real first-line composer; perspective ruler (`Y-5` … `Now` … `Y+5`) with clickable year ticks and live context; live year-progress and `W`-week cards; ritual walkthrough; feature bento; dark ownership band; footer with DOCS and GitHub links.
- **`DocsPage.tsx`:** loads `../../docs/*.md` via `import.meta.glob(..., { query: '?raw', eager: true })` at build time. Provides filterable sidebar, `/docs/:slug` routes, GitHub-style callout parsing (`> [!NOTE]`, `> [!WARNING]`, etc.), copyable code blocks, GFM tables in scroll wrappers, and cross-document `./XX-name.md` link rewriting to `/docs/XX-name`.
- **`pages/app/PrintReviewPage.tsx`:** Print-ready book pages for a year, five-year span, or all entries (`/app/print`, `/print` on the app subdomain), with print-only CSS (`@media print`) hiding all app chrome.
- **`pages/app/`:** `AppLayout` (sidebar, topbar with instant `.zip` backup, streak card, mobile bottom nav, `/` shortcut) and the six app views: `FiveYearLogPage`, `CalendarPage`, `InsightsPage`, `MemoriesPage`, `SearchPage`, `SettingsPage`.

## Common maintenance recipes

### Adding a database migration (schema version 2 example)

Schema changes are governed by SQLite's built-in `PRAGMA user_version`, managed in `src/lib/schema.ts`.

1. Bump `CURRENT_SCHEMA_VERSION` from `1` to `2`.
2. Extend `applyMigrations(db)`:
   ```ts
   // in schema.ts
   export const CURRENT_SCHEMA_VERSION = 2;

   export function applyMigrations(db: any): void {
     const row = db.exec('PRAGMA user_version');
     let version = Number(row[0]?.values?.[0]?.[0] ?? 0);
     if (version > CURRENT_SCHEMA_VERSION) {
       throw new Error(`Database schema ${version} is newer than supported ${CURRENT_SCHEMA_VERSION}.`);
     }
     if (version < 1) {
       db.run(SCHEMA_SQL); // baseline v1 tables
     }
     if (version < 2) {
       db.run('ALTER TABLE entries ADD COLUMN location TEXT;');
     }
     db.run(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION}`);
   }
   ```
   Note: `SCHEMA_SQL` should also be updated to include new columns for brand-new databases.
3. Update `JournalEntry` in `src/lib/types.ts` (e.g. `location?: string | null`).
4. Update `rowToEntry()`, `EntryInput`, `saveEntry()`, `replaceAllData()`, and `mergeEntries()` in `src/lib/db.ts` to read and write the column.
5. Add round-trip tests in `tests/db.test.ts` proving: a v1 database opens and upgrades cleanly, `user_version` becomes `2`, and exporting and re-importing preserves the new field.
6. Keep backwards compatibility: a v1 backup must still import into a v2 app without data loss.

### Adding a new setting

1. Add the field and default to `JournalSettings` in `types.ts` and `DEFAULT_JOURNAL_SETTINGS` in `db.ts`.
2. Add any validation/clamping in `sanitizeSettings()` (never trust values read from an imported file blindly — validate booleans, numbers, and enums there).
3. Because `saveSettings` writes every key in `Object.entries(next)` to the `settings` table as JSON, persistence and export/import automatically include your new setting once `sanitizeSettings` allows it.
4. Add UI controls in `SettingsPage.tsx`.

### Styling conventions

- Never hard-code hex colors for component surfaces inside page components — use CSS tokens (`var(--bg-elevated)`, `var(--text-secondary)`, `var(--accent-soft)`, `var(--border)`).
- All theme variations are driven from `src/styles/tokens.css` through `<html data-theme="light|dark" data-accent="forest|clay|indigo|plum" data-font-size="small|medium|large">`.
- Typography roles:
  - `--font-display` (`Inter` sans-serif): headlines, wordmark, page titles, year numbers, and big KPI numbers — clean, modern, and understated (no ornate italics).
  - `--font-serif` (`Newsreader`): journal entry text, prompts — writing should feel like a book.
  - `--font-sans` (`Inter`): UI controls, labels, navigation.
  - `--font-mono` (`JetBrains Mono`): week badges (`W53`), dates in metadata, code.

## Testing strategy

- **Unit tests (`tests/*.test.ts` with Vitest):**
  - `date.test.ts` — local date round-trips, DST-safe day diffs, leap years, ISO week boundaries including 53-week years (2026, 2020), simple weeks with Monday/Sunday starts, all five `computeSpan` presets, Feb 29 fallback.
  - `stats.test.ts` — streak grace rule (yesterday vs today), longest streak across gaps, exclusion of future notes from streaks, heatmap levels and ranges, span progress.
  - `prompts.test.ts` — exactly 366 unique `MM-DD` IDs with Feb 29 present, same-date prompts identical across different years, custom prompt determinism.
  - `db.test.ts` — SQLite CRUD, tag normalization, empty-content deletion semantics, merge newer-`updatedAt` conflict resolution, exact-duplicate skipping, multi-entry per date support, settings sanitization, non-SQLite file rejection, integrity validation.
  - `backup.test.ts` — unencrypted `.zip` round-trip, password-encrypted `.zip` round-trip (correct password succeeds, wrong password fails cleanly), SHA-256 tamper detection, bare `.sqlite` file import, JSON round-trip, Markdown archive structure.
- **Browser E2E (`tests/e2e.mjs`):** builds and previews the real production bundle, drives headless Chromium via `playwright-core` to test homepage composer → journal persistence across reload, Five-Year Log span presets, dark mode toggling, `.zip` export download, and DOCS rendering.
