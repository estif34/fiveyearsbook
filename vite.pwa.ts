import type { Plugin } from 'vite';

/**
 * Emits manifest.webmanifest and sw.js adapted to the active Vite `base`
 * ('/' for custom domains like fiveyearsbook.com & app.fiveyearsbook.com,
 * '/fiveyearsbook/' for GitHub Pages project URLs).
 *
 * sw.js precaches the exact hashed JS/CSS/WASM bundles produced by this build,
 * so the app (including the SQLite WASM engine) opens offline after first visit.
 */
export function fiveyearsbookPwaPlugin(): Plugin {
  let base = '/';
  const buildId = Date.now().toString(36);

  return {
    name: 'fiveyearsbook-pwa',
    apply: 'build',
    configResolved(config) {
      base = config.base || '/';
      if (!base.endsWith('/')) base += '/';
    },
    generateBundle(_options, bundle) {
      const manifest = {
        id: base,
        name: 'Fiveyearsbook',
        short_name: 'Fiveyearsbook',
        description: 'A local-first five-year journal. Five years of your life, on one page.',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'any',
        background_color: '#f6f2ea',
        theme_color: '#f6f2ea',
        categories: ['lifestyle', 'productivity', 'books'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      };

      this.emitFile({
        type: 'asset',
        fileName: 'manifest.webmanifest',
        source: JSON.stringify(manifest, null, 2),
      });

      const precacheUrls: string[] = [
        `${base}index.html`,
        `${base}manifest.webmanifest`,
        `${base}favicon.svg`,
        `${base}icons/icon-192.png`,
        `${base}icons/icon-512.png`,
      ];
      for (const key of Object.keys(bundle)) {
        if (key.startsWith('assets/') && /\.(js|css|wasm)$/.test(key)) {
          precacheUrls.push(`${base}${key}`);
        }
      }

      const swSource = buildServiceWorkerSource(base, buildId, precacheUrls);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: swSource,
      });
    },
    writeBundle(options) {
      // Emit a 404.html SPA fallback for static hosts that serve 404.html on unknown
      // routes (GitHub Pages, classic Pages without _redirects).
      const outDir = options.dir || 'dist';
      try {
        const fs = require('node:fs') as typeof import('node:fs');
        const path = require('node:path') as typeof import('node:path');
        const indexPath = path.join(outDir, 'index.html');
        if (fs.existsSync(indexPath)) {
          fs.copyFileSync(indexPath, path.join(outDir, '404.html'));
        }
      } catch (err) {
        console.warn('Could not write 404.html fallback:', err);
      }
    },
  };
}

function buildServiceWorkerSource(base: string, buildId: string, precacheUrls: string[]): string {
  return `/* Fiveyearsbook service worker — generated at build time (${buildId}) */
const CACHE_NAME = 'fiveyearsbook-shell-${buildId}';
const RUNTIME_CACHE = 'fiveyearsbook-fonts-v1';
const BASE = ${JSON.stringify(base)};
const SHELL_URL = BASE + 'index.html';
const PRECACHE_URLS = ${JSON.stringify(precacheUrls)};

/**
 * Store & serve responses as clean Response objects from decoded bytes.
 * Why: CDN edge servers (Cloudflare) serve pre-compressed bodies with
 * Content-Encoding: zstd/br and may redirect /index.html -> /. Storing those raw
 * responses under SHELL_URL breaks Chromium's navigation respondWith() offline
 * (net::ERR_FAILED). Re-wrapping with decoded bytes and clean headers fixes it.
 */
async function toCleanResponse(response) {
  const body = await response.arrayBuffer();
  const headers = new Headers();
  const contentType = response.headers.get('content-type');
  if (contentType) headers.set('Content-Type', contentType);
  headers.set('Cache-Control', 'no-cache');
  return new Response(body, { status: 200, headers });
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(PRECACHE_URLS.map(async (url) => {
      try {
        const response = await fetch(new Request(url, { cache: 'reload' }));
        if (response && response.ok) {
          await cache.put(url, await toCleanResponse(response));
        } else if (url === SHELL_URL) {
          throw new Error('Could not precache index.html (status ' + (response && response.status) + ')');
        }
      } catch (err) {
        if (url === SHELL_URL) throw err;
        // Non-critical asset (e.g. icon) failed — don't abort whole install.
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith('fiveyearsbook-shell-') && k !== CACHE_NAME)
        .map((k) => caches.delete(k)),
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (!url.protocol.startsWith('http')) return;

  // Never intercept first-party API calls or the private /stats dashboard — they belong to the Worker,
  // and caching them under SHELL_URL would corrupt the offline app shell.
  if (url.origin === self.location.origin && (url.pathname.startsWith('/api/') || url.pathname === '/stats' || url.pathname.startsWith('/stats/'))) {
    return;
  }

  // Navigation requests: network-first, falling back to cached app shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          const clean = await toCleanResponse(response);
          await cache.put(SHELL_URL, clean.clone());
          return clean;
        }
        const cachedShell = await caches.match(SHELL_URL, { ignoreVary: true });
        return cachedShell || response;
      } catch (err) {
        const cachedShell = await caches.match(SHELL_URL, { ignoreVary: true });
        if (cachedShell) return cachedShell;
        return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
      }
    })());
    return;
  }

  // Google Fonts: stale-while-revalidate so text renders fast and fonts work offline.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith((async () => {
      const cache = await caches.open(RUNTIME_CACHE);
      const cached = await cache.match(request, { ignoreVary: true });
      if (cached) {
        // Refresh in background without blocking font render
        event.waitUntil((async () => {
          try {
            const fresh = await fetch(request);
            if (fresh && (fresh.ok || fresh.type === 'opaque')) await cache.put(request, fresh.clone());
          } catch { /* offline — cached copy already returned */ }
        })());
        return cached;
      }
      try {
        const fresh = await fetch(request);
        if (fresh && (fresh.ok || fresh.type === 'opaque')) {
          await cache.put(request, fresh.clone());
        }
        return fresh;
      } catch {
        // Return an empty stylesheet-like response instead of rejecting so browser falls back to system fonts cleanly.
        return new Response('', { status: 200, headers: { 'Content-Type': 'text/css' } });
      }
    })());
    return;
  }

  // Same-origin static assets (JS, CSS, WASM, icons): cache-first, then network & cache.
  if (url.origin === self.location.origin) {
    event.respondWith((async () => {
      try {
        const cached = await caches.match(request, { ignoreVary: true });
        if (cached) return cached;
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        return new Response('Offline asset unavailable', { status: 503 });
      }
    })());
  }
});
`;
}
