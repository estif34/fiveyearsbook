# Fiveyearsbook

> **Five years of your life, on one page.**

Fiveyearsbook is a local-first, open-source **five-year journal diary**. It follows the paper five-year diary format — each date holds five years of entries — and adds instant search, recurring questions, custom start years, analytics, heatmaps, and portable SQLite backups.

[![CI](https://github.com/estif34/fiveyearsbook/actions/workflows/ci.yml/badge.svg)](https://github.com/estif34/fiveyearsbook/actions/workflows/ci.yml)
[![Deploy GitHub Pages](https://github.com/estif34/fiveyearsbook/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/estif34/fiveyearsbook/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-17746d.svg)](LICENSE)

### Links

| | |
| --- | --- |
| **Production** | Landing: **[fiveyearsbook.com](https://fiveyearsbook.com)** · App: **[app.fiveyearsbook.com](https://app.fiveyearsbook.com)** · Docs: **[fiveyearsbook.com/docs](https://fiveyearsbook.com/docs)** |
| **Interactive demo** | **[fiveyearsbook.com/demo](https://fiveyearsbook.com/demo)** — explore with sample data in an isolated in-memory sandbox (never touches a real journal) |
| **Preview mirror (GitHub Pages)** | [estif34.github.io/fiveyearsbook](https://estif34.github.io/fiveyearsbook/) |
| **Source repository** | [github.com/estif34/fiveyearsbook](https://github.com/estif34/fiveyearsbook) |

---

## Screenshots

![Landing page in light mode](docs/screenshots/landing-light.jpg)

| Five-Year Log — light mode | Five-Year Log — dark mode |
| --- | --- |
| ![Five-Year Log light](docs/screenshots/five-year-log-light.jpg) | ![Five-Year Log dark](docs/screenshots/five-year-log-dark.jpg) |

![Reflection analytics in dark mode](docs/screenshots/insights-dark.jpg)

---

## Features

- **Five-Year Log as the main page** — one month and day across five years, Stack layout by default with Columns toggle, `?date=` deep links, and `T` / `[` / `]` navigation shortcuts.
- **Configurable start year** — three focused options: five years starting this year (default, current year is Year 1), past 5 years including this year, or any custom start year, with temporary ±5-year window shifting.
- **Past, present & future notes** — fill in missed days, browse *On This Day* across all years, explore past years by month, and write time-capsule notes to future dates (excluded from streaks).
- **366 recurring daily questions** keyed by `MM-DD` so the same question returns on the same date each year (plus custom rotating questions or free writing).
- **Fuzzy search** — typo-tolerant (Damerau-Levenshtein with transpositions), prefix and exact-phrase ranking, year/tag filters, and matched-word highlighting.
- **Reflection analytics** — current and longest streaks, year progress %, ISO-8601 or simple week badges (`W1`–`W53`), five-year span progress, word counts, mood and weekday charts, and a **Mood heatmap** coloring days by mood with average mood and period-over-period change. The consistency heatmap (year / 6 months / 12 months; entries or words) lives on **Calendar & Heatmap**.
- **Backups (Actual Budget style)** — `.zip` containing a real **SQLite** database plus a SHA-256 manifest, with optional **AES-256-GCM password encryption** (PBKDF2-SHA-256, 310k iterations). Isolated preview before import, Merge or Replace modes, JSON and Markdown exports, and 20 rolling local snapshots plus gentle 14-day backup reminders.
- **Local-first privacy** — real SQLite database in the browser (`sql.js` WASM) persisted to IndexedDB. No accounts, no server-side journal storage, no entry data ever uploaded. Anonymous usage counters (no cookies, no entry content; Do Not Track respected).
- **Encrypted Vault & PIN lock** — optional AES-256-GCM encryption of the database at rest in IndexedDB with passphrase unlock, auto-lock timer, and Lock button (plus a lightweight PIN screen-lock mode). Storage health card uses `navigator.storage.persist()` and quota estimates to guard against browser eviction.
- **Six themes in light & dark** — Teal (default), Indigo, Forest, Plum, Burgundy, and Ink on warm paper and warm charcoal surfaces (no orange, no pure white/black).
- **Installable offline app (PWA)** — install on desktop/mobile with the pen icon and journal offline; service worker precaches app shell and SQLite WASM.
- **Extras** — 6-step single-spotlight guided tour, `?` shortcuts panel, Print / Save as PDF year review, and a classic rounded-cigar fountain pen logo (no pocket clip).

## Anonymous usage counts (owner analytics)

There is no sign-in, so Fiveyearsbook does not count logins. Instead, the Cloudflare Worker (`src/worker.ts`) can record **anonymous, cookie-free usage events** in a Cloudflare **D1** database and show them on a **password-protected `/stats` dashboard**:

- **What is counted:** page views (coarse route groups like `landing`, `docs`, `log`, `insights` — never raw query strings such as `?date=`), daily active devices, app opens, **first real journal entry saved** (once per browser, excluding sample data), backups exported, encrypted vaults enabled, and PWA installs.
- **How "a user" is counted:** a random UUID stored in `localStorage` on that browser (`vid`), deduplicated with `COUNT(DISTINCT vid)`. Without accounts this counts browsers/devices, not verified people across devices.
- **What is never sent:** entry text, prompts, journal dates, tags, moods, word counts, or cookies. IP addresses are never written to D1 (only a 2-letter country code from Cloudflare's edge).
- **Scope & browser signal:** only runs on the official `fiveyearsbook.com` / `app.fiveyearsbook.com` domains (never localhost or GitHub Pages mirrors), respects browser **Do Not Track** (and any local opt-out flag set by an earlier build), and can be compiled out entirely with `VITE_TELEMETRY=off`. There is no user-facing toggle in Settings.
- **Setup & viewing:** see [Deployment → Anonymous usage analytics](docs/09-deployment.md#anonymous-usage-analytics-cloudflare-d1). It is inert (503 / 404 no-ops) until both a `STATS_DB` D1 binding and a `STATS_PASSWORD` secret are configured.

## Quick start

Requires **Node.js 22+** (or 20.19+) and npm.

```bash
git clone https://github.com/estif34/fiveyearsbook.git
cd fiveyearsbook
npm ci
npm run dev
```

Open `http://localhost:5173/` (landing) or `http://localhost:5173/app` (app). Explore sample data anytime via **Settings → Load sample journal** (removable in one click without touching your own entries).

### Checks

| Command | What it runs |
| --- | --- |
| `npm run typecheck` | Strict TypeScript check |
| `npm test` | Vitest unit and real-SQLite integration tests |
| `npm run build` | Production build into `dist/` (typecheck + Vite + PWA assets) |
| `npm run test:e2e` | Playwright Chromium end-to-end suite (routes, backups, encryption, subdomains, offline) |
| `npm run verify:backup -- <file.zip>` | Verify a backup `.zip` with `sqlite3` CLI, checksums, and row counts |

## SEO & discoverability

Landing page and all 9 documentation pages are **statically prerendered into real HTML** at build time (`scripts/prerender.mjs`, pure Node Vite SSR — no headless browser required on build hosts), with keyword titles/descriptions, canonical URLs, Open Graph/Twitter cards + `og-image.png`, `SoftwareApplication` JSON-LD, sitemap (`sitemap.xml`), and automated **IndexNow** submission to Bing/Yandex on deploy. Private app routes and `app.*` subdomains are `noindex`.

> New domains are not indexed by Google automatically — submit `https://fiveyearsbook.com/sitemap.xml` and request indexing in **Google Search Console** (and import into **Bing Webmaster Tools**). Step-by-step instructions are in [Deployment → Search engine indexing](docs/09-deployment.md#search-engine-indexing-seo).

## v1.0 scope & roadmap

- **In v1.0:** five-year log, custom start years, prompts, past & future notes, fuzzy search, analytics & heatmaps, `.zip` SQLite backups (with optional AES-256 encryption), JSON/Markdown exports, local snapshots, Encrypted Vault & PIN lock, storage eviction protection, installable offline PWA, print/PDF, themes, guided tour, and error/draft recovery safety nets.
- **Cross-device transfer in v1:** `.zip` export → **Import → Merge** (deduplicated, conflict-aware). Live multi-device sync is **not** in v1 and is planned for a future release.

## Documentation & contributing

Full documentation lives in **`docs/`** (rendered directly on the website at `/docs` — single source of truth):

1. [Introduction & features](docs/01-introduction.md)
2. [Getting started](docs/02-getting-started.md)
3. [The Five-Year Log](docs/03-five-year-log.md)
4. [Insights & statistics](docs/04-insights-and-statistics.md)
5. [Backups & data (SQLite format & import/export)](docs/05-backups-and-data.md)
6. [Privacy & security](docs/06-privacy-and-security.md)
7. [Architecture](docs/07-architecture.md)
8. [Source code & contributing guide](docs/08-source-code-guide.md)
9. [Deployment (Cloudflare, Netlify, Vercel, Nginx, GitHub Pages, custom domains)](docs/09-deployment.md)

Also see **[CONTRIBUTING.md](CONTRIBUTING.md)** for setup, PR checks, and core engineering rules.

## License

Code is [MIT](LICENSE) licensed. The Fiveyearsbook name and logo are project branding — forks offered as hosted services should use their own identity.
