#!/usr/bin/env node
/**
 * Build-time static prerendering for SEO.
 *
 * Renders landing (`/`) and every docs chapter (`/docs/<slug>`) to static HTML using
 * Vite's SSR module loader + React renderToStaticMarkup — pure Node, no Chromium needed,
 * so it runs cleanly on Cloudflare, Netlify, Vercel, GitHub Actions, and local machines.
 *
 * Outputs:
 *   dist/index.html               (landing static HTML)
 *   dist/docs.html                (DOCS hub with links to all chapters)
 *   dist/docs/<slug>.html         (one full static HTML page per docs chapter)
 *   dist/sitemap.xml              (all public canonical URLs)
 *
 * On load, client `createRoot` replaces #root with the live interactive React app.
 * index.html's inline pre-paint script clears prerendered HTML when served via SPA
 * fallback for non-public routes (/app, app.* subdomain) so there is zero wrong-content flash.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';

const MAIN_ORIGIN = (process.env.VITE_MAIN_DOMAIN ? `https://${process.env.VITE_MAIN_DOMAIN}` : 'https://fiveyearsbook.com').replace(/\/$/, '');

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function replaceMetaTag(html, key, content) {
  const re = new RegExp(`<meta\\s+(?:name|property)="${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`, 'm');
  const replacement = `<meta name="${key}" content="${escapeHtml(content)}" />`;
  // Preserve property= for og: keys
  const finalTag = key.startsWith('og:') || key.startsWith('twitter:')
    ? (key.startsWith('og:') ? `<meta property="${key}" content="${escapeHtml(content)}" />` : replacement)
    : replacement;
  if (re.test(html)) return html.replace(re, finalTag);
  return html.replace('</head>', `  ${finalTag}\n  </head>`);
}

function buildSeoHtml(template, { appHtml, title, description, canonical, robots = 'index, follow' }) {
  let html = template;
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(title)}</title>`);
  html = replaceMetaTag(html, 'description', description);
  html = replaceMetaTag(html, 'robots', robots);

  const canonicalRe = /<link[^>]*rel="canonical"[^>]*>/;
  const canonicalTag = `<link rel="canonical" href="${escapeHtml(canonical)}" />`;
  html = canonicalRe.test(html) ? html.replace(canonicalRe, canonicalTag) : html.replace('</head>', `  ${canonicalTag}\n  </head>`);

  html = replaceMetaTag(html, 'og:title', title);
  html = replaceMetaTag(html, 'og:description', description);
  html = replaceMetaTag(html, 'og:url', canonical);
  html = replaceMetaTag(html, 'og:type', 'website');
  html = replaceMetaTag(html, 'twitter:title', title);
  html = replaceMetaTag(html, 'twitter:description', description);

  if (!html.includes('<div id="root"></div>')) {
    throw new Error('Expected empty <div id="root"></div> in Vite output template.');
  }
  html = html.replace('<div id="root"></div>', `<div id="root">${appHtml}</div>`);
  return html;
}

async function main() {
  // Provide a no-op localStorage so Node's built-in experimental localStorage doesn't warn during SSR.
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      value: { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {}, key: () => null, length: 0 },
      configurable: true,
      writable: true,
    });
  } catch {}

  const distDir = path.resolve('dist');
  const templatePath = path.join(distDir, 'index.html');
  if (!fs.existsSync(templatePath)) throw new Error('dist/index.html missing — run vite build first.');
  const template = fs.readFileSync(templatePath, 'utf8');

  const viteServer = await createServer({
    root: process.cwd(),
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'error',
  });

  try {
    const { renderRouteHtml } = await viteServer.ssrLoadModule('/scripts/ssr-entry.tsx');
    const { getDocList, LANDING_SEO } = await viteServer.ssrLoadModule('/src/lib/docMeta.ts');
    const docs = getDocList();
    const today = new Date().toISOString().slice(0, 10);

    // 1. Landing page static HTML
    const landingHtml = renderRouteHtml('/');
    fs.writeFileSync(
      templatePath,
      buildSeoHtml(template, {
        appHtml: landingHtml,
        title: LANDING_SEO.title,
        description: LANDING_SEO.description,
        canonical: `${MAIN_ORIGIN}/`,
      }),
    );

    // 2. Each docs chapter as clean .html page (serves at /docs/<slug> with 200, no trailing slash redirect)
    fs.mkdirSync(path.join(distDir, 'docs'), { recursive: true });
    for (const doc of docs) {
      const appHtml = renderRouteHtml(`/docs/${doc.slug}`);
      const html = buildSeoHtml(template, {
        appHtml,
        title: `${doc.title} — Fiveyearsbook Docs`,
        description: doc.description,
        canonical: `${MAIN_ORIGIN}/docs/${doc.slug}`,
      });
      fs.writeFileSync(path.join(distDir, 'docs', `${doc.slug}.html`), html);
    }

    // 3. /docs hub page with clean static links to all chapters (great crawl discovery)
    const linksHtml = docs
      .map(
        (d) =>
          `<li style="margin-bottom:14px"><a href="/docs/${escapeHtml(d.slug)}" style="font-weight:600;font-size:17px;color:#26221c;text-decoration:none">${escapeHtml(d.title)}</a><p style="margin:4px 0 0;color:#5b5348;font-size:14px">${escapeHtml(d.description)}</p></li>`,
      )
      .join('');
    const hubAppHtml = `
      <div style="max-width:820px;margin:0 auto;padding:56px 24px;font-family:Inter,system-ui,sans-serif;background:#f6f2ea;color:#26221c;min-height:70vh">
        <p style="font-size:12px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:#146b64;margin:0 0 10px">Fiveyearsbook DOCS</p>
        <h1 style="font-size:36px;font-weight:650;letter-spacing:-0.03em;margin:0 0 12px">Documentation</h1>
        <p style="color:#5b5348;font-size:16px;margin:0 0 32px">Everything about using Fiveyearsbook, its data format and security, architecture, contributing, and deployment.</p>
        <ul style="list-style:none;padding:0;margin:0">${linksHtml}</ul>
        <p style="margin-top:32px"><a href="/" style="color:#146b64;font-weight:500">← Back to Fiveyearsbook homepage</a></p>
      </div>`;
    fs.writeFileSync(
      path.join(distDir, 'docs.html'),
      buildSeoHtml(template, {
        appHtml: hubAppHtml,
        title: 'Documentation — Fiveyearsbook Five-Year Journal',
        description: 'Guides and documentation for Fiveyearsbook: the five-year journal format, backups, security, privacy, contributing, and deployment.',
        canonical: `${MAIN_ORIGIN}/docs`,
      }),
    );

    // 4. Sitemap with all public canonical URLs
    const urls = [
      { loc: `${MAIN_ORIGIN}/`, priority: '1.0', changefreq: 'weekly' },
      { loc: `${MAIN_ORIGIN}/docs`, priority: '0.7', changefreq: 'monthly' },
      ...docs.map((d) => ({ loc: `${MAIN_ORIGIN}/docs/${d.slug}`, priority: '0.8', changefreq: 'monthly' })),
    ];
    const sitemapXml =
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      urls
        .map(
          (u) =>
            `  <url><loc>${escapeHtml(u.loc)}</loc><lastmod>${today}</lastmod><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`,
        )
        .join('\n') +
      `\n</urlset>\n`;
    fs.writeFileSync(path.join(distDir, 'sitemap.xml'), sitemapXml);

    console.log(`Prerendered landing + docs hub + ${docs.length} docs pages to static HTML, and wrote sitemap.xml.`);
  } finally {
    await viteServer.close();
  }
}

main().catch((err) => {
  console.error('Prerender failed:', err);
  process.exit(1);
});
