#!/usr/bin/env node
/**
 * Generates PWA / Apple-touch PNG icons from the Fiveyearsbook slanted pen SVG.
 * Run with: node scripts/generate-icons.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const publicDir = path.resolve('public');
fs.mkdirSync(path.join(publicDir, 'icons'), { recursive: true });

function penInner(tileColor) {
  return `<g transform="rotate(38 32 32)">
    <path d="M25.5 13 C25.5 8 28.2 6.5 32 6.5 C35.8 6.5 38.5 8 38.5 13 V28 H25.5 Z" fill="#fbfaf6"/>
    <rect x="25.2" y="28" width="13.6" height="5" fill="#fbfaf6"/>
    <line x1="25.8" y1="30.5" x2="38.2" y2="30.5" stroke="${tileColor}" stroke-width="1.2"/>
    <path d="M26 33 H38 C38.5 39 35.4 46 32 50 C28.6 46 25.5 39 26 33 Z" fill="#fbfaf6"/>
    <circle cx="32" cy="39.2" r="1.7" fill="${tileColor}"/>
    <line x1="32" y1="41.1" x2="32" y2="49" stroke="${tileColor}" stroke-width="1.8" stroke-linecap="round"/>
  </g>`;
}

function makeSvg(size, mode) {
  if (mode === 'maskable') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
      <rect width="64" height="64" fill="#17746d"/>
      <g transform="translate(32 32) scale(0.66) translate(-32 -32)">${penInner('#17746d')}</g>
    </svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
    <rect width="64" height="64" fill="#f6f2ea"/>
    <rect x="6" y="6" width="52" height="52" rx="13" fill="#17746d"/>
    <g transform="translate(32 32) scale(0.84) translate(-32 -32)">${penInner('#17746d')}</g>
  </svg>`;
}

const targets = [
  { file: 'icons/icon-192.png', size: 192, mode: 'standard' },
  { file: 'icons/icon-512.png', size: 512, mode: 'standard' },
  { file: 'icons/icon-maskable-512.png', size: 512, mode: 'maskable' },
  { file: 'apple-touch-icon.png', size: 180, mode: 'standard' },
];

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--no-sandbox'],
});

try {
  for (const t of targets) {
    const page = await browser.newPage({ viewport: { width: t.size, height: t.size }, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><html><body style="margin:0;padding:0;overflow:hidden">${makeSvg(t.size, t.mode)}</body></html>`);
    await page.screenshot({ path: path.join(publicDir, t.file), type: 'png' });
    await page.close();
    console.log('Generated', t.file, `${t.size}x${t.size}`);
  }
} finally {
  await browser.close();
}
