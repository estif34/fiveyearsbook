# Contributing to Fiveyearsbook

Thanks for helping build Fiveyearsbook! Contributions of bug fixes, features, tests, accessibility improvements, prompts, and documentation are welcome.

For the full module map and architecture details, read:

- **[Architecture](./docs/07-architecture.md)** — how React, SQLite (`sql.js`), IndexedDB, routing, and the PWA service worker fit together.
- **[Source code & contributing](./docs/08-source-code-guide.md)** — every module, engineering rules, migration/settings recipes, and testing guide.

## Quick start

Prerequisites: **Node.js 22+** (or 20.19+) and npm.

```bash
git clone https://github.com/<your-username>/fiveyearsbook.git
cd fiveyearsbook
npm ci
npm run dev
```

Before opening a pull request, run all checks locally:

```bash
npm run typecheck
npm test
npm run build
npm run test:e2e
```

## Branches and commits

- Branch off `main` (`feat/…`, `fix/…`, `docs/…`, `refactor/…`).
- Use concise conventional commit messages (`feat:`, `fix:`, `docs:`, `style:`, `refactor:`, `test:`).
- Keep pull requests focused on one logical change. Update documentation in `docs/` when behavior changes — the website's `/docs` pages render `docs/*.md` directly.

## Core rules for contributions

1. **Local-first:** entries and journal settings stay in SQLite/IndexedDB. Never add server uploads or third-party analytics of journal content.
2. **Safe dates:** use `src/lib/date.ts` helpers for `YYYY-MM-DD` local dates — never `toISOString().slice(0, 10)` for calendar days.
3. **Persist through `JournalProvider` (`useJournal()`)** — never write to IndexedDB or run SQL directly from components.
4. **Don't sanitize controlled inputs on every keystroke** (no `.trim()` or default-replacement in `sanitizeSettings` that strips spaces or blocks clearing a field).
5. **Security:** no `dangerouslySetInnerHTML`, no raw HTML execution in Markdown.
6. **UI:** use CSS tokens from `src/styles/tokens.css` (not hardcoded light-only colors), keep keyboard shortcuts guarded so they don't fire while typing in inputs, and keep accessible button labels / `aria-label`s stable.
7. **Tests:** add Vitest coverage for new pure logic/database behavior, and E2E coverage in `tests/e2e.mjs` for new user flows. All GitHub Actions checks must pass before merge.

## Reporting bugs

Open an issue at [github.com/estif34/fiveyearsbook/issues](https://github.com/estif34/fiveyearsbook/issues) with:

- Browser and OS version
- URL you opened (landing domain, `app.` subdomain, `/app`, or GitHub Pages)
- Steps to reproduce and what you expected vs what happened
- Whether it happens with sample data (Settings → Load sample journal) — helpful for ruling out imported-data quirks

Please do **not** post private journal contents or unencrypted backup files in public issues.

## Branding note

Code is MIT licensed. If you distribute a modified fork as a hosted service, please use your own name and logo rather than the Fiveyearsbook brand.
