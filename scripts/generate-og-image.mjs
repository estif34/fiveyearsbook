#!/usr/bin/env node
/**
 * Generates the Open Graph social share image (1200x630) at public/og-image.png.
 * Run with: node scripts/generate-og-image.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const outPath = path.resolve('public/og-image.png');

const html = `<!doctype html>
<html><head>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400..700&family=Newsreader:opsz,wght@6..72,400;6..72,500&display=swap" rel="stylesheet">
<style>
  body { margin:0; width:1200px; height:630px; overflow:hidden; background:#f6f2ea; font-family:Inter,sans-serif; color:#26221c; position:relative; }
  .glow { position:absolute; left:-120px; top:-120px; width:800px; height:600px; background:radial-gradient(circle, rgba(23,116,109,0.14), transparent 65%); }
  .inner { position:relative; display:flex; align-items:center; justify-content:space-between; height:630px; padding:0 64px; gap:36px; box-sizing:border-box; }
  .logo { width:44px; height:44px; border-radius:11px; background:#17746d; display:inline-flex; align-items:center; justify-content:center; margin-right:12px; vertical-align:middle; }
  .brand { font-weight:650; font-size:25px; letter-spacing:-0.03em; vertical-align:middle; }
  .brand span { color:#146b64; }
  h1 { font-size:55px; line-height:1.1; font-weight:650; letter-spacing:-0.04em; margin:34px 0 20px; max-width:560px; }
  h1 em { font-style:normal; color:#146b64; }
  p.sub { font-size:22px; line-height:1.45; color:#5b5348; max-width:560px; margin:0 0 30px; }
  .pills { display:flex; gap:10px; flex-wrap:wrap; }
  .pill { font-size:15px; font-weight:500; color:#146b64; background:rgba(23,116,109,0.11); border-radius:999px; padding:7px 15px; }
  .card { width:400px; flex-shrink:0; background:#fcfaf5; border:1px solid #d9d0c0; border-radius:22px; padding:24px 24px; box-shadow:0 24px 60px -20px rgba(38,34,28,0.22); transform:rotate(1.5deg); }
  .card-h { font-weight:600; font-size:21px; padding-bottom:12px; border-bottom:1px solid #e3dccf; margin-bottom:12px; display:flex; justify-content:space-between; }
  .card-h span:last-child { font-size:12px; color:#146b64; font-family:monospace; }
  .row { display:flex; gap:14px; align-items:baseline; padding:10px 10px; border-radius:10px; margin-bottom:4px; }
  .row.hi { background:rgba(23,116,109,0.09); }
  .yr { font-family:monospace; font-size:13px; color:#8b8273; width:42px; flex-shrink:0; }
  .tx { font-family:Newsreader,Georgia,serif; font-size:16.5px; line-height:1.35; }
</style>
</head>
<body>
<div class="glow"></div>
<div class="inner">
  <div>
    <div><span class="logo"><svg width="26" height="26" viewBox="0 0 64 64" fill="none"><g transform="rotate(38 32 32)"><path d="M25.5 13 C25.5 8 28.2 6.5 32 6.5 C35.8 6.5 38.5 8 38.5 13 V28 H25.5 Z" fill="#fbfaf6"/><rect x="25.2" y="28" width="13.6" height="5" fill="#fbfaf6"/><line x1="25.8" y1="30.5" x2="38.2" y2="30.5" stroke="#17746d" stroke-width="1.2"/><path d="M26 33 H38 C38.5 39 35.4 46 32 50 C28.6 46 25.5 39 26 33 Z" fill="#fbfaf6"/><circle cx="32" cy="39.2" r="1.7" fill="#17746d"/></g></svg></span><span class="brand">five<span>years</span>book</span></div>
    <h1>Five years of your life, <em>on one page.</em></h1>
    <p class="sub">A free, private five-year journal and diary. Write a line a day — read five years at once.</p>
    <div class="pills"><span class="pill">Free &amp; open source</span><span class="pill">Local-first &amp; encrypted</span><span class="pill">SQLite backups</span></div>
  </div>
  <div class="card">
    <div class="card-h"><span>December 31</span><span>Five years</span></div>
    <div class="row"><span class="yr">2022</span><span class="tx">Moved into a sunny flat.</span></div>
    <div class="row"><span class="yr">2023</span><span class="tx">Started a new job.</span></div>
    <div class="row"><span class="yr">2024</span><span class="tx">Booked the river trip.</span></div>
    <div class="row"><span class="yr">2025</span><span class="tx">Quiet night in with friends.</span></div>
    <div class="row hi"><span class="yr" style="color:#146b64">2026</span><span class="tx" style="font-weight:500">Today goes right here…</span></div>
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
  await page.screenshot({ path: outPath, type: 'png' });
  console.log('Generated public/og-image.png (1200x630), bytes:', fs.statSync(outPath).size);
} finally {
  await browser.close();
}
