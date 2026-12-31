# Getting started

## Running from source

Prerequisites: **Node.js 22+** (or 20.19+) and npm.

```bash
git clone https://github.com/estif34/fiveyearsbook.git
cd fiveyearsbook
npm ci
npm run dev
```

Open `http://localhost:5173/` for the landing page or `http://localhost:5173/app` for the application.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload (port `5173`). Service worker is not registered in dev. |
| `npm run build` | Type-check (`tsc --noEmit`) and build production bundle into `dist/` (including `manifest.webmanifest`, `sw.js`, and `404.html`). |
| `npm run preview` | Serve the production `dist/` build locally (port `4173`) — required for testing offline mode. |
| `npm test` | Run Vitest unit and SQLite integration tests. |
| `npm run test:e2e` | Build and run the Playwright Chromium end-to-end suite against `vite preview`. Set `SKIP_E2E_BUILD=1` to reuse an existing `dist/`. |
| `npm run typecheck` | Run TypeScript checks only. |
| `npm run verify:backup -- <file.zip>` | Verify a `.zip` or `.sqlite` backup using the `sqlite3` CLI (see [Backups & data](./05-backups-and-data.md)). |
| `npm run screenshots` | Regenerate README screenshots from a production build (`docs/screenshots/`). |
| `node scripts/generate-icons.mjs` | Regenerate PWA and Apple touch icons from the pen logo SVG. |

## Writing your first entries

1. Open the **Five-Year Log**. Today is highlighted and your current-year card has an editor ready (unless you've written already or dismissed it).
2. Type and click **Save entry** (or press `Ctrl+S` / `⌘+S`).
3. Look at the top bar: it reads **Saved locally** only after the database has finished writing to IndexedDB.

You can also write your very first line in the box on the landing page (**Save & open**), which saves it for today and opens the app.

### Try sample data

In **Settings → Explore & reset**, click **Load sample journal** to populate five years of realistic sample entries plus future notes. Sample entries have IDs starting with `fyb-sample-` and can be removed in one click with **Remove sample entries** — your own entries are never touched. A local snapshot is saved before both actions.

## Guided tour & first-visit onboarding

The tour is a short, 6-step walkthrough with one highlighted area per step:

1. The Five-Year Log (date toolbar)
2. Write & daily question (today's card)
3. Search
4. Streaks & insights
5. Start year preferences
6. SQLite `.zip` backups

**Starting the tour:**
- Click **Take a tour** on the landing page, in the app sidebar, or in **Settings → App tour & shortcuts**.
- Visit `/app?tour=1` (or `https://app.fiveyearsbook.com/?tour=1` on a subdomain). The `tour=1` URL parameter is removed automatically when the tour closes.

**Controls:** click **Next / Back**, press **`→` / `←`**, or press **`Esc`** to close. The card appears next to the highlighted element and text only becomes visible once the highlight is measured.

**First-visit welcome card:** the app never opens a blocking tour modal on its own. The first time someone enters the application, a small non-blocking card in the bottom-right offers **Start tour** or **Start writing**. Once dismissed or started, it is recorded in `localStorage` (`fyb.onboarding.v1`) and never shown again.

## Keyboard shortcuts

Press **`?`** inside the app to open the shortcuts dialog (or click the keyboard icon in the top bar). The homepage also has a **Shortcuts** button. The single source of truth for this list is `src/lib/shortcuts.ts`.

| Shortcut | Action | Scope |
| --- | --- | --- |
| `?` | Open keyboard shortcuts dialog | Anywhere in the app (not while typing) |
| `/` | Open Search and focus input | Anywhere in the app (not while typing) |
| `Escape` | Close dialog / tour, or cancel editor | Dialogs, editors, tour |
| `Tab` | Cycle focus inside open dialogs | Dialogs |
| `Ctrl+S` / `⌘+S` | Save entry | Focused entry editor |
| `Ctrl+Enter` / `⌘+Enter` | Save entry | Focused entry editor |
| `Enter` or `,` | Add tag | Tag field in editor |
| `T` | Jump to today | Five-Year Log (not while typing) |
| `[` / `]` | Previous day / next day | Five-Year Log (not while typing) |
| `→` / `←` | Next / previous tour step | During the guided tour |

## Installing as an app & offline use

Fiveyearsbook is a Progressive Web App. After loading it once online over HTTPS (or localhost), the service worker has cached the app shell and the SQLite WebAssembly engine, so **it opens and saves entries with no internet connection**.

- **Desktop (Chrome, Edge, Brave, Arc):** use **Settings → Appearance → Install on your device** → **Install app** (shown when the browser exposes an install prompt), or the browser's install icon in the address bar.
- **Android:** browser menu (**⋮**) → **Install app** or **Add to Home screen**.
- **iPhone / iPad (Safari):** **Share** → **Add to Home Screen**.

If the install button is not shown, the browser either doesn't support programmatic prompts or the app is already installed — use the browser menu instructions above.
