# Getting started

This chapter walks you through running Fiveyearsbook locally, writing your first entries, and building a sustainable five-year habit.

## Run locally

Requirements: **Node.js 20+** (Node 22 or 24 recommended) and npm.

```bash
git clone https://github.com/estif34/fiveyearsbook.git
cd fiveyearsbook
npm install
npm run dev
```

Vite starts a development server at `http://localhost:5173`:

- Open `http://localhost:5173/` for the **landing page**.
- Open `http://localhost:5173/app` for **the main application (Five-Year Log)**.
- Open `http://localhost:5173/docs` for **DOCS**.

Other useful scripts:

| Command | What it does |
| --- | --- |
| `npm run build` | Type-checks with `tsc --noEmit` and builds a production bundle into `dist/`. |
| `npm run preview` | Serves the production `dist/` build locally on port `4173`. |
| `npm run typecheck` | Runs strict TypeScript checks without emitting files. |
| `npm test` | Runs the Vitest unit and integration test suite (date math, stats, SQLite, backups, encryption). |
| `npm run test:e2e` | Runs the Playwright browser smoke test against the production preview server. |

## Your first five minutes

1. **Open the Five-Year Log** (`/app`, or `/` on `app.fiveyearsbook.com`).
2. Look at the five year cards for today's month and day. Your current year is highlighted with an accent border.
3. If your current year is blank, the editor for today is already open — just start typing. You can write a single sentence or five paragraphs.
4. Click **Save entry** or press **`Ctrl+S` / `Cmd+S`**. You will see the toast confirmation and the status pill in the top bar switch to **Saved locally**.
5. Next time you open the app on the same browser, your entry is loaded straight from the local SQLite database.

### Start on the homepage

The landing page has a **five-year spread preview card** with an input labeled *"Your YYYY line — try it right here"*.

If you type a line there and press **Keep this page**, Fiveyearsbook:

1. Saves that line into your real local journal for today's date (after the SQLite engine finishes initializing).
2. Persists it to IndexedDB immediately.
3. Navigates you to the Five-Year Log with today's page open.

## Try the sample journal

Want to see what five years of overlapping memories, heatmaps, and streaks feel like before committing your own?

1. Go to **Settings** (`/app/settings`).
2. Scroll to **Explore & reset** and click **Load sample journal**.
3. Your Five-Year Log span is automatically set to the current year plus the previous four so the sample years fill the columns.

**Your real entries are never touched.** Sample entries have IDs prefixed with `fyb-sample-`. Clicking **Remove sample entries** in Settings removes only those IDs, and an automatic snapshot is taken both before loading and before removing.

## Search (typos welcome)

Search (`/`) uses fuzzy matching on top of exact and prefix matching — misspelled words like `freind` still find `friend`, and `firsst` finds `first`. Results rank exact phrases first, then exact words, prefixes, and close typos, and highlight the actual matched words in the entry. Filter by year or tag, and sort by **Best match**, newest, or oldest.

## Guided tour

Fiveyearsbook includes a built-in, 6-step interactive tour focused on the core features with **one spotlight per step**: Five-Year Log → Write & daily question → Search → Streaks & Insights → Start-year preferences → SQLite `.zip` backups.

### How it appears on a first visit (industry standard)

Following standard SaaS onboarding practice (like Linear, Notion, and Intercom):

- **No forced modal on the homepage.** First-time visitors on the landing page are never interrupted by an automatic walkthrough — they have a prominent **Take a tour** button when they want it.
- **One-time, non-blocking welcome card in the app.** The first time someone opens the application (and only the first time), a small welcome card appears in the bottom-right corner offering **Start tour** or **Start writing**. It never blocks the page.
- **Never nagged twice.** Starting or dismissing that card writes a flag (`fyb.onboarding.v1`) to `localStorage`, so repeat visits never show it again. You can always launch the tour manually later.

You can start it in four ways:

1. Click **Take a tour** on the landing page (hero, Features, Shortcuts section, or footer CTA) — it opens the app with `?tour=1`.
2. Click **Take a tour** in the left sidebar of the app (also reachable from **Settings → App tour & shortcuts**).
3. Open **Keyboard shortcuts (`?`)** and click **Take the guided tour**.
4. Visit `/app?tour=1` (or `https://app.fiveyearsbook.com/?tour=1`) directly.

During the tour:

- Steps appear instantly with a docked bottom card — copy only becomes visible once its spotlight targets are measured, so text and highlight never drift apart.
- Both the relevant **sidebar link** and the **page section** are spotlighted together (and the sidebar link turns active). On small mobile screens only visible page elements are outlined.
- Click **Next** / **Back** or press **`→` / `←`** to move between steps.
- Press **`Esc`** or click **Skip tour** / **`×`** to close the tour (and remove `tour=1` from the URL).
- Click **Done** on the last step to return to normal writing.

## Keyboard shortcuts

Press **`?`** anywhere inside the app (when not typing in a field) to open the shortcuts dialog. You can also click the **keyboard icon** in the app top bar, the keyboard icon next to *Take a tour* in the sidebar, or open **Settings → App tour & shortcuts**. A reference table is also on the landing page (`#shortcuts`).

The list is rendered from a single source of truth (`src/lib/shortcuts.ts`), so the modal and homepage table never drift.

| Shortcut | Action | Where |
| --- | --- | --- |
| `?` | Open the keyboard shortcuts dialog | Anywhere in the app (not while typing) |
| `/` | Open Search and focus the search box | Anywhere in the app (not while typing) |
| `Escape` | Close dialog / tour, or cancel an open editor | Editor / modal / tour |
| `Tab` | Move through interactive controls (focus is trapped inside open modals) | Dialogs |
| `Ctrl+S` / `Cmd+S` | Save the entry in the focused editor | Inside an entry editor |
| `Ctrl+Enter` / `Cmd+Enter` | Save the entry in the focused editor | Inside an entry editor |
| `Enter` or `,` | Commit the current tag | Tag input inside an editor |
| `T` | Jump to today's date | Five-Year Log (not while typing) |
| `[` | Previous day | Five-Year Log (not while typing) |
| `]` | Next day | Five-Year Log (not while typing) |
| `→` / `←` | Next / previous tour step | During the guided tour |

## Installing as an app & using it offline (PWA)

Fiveyearsbook is a Progressive Web App:

- After your first online visit, a **service worker** precaches the app shell, the hashed JavaScript and CSS bundles, and the **SQLite WebAssembly engine**. Once loaded once, it opens and saves entries even with your internet turned off (fonts are cached too and fall back to system fonts if offline before download).
- **Install on desktop (Chrome / Edge / Brave / Arc):** use **Settings → Appearance → Install on your device** → **Install app** when available, or click the install icon on the right side of the browser address bar.
- **Install on Android:** browser menu (**⋮**) → **Install app** / **Add to Home screen**.
- **Install on iPhone / iPad (Safari):** **Share** button → **Add to Home Screen**.
- App icons (192px, 512px, maskable, and Apple touch icon) are generated by `scripts/generate-icons.mjs` and live in `public/`.

> [!NOTE]
> Offline service worker support requires a production build served over **HTTPS** (or `localhost`) — it is intentionally not registered on `npm run dev` so development never serves stale code. On custom domains, keep **Always Use HTTPS** enabled.

## Draft protection

New entries you are typing are continuously saved as a **browser draft** in `localStorage` under a key like `fyb.draft.new-2026-12-31`.

- If you close the tab by accident before clicking Save, reopening the editor for that date restores your unsaved text, tags, and mood.
- Drafts are cleared automatically when you save (or when a brand-new empty entry is cancelled).
- Drafts are local convenience state — they are **not** part of `.zip` exports until you press Save.

## Multi-tab & multi-device

- **Multiple tabs on the same browser:** Fiveyearsbook uses a `BroadcastChannel` (`fiveyearsbook-sync-v1`) to notify other open tabs after every save. Other tabs reload the latest SQLite bytes from IndexedDB automatically, so you don't overwrite yourself.
- **Between devices (for example laptop and phone):** Because Fiveyearsbook is local-first without a server, devices do not sync silently. Move data intentionally using **Export `.zip` → Import → Merge**. Merge is designed to combine backups safely without duplicating entries. See [Backups & data](05-backups-and-data.md).

## Building a gentle ritual

Five-year journals fail when they demand perfection. A few suggestions:

- **Lower the bar to one honest line.** *"Tired, made soup, called Sam."* beats an unwritten masterpiece. One line is enough to light up your heatmap and keep a streak alive.
- **Turn on a prompt that fits your mood.** Classic daily questions repeat on the exact same `MM-DD` every year, so next December 31 you'll answer the same question you answered today.
- **Fill gaps without shame.** Click any past year on a blank day and write *"Looking back, I think we were…"* Memory is a valid way to fill a page.
- **Back up on a schedule.** Click the top-bar **Backup .zip** button once a week, or set a monthly reminder to save an encrypted backup to two different places.
