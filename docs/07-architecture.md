# Architecture

This chapter describes how Fiveyearsbook is structured internally: runtime pieces, persistence flow, state boundaries, host/subdomain routing, and build output.

## Technology stack

| Layer | Choice | Why |
| --- | --- | --- |
| UI framework | **React 19** + **TypeScript** (strict mode) | Predictable UI, end-to-end type safety on data and schema types |
| Bundler & dev server | **Vite 8** (Rolldown) + `@vitejs/plugin-react` | Fast builds, native ESM dev, clean WASM asset handling via `?url` |
| Routing | **React Router 7** (`BrowserRouter`) | Clean URLs on both subdomains and subpaths, nested layout routes |
| Database | **SQLite 3 compiled to WASM (`sql.js` 1.17)** | A real SQLite engine in the browser — export is literally `db.export()` |
| Browser persistence | **IndexedDB** (custom promise wrapper, zero dependencies) | Stores multi-megabyte `Uint8Array` SQLite binaries natively without base64 overhead |
| ZIP archives | **`fflate`** | Tiny, pure-JS, synchronous `zipSync` / `unzipSync` with compression levels |
| Cryptography | **Web Crypto API (`crypto.subtle`)** | Native hardware-backed PBKDF2 + AES-256-GCM + SHA-256 in browsers and Node |
| Icons | **`lucide-react`** (+ custom inline brand SVGs) | Crisp, consistent 1.8px-stroke minimal iconography |
| Markdown | **`react-markdown` + `remark-gfm`** | Renders canonical `docs/*.md` safely without raw HTML execution |
| Styling | **Handcrafted CSS custom properties** (`tokens.css`, `base.css`, `landing.css`, `app.css`, `docs.css`) | Editorial serif typography, exact warm palettes, zero utility-class bloat |
| Unit & integration tests | **Vitest** | Runs the real SQLite WASM engine and WebCrypto in Node |
| Browser E2E tests | **`playwright-core`** driving system Chromium | Tests production builds in a real browser without heavy browser downloads |

## High-level data flow

```
┌─────────────────────────────────────────────────────────────────────────┐
│                              React UI                                   │
│   LandingPage │ FiveYearLog │ Calendar │ Insights │ Memories │ Settings │
└──────────────────────────────┬──────────────────────────────────────────┘
                               │ useJournal() hooks
                               ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                      JournalProvider (React Context)                    │
│  Reactive projection:                                                   │
│   • entries: JournalEntry[]                                             │
│   • entriesByDate: Map<string, JournalEntry[]>   (O(1) date lookup)     │
│   • entriesByYear: Map<number, JournalEntry[]>                          │
│  Actions: saveEntry, deleteEntry, updateSettings, importData, exportZip │
│  Side effects: debounced persist (320ms), BroadcastChannel sync,        │
│               pre-mutation snapshots, toast notifications               │
└───────────────┬───────────────────────────────────────┬─────────────────┘
                │ SQL (prepared statements)             │ exportBytes() / fromBytes()
                ▼                                       ▼
┌───────────────────────────────────┐   ┌───────────────────────────────────┐
│  JournalDatabase (sql.js wrapper) │   │  Backup & Crypto (backup/crypto)  │
│  • SQLite Database in WASM memory │   │  • zipSync / unzipSync (fflate)   │
│  • entries, settings, meta tables│   │  • AES-256-GCM + PBKDF2           │
│  • transactions for merge/replace│   │  • SHA-256 manifest checksum      │
│  • PRAGMA integrity_check        │   │  • JSON & Markdown serializers    │
└───────────────┬───────────────────┘   └───────────────────────────────────┘
                │ Uint8Array (SQLite file bytes)
                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│          IndexedDB: fiveyearsbook-storage                               │
│   objectStore "state"      → { key: 'sqlite', value: Uint8Array }        │
│   objectStore "snapshots"  → StoredSnapshot[] (max 20, keyPath id)       │
└─────────────────────────────────────────────────────────────────────────┘
```

## Why SQLite + an in-memory projection?

A five-year journal is a unique scale profile: even a very prolific writer with 5 entries per day over 10 years has fewer than 20,000 small records — well under 20 MB of SQLite data.

Using `sql.js` gives us **genuine SQLite semantics** (SQL queries, prepared statements, constraints, indexes, transactions, `PRAGMA integrity_check`, and native `.sqlite` files on export). Keeping a read-only array/Map projection in React state gives us:

- **O(1) lookups** by date on the Five-Year Log (`entriesByDate.get('2025-03-14')`).
- **Zero-latency search and filtering** with no network round-trip and no async query race conditions.
- **Simple React memoization** — components recompute derived stats via `useMemo` only when the `entries` array reference changes after a write.

The invariant is simple: **`JournalDatabase` in `dbRef.current` is always the authoritative copy.** Every mutating method in `JournalProvider` calls `db.<method>()`, then re-reads `db.getAllEntries()` and `db.getSettings()` into React state (`syncProjectionFromDb()`), then schedules IndexedDB persistence.

### Persistence timing

1. A mutation runs synchronously against SQLite in WASM.
2. React projection updates immediately (UI shows the new entry in the same frame).
3. Entry and settings mutations call `schedulePersist()`, which marks `saveState = 'pending'` and coalesces rapid changes into a **150 ms debounce timer**. `persistNow()` runs on a **serialized promise queue** (`persistChainRef`) so writes never run concurrently or out of order — each queued write reads the latest SQLite bytes at execution time. Settings (like the journal name input) never trigger 15 overlapping exports per word typed.
4. `persistNow()` runs `db.exportBytes()` (serializes the SQLite file into a fresh `Uint8Array`), writes it into IndexedDB `state` store (`put(copy, 'sqlite')`), sets `lastSavedAt` and `saveState = 'saved'`, and broadcasts `{ type: 'saved', senderId }` on `BroadcastChannel('fiveyearsbook-sync-v1')`.
5. `visibilitychange` (when document becomes hidden) and `pagehide` flush any pending debounce immediately.
6. Tabs receiving a `saved` broadcast from a different `TAB_ID` read the latest bytes from IndexedDB, open a **new** `JournalDatabase` (validating integrity), swap `dbRef.current`, close the old `Database` handle, and refresh their React projection.

## State boundaries: what lives where

A deliberate distinction keeps preferences portable while keeping the UI snappy at first paint:

| State | Storage location | Travels in `.zip` backup? | Why |
| --- | --- | --- | --- |
| Journal entries | SQLite `entries` table → IndexedDB `state` | **Yes** | The core product data |
| Journal settings (start year preset, custom start year, prompt mode, custom prompts, week convention, week start, entry style, heatmap metric, journal title) | SQLite `settings` table (JSON values) | **Yes** | Preferences belong with the journal they describe |
| Appearance (`mode` light/dark/system, `accent`, `fontSize`) | `localStorage` key `fyb.appearance.v3` (migrates `mode` and `fontSize` from legacy `v1`/`v2` keys; default `accent` is `'teal'`) | No (per-device) | Different devices can have different looks; read by an inline script in `index.html` before React mounts so there is no flash of the wrong theme |
| In-progress editor drafts | `localStorage` keys `fyb.draft.*` | No | Ephemeral unsaved typing recovery |
| Log layout preference (`columns` vs `stack`) | `localStorage` key `fyb.logLayout.v1` | No | Per-device choice; **Stack** is the default when unset |
| URL state (`?date=`, `?write=`, `?tab=`, `?q=`, `?tag=`) | React Router `useSearchParams` | N/A | Shareable, bookmarkable, Back-button friendly navigation state |

## Host-aware routing and subdomain logic

Fiveyearsbook has to work in three shapes with **one production bundle**:

1. **Root domain:** `fiveyearsbook.com` (`/` landing, `/docs` docs, `/app` app).
2. **App subdomain:** `app.fiveyearsbook.com` (`/` app, `/calendar` etc.; `/docs` redirects to `https://fiveyearsbook.com/docs`).
3. **Subpath / static host:** `estif34.github.io/fiveyearsbook/` or `localhost:5173` (`/` landing, `/app` app, `/docs` docs, with router `basename="/fiveyearsbook"`).

### How `src/main.tsx` and `src/App.tsx` cooperate

- `main.tsx` sets `<BrowserRouter basename={...}>`:
  - On a host starting with `app.` → `basename = '/'` (the app lives at the root of that origin).
  - Otherwise → `basename = getBasePath() || '/'`, derived from Vite's `import.meta.env.BASE_URL` (`/` normally, `/fiveyearsbook/` on GitHub Pages).
- `App.tsx` checks `isAppSubdomain()` (`hostname.startsWith('app.')`):
  - On an app subdomain, routes mount `<AppLayout />` directly at `/` with children `calendar`, `insights`, `memories`, `search`, `settings`. `/docs` on an app subdomain performs a client redirect to `https://fiveyearsbook.com/docs`.
  - On non-subdomain hosts, routes mount `/` (`LandingPage`), `/docs/:slug?` (`DocsPage`), and `/app` (`<AppLayout />` with nested children).

### Preventing base-path double prefixing

A common SPA bug on GitHub Pages is generating `<Link to="/fiveyearsbook/app">` inside a router already configured with `basename="/fiveyearsbook"`, which resolves to `/fiveyearsbook/fiveyearsbook/app`.

Fiveyearsbook avoids this by contract:

- `appTarget(subPath)`, `docsTarget(path)`, and `homeTarget()` in `src/lib/urls.ts` return `{ href, external }`.
- For **internal** navigation (`external: false`), `href` is always a **router-root-relative path without `BASE_URL`** (`/app`, `/docs/…`, `/`). `<Link>` automatically applies router `basename`.
- For **cross-origin** navigation (`external: true` — e.g. `fiveyearsbook.com` → `https://app.fiveyearsbook.com/...`), `SmartLink` renders a plain `<a href="https://…">` so the browser performs a full navigation to the other origin.
- All cross-app links (including homepage buttons, `#tag` pills, heatmap cells, and Memories links) go through `<SmartLink>` or `<AppLink>` in `src/components/AppLink.tsx`.

## Directory structure

```
fiveyearsbook/
├── .github/workflows/        # CI (typecheck, unit tests, build) and GitHub Pages deployment
├── docs/                     # Canonical Markdown documentation (also rendered at /docs)
│   ├── 01-introduction.md
│   ├── 02-getting-started.md
│   ├── 03-five-year-log.md
│   ├── 04-insights-and-statistics.md
│   ├── 05-backups-and-data.md
│   ├── 06-privacy-and-security.md
│   ├── 07-architecture.md
│   ├── 08-source-code-guide.md
│   └── 09-deployment.md
├── public/                   # Static assets copied verbatim to dist/
│   ├── _redirects            # SPA fallback for Netlify & Cloudflare Pages
│   ├── favicon.svg           # Five-bar spine logo mark
│   ├── robots.txt            # Allows marketing/docs crawl, disallows /app
│   └── sitemap.xml
├── scripts/                  # Node verification utilities (e.g. real sqlite3 CLI check)
├── src/
│   ├── components/           # Reusable UI building blocks (editors, cards, heatmap, modal, links, logo)
│   ├── context/              # ThemeProvider, ToastProvider, JournalProvider
│   ├── lib/                  # Pure domain logic & data layer (framework-independent except hooks.ts)
│   ├── pages/
│   │   ├── app/              # AppLayout + FiveYearLog, Calendar, Insights, Memories, Search, Settings
│   │   ├── LandingPage.tsx   # Marketing homepage
│   │   └── DocsPage.tsx      # DOCS site (imports docs/*.md?raw via Vite glob)
│   ├── styles/               # tokens.css, base.css, landing.css, app.css, docs.css
│   ├── App.tsx               # Host-aware route tree
│   └── main.tsx              # Providers, BrowserRouter basename, stylesheet imports
├── tests/                    # Vitest suites and Playwright E2E script
├── index.html                # Entry HTML, Google Fonts, pre-paint theme script, meta tags
├── package.json
├── tsconfig.json
└── vite.config.ts            # base from VITE_BASE env, port config, WASM build config
```

## Build and bundle notes

- The SQLite WASM binary (`sql-wasm.wasm`, ~688 KB, ~340 KB gzipped) is imported via Vite's `?url` import in `src/lib/sql.ts` and emitted as a hashed asset in `dist/assets/`. `sql.js`'s `locateFile` resolves it correctly under any `base` (`/` or `/fiveyearsbook/`).
- React, React Router, `react-markdown`, and `fflate` are bundled into standard ESM chunks by Vite.
- `vite.pwa.ts` (custom Vite build plugin) emits `manifest.webmanifest` and `sw.js` with paths matching Vite's resolved `base` (`/` on custom domains, `/fiveyearsbook/` on GitHub Pages) and injects the exact hashed JS/CSS/WASM asset list as precache URLs. `sw.js` uses network-first with cached-shell fallback for navigation, `ignoreVary: true` on Cache API lookups (avoiding `Vary` header mismatches), stale-while-revalidate for Google Fonts, and cache-first for hashed same-origin assets. Each build gets a new cache name and old shell caches are removed on `activate`. Heavy SQL parsing runs inside the WASM module asynchronously at startup, so landing page rendering never blocks on SQLite initialization.
