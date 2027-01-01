#!/usr/bin/env node
/**
 * Generates the Open Graph social share image (1200x630) for WhatsApp, X, LinkedIn, Slack, etc.
 * Writes both public/og-image-v2.png (fresh cache-busted URL referenced in meta tags) and
 * public/og-image.png (legacy path overwritten with the same fresh image).
 * Run with: node scripts/generate-og-image.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const outV2 = path.resolve('public/og-image-v2.png');
const outLegacy = path.resolve('public/og-image.png');

// Exact rounded-cigar fountain pen mark from src/components/Logo.tsx
const logoSvg = `<svg width="32" height="32" viewBox="0 0 64 64" fill="none"><g transform="rotate(38 32 32)"><path d="M25.5 13 C25.5 8 28.2 6.5 32 6.5 C35.8 6.5 38.5 8 38.5 13 V28 H25.5 Z" fill="#fbfaf6"/><rect x="25.2" y="28" width="13.6" height="5" fill="#fbfaf6"/><line x1="25.8" y1="30.5" x2="38.2" y2="30.5" stroke="#17746d" stroke-width="1.2"/><path d="M26 33 H38 C38.5 39 35.4 46 32 50 C28.6 46 25.5 39 26 33 Z" fill="#fbfaf6"/><circle cx="32" cy="39.2" r="1.7" fill="#17746d"/><line x1="32" y1="41.1" x2="32" y2="49" stroke="#17746d" stroke-width="1.8" stroke-linecap="round"/></g></svg>`;

const rows = [
  ['2023', 'First light of the year on a clean counter.', false],
  ['2024', 'Called my sister before noon.', false],
  ['2025', 'Promised less rushing. Hot coffee after.', false],
  ['2026', 'Rain on New Year’s morning. Soup on the stove.', false],
  ['2027', 'New year, clean page — writing the first line.', true],
];

const html = `<!doctype html>
<html><head>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400..800&family=JetBrains+Mono:wght@400;500&family=Newsreader:opsz,wght@6..72,400;6..72,500&display=swap" rel="stylesheet">
<style>
  body { margin:0; width:1200px; height:630px; overflow:hidden; background:#f6f2ea; font-family:Inter,sans-serif; color:#26221c; position:relative; }
  .glow { position:absolute; left:-160px; top:-160px; width:860px; height:660px; background:radial-gradient(circle, rgba(23,116,109,0.15), transparent 65%); }
  .glow-r { position:absolute; right:-180px; bottom:-200px; width:760px; height:600px; background:radial-gradient(circle, rgba(23,116,109,0.10), transparent 65%); }
  .inner { position:relative; display:flex; align-items:center; justify-content:space-between; height:630px; padding:0 62px; gap:44px; box-sizing:border-box; }
  .logo-row { display:flex; align-items:center; gap:12px; }
  .logo { width:46px; height:46px; border-radius:11px; background:#17746d; display:inline-flex; align-items:center; justify-content:center; }
  .brand { font-weight:650; font-size:27px; letter-spacing:-0.035em; color:#26221c; }
  .brand span { color:#146b64; }
  h1 { font-size:53px; line-height:1.11; font-weight:650; letter-spacing:-0.042em; margin:28px 0 18px; max-width:575px; }
  h1 .y1 { font-weight:800; letter-spacing:-0.045em; }
  h1 em { font-style:normal; color:#146b64; font-weight:800; letter-spacing:-0.045em; }
  p.sub { font-size:22px; line-height:1.45; color:#5b5348; max-width:550px; margin:0 0 24px; }
  .pills { display:flex; align-items:center; gap:10px; flex-wrap:wrap; }
  .domain { font-size:20px; font-weight:650; color:#146b64; margin-right:6px; letter-spacing:-0.02em; }
  .pill { font-size:14px; font-weight:500; color:#146b64; background:rgba(23,116,109,0.11); border-radius:999px; padding:6px 13px; }
  .card { width:452px; flex-shrink:0; background:#fcfaf5; border:1px solid #d9d0c0; border-radius:24px; padding:24px 24px 20px; box-shadow:0 28px 70px -22px rgba(38,34,28,0.24); transform:rotate(1.5deg); }
  .card-h { font-weight:650; font-size:25px; letter-spacing:-0.02em; padding-bottom:14px; border-bottom:1px solid #e3dccf; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; }
  .badge { font-size:12.5px; font-weight:500; color:#146b64; font-family:'JetBrains Mono',monospace; background:rgba(23,116,109,0.09); padding:4px 10px; border-radius:999px; }
  .row { display:flex; gap:14px; align-items:baseline; padding:10px 12px; border-radius:11px; margin-bottom:5px; }
  .row.hi { background:rgba(23,116,109,0.11); }
  .yr { font-family:'JetBrains Mono',monospace; font-size:14px; color:#8b8273; width:40px; flex-shrink:0; }
  .row.hi .yr { color:#146b64; font-weight:600; }
  .tx { font-family:Newsreader,Georgia,serif; font-size:17px; line-height:1.3; }
  .row.hi .tx { font-weight:500; }
</style>
</head>
<body>
<div class="glow"></div>
<div class="glow-r"></div>
<div class="inner">
  <div>
    <div class="logo-row"><span class="logo">${logoSvg}</span><span class="brand">five<span>years</span>book</span></div>
    <h1><span class="y1">2022</span> is as far behind as <em>2032</em> is ahead.</h1>
    <p class="sub">Own your time. Log every day — look back and see where your time went.</p>
    <div class="pills">
      <span class="domain">fiveyearsbook.com</span>
      <span class="pill">Free &amp; open source</span>
      <span class="pill">Private on device</span>
    </div>
  </div>
  <div class="card">
    <div class="card-h"><span>January 1</span><span class="badge">5 years</span></div>
    ${rows.map(([y, tx, hi]) => `<div class="row${hi ? ' hi' : ''}"><span class="yr">${y}</span><span class="tx">${tx}</span></div>`).join('')}
  </div>
</div>
</body></html>`;

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--no-sandbox'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto('about:blank');
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: outV2, type: 'png' });
  fs.copyFileSync(outV2, outLegacy);
  console.log('Generated og-image-v2.png and refreshed og-image.png (1200x630), bytes:', fs.statSync(outV2).size);
} finally {
  await browser.close();
}
