#!/usr/bin/env node
/**
 * Fiveyearsbook end-to-end browser suite.
 *
 * Builds (or expects an existing dist/) and serves the production bundle with `vite preview`,
 * then drives headless Chromium via Playwright:
 *   - Homepage first-line composer -> Five-Year Log persistence across reload
 *   - Start-year presets and span shifting
 *   - Future notes (write to coming years) + Memories view + streak exclusion
 *   - Theme switching persistence (Warm Paper / Warm Ink)
 *   - Sample journal load & removal (leaves user entries untouched)
 *   - SQLite .zip export download verified with fflate + sqlite3 CLI
 *   - Encrypted SQLite .zip export -> Erase -> wrong password rejected -> correct password restore
 *   - Host-based subdomain routing (app.localhost serves the app at '/')
 *   - DOCS site rendering from Markdown and navigation
 *   - Mobile viewport rendering without auto-scroll jumps
 */

import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { unzipSync } from 'fflate';
import { chromium } from 'playwright';

const PORT = Number(process.env.E2E_PORT || 4179);
const BASE = `http://localhost:${PORT}`;
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fyb-e2e-'));

function assert(cond, message) {
  if (!cond) {
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`  ✓ ${message}`);
}

async function waitForServer(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Preview server did not start within ${timeoutMs}ms`);
}

async function run() {
  // Ensure a fresh production build exists (CI runs build separately; build here if missing or SKIP_BUILD is unset).
  if (process.env.SKIP_E2E_BUILD !== '1') {
    console.log('Building production bundle…');
    execFileSync('npm', ['run', 'build'], { stdio: 'inherit' });
  }

  const previewBin = path.resolve('node_modules/.bin/vite');
  const server = spawn(previewBin, ['preview', '--port', String(PORT), '--strictPort'], {
    stdio: 'pipe',
    env: { ...process.env },
  });

  const errors = [];
  let browser;
  let failed = false;

  try {
    await waitForServer(`${BASE}/`);

    const localChromium = '/usr/bin/chromium';
    const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || (fs.existsSync(localChromium) ? localChromium : undefined);
    browser = await chromium.launch({
      executablePath,
      args: ['--no-sandbox', '--host-resolver-rules=MAP app.localhost 127.0.0.1'],
    });

    const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, acceptDownloads: true });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));

    console.log('\n[1] Landing page & first-line composer');
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1600); // let sql.js WASM finish booting
    assert((await page.title()).includes('Fiveyearsbook'), 'Landing page has Fiveyearsbook title');
    const perspective = await page.textContent('h1.hero-title');
    const nowForAnchor = new Date();
    const thisYear = nowForAnchor.getFullYear();
    const isNye = nowForAnchor.getMonth() === 11 && nowForAnchor.getDate() === 31;
    const anchorYear = thisYear + (isNye ? 1 : 0);
    assert(perspective.includes(String(anchorYear - 5)) && perspective.includes(String(anchorYear + 5)), `Perspective statement shows ${anchorYear - 5} and ${anchorYear + 5}`);
    if (isNye) {
      assert(perspective.includes('2022') && perspective.includes('2032') && !perspective.includes('2031'), 'New Year’s Eve comparison shows 2022 to 2032');
    }
    // Nav bar must not contain "ritual"
    assert(!(await page.textContent('.landing-links')).toLowerCase().includes('ritual'), 'Top nav does not contain "ritual"');
    // GitHub icon present in top bar linking to repo
    assert(await page.locator('.landing-nav-actions a[href="https://github.com/estif34/fiveyearsbook"]').count() === 1, 'Top bar contains GitHub icon linking to the GitHub repo');

    // Live theme switcher on homepage
    await page.click('.theme-chip:has-text("Indigo")');
    assert((await page.getAttribute('html', 'data-accent')) === 'indigo', 'Homepage theme switcher switches accent to Indigo live');
    await page.click('.theme-chip:has-text("Teal")');
    assert((await page.getAttribute('html', 'data-accent')) === 'teal', 'Homepage theme switcher switches accent back to Teal');

    await page.fill('#first-line-input', 'My very first line written straight from the homepage.');
    await page.click('.spread-composer button[type="submit"]');
    await page.waitForURL('**/app?date=**');
    await page.waitForSelector('.year-column');
    assert((await page.textContent('.app-content')).includes('My very first line written straight from the homepage.'), 'First line appears in the Five-Year Log');

    // Industry-standard first-visit onboarding: non-blocking welcome card appears once on first app visit.
    await page.waitForSelector('.welcome-nudge', { timeout: 5000 });
    assert(true, 'First app visit shows one-time non-blocking welcome tour prompt');
    await page.click('.welcome-nudge button:has-text("Start tour")');
    await page.waitForSelector('.tour-card');
    assert(true, 'Clicking Start tour on welcome card launches guided tour');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.tour-card', { state: 'detached' });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.year-column');
    await page.waitForTimeout(1300);
    assert(await page.locator('.welcome-nudge').count() === 0, 'Welcome tour prompt never nags a second time after dismissal/completion');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('.year-column');
    assert((await page.textContent('.app-content')).includes('My very first line written straight from the homepage.'), 'Entry persists after full page reload (IndexedDB + SQLite)');

    console.log('\n[2] Future notes to coming years');
    const futureDate = `${thisYear + 3}-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}`;
    await page.goto(`${BASE}/app?date=${futureDate}&write=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.year-column');
    await page.locator(`.year-column[aria-label="Year ${thisYear + 3}"] textarea`).fill('Dear future me: did we finally take that train trip north?');
    await page.click('button:has-text("Save entry")');
    await page.waitForTimeout(700);
    await page.goto(`${BASE}/app/memories?tab=future`, { waitUntil: 'networkidle' });
    assert((await page.textContent('.app-content')).includes('Dear future me: did we finally take that train trip north?'), 'Future note appears in Memories -> Future notes');
    assert((await page.textContent('.app-content')).includes('days away'), 'Future note shows countdown days away');

    console.log('\n[3] Start-year preferences in Settings');
    const waitForSavedLocally = async (p) => {
      await p.waitForFunction(() => document.querySelector('.save-pill')?.textContent?.includes('Saved locally'), null, { timeout: 10000 });
    };
    await page.goto(`${BASE}/app/settings`, { waitUntil: 'networkidle' });
    await page.click('.preset-option:has-text("Five years starting this year")');
    await waitForSavedLocally(page);
    await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.year-column');
    assert((await page.textContent('.span-bar')).includes(`${thisYear} – ${thisYear + 4}`), 'Preset "Five years starting this year" sets span to Y–(Y+4)');

    // Shift +5 years and Reset
    await page.click('button:has-text("+5 years")');
    assert((await page.textContent('.span-bar')).includes(`${thisYear + 5} – ${thisYear + 9}`), '+5 years shifts viewed span by five years');
    await page.click('button:has-text("Reset")');
    assert((await page.textContent('.span-bar')).includes(`${thisYear} – ${thisYear + 4}`), 'Reset restores configured span');

    // Restore default preset for remaining checks
    await page.goto(`${BASE}/app/settings`, { waitUntil: 'networkidle' });
    await page.click('.preset-option:has-text("Past 5 years including this year")');
    await waitForSavedLocally(page);

    console.log('\n[3b] Default span, one-click Today button, newest-on-top, and Mood heatmap');
    const spanCtx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    const ep = await spanCtx.newPage();
    ep.on('pageerror', (e) => errors.push(String(e)));
    await ep.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
    await ep.waitForSelector('.year-column');
    assert((await ep.textContent('.span-bar')).includes(`${thisYear} – ${thisYear + 4}`), 'Fresh install defaults to starting-this-year span (Y – Y+4)');
    assert((await ep.locator('.year-column').first().getAttribute('aria-label')) === `Year ${thisYear}`, 'Current year is the first year card (Year 1)');
    assert(await ep.locator('.today-quick-trigger').isVisible(), 'Top Today section is a single compact button by default');
    assert((await ep.locator('.today-quick-entry textarea').count()) === 0, 'No textarea takes space before clicking the Today button');
    const qBox = await ep.locator('.today-quick-entry').boundingBox();
    const firstColBox = await ep.locator('.year-column').first().boundingBox();
    assert(qBox && firstColBox && qBox.y < firstColBox.y && qBox.height < 80, 'Today button sits above all year cards and stays slim');

    // One click -> editor opens and textarea is focused immediately
    await ep.locator('.today-quick-trigger').click();
    await ep.waitForSelector('.today-quick-entry textarea');
    assert(await ep.evaluate(() => document.activeElement?.tagName === 'TEXTAREA'), 'One click focuses the textarea immediately');

    const quickTa = ep.locator('.today-quick-entry textarea');
    await quickTa.fill('First thought of the morning');
    await ep.locator('.today-quick-entry button:has-text("Save entry")').click();
    await ep.waitForFunction(() => (document.querySelector('.year-column.is-current-year')?.textContent || '').includes('First thought of the morning'), null, { timeout: 10000 });
    assert((await ep.locator('.today-quick-entry textarea').count()) === 0, 'After saving, Today editor folds back into the single button');

    // Second note with a mood logged
    await ep.locator('.today-quick-trigger').click();
    await ep.locator('.today-quick-entry textarea').fill('Second thought later in the day');
    await ep.locator('.today-quick-entry button[aria-label="Mood: Bright"]').click();
    await ep.locator('.today-quick-entry button:has-text("Save entry")').click();
    await ep.waitForFunction(() => (document.querySelector('.year-column.is-current-year')?.textContent || '').includes('Second thought later in the day'), null, { timeout: 10000 });
    const cardTexts = await ep.locator('.year-column.is-current-year .entry-card').allTextContents();
    assert(cardTexts[0]?.includes('Second thought later in the day') && cardTexts[1]?.includes('First thought of the morning'), 'Newest entry for today renders above earlier entries of the day');

    // Inline Add another memory opens above cards and does not auto-show on load
    const btnAboveCard = await ep.locator('.year-column.is-current-year .year-col-body').evaluate((body) => {
      const btn = body.querySelector('.year-col-add-more');
      const firstCard = body.querySelector('.entry-card');
      if (!btn || !firstCard) return false;
      return Boolean(btn.compareDocumentPosition(firstCard) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    assert(btnAboveCard, 'Add another memory button sits above existing entries in a year card');
    await ep.locator('.year-column.is-current-year button:has-text("Add another memory")').click();
    await ep.waitForSelector('.year-column.is-current-year .entry-editor textarea');
    const bodyOrder = await ep.locator('.year-column.is-current-year .year-col-body').evaluate((body) => {
      const ed = body.querySelector('.entry-editor');
      const firstCard = body.querySelector('.entry-card');
      if (!ed || !firstCard) return -1;
      return ed.compareDocumentPosition(firstCard) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : 0;
    });
    assert(bodyOrder === 1, 'Clicking Add another memory opens the editor above existing entries');
    await ep.locator('.year-column.is-current-year .entry-editor button:has-text("Cancel")').click();

    // Mood heatmap on Insights
    await ep.click('.app-sidebar a[data-nav="insights"]');
    await ep.waitForSelector('.mood-landscape-strip');
    assert(!(await ep.locator('h2:has-text("Consistency heatmap")').count()), 'Duplicate Consistency heatmap removed from Insights');
    assert((await ep.locator('.mood-cell-colored').count()) >= 1, 'Mood heatmap renders mood-colored cells for mood-logged days');
    assert((await ep.locator('.mood-legend-swatch').count()) >= 7, 'Mood heatmap legend shows mood colors and neutral states');
    assert((await ep.locator('.mood-landscape-strip').textContent()).includes('Bright'), 'Mood heatmap summary shows average mood label');
    await ep.locator('button:has-text("12 months")').first().click();
    await spanCtx.close();

    console.log('\n[4] Light & dark mode persistence');
    assert(await page.locator('[data-nav="log"] svg.lucide-rows-3, [data-nav="log"] svg.lucide-rows3').count() === 1, 'Five-Year Log sidebar icon is stacked rows (Rows3)');
    await page.click('button[aria-label="Switch to dark mode"]');
    await page.waitForTimeout(250);
    assert((await page.getAttribute('html', 'data-theme')) === 'dark', 'Dark mode sets data-theme="dark"');
    assert((await page.getAttribute('meta[name="theme-color"]', 'content')) === '#211e1b' && (await page.getAttribute('meta[name="color-scheme"]', 'content')) === 'dark', 'Dark mode sets theme-color surface and color-scheme dark meta for Android system bars');
    await page.reload({ waitUntil: 'networkidle' });
    assert((await page.getAttribute('html', 'data-theme')) === 'dark', 'Dark mode persists across reload');
    await page.click('button[aria-label="Switch to light mode"]');
    await page.waitForTimeout(200);
    assert((await page.getAttribute('meta[name="theme-color"]', 'content')) === '#fcfaf5' && (await page.getAttribute('meta[name="color-scheme"]', 'content')) === 'light', 'Light mode restores surface theme-color and color-scheme light meta');

    console.log('\n[5] Sample journal load & clean removal');
    await page.goto(`${BASE}/app/settings`, { waitUntil: 'networkidle' });
    await page.click('button:has-text("Load sample journal")');
    await page.waitForSelector('button:has-text("Remove sample entries")', { timeout: 10000 });
    await page.click('button:has-text("Remove sample entries")');
    await page.waitForSelector('button:has-text("Load sample journal")', { timeout: 10000 });
    await page.goto(`${BASE}/app/search`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.search-bar-input');
    await page.waitForTimeout(400);
    const searchContent = await page.textContent('.app-content');
    assert(searchContent.includes('My very first line written straight from the homepage.'), 'Removing sample entries keeps the user’s own entry');
    assert(!searchContent.includes('Moved into the small second-floor apartment'), 'Sample entries are fully removed');

    console.log('\n[6] Unencrypted SQLite .zip export verified with sqlite3');
    await page.goto(`${BASE}/app/settings`, { waitUntil: 'networkidle' });
    const [zipDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.click('button:has-text("Download SQLite .zip")'),
    ]);
    const plainZipPath = path.join(tmpDir, 'plain.zip');
    await zipDownload.saveAs(plainZipPath);
    const zipFiles = unzipSync(new Uint8Array(fs.readFileSync(plainZipPath)));
    assert(Boolean(zipFiles['fiveyearsbook.sqlite'] && zipFiles['manifest.json']), 'Zip contains fiveyearsbook.sqlite and manifest.json');
    let sqliteAvailable = true;
    try {
      execFileSync('sqlite3', ['--version'], { stdio: 'ignore' });
    } catch {
      sqliteAvailable = false;
    }
    if (sqliteAvailable) {
      const cliOut = execFileSync('node', ['scripts/verify-sqlite-export.mjs', plainZipPath], { encoding: 'utf8' });
      assert(cliOut.includes('Backup verified successfully'), 'scripts/verify-sqlite-export.mjs verifies export with real sqlite3 CLI');
    }

    console.log('\n[7] Encrypted SQLite .zip export -> Erase -> wrong password rejected -> restore');
    await page.fill('input[aria-label="Backup encryption password"]', 'my-secret-passphrase-123');
    await page.fill('input[aria-label="Confirm backup password"]', 'my-secret-passphrase-123');
    const [encDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.click('button:has-text("Download SQLite .zip")'),
    ]);
    const encZipPath = path.join(tmpDir, 'encrypted.zip');
    await encDownload.saveAs(encZipPath);
    await page.waitForTimeout(300);

    // Erase all entries
    await page.click('button:has-text("Erase all entries")');
    await page.fill('#erase-confirm-input', 'ERASE');
    await page.click('button:has-text("Erase everything")');
    await page.waitForTimeout(700);

    // Import encrypted zip
    await page.setInputFiles('input[type="file"]', encZipPath);
    await page.waitForSelector('#import-password');
    await page.fill('#import-password', 'wrong-password-999');
    await page.click('button:has-text("Unlock")');
    await page.waitForSelector('text=/Incorrect password or damaged encrypted backup/', { timeout: 15000 });
    assert(true, 'Wrong password is rejected with a clear error message');

    await page.fill('#import-password', 'my-secret-passphrase-123');
    await page.click('button:has-text("Unlock")');
    await page.waitForSelector('.preview-stats-grid', { timeout: 20000 });
    await page.click('button:has-text("Merge into my journal")');
    await page.waitForTimeout(1500);
    await page.goto(`${BASE}/app/search`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.search-bar-input');
    assert((await page.textContent('.app-content')).includes('My very first line written straight from the homepage.'), 'Correct password restores entries via Merge');

    console.log('\n[8] Host-based subdomain routing (app.localhost)');
    const subPage = await context.newPage();
    subPage.on('pageerror', (e) => errors.push(String(e)));
    await subPage.goto(`http://app.localhost:${PORT}/`, { waitUntil: 'networkidle' });
    await subPage.waitForSelector('.year-column, .log-stack .year-column', { timeout: 15000 });
    assert(await subPage.locator('.hero').count() === 0, 'app subdomain root "/" renders Five-Year Log, not marketing hero');
    await subPage.goto(`http://app.localhost:${PORT}/calendar`, { waitUntil: 'networkidle' });
    await subPage.waitForSelector('.calendar-grid');
    assert(true, 'app subdomain "/calendar" renders Calendar view directly at root');

    console.log('\n[9] DOCS site');
    await page.goto(`${BASE}/docs`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.doc-prose h1');
    assert(page.url().includes('/docs/01-introduction'), '/docs redirects to first chapter');
    assert((await page.locator('.docs-nav-link').count()) === 9, 'DOCS sidebar lists all 9 chapters');
    await page.click('a.docs-nav-link:has-text("Backups & data")');
    await page.waitForFunction(() => window.location.pathname.includes('/docs/05-backups-and-data'));
    await page.waitForFunction(() => document.querySelector('.doc-prose h1')?.textContent?.includes('Backups & data'));
    assert((await page.textContent('.doc-prose h1')).includes('Backups & data'), 'Clicking DOCS sidebar renders the backups chapter');
    assert((await page.locator('.doc-copy-btn').count()) > 0, 'DOCS code blocks have copy buttons');

    console.log('\n[10] Mobile layout (no auto-scroll jump, bottom nav visible)');
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mPage = await mobileCtx.newPage();
    mPage.on('pageerror', (e) => errors.push(String(e)));
    await mPage.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
    await mPage.waitForSelector('.year-column');
    await mPage.waitForTimeout(500);
    const scrollY = await mPage.evaluate(() => window.scrollY);
    assert(scrollY === 0, `Mobile page stays at top (scrollY=${scrollY}) despite auto-focused editor`);
    assert(await mPage.locator('.app-mobile-bottom-nav').isVisible(), 'Mobile bottom navigation is visible');

    // Android PWA fit: no horizontal page overflow on mobile routes (prevents forced zoom-out)
    for (const route of ['/app', '/app/calendar', '/app/insights']) {
      await mPage.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
      await mPage.waitForSelector('.year-column, .calendar-grid, .page-title', { timeout: 15000 });
      const fits = await mPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      assert(fits, `Mobile viewport ${route} has no horizontal overflow (fits screen width)`);
    }
    await mPage.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    assert(await mPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'Mobile landing page has no horizontal overflow');
    const openAppBox = await mPage.locator('.landing-nav-actions a:has-text("Open app")').boundingBox();
    assert(openAppBox && openAppBox.x + openAppBox.width <= 390, 'Open app button on mobile landing stays inside frame at 390px');
    await mPage.setViewportSize({ width: 360, height: 800 });
    await mPage.waitForTimeout(200);
    const openAppBox360 = await mPage.locator('.landing-nav-actions a:has-text("Open app")').boundingBox();
    assert(openAppBox360 && openAppBox360.x + openAppBox360.width <= 360, 'Open app button on mobile landing stays inside frame at 360px');
    await mobileCtx.close();

    console.log('\n[11] Guided tour, shortcuts modal & Five-Year Log shortcuts');
    await page.goto(`${BASE}/app?tour=1`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.tour-card');
    assert((await page.textContent('.tour-card')).includes('Step 1 of 6'), 'Guided tour opens at Step 1 of 6 from ?tour=1');
    await page.click('.tour-card button:has-text("Next")');
    await page.waitForFunction(() => document.querySelector('.tour-card')?.textContent?.includes('Step 2 of 6'));
    assert(true, 'Clicking Next advances tour to Step 2');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.tour-card', { state: 'detached' });
    assert(!page.url().includes('tour=1'), 'Escape closes tour and cleans URL parameter');

    // ? shortcut opens shortcuts modal (ensure focus not in input)
    await page.evaluate(() => document.activeElement?.blur());
    await page.keyboard.press('?');
    await page.waitForSelector('.modal [class*="shortcut-group"], .modal');
    assert((await page.locator('.modal').textContent()).includes('Keyboard shortcuts'), '? opens the keyboard shortcuts modal');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.modal', { state: 'detached' });

    // Five-Year Log T / [ / ] day navigation
    await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.log-date-trigger');
    await page.evaluate(() => document.activeElement?.blur());
    const todayLabel = await page.textContent('.log-date-trigger');
    await page.keyboard.press(']');
    await page.waitForFunction((prev) => document.querySelector('.log-date-trigger')?.textContent !== prev, todayLabel);
    assert(true, '] moves Five-Year Log to next day');
    await page.keyboard.press('t');
    await page.waitForFunction((prev) => document.querySelector('.log-date-trigger')?.textContent === prev, todayLabel);
    assert(true, 'T returns Five-Year Log to today');

    console.log('\n[12] Backup reminder tracking, Print view & Installable PWA offline support');
    // Backup reminder timestamp recorded on .zip download
    await page.goto(`${BASE}/app/settings`, { waitUntil: 'networkidle' });
    const [reminderZip] = await Promise.all([
      page.waitForEvent('download'),
      page.click('button:has-text("Download SQLite .zip")'),
    ]);
    await reminderZip.saveAs(path.join(tmpDir, 'reminder.zip'));
    assert((await page.locator('.settings-card#backups').textContent()).includes('Last .zip backup: today'), 'Settings shows Last .zip backup: today after exporting');
    assert(await page.evaluate(() => Number(localStorage.getItem('fyb.lastBackupAt')) > 0), 'Last backup timestamp saved in localStorage');

    // Print view renders formatted book pages
    await page.goto(`${BASE}/app/print?scope=all`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.print-sheet .print-entry');
    assert((await page.locator('.print-entry').count()) > 0, 'Print / Year review page renders entries in book format');
    await page.emulateMedia({ media: 'print' });
    assert(await page.locator('.app-sidebar').isHidden(), 'In print media, app sidebar/chrome is hidden so only book pages print');
    await page.emulateMedia({ media: 'screen' });

    // Manifest & icons served
    const manifestRes = await page.request.get(`${BASE}/manifest.webmanifest`);
    assert(manifestRes.ok(), 'PWA manifest.webmanifest is served');
    const manifestJson = await manifestRes.json();
    assert(manifestJson.name === 'Fiveyearsbook' && manifestJson.display === 'standalone' && manifestJson.icons.length === 3, 'Manifest declares standalone app with 3 icons');
    assert(manifestJson.theme_color === '#f6f2ea', 'Manifest theme_color is neutral warm paper (not hardcoded teal)');
    const iconRes = await page.request.get(new URL(manifestJson.icons[0].src, `${BASE}/manifest.webmanifest`).toString());
    assert(iconRes.ok(), 'Manifest icon-192.png is served (HTTP 200)');

    // Offline capability in a dedicated clean context (service worker scope = origin root)
    const offlineCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const oPage = await offlineCtx.newPage();
    oPage.on('pageerror', (e) => errors.push(String(e)));
    await oPage.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
    await oPage.waitForSelector('.year-column', { timeout: 20000 });
    // Wait for service worker active & controlling the page (reload once if needed for first control).
    await oPage.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    if (!(await oPage.evaluate(() => Boolean(navigator.serviceWorker.controller)))) {
      await oPage.reload({ waitUntil: 'networkidle' });
      await oPage.waitForSelector('.year-column');
    }
    await oPage.waitForTimeout(1500); // allow precache + font cache writes to settle
    assert(await oPage.evaluate(() => Boolean(navigator.serviceWorker.controller)), 'Service worker is controlling the page after first load');

    await offlineCtx.setOffline(true);
    await oPage.reload({ waitUntil: 'domcontentloaded', timeout: 20000 });
    await oPage.waitForSelector('.year-column', { timeout: 20000 });
    assert(true, 'Application shell + SQLite engine load with network completely OFFLINE');

    // Write and save an entry while offline
    await oPage.evaluate(() => document.activeElement?.blur());
    const currentTextarea = oPage.locator('.year-column.is-current-year textarea');
    if (await currentTextarea.count() === 0) {
      const writeBtn = oPage.locator('.year-column.is-current-year button:has-text("Write for today")');
      if (await writeBtn.count()) await writeBtn.click();
    }
    const editor = oPage.locator('.year-column.is-current-year textarea').first();
    await editor.waitFor({ timeout: 8000 });
    await editor.fill('Written completely offline during E2E test.');
    await oPage.locator('.year-column.is-current-year button:has-text("Save entry")').click();
    await oPage.waitForTimeout(800);
    assert((await oPage.textContent('.app-content')).includes('Written completely offline during E2E test.'), 'Offline entry saves into local SQLite and renders');
    await offlineCtx.setOffline(false);
    await offlineCtx.close();

    console.log('\n[13] Journal rename with spaces, fuzzy typo search & fast synced tour');
    await page.goto(`${BASE}/app/settings`, { waitUntil: 'networkidle' });
    const titleInput = page.locator('input[aria-label="Journal name"]');
    await titleInput.click({ clickCount: 3 });
    await page.keyboard.press('Backspace');
    await titleInput.pressSequentially('My Custom Diary');
    assert((await titleInput.inputValue()) === 'My Custom Diary', 'Journal name accepts typed spaces and deletes default cleanly');
    assert((await page.textContent('.journal-title-small')).includes('My Custom Diary'), 'Sidebar reflects custom journal name immediately');
    await page.waitForFunction(() => document.querySelector('.save-pill')?.textContent?.includes('Saved locally'), null, { timeout: 10000 });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('input[aria-label="Journal name"]');
    assert((await page.locator('input[aria-label="Journal name"]').inputValue()) === 'My Custom Diary', 'Custom journal name persists after reload');
    await page.locator('input[aria-label="Journal name"]').fill('My Five-Year Journal');
    await page.locator('input[aria-label="Journal name"]').blur();
    await page.waitForTimeout(300);

    // Fuzzy search for a typo of "first" ("firsst") finds our saved first-line entry and highlights it
    await page.goto(`${BASE}/app/search`, { waitUntil: 'networkidle' });
    await page.fill('.search-bar-input', 'firsst');
    await page.waitForTimeout(600);
    assert((await page.textContent('.app-content')).includes('My very first line written straight from the homepage.'), 'Fuzzy search finds entry despite typo ("firsst")');
    assert((await page.locator('.entry-body mark').count()) > 0, 'Fuzzy search highlights matched word in entry');

    // Revised tour: single spotlight per step, Search included, spotlight matches target box after scroll
    await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.year-column');
    assert(await page.locator('.app-shell a[href*="github"], .app-shell a[href*="docs"]').count() === 0, 'No GitHub or Docs icons/links anywhere inside the app shell');
    await page.click('.app-sidebar button:has-text("Take a tour")');
    await page.waitForSelector('.tour-card-floating');
    await page.click('.tour-card-floating button:has-text("Next")');
    await page.click('.tour-card-floating button:has-text("Next")'); // -> step 3: Search
    await page.waitForFunction(() => {
      const el = document.querySelector('.tour-title');
      return el && getComputedStyle(el).visibility === 'visible' && el.textContent === 'Search';
    });
    assert(page.url().includes('/search'), 'Tour includes Search and navigates to /search');
    assert(await page.locator('[data-nav="search"]').evaluate((el) => el.classList.contains('active')), 'Sidebar Search link is active during Search tour step');
    assert(await page.locator('.tour-spotlight').count() === 1, 'Tour uses a single spotlight target per step');
    await page.waitForTimeout(300);
    const align = await page.evaluate(() => {
      const spot = document.querySelector('.tour-spotlight').getBoundingClientRect();
      const target = document.querySelector('.search-bar-wrap').getBoundingClientRect();
      return { spotLeft: spot.left, targetLeft: target.left, spotTop: spot.top, targetTop: target.top, cardRect: document.querySelector('.tour-card-floating').getBoundingClientRect().toJSON() };
    });
    assert(Math.abs(align.spotLeft - align.targetLeft) < 20 && Math.abs(align.spotTop - align.targetTop) < 20, `Spotlight aligns with search bar after scroll (left diff ${Math.abs(align.spotLeft - align.targetLeft).toFixed(1)}px, top diff ${Math.abs(align.spotTop - align.targetTop).toFixed(1)}px)`);
    assert(align.cardRect.bottom <= 960 && align.cardRect.right <= 1440, 'Tour card stays inside viewport frame');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.tour-card-floating', { state: 'detached' });

    await page.goto(`${BASE}/app/settings`, { waitUntil: 'networkidle' });
    assert(await page.locator('.app-shell a[href*="docs"], .app-shell a[href*="github"]').count() === 0, 'No Docs/GitHub links on Settings page either');

    // Answer question goes straight to TODAY's entry with prompt attached & editor focused
    const todayDateStr = new Date().toLocaleDateString('en-CA'); // local YYYY-MM-DD
    await page.goto(`${BASE}/app?date=2025-05-14`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.prompt-banner');
    await page.click('.prompt-banner button:has-text("Answer question")');
    await page.waitForFunction(() => {
      const chip = document.querySelector('.year-column.is-current-year .editor-prompt-chip');
      return Boolean(chip && chip.textContent.trim().length > 10) && document.activeElement?.tagName === 'TEXTAREA';
    });
    assert(page.url().includes(`date=${todayDateStr}`), 'Answer question jumps directly to today in the Five-Year Log');
    assert(await page.locator('.year-column.is-current-year .editor-prompt-chip').count() === 1, 'Question is attached inside today’s open editor');

    console.log('\n[14] Storage health, PIN lock & Encrypted Vault (isolated context)');
    const secCtx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    const sp = await secCtx.newPage();
    sp.on('pageerror', (e) => errors.push(String(e)));

    // Helper: SPA client-side navigation that does NOT reload the page (keeps unlocked session).
    const navSpa = async (navKey) => {
      await sp.click(`.app-sidebar a[data-nav="${navKey}"]`);
      await sp.waitForSelector('.app-shell');
    };

    // Create a secret entry
    await sp.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
    await sp.waitForSelector('.year-column', { timeout: 20000 });
    const nudgeGo = sp.locator('.welcome-nudge button:has-text("Start writing")');
    if (await nudgeGo.count()) await nudgeGo.click();
    if ((await sp.locator('.today-quick-entry textarea').count()) === 0) await sp.locator('.today-quick-trigger').click();
    const ta = sp.locator('.today-quick-entry textarea').first();
    await ta.fill('Secret vault phrase: moonlight orchard 987');
    await sp.locator('.today-quick-entry button:has-text("Save entry")').click();
    await sp.waitForFunction(() => document.querySelector('.save-pill')?.textContent?.includes('Saved locally'), null, { timeout: 10000 });

    await navSpa('settings');
    await sp.waitForSelector('#storage-health-heading');
    assert(await sp.locator('#storage-health-heading').isVisible(), 'Storage health card is rendered in Settings');

    // PIN lock flow
    await sp.click('.preset-option:has-text("PIN lock screen")');
    await sp.fill('input[aria-label="New PIN"]', '4821');
    await sp.fill('input[aria-label="Confirm PIN"]', '4821');
    await sp.click('button:has-text("Enable PIN lock")');
    await sp.waitForSelector('button[aria-label="Lock journal now"]');
    assert(true, 'Enabling PIN lock shows Lock button in top bar');

    await sp.click('button[aria-label="Lock journal now"]');
    await sp.waitForSelector('.lock-screen');
    assert(await sp.locator('.app-shell').count() === 0, 'Locking unmounts the app DOM entirely (no journal text in DOM while locked)');
    await sp.fill('#lock-credential-input', '9999');
    await sp.click('.lock-screen button[type="submit"]');
    await sp.waitForSelector('.lock-error');
    assert(true, 'Wrong PIN is rejected with error message');
    await sp.fill('#lock-credential-input', '4821');
    await sp.click('.lock-screen button[type="submit"]');
    await sp.waitForSelector('.app-shell');
    await navSpa('log');
    await sp.waitForSelector('.year-column');
    assert((await sp.textContent('.app-content')).includes('moonlight orchard 987'), 'Correct PIN unlocks and entries are intact');

    // Reload while PIN enabled -> re-locks on startup
    await sp.reload({ waitUntil: 'networkidle' });
    await sp.waitForSelector('.lock-screen');
    assert(true, 'Reloading page with PIN lock enabled starts locked');

    // Unlock and turn off PIN lock (via SPA navigation so session stays unlocked)
    await sp.fill('#lock-credential-input', '4821');
    await sp.click('.lock-screen button[type="submit"]');
    await sp.waitForSelector('.app-shell');
    await navSpa('settings');
    await sp.click('button:has-text("Turn off PIN lock")');
    await sp.click('.modal button:has-text("Confirm")');
    await sp.waitForSelector('input[aria-label="Vault passphrase"]');

    // Encrypted Vault flow
    await sp.fill('input[aria-label="Vault passphrase"]', 'correct horse vault 99');
    await sp.fill('input[aria-label="Confirm vault passphrase"]', 'correct horse vault 99');
    await sp.check('input[aria-label="Acknowledge no recovery"]');
    await sp.click('button:has-text("Enable encrypted vault")');
    await sp.waitForSelector('text=/Encrypted vault active/', { timeout: 20000 });
    assert(true, 'Encrypted vault enables cleanly');

    const readIdbSqliteBytes = async () => sp.evaluate(async () => {
      const db = await new Promise((res, rej) => { const r = indexedDB.open('fiveyearsbook-storage'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      const bytes = await new Promise((res) => { const req = db.transaction('state', 'readonly').objectStore('state').get('sqlite'); req.onsuccess = () => res(req.result); });
      db.close();
      const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]);
      const text = new TextDecoder('latin1').decode(bytes);
      return { magic, header: new TextDecoder('ascii').decode(bytes.slice(0, 15)), hasSecret: text.includes('moonlight orchard 987'), len: bytes.length };
    });

    const idbVault = await readIdbSqliteBytes();
    assert(idbVault.magic === 'FYBV1' && !idbVault.hasSecret, 'IndexedDB holds encrypted FYBV1 envelope with NO plaintext entry text');

    // Intentional full reload -> vault locks and asks for passphrase
    await sp.reload({ waitUntil: 'networkidle' });
    await sp.waitForSelector('.lock-screen');
    assert(!(await sp.textContent('body')).includes('moonlight orchard 987'), 'Reload of vault locks immediately and leaks no entry text');
    await sp.fill('#lock-credential-input', 'wrong pass 123');
    await sp.click('.lock-screen button[type="submit"]');
    await sp.waitForSelector('.lock-error');
    assert(true, 'Wrong vault passphrase rejected via GCM auth tag');
    await sp.fill('#lock-credential-input', 'correct horse vault 99');
    await sp.click('.lock-screen button[type="submit"]');
    await sp.waitForSelector('.app-shell');
    assert(true, 'Correct vault passphrase unlocks after reload');

    // Change passphrase via SPA navigation to Settings (no reload)
    await navSpa('settings');
    await sp.fill('input[aria-label="New vault passphrase"]', 'new vault pass 456');
    await sp.fill('input[aria-label="Confirm new vault passphrase"]', 'new vault pass 456');
    await sp.click('button:has-text("Change passphrase")');
    await sp.waitForFunction(() => document.querySelector('.toast')?.textContent?.includes('Passphrase updated'), null, { timeout: 20000 });

    // Intentional full reload -> old passphrase fails, new works
    await sp.reload({ waitUntil: 'networkidle' });
    await sp.waitForSelector('.lock-screen');
    await sp.fill('#lock-credential-input', 'correct horse vault 99');
    await sp.click('.lock-screen button[type="submit"]');
    await sp.waitForSelector('.lock-error');
    assert(true, 'Old passphrase no longer decrypts after passphrase change');
    await sp.fill('#lock-credential-input', 'new vault pass 456');
    await sp.click('.lock-screen button[type="submit"]');
    await sp.waitForSelector('.app-shell');
    assert(true, 'New passphrase unlocks re-encrypted database');

    // Disable encryption via SPA navigation -> plain SQLite in IndexedDB again
    await navSpa('settings');
    await sp.click('button:has-text("Turn off encryption")');
    await sp.click('.modal button:has-text("Confirm")');
    await sp.waitForFunction(() => document.querySelector('.toast')?.textContent?.includes('Encryption turned off'), null, { timeout: 10000 });
    const idbPlain = await readIdbSqliteBytes();
    assert(idbPlain.header === 'SQLite format 3' && idbPlain.hasSecret, 'Disabling encryption writes plain SQLite back to IndexedDB with data intact');
    assert(await sp.locator('button[aria-label="Lock journal now"]').count() === 0, 'Lock button removed once protection is turned off');
    await secCtx.close();

    console.log('\n[15] Editor draft recovery after accidental reload & [16] RAM-only storage warning');
    // Draft recovery in fresh isolated context
    const draftCtx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const dp = await draftCtx.newPage();
    await dp.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
    await dp.waitForSelector('.year-column', { timeout: 20000 });
    const dn = dp.locator('.welcome-nudge button:has-text("Start writing")');
    if (await dn.count()) await dn.click();
    await dp.locator('.today-quick-trigger').click();
    const draftEditor = dp.locator('.today-quick-entry textarea').first();
    await draftEditor.fill('Unsaved draft must survive accidental reload before clicking Save');
    await dp.waitForTimeout(500); // allow localStorage draft write (220ms debounce)
    await dp.reload({ waitUntil: 'networkidle' });
    await dp.waitForSelector('.today-quick-trigger', { timeout: 15000 });
    await dp.locator('.today-quick-trigger').click();
    await dp.waitForSelector('.today-quick-entry textarea');
    const restoredVal = await dp.locator('.today-quick-entry textarea').first().inputValue();
    assert(restoredVal.includes('Unsaved draft must survive accidental reload'), 'Unsaved editor draft recovers automatically after page reload without Save');
    await draftCtx.close();

    // Memory-only fallback when browser blocks IndexedDB
    const ramCtx = await browser.newContext({ viewport: { width: 1440, height: 960 }, acceptDownloads: true });
    await ramCtx.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true });
    });
    const rp = await ramCtx.newPage();
    rp.on('pageerror', (e) => errors.push(String(e)));
    await rp.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
    await rp.waitForSelector('.storage-warning-banner', { timeout: 20000 });
    assert((await rp.textContent('.storage-warning-banner')).includes('memory only'), 'Persistent warning banner appears when IndexedDB is blocked');
    assert(await rp.locator('.year-column').count() > 0, 'Five-Year Log still renders while banner is shown');

    const [ramDownload] = await Promise.all([
      rp.waitForEvent('download'),
      rp.click('.storage-warning-banner button:has-text("Download .zip backup now")'),
    ]);
    const ramZipPath = path.join(tmpDir, 'ram-backup.zip');
    await ramDownload.saveAs(ramZipPath);
    const ramFiles = unzipSync(new Uint8Array(fs.readFileSync(ramZipPath)));
    assert(Boolean(ramFiles['fiveyearsbook.sqlite']), 'Memory-only warning Download .zip produces a valid SQLite backup archive');
    await ramCtx.close();

    console.log('\n[17] SEO: static HTML prerendering, JS-disabled crawling, canonical & noindex');
    // Raw HTML response contains static readable text without executing JS
    const rawLanding = await (await fetch(`${BASE}/`)).text();
    assert(rawLanding.includes('Five-Year Journal') && rawLanding.includes('Diary'), 'Landing <title> contains Five-Year Journal and Diary keywords');
    assert(rawLanding.includes('rel="canonical" href="https://fiveyearsbook.com/"'), 'Landing static HTML has canonical URL to production domain');
    assert(rawLanding.includes('og-image-v2.png') && rawLanding.includes('application/ld+json'), 'Landing static HTML includes versioned og:image and JSON-LD structured data');
    const rootMatch = rawLanding.match(/<div id="root">([\s\S]*?)<\/div>\s*<script>/);
    const rootText = (rootMatch ? rootMatch[1] : '').replace(/<[^>]+>/g, ' ');
    assert(rootText.split(/\s+/).filter(Boolean).length > 150 && rawLanding.includes('is as far behind as'), 'Raw static HTML contains prerendered landing copy before JavaScript runs');

    const rawDoc = await (await fetch(`${BASE}/docs/05-backups-and-data.html`)).text();
    assert(rawDoc.includes('canonical" href="https://fiveyearsbook.com/docs/05-backups-and-data"') && rawDoc.includes('sqlite3'), 'Static docs page HTML includes chapter content and canonical URL');

    const ogRes = await page.request.get(`${BASE}/og-image-v2.png`);
    assert(ogRes.ok() && (ogRes.headers()['content-type'] || '').includes('image/png'), 'og-image-v2.png social share image is served');
    const ogLegacyRes = await page.request.get(`${BASE}/og-image.png`);
    assert(ogLegacyRes.ok() && (ogLegacyRes.headers()['content-type'] || '').includes('image/png'), 'Legacy og-image.png also serves refreshed image');

    const smXml = await (await fetch(`${BASE}/sitemap.xml`)).text();
    assert((smXml.match(/\/docs\//g) || []).length >= 9, 'sitemap.xml lists all 9 docs chapter URLs');

    // JavaScript-disabled crawler (Googlebot initial HTML fetch / social scraper simulation)
    const noJsCtx = await browser.newContext({ javaScriptEnabled: false });
    const noJsPage = await noJsCtx.newPage();
    await noJsPage.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    assert(await noJsPage.locator('h1.hero-title').isVisible(), 'Landing H1 is visible with JavaScript completely disabled');
    await noJsPage.goto(`${BASE}/docs/05-backups-and-data.html`, { waitUntil: 'domcontentloaded' });
    assert((await noJsPage.textContent('.doc-prose h1')).includes('Backups & data'), 'Docs chapter content is readable with JavaScript disabled');
    await noJsCtx.close();

    // Client-side SEO Manager route rules
    await page.goto(`${BASE}/docs/05-backups-and-data`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.title.includes('Backups & data'));
    assert((await page.getAttribute('link[rel="canonical"]', 'href')) === 'https://fiveyearsbook.com/docs/05-backups-and-data', 'Client navigation updates canonical URL per docs chapter');
    assert((await page.getAttribute('meta[name="robots"]', 'content')) === 'index, follow', 'Docs route allows indexing');

    await page.goto(`${BASE}/app/settings`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.settings-grid');
    assert((await page.getAttribute('meta[name="robots"]', 'content')) === 'noindex, nofollow', 'Private app routes are marked noindex, nofollow');

    const subSeo = await context.newPage();
    await subSeo.goto(`http://app.localhost:${PORT}/`, { waitUntil: 'domcontentloaded' });
    await subSeo.waitForSelector('.year-column');
    assert((await subSeo.getAttribute('meta[name="robots"]', 'content')) === 'noindex, nofollow', 'app.* subdomain pages are noindex, nofollow');
    await subSeo.close();

    console.log('\n[18] Action statement, cross-year heatmap jump to exact log, and isolated /demo sandbox');

    // Landing action statement and demo link
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    assert((await page.locator('.hero-action-line').textContent()).trim() === 'Own your time. Log every day.', 'Hero shows action statement "Own your time. Log every day."');
    assert((await page.locator('a.hero-demo-link[href="/demo"]').count()) === 1, 'Landing hero links to interactive /demo');
    const spreadTexts = await page.locator('.spread-year-text').allTextContents();
    assert(spreadTexts.length === 5 && spreadTexts[4].includes('New year') && new Set(spreadTexts.slice(0, 4)).size === 4, 'Hero shows a New Year line for today and 4 distinct randomized past-year lines');

    // Heatmap clicks jump to Five-Year Log root with exact year visible even outside current span
    const hmCtx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    await hmCtx.addInitScript(() => localStorage.setItem('fyb.onboarding.v1', 'done'));
    const hp = await hmCtx.newPage();
    hp.on('pageerror', (e) => errors.push(String(e)));
    const olderYear = thisYear - 2;
    const olderDate = `${olderYear}-03-14`;
    await hp.goto(`${BASE}/app?date=${olderDate}`, { waitUntil: 'networkidle' });
    await hp.waitForSelector(`.year-column[data-target-date="${olderDate}"]`);
    assert((await hp.locator(`.year-column[aria-label="Year ${olderYear}"]`).count()) === 1, 'Deep link ?date= outside current span shifts window to render that year card');
    const writeOlderBtn = hp.locator(`.year-column[data-target-date="${olderDate}"] button:has-text("Write for ${olderYear}")`);
    await writeOlderBtn.click();
    await hp.locator(`.year-column[data-target-date="${olderDate}"] textarea`).fill('Cross-year memory visible directly from heatmap');
    await hp.locator(`.year-column[data-target-date="${olderDate}"] button:has-text("Save entry")`).click();
    await hp.waitForFunction(() => (document.querySelector('.year-col-body')?.parentElement?.textContent || '').length > 0);
    await hp.waitForTimeout(400);

    // Start on default span where olderYear card is NOT visible
    await hp.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
    await hp.waitForSelector('.year-column');
    assert((await hp.locator(`.year-column[aria-label="Year ${olderYear}"]`).count()) === 0, 'Before heatmap click older year card is outside default span');

    // Calendar heatmap click
    await hp.goto(`${BASE}/app/calendar`, { waitUntil: 'networkidle' });
    await hp.waitForSelector('.heatmap-cell');
    await hp.locator('button:has-text("Year")').first().click();
    await hp.click('button[aria-label="Previous heatmap year"]');
    await hp.click('button[aria-label="Previous heatmap year"]');
    await hp.locator(`.heatmap-cell[data-date="${olderDate}"]`).click();
    await hp.waitForSelector(`.year-column[data-target-date="${olderDate}"]`);
    assert(new URL(hp.url()).pathname === '/app' && hp.url().includes(`date=${olderDate}`), 'Calendar heatmap click navigates to Five-Year Log root with exact date param');
    assert((await hp.locator(`.year-column[data-target-date="${olderDate}"].is-date-flash`).count()) === 1, 'Target year column is highlighted after heatmap click');
    assert((await hp.locator(`.year-column[data-target-date="${olderDate}"]`).textContent()).includes('Cross-year memory visible directly from heatmap'), 'Calendar heatmap click shows the written entry text for that exact year');

    // Mood heatmap click on Insights
    await hp.goto(`${BASE}/app/insights`, { waitUntil: 'networkidle' });
    await hp.waitForSelector('.mood-landscape-strip');
    const moodCard = hp.locator('.card', { has: hp.locator('h2:has-text("Mood heatmap")') });
    await moodCard.locator('button:has-text("Year")').click();
    await moodCard.locator('button[aria-label="Previous mood heatmap year"]').click();
    await moodCard.locator('button[aria-label="Previous mood heatmap year"]').click();
    await moodCard.locator(`.heatmap-cell[data-date="${olderDate}"]`).click();
    await hp.waitForSelector(`.year-column[data-target-date="${olderDate}"]`);
    assert(new URL(hp.url()).pathname === '/app' && hp.url().includes(`date=${olderDate}`), 'Mood heatmap click navigates to Five-Year Log root with exact date param');
    assert((await hp.locator(`.year-column[data-target-date="${olderDate}"].is-date-flash`).count()) === 1, 'Target year column is highlighted after Mood heatmap click');
    assert((await hp.locator(`.year-column[data-target-date="${olderDate}"]`).textContent()).includes('Cross-year memory visible directly from heatmap'), 'Mood heatmap click shows the written entry text for that exact year');
    await hmCtx.close();

    // /demo sandbox never reads or writes real journal data, settings, or vault config
    const demoCtx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    await demoCtx.addInitScript(() => localStorage.setItem('fyb.onboarding.v1', 'done'));
    const dp2 = await demoCtx.newPage();
    dp2.on('pageerror', (e) => errors.push(String(e)));
    await dp2.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
    await dp2.locator('.today-quick-trigger').click();
    await dp2.locator('.today-quick-entry textarea').fill('REAL PRIVATE JOURNAL LINE 777');
    await dp2.locator('.today-quick-entry button:has-text("Save entry")').click();
    await dp2.waitForFunction(() => (document.querySelector('.year-column.is-current-year')?.textContent || '').includes('REAL PRIVATE JOURNAL LINE 777'));
    await dp2.waitForFunction(() => document.querySelector('.save-pill')?.textContent?.includes('Saved locally'), null, { timeout: 10000 });

    await dp2.goto(`${BASE}/demo`, { waitUntil: 'networkidle' });
    await dp2.waitForSelector('.demo-banner');
    assert((await dp2.locator('.journal-title-small').textContent()).includes('Five Years of Us'), 'Demo loads rich sample journal title');
    assert(!(await dp2.textContent('.app-content')).includes('REAL PRIVATE JOURNAL LINE 777'), 'Demo never displays the user real private entries');
    assert((await dp2.getAttribute('meta[name="robots"]', 'content')) === 'noindex, nofollow', '/demo is marked noindex, nofollow');

    await dp2.locator('.today-quick-trigger').click();
    await dp2.locator('.today-quick-entry textarea').fill('DEMO SANDBOX NOTE 999');
    await dp2.locator('.today-quick-entry button:has-text("Save entry")').click();
    await dp2.waitForFunction(() => (document.querySelector('.year-column.is-current-year')?.textContent || '').includes('DEMO SANDBOX NOTE 999'));

    // Sidebar navigation stays inside /demo/*
    await dp2.click('.app-sidebar a[data-nav="calendar"]');
    assert(new URL(dp2.url()).pathname === '/demo/calendar', 'Demo sidebar Calendar keeps /demo base path');
    await dp2.click('.app-sidebar a[data-nav="insights"]');
    await dp2.waitForSelector('.mood-landscape-strip');
    assert(new URL(dp2.url()).pathname === '/demo/insights', 'Demo sidebar Insights keeps /demo base path');
    await dp2.click('.app-sidebar a[data-nav="settings"]');
    await dp2.waitForSelector('input[aria-label="Journal name"]');
    await dp2.fill('input[aria-label="Journal name"]', 'Temporary Demo Title');
    await dp2.click('.preset-option:has-text("Five years starting this year")');
    await dp2.waitForTimeout(400);

    // Back to real /app -> real entry intact, demo edits absent, real span unchanged
    await dp2.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
    await dp2.waitForSelector('.year-column');
    await dp2.waitForFunction(() => (document.querySelector('.app-content')?.textContent || '').includes('REAL PRIVATE JOURNAL LINE 777'), null, { timeout: 10000 });
    const realText = await dp2.textContent('.app-content');
    assert(realText.includes('REAL PRIVATE JOURNAL LINE 777'), 'Real journal entry survives demo play untouched');
    assert(!realText.includes('DEMO SANDBOX NOTE 999'), 'Demo-written entry never leaks into real journal');
    assert((await dp2.textContent('.span-bar')).includes(`${thisYear} – ${thisYear + 4}`), 'Real span preset unchanged after changing span inside demo');
    assert(!(await dp2.locator('.journal-title-small').textContent()).includes('Temporary Demo Title'), 'Real journal title unchanged by demo title edit');
    await demoCtx.close();

    assert(errors.length === 0, `Zero uncaught page errors across entire E2E run (got ${errors.length}: ${errors.join('; ')})`);
    console.log('\n✔ All E2E browser tests passed.');
  } catch (err) {
    failed = true;
    console.error('\n✖ E2E test failed:', err);
    if (errors.length) console.error('Page errors:', errors.join('\n'));
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
  if (failed) process.exit(1);
}

run();
