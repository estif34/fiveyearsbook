#!/usr/bin/env node
/**
 * Submits all public URLs from dist/sitemap.xml to IndexNow (Bing, Yandex, and partners)
 * for fast indexing on deploy. Zero external dependencies (Node 22 native fetch).
 * Can also be run manually: node scripts/indexnow.mjs
 */
import fs from 'node:fs';

const HOST = process.env.INDEXNOW_HOST || 'fiveyearsbook.com';
const KEY = 'a6cd415c2c6507893be628fb3cb860b9';

async function main() {
  const keyText = await fetch(`https://${HOST}/${KEY}.txt`, { signal: AbortSignal.timeout(10000) })
    .then((r) => (r.ok ? r.text() : null))
    .catch(() => null);

  if (!keyText || !keyText.includes(KEY)) {
    console.warn(`IndexNow key file not yet live at https://${HOST}/${KEY}.txt — skipping submission for now (will retry on next deploy or manual run).`);
    return;
  }

  let urls = [`https://${HOST}/`, `https://${HOST}/docs`];
  if (fs.existsSync('dist/sitemap.xml')) {
    const xml = fs.readFileSync('dist/sitemap.xml', 'utf8');
    const found = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
    if (found.length) urls = found;
  }
  urls = urls.filter((u) => u.startsWith(`https://${HOST}/`));

  const body = {
    host: HOST,
    key: KEY,
    keyLocation: `https://${HOST}/${KEY}.txt`,
    urlList: urls,
  };

  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  }).catch((err) => ({ status: 'network-error', text: async () => String(err) }));

  console.log(`IndexNow response: ${res.status} for ${urls.length} URLs on ${HOST}`);
  if (res.status !== 200 && res.status !== 202) {
    const t = await res.text().catch(() => '');
    console.warn('IndexNow non-success response (non-fatal):', String(t).slice(0, 300));
  }
}

main().catch((err) => {
  console.warn('IndexNow submission skipped:', err);
});
