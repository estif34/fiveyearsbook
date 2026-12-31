# Introduction

**Fiveyearsbook** is a local-first, open-source five-year journal diary.

A five-year journal gives each calendar date — for example **June 14** or **December 31** — space for five years of entries. Each time that date comes around, you write a new entry alongside what you wrote in previous years. Fiveyearsbook keeps that format and adds what paper journals cannot do: instant search, recurring questions, custom start years, future notes, analytics, backups, and printing.

Source code is available under the MIT license at [github.com/estif34/fiveyearsbook](https://github.com/estif34/fiveyearsbook).

## Two ways to read these docs

- **To understand or use the app** — read [Getting started](./02-getting-started.md), [The Five-Year Log](./03-five-year-log.md), [Insights & statistics](./04-insights-and-statistics.md), [Backups & data](./05-backups-and-data.md), and [Privacy & security](./06-privacy-and-security.md).
- **To understand the code or contribute** — start with [Architecture](./07-architecture.md), then [Source code & contributing](./08-source-code-guide.md) (and `CONTRIBUTING.md` at the repository root). [Deployment](./09-deployment.md) covers hosting on your own domain.

## Core features

| Feature | How it works |
| --- | --- |
| **Five-Year Log** | Main screen of the app. Shows one month and day across five consecutive years, with Stack (one card per year) or Columns layout. |
| **Configurable start year** | Past five years ending this year, five complete past years, starting this year, next five years, or any custom start year. Windows can also be shifted temporarily by ±5 years. |
| **Past & future writing** | Write in blank past dates, browse *On This Day* across all years in your archive, or leave future notes (time capsules) for specific dates. |
| **Recurring daily questions** | 366 prompts keyed by `MM-DD` (including Feb 29), so the same question returns on the same date every year. Custom rotating questions or free writing also supported. |
| **Fuzzy search** | Searches entries, prompts, and tags with typo tolerance, prefix matching, and exact-phrase ranking. Highlights matched words in the entry. |
| **Reflection analytics** | Current and longest streaks, year progress percentage, ISO-8601 or simple week numbers (`W1`–`W53`), five-year span progress, word counts, mood distribution, and weekday rhythm. |
| **Heatmap & calendar** | GitHub-style activity heatmap (calendar year, past 6 months, past 12 months; by entries or words) plus a month calendar with previews. |
| **Lock & encryption at rest** | Optional **Encrypted Vault** encrypts the SQLite database with AES-256-GCM before writing to IndexedDB and locks on startup/manual/auto-lock. Also includes a lightweight **PIN lock** screen mode and a **Storage health** card for browser eviction protection. |
| **Backups** | Primary format is a `.zip` containing a real SQLite database (similar to Actual Budget) with optional AES-256-GCM password encryption. Also exports JSON and Markdown. Merge or replace on import; 20 rolling local snapshots. |
| **Offline & installable (PWA)** | Web app manifest, app icons, and a service worker that precaches the app shell and SQLite engine so the app runs offline after first load. Installable on desktop and mobile. |
| **Print / PDF** | Formats a year, five-year span, or all entries into book-style pages for browser printing or saving as PDF. |
| **Themes & accessibility** | Six accent themes (Teal, Indigo, Forest, Plum, Burgundy, Ink) with light and dark modes, adjustable entry text size, keyboard shortcuts, and a guided tour. |

## Where the app lives

One codebase and one production build serve different hostnames automatically:

| URL | Content |
| --- | --- |
| `https://fiveyearsbook.com/` | Landing page. Clicking **Open app** goes to `https://app.fiveyearsbook.com/`. |
| `https://fiveyearsbook.com/docs` | This documentation site. |
| `https://app.fiveyearsbook.com/` | Main application (Five-Year Log) at `/`. Subroutes: `/calendar`, `/insights`, `/search`, `/memories`, `/settings`, `/print`. |
| `https://fiveyearsbook.com/app` | Application also works under `/app` on the root domain. |
| `http://localhost:5173/` and `/app` | Local development landing page and app. |
| GitHub Pages (`.../fiveyearsbook/`) | Served under a subpath via `VITE_BASE`; landing at root of that subpath, app at `/app`, DOCS at `/docs`. |

## Local-first model

Fiveyearsbook has **no backend server and no accounts**:

1. Your journal is a real **SQLite 3 database** running in WebAssembly (`sql.js`) in your browser tab.
2. The serialized SQLite file is saved to **IndexedDB** on your device, alongside rolling snapshots.
3. Journal entries and journal settings are never uploaded anywhere.
4. Moving between browsers or devices is done explicitly with backup export and import.

> [!IMPORTANT]
> Because there is no server-side copy, **backups are your responsibility**. Export `.zip` files regularly and keep copies on other storage. If browser site data is cleared without a backup, Fiveyearsbook cannot recover it.
>
> **Multi-device in v1:** Fiveyearsbook does not include live cloud sync. Move between browsers or devices by exporting a `.zip` and importing with **Merge** (deduplicated by ID and `updatedAt`).
