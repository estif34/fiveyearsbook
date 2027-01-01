# Source code & contributing

This guide helps you navigate the codebase and make clean contributions. Start with [Architecture](./07-architecture.md) if you want the data-flow picture first, and see `CONTRIBUTING.md` at the repository root for the short PR checklist.

## Development workflow

1. Fork `estif34/fiveyearsbook` and clone your fork.
2. Create a branch from `main` (`feat/…`, `fix/…`, `docs/…`, `refactor/…`).
3. Install and run:
   ```bash
   npm ci
   npm run dev
   ```
4. Make your change and run all checks locally before opening a PR:
   ```bash
   npm run typecheck   # tsc --noEmit
   npm test            # Vitest unit & SQLite integration tests
   npm run build       # production build into dist/
   npm run test:e2e    # Playwright Chromium E2E (set SKIP_E2E_BUILD=1 to skip rebuild)
   ```
5. Commit with clear conventional prefixes (`feat:`, `fix:`, `docs:`, `style:`, `refactor:`, `test:`) and open a pull request into `main`.

GitHub Actions (`.github/workflows/ci.yml`) runs typecheck, unit tests, build, and the Chromium E2E suite on every PR and push to `main`. Pushes to `main` also deploy automatically to **Cloudflare Workers Static Assets** (`fiveyearsbook.com` and `app.fiveyearsbook.com`, via Git integration).

## Module map

### `src/lib` — domain & data layer

| File | Responsibility | Notable exports |
| --- | --- | --- |
| `types.ts` | Shared types and theme list | `JournalEntry`, `JournalSettings`, `AppearanceSettings`, `ACCENT_THEMES`, `AccentColor`, `SpanPreset`, `BackupManifest` |
| `date.ts` | Local-timezone-safe calendar math, ISO & simple weeks, spans | `todayKey`, `toDateKey`, `parseDateKey`, `isValidDateKey`, `addDays`, `diffDays`, `getISOWeek`, `getSimpleWeek`, `getWeekInfo`, `getYearProgress`, `computeSpan`, `getPerspectiveAnchor`, `makeDateKey` |
| `stats.ts` | Pure statistics over entry arrays | `calculateStreaks`, `buildHeatmap`, `computeSpanProgress`, `computeYearBreakdown`, `computeMoodDistribution`, `computeWeekdayRhythm`, `computeTagFrequency`, `countWords`, `totalWords` |
| `search.ts` | Fuzzy search and edit distance | `fuzzySearchEntries`, `editDistanceBounded`, `maxTypoDistance` |
| `prompts.ts` | 366 curated `MM-DD` questions and custom rotation | `DAILY_PROMPTS`, `getPromptForDate` |
| `schema.ts` | SQLite DDL, schema/app version, migrations | `SCHEMA_SQL`, `CURRENT_SCHEMA_VERSION`, `APP_VERSION`, `APP_ID`, `applyMigrations` |
| `sql.ts` | Singleton `sql.js` WASM loader | `getSqlJs()` |
| `db.ts` | `JournalDatabase` wrapper around a `sql.js` `Database` | `JournalDatabase`, `DEFAULT_JOURNAL_SETTINGS`, `sanitizeSettings`, `normalizeTags`, `createId`, `EntryInput` |
| `storage.ts` | IndexedDB wrapper (`state` + `snapshots` stores) and RAM fallback tracking | `loadDatabaseBytes`, `saveDatabaseBytes`, `saveSnapshot`, `listSnapshots`, `getSnapshot`, `deleteSnapshot`, `getStorageBackend`, `clearAllLocalData` |
| `crypto.ts` | WebCrypto encryption and hashing | `encryptBytes`, `decryptBytes`, `sha256Hex`, `PBKDF2_ITERATIONS` |
| `backup.ts` | `.zip` create/read/preview, JSON & Markdown serialization, download helper | `createBackupZip`, `readBackupArchive`, `previewBackupArchive`, `peekBackupEncryption`, `createJsonBackup`, `parseJsonBackup`, `createMarkdownArchive`, `downloadBlob` |
| `backupReminder.ts` | Last-backup tracking and reminder rule | `computeBackupReminder`, `recordBackupCompleted`, `formatLastBackupLabel`, `getLastBackupAtMs` |
| `installPrompt.ts` | PWA install prompt handling | `initPwaListeners`, `subscribeInstallPrompt`, `canPromptInstall`, `promptInstall`, `isRunningStandalone` |
| `sampleData.ts` | Sample journal generator (`fyb-sample-` IDs) | `buildSampleEntries`, `isSampleEntry`, `isSampleDataPresent` |
| `urls.ts` | Domain and cross-host URL helpers | `appTarget`, `appHref`, `homeTarget`, `docsTarget`, `docsHref`, `isAppSubdomain`, `MAIN_ORIGIN`, `GITHUB_URL` |
| `vault.ts` | Encrypted Vault envelope (`FYBV1` magic + salt + IV + AES-GCM ciphertext), PBKDF2 key derivation (`deriveVaultKey`), blob encrypt/decrypt, PIN hashing/verification, `VaultConfig` localStorage helpers | `encryptBlobWithKey`, `decryptBlobWithKey`, `deriveVaultKey`, `hashPin`, `verifyPin`, `isVaultBlob`, `readVaultConfig`, `writeVaultConfig`, `VAULT_ITERATIONS` |
| `storageHealth.ts` | `navigator.storage.persisted`/`persist`/`estimate` helpers and byte formatting | `getStorageHealth`, `requestPersistentStorage`, `formatBytes` |
| `systemBars.ts` | Replaces `<meta name="theme-color">` and `<meta name="color-scheme">` nodes on light/dark switches so Android Chrome repaints system navigation bars | `applySystemBarsTheme` |
| `docMeta.ts` | Shared docs metadata list (`getDocList()` title/description/slug from `docs/*.md`) and `LANDING_SEO` used by both `DocsPage` and SEO | `getDocList`, `LANDING_SEO`, `canonicalForDoc` |
| `shortcuts.ts` | Keyboard shortcut metadata (single source) | `SHORTCUT_GROUPS` |
| `hooks.ts` | Cross-host navigation hook | `useOpenLogDate`, `escapeRegExp` |

### `src/context`

- **`JournalContext.tsx`:** owns `JournalDatabase` instance (`dbRef`), React projection (`entries`, `entriesByDate`, `entriesByYear`, `settings`), serialized persistence queue with vault envelope encoding (`encodeForStorage`), snapshot encryption, unlock/lock lifecycle and auto-lock timers, and `BroadcastChannel` multi-tab sync (including `vault-lock` broadcast and re-lock on cross-tab passphrase change).
- **`ThemeContext.tsx`:** manages `AppearanceSettings`, applies `data-theme`, `data-accent`, `data-font-size` on `<html>`, updates `<meta name="theme-color">`, persists `fyb.appearance.v3`.
- **`ToastContext.tsx`:** non-blocking notifications (`useToast()`).

### `src/components`

| Component | Role |
| --- | --- |
| `Logo.tsx` | `LogoMark` (rounded-cigar fountain pen without pocket clip on `--logo-tile-bg` tile), `LogoWordmark`, `ThemeToggle` |
| `AppLink.tsx` | `SmartLink`, `AppLink`, `DocsLink`, `HomeLink` — domain-aware `<Link>` vs `<a>` |
| `EntryEditor.tsx` | Entry editor: auto-sizing serif textarea, mood buttons, tags, prompt chip, `localStorage` drafts, keyboard save shortcuts |
| `EntryCard.tsx` | Entry display with inline edit toggle, delete confirmation modal, tag links, optional highlight (`highlightQuery` / `highlightTerms`) |
| `Heatmap.tsx` | GitHub-style heatmap grid with month labels, legend, and tooltip |
| `SeoManager.tsx` | Route-aware title, meta description, canonical URL, Open Graph and `robots` meta updater (always `noindex` on app routes). Mounted inside `BrowserRouter` in `main.tsx`. |
| `ErrorBoundary.tsx` | React error boundary — recovery UI with Reload and optional emergency `.zip` download from live DB (wraps `JournalProvider` children and outer providers). |
| `StorageWarningBanner.tsx` | Persistent warning when IndexedDB is blocked and storage falls back to RAM, with one-click `.zip` backup download. |
| `Modal.tsx` | Accessible dialog: focus trap, Escape close, focus restore, scroll lock |
| `TourOverlay.tsx` | 6-step single-spotlight tour (mounted fresh per session, `useLayoutEffect` measurement before paint, text hidden until measured, keyboard navigation) |
| `LockScreen.tsx` | Full-screen lock overlay (PIN or passphrase input, show/hide toggle, error alert); rendered by `JournalProvider` instead of children while locked so app DOM is unmounted. |
| `VaultSettings.tsx` | `VaultSettingsCard` (PIN/vault enable, change PIN/passphrase, auto-lock, lock now, disable modal) and `StorageHealthCard` (eviction protection, quota estimate). |
| `ShortcutsModal.tsx` | `ShortcutsList` and `ShortcutsModal` rendering `SHORTCUT_GROUPS` |
| `LogDatePicker.tsx` | Month/day/year popover for jumping to a date on the log |
| `GithubIcon.tsx` | Inline GitHub SVG mark |

### `src/pages` and styles

- **`LandingPage.tsx`:** concise landing page with comparison-statement H1, interactive spread preview/first-line composer, live theme chips, timeline, short feature cards, privacy band, and shortcuts button.
- **`DocsPage.tsx`:** loads `../../docs/*.md` via Vite `import.meta.glob(..., { query: '?raw', eager: true })`. H1 (`# …`) is used as sidebar title, files sort by numeric filename prefix, internal `./XX-slug.md` links are translated to `/docs/XX-slug`, GitHub callouts (`> [!NOTE]` etc.) and code copy buttons are styled.
- **`src/pages/app/`:** `AppLayout` plus `FiveYearLogPage`, `CalendarPage`, `InsightsPage`, `MemoriesPage`, `SearchPage`, `SettingsPage`, `PrintReviewPage`. Inside the app shell, keep navigation self-contained (no external Docs or GitHub links).
- **`src/styles/`:** `tokens.css` (theme variables), `base.css` (reset, buttons, forms, modals, kbd, shared preview cards), `landing.css`, `app.css` (including `@media print`), `docs.css`.

## Engineering rules to follow

These invariants keep Fiveyearsbook reliable — please preserve them in PRs:

1. **Local calendar dates are `YYYY-MM-DD` strings in local time.** Never use `date.toISOString().slice(0, 10)` for a user's calendar day (shifts dates across timezones). Use `toDateKey` / `parseDateKey` / `addDays` / `diffDays` from `src/lib/date.ts`. Keep UTC timestamps only for audit fields (`createdAt`, `updatedAt`, `lastSavedAt`).
2. **Persist only through `useJournal()` actions.** Components never open IndexedDB directly and never run raw SQL. If you add a bulk operation, add a method on `JournalDatabase` and expose a wrapped action in `JournalContext` so projection refresh, IndexedDB save, and multi-tab broadcast all run.
3. **`sanitizeSettings` must not fight controlled inputs.** Do not `.trim()` strings or replace empty strings with defaults on every keystroke — that breaks typing spaces and clearing fields. Store valid-shaped raw values in `sanitizeSettings`; trim/fallback on `blur` in UI and at display time (`journalTitle.trim() || 'My Five-Year Journal'`).
4. **No `dangerouslySetInnerHTML`.** Render entry text and highlights as React nodes. Keep `react-markdown` without raw HTML plugins.
5. **Single sources of truth:**
   - DOCS prose lives in `docs/*.md` (not duplicated in JSX).
   - Keyboard shortcuts metadata lives in `src/lib/shortcuts.ts` (and must match actual handlers).
   - Prompts live in `src/lib/prompts.ts` keyed by `MM-DD` (exactly 366 unique keys including `02-29` — tested).
   - Accent themes list lives in `ACCENT_THEMES` in `src/lib/types.ts` with matching `tokens.css` blocks.
6. **CSS tokens for surfaces and accents.** Use `var(--bg-elevated)`, `var(--text)`, `var(--accent-button-bg)`, etc., rather than hardcoded light-only colors inside components, so light, dark, and all six accents work. Brand logo cutouts use `var(--logo-tile-bg)`.
7. **Keyboard handlers respect text fields.** Global shortcuts (`/`, `?`, `T`, `[`, `]`) must ignore keypresses when `document.activeElement` is an input, textarea, select, or contenteditable, and ignore Ctrl/Meta/Alt modifiers.
8. **Vault safety invariants:** never write unencrypted bytes to IndexedDB while `vaultConfig.mode === 'vault'` (always go through `encodeForStorage`), always use a fresh random IV per `encryptBlobWithKey` call (never reuse IVs with the same key), derive unlock keys from the **salt embedded in the envelope** rather than assuming config salt, and never reset vault config to `off` without first writing decrypted plaintext back to IndexedDB.
9. **Stable accessible labels.** Prefer real button text and `aria-label` attributes; avoid removing or renaming labels used by E2E tests and assistive technology without updating tests.

## Common contributor tasks

### Add a database column / schema migration

Schema versions are tracked with `PRAGMA user_version` (`CURRENT_SCHEMA_VERSION` in `src/lib/schema.ts`).

1. Bump `CURRENT_SCHEMA_VERSION` (for example 1 → 2) and update `APP_VERSION` / `package.json` if appropriate.
2. Add an incremental block in `applyMigrations(db)` and update `SCHEMA_SQL` so brand-new databases create the latest columns directly:
   ```ts
   if (version < 2) {
     db.run('ALTER TABLE entries ADD COLUMN location TEXT;');
   }
   db.run(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION}`);
   ```
3. Thread the field through **every** entry path — missing one causes silent data loss on import/export:
   - `src/lib/types.ts` (`JournalEntry`)
   - `src/lib/db.ts`: `rowToEntry`, `EntryInput`, `saveEntry` (INSERT and `ON CONFLICT DO UPDATE` columns), `replaceAllData`, `mergeEntries` (both update and insert branches)
   - `src/lib/backup.ts`: `createJsonBackup` (via entry objects), `parseJsonBackup`, and `createMarkdownArchive` if human-readable too
4. Add tests in `tests/db.test.ts`:
   - Fresh database has `user_version` = 2 and round-trips the field.
   - A v1 binary (built without the new column, then migrated via `fromBytes`) upgrades without losing rows.
   - `replaceAllData` and `mergeEntries` preserve the field.

### Add a journal setting

1. Add to `JournalSettings` in `src/lib/types.ts` and `DEFAULT_JOURNAL_SETTINGS` in `src/lib/db.ts`.
2. Add validation in `sanitizeSettings` (allowing partial user input as described above).
3. Add UI controls in `src/pages/app/SettingsPage.tsx` using `updateSettings({ field: value })`.
4. Persistence and `.zip` export/import pick it up automatically because `saveSettings` iterates keys of `sanitizeSettings` output.

### Change keyboard shortcuts

1. Update `src/lib/shortcuts.ts` (`SHORTCUT_GROUPS`).
2. Add/adjust the handler (in `AppLayout.tsx` for global shortcuts or `FiveYearLogPage.tsx` for log shortcuts), respecting the focus and modifier guards above.
3. Add or update an E2E assertion in `tests/e2e.mjs`.

### Update logo or app icons

- Edit SVG geometry in `src/components/Logo.tsx`, `public/favicon.svg`, and `penInner()` in `scripts/generate-icons.mjs` (keep them identical).
- Run `node scripts/generate-icons.mjs` and `npm run screenshots` so PNG icons and README images stay current.

## SEO build pipeline

`npm run build` runs `tsc --noEmit`, `vite build`, and `node scripts/prerender.mjs` (Vite SSR `ssrLoadModule` on `scripts/ssr-entry.tsx` → static `index.html`, `docs.html`, `docs/*.html`, `sitemap.xml`). Canonical origin comes from `VITE_MAIN_DOMAIN` (default `https://fiveyearsbook.com`) so GitHub Pages mirrors canonicalize to the production domain. Keep `SeoManager` and prerender canonical formats consistent when adding public pages.

## Testing approach

### Vitest (`tests/*.test.ts`)

Configured in `vitest.config.ts` with `environment: 'node'` (Node 20+ supplies `crypto.subtle` natively). `src/lib/sql.ts` detects Node and resolves `sql-wasm.wasm` from `node_modules`, so tests run the **real SQLite engine** in-process with no browser required.

Existing suites:

| Test file | Covers |
| --- | --- |
| `date.test.ts` | Local dates, leap years, DST-safe diffs, ISO W53 years, simple weeks, spans, NYE perspective anchor |
| `stats.test.ts` | Streaks & grace rule, future-note exclusion, heatmap buckets, span progress, tags & words |
| `search.test.ts` | Typo/transposition matches, phrase ranking, AND semantics, `journalTitle` raw-preservation |
| `prompts.test.ts` | Exactly 366 unique `MM-DD` keys, yearly recurrence, custom rotation, off mode |
| `db.test.ts` | CRUD, empty-content deletion, validation, foreign/non-SQLite rejection, merge conflict & dedupe rules, replace, tag & setting sanitization |
| `backup.test.ts` | Plain zip round-trip, encrypted round-trip & wrong-password rejection, SHA-256 tamper detection, bare `.sqlite`, JSON, Markdown |
| `backupReminder.test.ts` | 14-day interval and minimum entry thresholds |
| `urls.test.ts` | Routing targets on root domain, `app.` subdomain, localhost, `www` |
| `release.test.ts` | `ErrorBoundary.getDerivedStateFromError` recovery state for Error and string throws |
| `vault.test.ts` | Envelope magic/salt round-trip, fresh IV per save, GCM wrong-passphrase & tamper rejection, PIN hashing/salting & malformed input safety |

### Playwright E2E (`tests/e2e.mjs`)

- Builds production bundle (unless `SKIP_E2E_BUILD=1`), starts `vite preview` on port `4179`, and launches Chromium (`/usr/bin/chromium` when present, else Playwright's bundled browser).
- Tests real browser behavior end to end: IndexedDB persistence across reload, future notes, span presets, theme persistence, sample data cleanup, `.zip` export verified with `sqlite3` CLI, encrypted erase/restore with wrong-password check, subdomain routing via `app.localhost` (`--host-resolver-rules` maps it to 127.0.0.1), DOCS navigation, mobile layout/no-horizontal-overflow, tour sync, fuzzy search, journal rename with spaces, offline reload + offline entry saving with `context.setOffline(true)`, and an isolated context testing Storage health, PIN lock, and Encrypted Vault (ciphertext-only IndexedDB, lock unmounting DOM, wrong/right passphrases, passphrase rotation rejecting old key, disabling back to plain SQLite).

**Tips for reliable E2E tests:**

- Prefer explicit state waits over fixed sleeps — for example wait for `.save-pill` to contain `Saved locally` before reloading, or wait for specific heading text/visibility rather than assuming render timing.
- Keep offline service-worker tests in a fresh isolated `browser.newContext()` so Cache Storage state is clean and matches the build.
- Clean up `localStorage` side effects (custom names, theme choices) if later sections assert on defaults.

## Licensing & brand note

Code is MIT licensed. The Fiveyearsbook name and pen logo are project identity marks — forks are welcome to use the code, but please give a modified fork a distinct name/branding so users aren't confused about where their journal data comes from.
