# Introduction

> **Five years pass quietly. Read them all on one page.**

**Fiveyearsbook** is a local-first, open-source five-year journal diary. It takes everything that makes a physical five-year memory book magical — the same date across five years on one spread, tiny daily friction, and surprise reunions with your past self — and gives it the superpowers only software can offer: instant search, reflection analytics, future time capsules, warm light and dark themes, and portable backups you can hold in your hand.

Source code lives at [github.com/estif34/fiveyearsbook](https://github.com/estif34/fiveyearsbook) under the MIT license.

---

## The five-year journal idea

A traditional five-year diary dedicates one page to each calendar date — **March 14**, **July 4**, **December 31**. Each page is divided into five sections: Year 1, Year 2, Year 3, Year 4, Year 5.

In year one you write at the top. In year two, on the exact same month and day, you read what you wrote a year ago and add a new entry below it. By year five, a single ordinary evening lets you meet five versions of yourself.

Physical five-year books are beautiful, but they have limits:

- You must commit to one specific five-year span in advance.
- Missed days are awkward to fill in, and you cannot see years outside those five.
- You cannot search them, back them up off-site, or move them to a new device.
- Once the fifth year ends, the ritual ends.

Fiveyearsbook keeps the emotional core and removes the limits.

## What you get

| Area | What Fiveyearsbook does |
| --- | --- |
| **Five-Year Log** | The main page of the app. Shows one month-day across five years in **Stack** layout by default (one clean stacked card per year, with a Columns side-by-side toggle available), with today highlighted and past and future years always reachable. |
| **Flexible start year** | Choose past five years ending this year, five complete past years, five years starting this year, the next five years, or **any custom start year** in Settings. Shift windows temporarily with one click. |
| **Past & future writing** | Fill in forgotten days years ago, browse *On This Day* across all years in your archive, or write notes and time capsules to your future self. |
| **Daily questions** | 366 curated prompts — one for every calendar day plus February 29 — so the **same question returns on the same date every year**. Custom rotating questions or free writing too. |
| **Reflection analytics** | Current and longest streaks, year progress percentage, week badges (`W1` through `W53` — ISO or simple), five-year span progress, word counts, moods, and weekday rhythm. |
| **Heatmaps & calendar** | A GitHub-style contribution heatmap for a calendar year, the past 6 months, or the past 12 months, plus a month planner with entry previews. |
| **Fuzzy search** | Search all entries, prompts, and tags with typo tolerance (Damerau-Levenshtein edit distance) plus exact-phrase ranking and real-word highlighting. |
| **Backups** | Actual Budget–style **`.zip` containing a real SQLite database** plus a checksummed manifest, with optional AES-256-GCM password encryption. Merge or replace import, automatic local snapshots, JSON and Markdown exports. |
| **Installable & offline (PWA)** | Installable on desktop and mobile with app icons and a manifest. After the first online visit, a service worker caches the app shell and SQLite WASM engine so journaling works completely offline. |
| **Print / PDF year review** | Print-ready book-formatted pages for a single year, your five-year span, or all entries — save via your browser's "Save as PDF". |
| **Light & dark modes** | **Warm Paper** light theme and **Warm Ink** dark theme — warm, low-glare surfaces, never stark white or pure black. Six non-orange color themes (**Teal** by default, Indigo, Forest, Plum, Burgundy, and Ink) in warm light and dark modes, clean sans-serif interface typography, adjustable entry text size, an interactive 7-step app tour, and a keyboard shortcuts panel (`?`). |
| **DOCS** | This documentation site, rendered from the exact `docs/*.md` files in the repository. |

## Where the app lives

Fiveyearsbook ships **one codebase and one build** that adapts to its hostname:

| URL | What it serves |
| --- | --- |
| `https://fiveyearsbook.com/` | The marketing homepage (perspective ruler, interactive spread preview, features, ownership). |
| `https://fiveyearsbook.com/docs` | This documentation site. |
| `https://app.fiveyearsbook.com/` | **The main application** — opens straight into the Five-Year Log. |
| `https://fiveyearsbook.com/app` (and any `/app` route) | Also works, so bookmarks, local development, and GitHub Pages previews work without subdomain DNS. |
| `http://localhost:5173/` | Landing page during local development. |
| `http://localhost:5173/app` | Application during local development. |

> [!NOTE]
> Host detection lives in `src/lib/urls.ts`. On a host starting with `app.` (for example `app.fiveyearsbook.com` or `app.localhost`), the router mounts the application at `/`. On the root domain, localhost, or GitHub Pages, the application mounts under `/app`.

## Local-first by design

Fiveyearsbook has **no backend server and no user accounts**.

1. Your journal is stored inside your browser as a genuine **SQLite 3 database** running on WebAssembly (`sql.js`).
2. After every change, the serialized SQLite file is written into **IndexedDB** on your device via a serialized write queue (150 ms coalescing for rapid typing, flushed on tab switch or close). The top bar only displays **Saved locally** once the write has completed.
3. Nothing is ever uploaded to a Fiveyearsbook server. There isn't one.
4. Because the live database *is* SQLite, exporting a `.zip` backup is not a lossy conversion — it is the real database file inside a zip archive with a manifest and checksum.

> [!IMPORTANT]
> Local-first means **you are the custodian of your data**. If you clear your browser's site data or lose your device without exporting a `.zip` backup, no cloud server can restore it. Keep a regular backup habit — see [Backups & data](05-backups-and-data.md) and [Privacy & security](06-privacy-and-security.md).

## Where to go next

- New to five-year journaling? Read [Getting started](02-getting-started.md).
- Want to master start years and future notes? Read [The Five-Year Log](03-five-year-log.md).
- Curious how streaks and `W53` are calculated? Read [Insights & statistics](04-insights-and-statistics.md).
- Setting up `fiveyearsbook.com` and `app.fiveyearsbook.com`? Read [Deployment](09-deployment.md).
