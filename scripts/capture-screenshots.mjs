#!/usr/bin/env node
/**
 * Regenerates README screenshots in docs/screenshots/ from a running build.
 *
 * Usage:
 *   npm run build
 *   node scripts/capture-screenshots.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const PORT = 4182;
const BASE = `http://localhost:${PORT}`;
const outDir = path.resolve('docs/screenshots');
fs.mkdirSync(outDir, { recursive: true });

async function waitForServer(url) {
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Server did not start');
}

async function main() {
  const server = spawn(path.resolve('node_modules/.bin/vite'), ['preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
  let browser;
  try {
    await waitForServer(`${BASE}/`);
    browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();

    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(outDir, 'landing-light.jpg'), type: 'jpeg', quality: 85 });

    await page.click('button[aria-label="Switch to dark mode"]');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(outDir, 'landing-dark.jpg'), type: 'jpeg', quality: 85 });
    await page.click('button[aria-label="Switch to light mode"]');
    await page.waitForTimeout(200);

    // Load sample data for rich product screenshots
    await page.goto(`${BASE}/app/settings`, { waitUntil: 'networkidle' });
    await page.waitForSelector('#backups-heading');
    await page.click('button:has-text("Load sample journal")');
    await page.waitForSelector('button:has-text("Remove sample entries")', { timeout: 10000 });

    await page.goto(`${BASE}/app`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.year-column');
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(outDir, 'five-year-log-light.jpg'), type: 'jpeg', quality: 85 });

    await page.click('button[aria-label="Switch to dark mode"]');
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(outDir, 'five-year-log-dark.jpg'), type: 'jpeg', quality: 85 });

    await page.goto(`${BASE}/app/insights`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.kpi-grid');
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(outDir, 'insights-dark.jpg'), type: 'jpeg', quality: 85, fullPage: true });

    console.log('Screenshots saved to docs/screenshots/:', fs.readdirSync(outDir));
  } finally {
    if (browser) await browser.close();
    server.kill('SIGTERM');
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
