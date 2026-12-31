# Fiveyearsbook

> **Five years pass quietly. Read them all on one page.**

Fiveyearsbook is a **local-first, open-source five-year journal diary** — everything that makes a physical five-year memory book magical (one date, five years side by side, daily questions that return every year), rebuilt as a real product with instant search, reflection analytics, future time capsules, and portable **SQLite `.zip` backups**.

[![CI](https://github.com/estif34/fiveyearsbook/actions/workflows/ci.yml/badge.svg)](https://github.com/estif34/fiveyearsbook/actions/workflows/ci.yml)
[![Deploy GitHub Pages](https://github.com/estif34/fiveyearsbook/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/estif34/fiveyearsbook/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-17746d.svg)](LICENSE)

### Links

| | |
| --- | --- |
| **Live preview (GitHub Pages)** | **[estif34.github.io/fiveyearsbook](https://estif34.github.io/fiveyearsbook/)** · [Open app](https://estif34.github.io/fiveyearsbook/app) · [DOCS](https://estif34.github.io/fiveyearsbook/docs) |
| **Production landing page** | `https://fiveyearsbook.com` *(point DNS to deploy — see [Deployment](docs/09-deployment.md))* |
| **Production main app** | `https://app.fiveyearsbook.com` (subdomain) — `/app` also works on any host |
| **Production DOCS** | `https://fiveyearsbook.com/docs` |
| **Repository** | [github.com/estif34/fiveyearsbook](https://github.com/estif34/fiveyearsbook) |

---

## Screenshots

### The homepage — five years back is as close as five years ahead

![Fiveyearsbook landing page in warm light](docs/screenshots/landing-light.jpg)

### The Five-Year Log — five years of one date, stacked cleanly

| Warm Paper (light mode) | Warm Ink (dark mode) |
| --- | --- |
| ![Five-Year Log light mode](docs/screenshots/five-year-log-light.jpg) | ![Five-Year Log dark mode](docs/screenshots/five-year-log-dark.jpg) |

### Reflection analytics & warm dark mode

![Insights and reflection analytics in dark mode](docs/screenshots/insights-dark.jpg)

---

## What makes it a real five-year journal

- **The Five-Year Log is the main page.** One month-day across five years in **Stack layout by default** (clean vertical year cards with generous room to write, plus a one-click Columns toggle), with today highlighted, a prompt banner, and past and future years always writable.
- **Adjustable start year.** Set the five-year span in **Settings**:
  - *This year + past 4 years* (`2022–2026`)
  - *Five complete past years* (`2021–2025`)
  - *Five years starting this year* (`2026–2030`)
  - *The next five years* (`2027–2031`)
  - *Custom start year* (any year — e.g. the year your physical diary started, or `2018–2022`)
  - Shift the visible window temporarily with **−5 / +5 years** and **Reset**.
- **Past, present, and future all supported:**
  - Fill in blank days from years ago.
  - **On This Day** across your entire archive (even outside the 5-year window) plus a **Past years** browser.
  - **Future notes / time capsules** to coming years with live countdowns — kept out of streak math so they never cheat your consistency stats.
- **366 recurring daily questions** (plus Feb 29) keyed by `MM-DD`, so the **exact same question returns every year** on that date — the *Q&A a Day* soul of five-year books. Custom rotating questions or free writing too.
- **Reflection analytics without guilt:**
  - Current & longest streaks (with sensible same-day grace so your streak isn't 0 before breakfast).
  - **How far the year has gone**: exact percentage (`99.9%`), day-of-year, days remaining.
  - **Week badges** from `W1` to `W53` — choose true **ISO-8601** weeks (real W53 in years like 2026) or simple calendar weeks.
  - Five-year span progress bar segmented by year, year-by-year bars, word counts, mood distribution, weekday rhythm, and tag themes.
- **GitHub-style heatmap** for a calendar year, the past **6 months**, or **12 months** — colored by entry count or word count — plus a month planner with entry previews and ISO week markers.
- **Six themes (none orange) in light & dark mode.** Teal (default), Indigo, Forest, Plum, Burgundy, and Ink on warm paper light and warm charcoal dark backgrounds — never pure white or black. **Try them live** with the *Try a theme* bar on the homepage (it remembers your pick in the app too) or with visual preview cards in Settings.
- **Installable offline app (PWA).** Install Fiveyearsbook on desktop or phone with the pen icon — after first load, the app shell, JS/CSS, and SQLite WASM engine are precached by a service worker, so it opens and saves entries even with the internet off.
- **Smart backup reminders.** Settings shows when your last `.zip` backup was exported and gently reminds you after 14 days (never on day one — a tiny dot on the top-bar Backup button lets you know without nagging).
- **Print / Save as PDF Year Review.** Turn a year, your five-year span, or all years into clean book-formatted pages at `/app/print` — open the browser's Print dialog and choose *Save as PDF*.
- **Fuzzy search.** Typo-tolerant search (transpositions and missing letters like `freind` → `friend` still match) that highlights the real matched words in entries.
- **Guided tour & keyboard shortcuts.** A fast, docked interactive spotlight tour (highlighting sidebar and page together) (**Take a tour** on the homepage, sidebar, or Settings) walks you through the Five-Year Log, Calendar, Insights, Memories, and Backups. Press `?` anywhere in the app for shortcuts (`T` = today, `[` / `]` = previous/next day, `/` = search).
- **Slanted fountain-pen logo.** Original SVG mark of a slanted full pen (barrel, clip, collar, nib) whose tile follows your selected theme color.

## Backups you actually own (Actual Budget style)

Primary export is a **`.zip` containing a real SQLite database**, just like Actual Budget:

```
fiveyearsbook-2026-12-31-1704.zip
├── fiveyearsbook.sqlite     # Standard SQLite 3 file — opens in sqlite3 & DB Browser for SQLite
├── manifest.json            # Entry count, date range, app/schema version, SHA-256 checksum
└── README.txt               # Instructions & sqlite3 CLI examples inside the archive
```

- **Optional password encryption:** encrypt the SQLite file inside the zip with **AES-256-GCM** using a key derived via **PBKDF2-SHA-256 (310,000 iterations)** and a fresh salt & IV on every export. Wrong passwords and tampered ciphertext fail authentication cleanly; decrypted files are verified against their SHA-256 checksum.
- **Two import modes:** **Merge** (newer `updatedAt` wins per entry ID; identical date+content duplicates skipped) or **Replace**.
- **Safe by default:** importing previews the file in an isolated temporary database, runs `PRAGMA integrity_check`, and saves an automatic **local snapshot** before changing anything. Up to 20 rolling snapshots are kept in IndexedDB and can be restored in one click.
- **Open formats too:** JSON backup and **Markdown `.zip`** (one formatted `.md` file per year — great for Obsidian).

### Verify a backup without Fiveyearsbook

Unzip and query with standard tools:

```bash
unzip fiveyearsbook-2026-12-31-1704.zip
sqlite3 fiveyearsbook.sqlite "PRAGMA integrity_check;"
sqlite3 fiveyearsbook.sqlite "SELECT date, content FROM entries ORDER BY date LIMIT 5;"
```

Or run the included verifier script, which checks zip structure, SHA-256 checksum, entry count against `manifest.json`, and runs real `sqlite3` integrity checks:

```bash
npm run verify:backup -- /path/to/fiveyearsbook-backup.zip
```

## Privacy & security

- **Local-first by architecture.** No server, no accounts, no analytics. Your journal is a SQLite database persisted to **IndexedDB** on your device (`sql.js` WebAssembly). Nothing is uploaded anywhere.
- **Multi-tab sync** via `BroadcastChannel` keeps two open tabs from overwriting each other.
- **Draft protection** keeps half-written new entries in `localStorage` until saved.
- **XSS-safe:** zero `dangerouslySetInnerHTML`; Markdown in DOCS is rendered without raw HTML execution.
- **Open source (MIT)** so you can read every line and verify these claims yourself.

## Quick start

Requires **Node.js 20+** (22+ recommended).

```bash
git clone https://github.com/estif34/fiveyearsbook.git
cd fiveyearsbook
npm ci
npm run dev
```

Open:

- `http://localhost:5173/` — landing page (includes an interactive first-line composer that saves straight into your journal)
- `http://localhost:5173/app` — the main Five-Year Log application
- `http://localhost:5173/docs` — DOCS website

Want to look around first? In **Settings → Explore & reset**, click **Load sample journal**. Sample entries use dedicated `fyb-sample-…` IDs and can be removed in one click without touching your own writing.

### Testing & scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Vite dev server on port 5173 |
| `npm run build` | Strict TypeScript check + production build into `dist/` |
| `npm run preview` | Serve production `dist/` locally on port 4173 |
| `npm test` | 39+ Vitest unit & integration tests (date/ISO week math, streaks, 366 prompts, real SQLite CRUD & merge, zip + AES-256 encryption + checksum tamper tests) |
| `npm run test:e2e` | Full Playwright Chromium E2E suite against production build (includes subdomain routing via `app.localhost`, encrypted backup erase/restore, mobile layout) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run verify:backup` | Verify an exported `.zip` with `sqlite3` CLI |

## Architecture & deployment

One static build powers every hostname and subpath:

- `fiveyearsbook.com` → landing page at `/`, DOCS at `/docs`, app also available at `/app`.
- `app.fiveyearsbook.com` (any hostname starting with `app.`) → **Five-Year Log app at `/`** (`/calendar`, `/insights`, `/memories`, `/search`, `/settings`).
- GitHub Pages (`estif34.github.io/fiveyearsbook/`) → automatically uses Vite `BASE_URL` as router `basename` with `404.html` SPA fallback via `.github/workflows/deploy-pages.yml`.

Detailed setup for **Cloudflare Pages, Netlify, Vercel, Nginx (with separate `server` blocks for `fiveyearsbook.com` and `app.fiveyearsbook.com`), and GitHub Pages**, plus DNS records and TLS requirements, is in **[Deployment](docs/09-deployment.md)**.

## Documentation (source of truth)

The DOCS page inside the app renders **these exact Markdown files** — so GitHub and `/docs` never drift apart:

1. [Introduction](docs/01-introduction.md)
2. [Getting started](docs/02-getting-started.md)
3. [The Five-Year Log](docs/03-five-year-log.md)
4. [Insights & statistics](docs/04-insights-and-statistics.md)
5. [Backups & data (SQLite .zip)](docs/05-backups-and-data.md)
6. [Privacy & security](docs/06-privacy-and-security.md)
7. [Architecture](docs/07-architecture.md)
8. [Source code guide](docs/08-source-code-guide.md)
9. [Deployment](docs/09-deployment.md)

## License

[MIT](LICENSE) — built to outlast the decade, and to belong to you.
