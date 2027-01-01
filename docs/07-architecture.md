# Architecture

This chapter explains how Fiveyearsbook is built for developers reading or contributing to the code.

## Stack

| Layer | Technology | Role |
| --- | --- | --- |
| UI | React 19 + TypeScript (strict) | Components and typed domain models |
| Build | Vite 8 + `@vitejs/plugin-react` | Dev server, bundling, WASM asset resolution |
| Routing | React Router 7 (`BrowserRouter`) | Clean paths, nested layout routes, URL search params |
| Database | `sql.js` 1.17 (SQLite 3 on WebAssembly) | Real SQL queries, constraints, transactions, and native `.sqlite` serialization |
| Persistence | IndexedDB (custom promise wrapper) | Stores serialized SQLite `Uint8Array` and rolling snapshots |
| Backups | `fflate` (`zipSync`/`unzipSync`) | `.zip` archives in memory |
| Crypto | Web Crypto (`crypto.subtle`) | PBKDF2-SHA-256, AES-256-GCM, SHA-256 |
| Icons | `lucide-react` + inline SVG components | UI icons and brand marks |
| Markdown | `react-markdown` + `remark-gfm` | DOCS rendering from `docs/*.md` without raw HTML execution |
| Styling | Custom CSS tokens (`src/styles/*.css`) | Theme palettes, typography, layout, print styles |
| Tests | Vitest + Playwright (`playwright`) | Node/SQLite integration tests and real Chromium E2E tests |

## Data flow

```
React components (pages & shared components)
        │  useJournal() (context actions + state)
        ▼
JournalProvider (src/context/JournalContext.tsx)
  • entries: JournalEntry[]                 (React state projection)
  • entriesByDate / entriesByYear: Maps     (O(1) lookup maps)
  • settings: JournalSettings               (from SQLite settings table)
  • Actions: saveEntry, deleteEntry, updateSettings, importData, snapshots, exports
  • Side effects: serialized IndexedDB writes, BroadcastChannel sync, safety snapshots
        │  synchronous SQL via prepared statements
        ▼
JournalDatabase (src/lib/db.ts, wraps sql.js Database)
  • entries, settings, meta tables; PRAGMA user_version migrations
  • db.export() / new SQL.Database(bytes) with PRAGMA integrity_check
        │  Uint8Array (serialized SQLite 3 file)
        ▼
IndexedDB: fiveyearsbook-storage
  • object store "state"      → key "sqlite" holds latest Uint8Array
  • object store "snapshots"  → up to 20 StoredSnapshot records
```

### Why SQLite plus an in-memory projection?

- **SQLite stays authoritative for persistence and interchange.** All writes go through SQL on `JournalDatabase`; export is literally `db.export()`.
- **Reads are instant from the projection.** After every mutation, `syncProjectionFromDb()` reloads `getAllEntries()` and `getSettings()` into React state and builds `entriesByDate` and `entriesByYear` Maps via `useMemo`. Components read from Maps without async query races.
- At personal-journal scale (thousands to a few tens of thousands of entries, well under a few tens of MB), loading the full projection is fast and makes search, heatmaps, and stats synchronous and memoizable.

### Save pipeline and consistency

1. A context action (`saveEntry`, `deleteEntry`, `updateSettings`, etc.) runs SQL on `JournalDatabase` immediately (updates React state right away).
2. `schedulePersist()` sets `saveState = 'pending'` and starts a **150 ms debounce** timer to coalesce rapid changes (for example typing a journal title).
3. `persistNow()` runs through a **serialized promise chain (`persistChainRef`)**:
   - Pending timer is cleared.
   - Each queued step reads `db.exportBytes()` **at the time it executes** (so it always exports the latest database state, never a stale captured snapshot).
   - Bytes pass through `encodeForStorage()`: in normal mode they are plain SQLite bytes; in Encrypted Vault mode they are encrypted with AES-256-GCM into an `FYBV1` envelope using the unlocked session `CryptoKey` (refusing to write plaintext while locked). Bytes are written to IndexedDB store `state` under key `'sqlite'`, then `saveState` becomes `'saved'` and `lastSavedAt` updates.
   - Top bar displays **Saved locally** only when `saveState === 'saved'` — i.e., after the IndexedDB write completed.
4. **Lifecycle flushes:** `visibilitychange` (document hidden) and `pagehide` call `persistNow(false)` to flush pending debounced saves immediately when switching away or closing.
5. **Unsaved typing protection:** `EntryEditor` separately saves in-progress text/mood/tags/prompt to `localStorage` keys `fyb.draft.*` on keystrokes (cleared on save/cancel), so closing a tab before clicking Save still recovers drafts.
6. **Cross-tab sync:** after each broadcasted save, a `BroadcastChannel('fiveyearsbook-sync-v1')` message with `senderId = TAB_ID` is posted. Other tabs ignore their own messages, load the latest bytes from IndexedDB into a new `JournalDatabase`, swap `dbRef.current`, close the old handle, and refresh their projection.

## State boundaries

| Data | Storage | Exported in `.zip`? | Rationale |
| --- | --- | --- | --- |
| Entries (`entries` table) | SQLite → IndexedDB `state` | Yes | Core journal data |
| Journal settings (`settings` table): `spanPreset`, `customStartYear`, `entryStyle`, `promptMode`, `customPrompts`, `weekConvention`, `weekStart`, `journalTitle`, `heatmapMetric` | SQLite → IndexedDB `state` | Yes | Belong to the journal itself |
| Appearance (`mode`, `accent`, `fontSize`) | `localStorage` `fyb.appearance.v3` | No | Per device; applied before paint by inline script in `index.html` |
| Log layout (`stack` / `columns`) | `localStorage` `fyb.logLayout.v1` | No | Per screen/device (`stack` default) |
| Editor drafts | `localStorage` `fyb.draft.*` | No | Ephemeral until saved |
| First-visit welcome flag | `localStorage` `fyb.onboarding.v1` | No | UI onboarding state |
| Last `.zip` backup timestamp | `localStorage` `fyb.lastBackupAt` | No | Browser/device backup hygiene |
| UI navigation (`?date=`, `?write=`, `?tab=`, `?q=`, `?tag=`, `?scope=`) | URL search params | N/A | Bookmarkable, Back-button friendly |

## Host-aware routing

Fiveyearsbook ships one bundle that serves landing, app, and docs across domains and subpaths.

- **Router basename (`src/main.tsx`):**
  - If hostname starts with `app.` → `basename = '/'` (app lives at origin root).
  - Otherwise → `basename = getBasePath() || '/'`, derived from `import.meta.env.BASE_URL` (`/` normally, `/fiveyearsbook/` on GitHub Pages).
- **Route trees (`src/App.tsx`):**
  - On `app.*` subdomain: `/` mounts `AppLayout` with index `FiveYearLogPage` and child routes `calendar`, `insights`, `memories`, `search`, `settings`, `print`. `/docs` redirects to `${MAIN_ORIGIN}/docs`; `/home` renders the landing page if needed.
  - On other hosts: `/` → `LandingPage`, `/docs` and `/docs/:slug` → `DocsPage`, `/app` mounts `AppLayout` with the same child pages.
- **Link helpers (`src/lib/urls.ts`):**
  - `appTarget(subPath)`, `homeTarget()`, `docsTarget(path)` return `{ href, external }`.
  - `SmartLink` / `AppLink` render `<Link>` for internal targets (`external: false`, router-relative paths without manually prefixing `BASE_URL`) and `<a>` for cross-origin targets (`external: true`, absolute `https://` URLs to `app.<domain>` or the root domain).
  - `VITE_MAIN_DOMAIN` and `VITE_APP_DOMAIN` build-time env vars override default domains (`fiveyearsbook.com` and `app.fiveyearsbook.com`) if you deploy under a different domain.

## PWA & offline architecture

`vite.pwa.ts` is a small custom Vite build plugin (`apply: 'build'`) that generates two build-time artifacts into `dist/` so they always match the active `base` and hashed bundle filenames:

- **`manifest.webmanifest`:** `start_url` and `scope` set to `base`, `display: "standalone"`, icons with relative `src` paths (so they resolve correctly under any base).
- **`sw.js`:** service worker containing:
  - `PRECACHE_URLS`: `index.html`, `manifest.webmanifest`, favicon, icons, and **every emitted `assets/*.{js,css,wasm}`** for that exact build.
  - **Install:** fetches each URL with `{ cache: 'reload' }` and stores a cleaned `Response` (decoded `arrayBuffer()` bytes with `Content-Type` preserved and `Content-Encoding`/`Content-Length` omitted, `Cache-Control: no-cache`) under a unique `CACHE_NAME` per build. Cleaning responses avoids CDN compression-header incompatibilities during offline navigation. `index.html` failure aborts install so broken shells are never activated; non-critical asset failures do not.
  - **Activate:** deletes older `fiveyearsbook-shell-*` caches and calls `clients.claim()`.
  - **Fetch strategy:**
    - Navigations (`request.mode === 'navigate'`): network-first (caching a clean copy for offline), falling back to cached `index.html` offline or on non-OK responses.
    - Google Fonts: cached-first when present (background refresh via `event.waitUntil`), network otherwise with safe non-error fallback so system fonts render offline.
    - Same-origin GET assets: cache-first (`ignoreVary: true`), then network and cache.
  - Service worker is registered only in production builds on window `load` (`src/main.tsx`) so development and first paint never block on it, and open editing sessions are never force-reloaded.

`vite.pwa.ts` also copies `index.html` to `dist/404.html` in `writeBundle` for static hosts that serve `404.html` as fallback.

## Directory layout

```
fiveyearsbook/
├── .github/workflows/     # ci.yml (tests & build) and indexnow seo workflow
├── docs/                  # Canonical Markdown docs (rendered at /docs and on GitHub)
├── public/                # Static files copied verbatim into dist/ (favicon, icons, _headers, etc.)
├── scripts/               # Node utilities: verify-sqlite-export, generate-icons, capture-screenshots
├── src/
│   ├── components/        # Reusable UI components
│   ├── context/           # Theme, Toast, Journal React providers
│   ├── lib/               # Domain logic, SQLite wrapper, backup/crypto, search, dates, stats
│   ├── pages/
│   │   ├── app/           # AppLayout + Log, Calendar, Insights, Memories, Search, Settings, Print
│   │   ├── LandingPage.tsx
│   │   └── DocsPage.tsx
│   ├── styles/            # tokens.css, base.css, landing.css, app.css, docs.css
│   ├── App.tsx            # Route trees (subdomain vs main host)
│   └── main.tsx           # Entry: providers, BrowserRouter, SW registration
├── tests/                 # Vitest suites (*.test.ts) and Playwright E2E (e2e.mjs)
├── index.html             # HTML shell, pre-paint theme script, meta tags
├── netlify.toml           # Netlify build & SPA redirect config
├── vercel.json            # Vercel SPA rewrite config
├── package.json
├── tsconfig.json
├── vite.config.ts         # Vite config (uses vite.pwa.ts)
├── vite.pwa.ts            # Manifest & service worker build plugin
├── vitest.config.ts       # Vitest config (node environment, tests/**/*.test.ts)
└── wrangler.jsonc         # Cloudflare Workers Static Assets config
```
