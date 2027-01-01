# Deployment

Fiveyearsbook is a static single-page application (`dist/` containing HTML, CSS, JS, WASM, icons, `manifest.webmanifest`, and `sw.js`) with client-side host detection for subdomains. It can be hosted on Cloudflare Workers Static Assets, Netlify, Vercel, Nginx, or GitHub Pages.

> [!IMPORTANT]
> HTTPS is required in production for Web Crypto (`crypto.subtle` — encrypted backups), service worker registration, and PWA offline caching. Always enable HTTPS on custom domains.

## Target host layout

Default domain layout (configurable via build env vars, below):

| URL | What it serves |
| --- | --- |
| `https://fiveyearsbook.com/` | Landing page |
| `https://fiveyearsbook.com/docs` | DOCS site |
| `https://fiveyearsbook.com/app` | App fallback URL on root domain (also works) |
| `https://app.fiveyearsbook.com/` | Main application at `/` (`/calendar`, `/insights`, `/search`, `/settings`, etc.) |

The same build is deployed to **both** hostnames. Client-side routing checks `hostname.startsWith('app.')`:

- On `app.*` subdomains, `/` renders `FiveYearLogPage` and app routes live at root; `/docs` redirects to the main domain's `/docs`.
- On other hosts, `/` is landing, `/app` is app, `/docs` is DOCS.

### Build-time environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_MAIN_DOMAIN` | `fiveyearsbook.com` | Canonical root domain for cross-domain links |
| `VITE_APP_DOMAIN` | `app.<VITE_MAIN_DOMAIN>` | Canonical app subdomain for cross-domain links |
| `VITE_BASE` | `/` | Vite base path (`/fiveyearsbook/` for GitHub Pages project sites) |

`.env.example` documents these. Do not set `VITE_BASE` when deploying at a domain root.

## Build output

```bash
npm ci
npm run build
```

Contents of `dist/`:

- `index.html` — entry HTML (pre-paint theme script + manifest/apple links with `%BASE_URL%` substituted)
- `404.html` — identical SPA copy emitted by `vite.pwa.ts` for hosts using 404-page fallback
- `assets/*.js`, `assets/*.css`, `assets/sql-wasm-*.wasm` — content-hashed bundles
- `manifest.webmanifest`, `sw.js` — generated per build with correct `base` and precache URLs
- `_headers`, `favicon.svg`, `icons/`, `apple-touch-icon.png`, `robots.txt`, `sitemap.xml`

`NODE_VERSION = 22` is recommended in host build settings (Vite 8 requires Node `^20.19` or `>=22.12`).

## SPA fallback & config files in this repo

| File | Host | How SPA routes work |
| --- | --- | --- |
| `wrangler.jsonc` | Cloudflare Workers Static Assets (`wrangler deploy`) | `"main": "./src/worker.ts", "assets": { "directory": "./dist", "binding": "ASSETS", "not_found_handling": "single-page-application", "run_worker_first": true }` — native SPA handling, **no `_redirects` file needed** |
| `netlify.toml` | Netlify | `[[redirects]] from = "/*" to = "/index.html" status = 200` plus `NODE_VERSION = "22"` |
| `vercel.json` | Vercel | Rewrite fallback to `/index.html` |
| `dist/404.html` | GitHub Pages / static hosts with 404-page fallback | Serves SPA HTML for unknown paths (HTTP 404 status, client router renders correct page) |
| `public/_headers` | Cloudflare & Netlify | Long-lived immutable caching on `/assets/*`; revalidation on `/index.html` and `/sw.js` |

> [!CAUTION]
> Do not add a catch-all `public/_redirects` file (`/* /index.html 200`) to this repo. Cloudflare Workers Static Assets handles SPA fallback natively and rejects that rewrite rule during `wrangler deploy` validation as a redirect loop. Netlify's redirect lives in `netlify.toml`.

## Option 1 — Cloudflare (recommended for `fiveyearsbook.com` + `app.fiveyearsbook.com`)

Cloudflare Workers Static Assets lets **both custom domains** attach to one project with automatic DNS and SSL.

### A. DNS setup with Namecheap registrar (or any external registrar)

Your domain stays registered at your registrar; only nameservers change so Cloudflare manages DNS. This avoids apex `CNAME` restrictions and enables one-click custom-domain DNS creation.

1. In [dash.cloudflare.com](https://dash.cloudflare.com), go to **Domains → Onboard a domain** (or **Add a site**) and enter your domain (for example `fiveyearsbook.com`).
2. Choose the **Free** plan and continue to the nameserver assignment screen.
3. Copy the **two Cloudflare nameservers** assigned to your zone (unique to your account, e.g. `robin.ns.cloudflare.com`, `jack.ns.cloudflare.com`).
4. At **Namecheap** → **Domain List** → **Manage** for your domain → **Nameservers**:
   - Select **Custom DNS**.
   - Enter the two Cloudflare nameservers (replacing `dns1.registrar-servers.com` / `dns2.registrar-servers.com`).
   - Click the green **✓** to save.
5. Back in Cloudflare, click **Check nameservers**. Usually becomes **Active** within 5–30 minutes (up to 24 hours depending on registrar propagation).

Verify public NS records at any time:

```bash
curl -s "https://dns.google/resolve?name=fiveyearsbook.com&type=NS"
```

> [!NOTE]
> **Stale NS caching after switching registrars:** DNS resolvers that previously cached your registrar's nameservers may keep querying those old nameservers for up to their NS TTL (typically several hours). If your registrar's old nameservers still respond with old parking records during that window, devices using that resolver can see the old parking site until the NS cache expires. Immediate workarounds for affected networks: reboot the router (clears its DNS/NS cache), set the router WAN DNS to `1.1.1.1` / `8.8.8.8`, or set device DNS to `1.1.1.1` and `8.8.8.8` (Android Private DNS: `1dot1dot1dot1.cloudflare-dns.com`). Fresh lookups and all caches after expiry resolve straight to Cloudflare.

### B. Deploy the repo with Cloudflare Workers Builds

1. In Cloudflare dashboard go to **Workers & Pages → Create → Connect to Git** (import Git repository) and select `estif34/fiveyearsbook`.
2. Build settings:
   - **Project / Worker name:** `fiveyearsbook` (matches `"name"` in `wrangler.jsonc`)
   - **Production branch:** `main`
   - **Build command:** `npm run build`
   - **Output / deploy:** handled by `wrangler.jsonc` (`./dist`) and deploy command `npx wrangler deploy`
3. Add build environment variable **`NODE_VERSION` = `22`**.
4. Click **Save and Deploy** (or **Create deployment / Retry deployment** if reconnecting after a previous failure).

Because `wrangler.jsonc` is committed, Wrangler deploys `./dist` directly as static assets without running interactive framework setup.

### C. Attach custom domains

Custom domains on a Worker with Static Assets live under **Settings → Domains & Routes** (not the legacy Pages Custom domains tab):

1. Open **`fiveyearsbook`** under **Workers & Pages** → **Settings** → **Domains & Routes** → **Add → Custom domain**.
2. Add **`fiveyearsbook.com`** and confirm.
   - If Cloudflare reports *"Hostname already has externally managed DNS records"* or *"already has DNS records"*:
     1. Go to **Account Home → `fiveyearsbook.com` → DNS → Records** (the domain zone, not the Worker).
     2. Delete existing `A` / `AAAA` records for `fiveyearsbook.com` or `@` left over from registrar parking (for example `192.64.119.175`). Keep `MX` / `TXT` mail records if you use them.
     3. Also check that `fiveyearsbook.com` is not attached as a custom domain on a different Pages/Workers project (if so, detach it there first).
     4. Retry **Add → Custom domain**.
3. Repeat **Add → Custom domain** for **`app.fiveyearsbook.com`**. (If `app` was never parked there should be no records to delete.)
4. Optional: add **`www.fiveyearsbook.com`** the same way (deleting any `www` parking record first).

Cloudflare automatically creates the DNS records and issues TLS certificates. In the domain zone under **SSL/TLS → Edge Certificates**, enable **Always Use HTTPS**.

Every `git push` to `main` now triggers an automatic Cloudflare build and deploy.

## Option 2 — Netlify

1. **Add new site → Import an existing project** → GitHub → `estif34/fiveyearsbook`.
2. `netlify.toml` supplies build command `npm run build`, publish directory `dist`, Node 22, and SPA redirect.
3. **Domain management:** add `fiveyearsbook.com`, `www.fiveyearsbook.com`, and `app.fiveyearsbook.com` as domain aliases on the same site and point their DNS records to Netlify per Netlify's instructions (external DNS: `A`/`ALIAS` for apex and `CNAME` for `app` and `www` to your Netlify site hostname).

## Option 3 — Vercel

`vercel.json` at the repo root contains the SPA rewrite. Import `estif34/fiveyearsbook` in Vercel (framework preset Vite, build `npm run build`, output `dist`), then assign `fiveyearsbook.com` and `app.fiveyearsbook.com` to the same project.

## Option 4 — Nginx on your own VPS

Serve the same `dist/` from two `server` blocks with SPA fallback. `try_files $uri $uri/ /index.html` works cleanly for both root and subdomain because routing is host-aware in React.

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name fiveyearsbook.com www.fiveyearsbook.com app.fiveyearsbook.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name fiveyearsbook.com www.fiveyearsbook.com;
    root /var/www/fiveyearsbook/dist;
    index index.html;

    ssl_certificate     /etc/letsencrypt/live/fiveyearsbook.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/fiveyearsbook.com/privkey.pem;

    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml application/wasm;

    location = /index.html {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
    }
    location /sw.js {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
    }
    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }
    location / {
        try_files $uri $uri/ /index.html;
    }
}

server {
    listen 443 ssl http2;
    server_name app.fiveyearsbook.com;
    root /var/www/fiveyearsbook/dist;
    index index.html;

    ssl_certificate     /etc/letsencrypt/live/fiveyearsbook.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/fiveyearsbook.com/privkey.pem;

    add_header X-Robots-Tag "noindex, nofollow" always;

    location = /index.html { add_header Cache-Control "no-cache, no-store, must-revalidate"; }
    location /sw.js        { add_header Cache-Control "no-cache, no-store, must-revalidate"; }
    location /assets/      { add_header Cache-Control "public, max-age=31536000, immutable"; }
    location /             { try_files $uri $uri/ /index.html; }
}
```

Issue a certificate covering all hostnames with Certbot:

```bash
certbot --nginx -d fiveyearsbook.com -d www.fiveyearsbook.com -d app.fiveyearsbook.com
```

## Search engine indexing (SEO)

Fiveyearsbook prerenders public pages to static HTML at build time and automates sitemaps and IndexNow, but **new domains must still be submitted to Google Search Console and Bing Webmaster Tools** before Google indexes them.

### What is built in

- **Static HTML prerendering (`scripts/prerender.mjs` + `scripts/ssr-entry.tsx`):** runs automatically at the end of `npm run build` using Vite SSR + React `renderToStaticMarkup` (pure Node, no Chromium required on build servers). Outputs:
  - `dist/index.html` — full static landing HTML with `Five-Year Journal` & `Diary` in `<title>`, canonical `https://fiveyearsbook.com/`, meta description, Open Graph & Twitter tags, `og:image` (`public/og-image.png`, 1200×630 generated via `npm run generate:og`), and `SoftwareApplication` + `WebSite` JSON-LD.
  - `dist/docs.html` and `dist/docs/<slug>.html` — each of the 9 documentation chapters as static crawlable HTML with per-page `<title>`, description, and canonical `https://fiveyearsbook.com/docs/<slug>`. Also `dist/sitemap.xml` listing all public canonical URLs.
  - Pre-paint inline script in `index.html` clears prerendered markup synchronously if HTML is served via SPA fallback for `/app` or `app.*` hosts (no flash of landing on app screens). Client `createRoot` then mounts the live interactive app.
- **Route-aware metadata (`src/components/SeoManager.tsx`):** keeps title, description, canonical, and Open Graph tags synced on SPA navigation, and forces `noindex, nofollow` on `/app` routes and `app.*` subdomains (private journal screens never index).
- **IndexNow (`scripts/indexnow.mjs` + `.github/workflows/seo-indexnow.yml`):** on pushes to `main`, GitHub Actions submits the sitemap URLs to IndexNow (Bing, Yandex, partners) once the verification key file `public/<key>.txt` is live. Run manually with `node scripts/indexnow.mjs` or `workflow_dispatch`.

### Required owner steps to get indexed on Google & Bing

Code alone cannot add a new domain to Google's index. Do these once:

1. **Google Search Console** — visit [search.google.com/search-console](https://search.google.com/search-console):
   - **Add property → Domain** → enter `fiveyearsbook.com` (covers root, `www`, and `app`).
   - Google gives a **TXT verification record**. In Cloudflare dashboard go to **Account Home → `fiveyearsbook.com` → DNS → Records → Add record**: Type **`TXT`**, Name **`@`**, Content = the verification value Google gave you. Save.
   - Back in Search Console click **Verify** (DNS TXT may take a minute to propagate).
   - Left menu → **Sitemaps** → enter `sitemap.xml` → **Submit**.
   - Top **URL Inspection** bar → paste `https://fiveyearsbook.com/` → **Request Indexing**. Repeat for `https://fiveyearsbook.com/docs/01-introduction` and `https://fiveyearsbook.com/docs/05-backups-and-data`.
2. **Bing Webmaster Tools** — visit [bing.com/webmasters](https://www.bing.com/webmasters):
   - Sign in and choose **Import from Google Search Console** (one-click import of verified domain & sitemaps). Bing indexing also powers DuckDuckGo and Yahoo results, and our IndexNow workflow feeds Bing automatically.

**Check indexing status:** search `site:fiveyearsbook.com` on Google. Brand-name queries (`"fiveyearsbook"`) typically index within hours to a few days after `Request Indexing`; broad keywords (`"five year journal"`) are competitive and depend on content and backlinks over weeks.

## GitHub Pages (preview mirror)

`.github/workflows/deploy-pages.yml` automatically publishes to GitHub Pages on pushes to `main`:

- Builds with `VITE_BASE=/fiveyearsbook/` so assets, manifest, and `sw.js` live under `/fiveyearsbook/`.
- Copies `index.html` to `404.html` so client-side routes work when GitHub Pages serves 404 fallback.
- Default URL: `https://estif34.github.io/fiveyearsbook/` (app at `/fiveyearsbook/app`, DOCS at `/fiveyearsbook/docs`).

To enable on a new fork:

1. Run `gh api repos/<owner>/<repo>/pages --method POST -f build_type=workflow` (or **Settings → Pages → Source → GitHub Actions**).
2. Keep `deploy-pages.yml` and `ci.yml` unchanged.

Do not commit a `public/CNAME` file unless you are intentionally pointing a custom domain at GitHub Pages (and note GitHub Pages natively binds only one custom domain per site, which is why a single Cloudflare/Netlify/Vercel project is better for both root and `app` subdomain).

## Android PWA system bars note

The manifest `theme_color` defaults to warm paper (`#f6f2ea`, not a brand accent) so initial WebAPK window chrome is neutral. At runtime `src/lib/systemBars.ts` replaces `<meta name="theme-color">` and `<meta name="color-scheme">` nodes on every light/dark switch so Android Chrome repaints the 3-button navigation bar and adjusts its button icon contrast. Colors match the app's solid bottom navigation surface (`#fcfaf5` light, `#211e1b` dark).

On already-installed Android WebAPKs, the manifest `theme_color` cached inside the WebAPK wrapper updates when Chrome refreshes the WebAPK or when re-adding to Home Screen; runtime `<meta>` updates apply immediately to in-app theme switches.

## Anonymous usage analytics (Cloudflare D1)

The repository includes first-party anonymous usage counters in `src/worker.ts` (backed by a Cloudflare **D1** database named `STATS_DB`). No third-party analytics script is loaded, and there are no cookies. By default — until both the D1 binding and password secret exist — nothing breaks: `/api/t` returns 503 (ignored silently by the browser) and `/stats` returns 404.

One-time setup (~2 minutes in the Cloudflare dashboard, no CLI required):

1. **Create the D1 database:**
   - Open **Cloudflare Dashboard → Storage & Databases → D1 → Create database**.
   - Name it `fiveyearsbook-stats` (or any name you prefer) and create it.
   - Copy its **Database ID** (a UUID on the database details page).
2. **Bind it to the Worker as `STATS_DB`:**
   - Add a `d1_databases` entry to `wrangler.jsonc` (recommended for Git-connected Workers Builds, since config-based bindings are applied deterministically on every deploy):

     ```jsonc
     "d1_databases": [
       {
         "binding": "STATS_DB",
         "database_name": "fiveyearsbook-stats",
         "database_id": "PASTE-YOUR-DATABASE-ID-HERE"
       }
     ]
     ```

   - Commit and push (or let Cloudflare redeploy). The Worker creates the `telemetry_events` table and indexes **automatically on first use** — you do not need to run any SQL.
3. **Set the dashboard password secret:**
   - In the Worker page go to **Settings → Variables and Secrets → Add**.
   - Name: `STATS_PASSWORD`, Type: **Secret**, Value: a strong random password (at least 6 characters; 20+ recommended).
   - Save and redeploy the Worker if prompted.
4. **View your numbers:**
   - Open `https://app.fiveyearsbook.com/stats` (or `https://fiveyearsbook.com/stats`) in a browser.
   - When prompted for Basic Auth, username = `admin`, password = your `STATS_PASSWORD` value.
   - The dashboard shows active devices, new devices, page views, app opens, first-entry saves (with a first-entry/active ratio), backups exported, vaults enabled, daily trends, and breakdowns by event, screen, and country, with **7 / 30 / 90 day** windows. JSON is available at `/api/stats?days=30` using the same credentials.

Notes:

- **How "users" are counted:** there is no sign-in, so a user means a browser/installation identified by an anonymous localStorage UUID (`vid`), deduplicated per day with `COUNT(DISTINCT vid)`. `first_entry` counts browsers that saved their first non-sample journal entry.
- **No entry data leaves the browser.** Only allowlisted event names and coarse route groups are accepted (`src/lib/telemetrySchema.ts`). IP addresses are never written to D1; only a 2-letter country code is stored.
- **Scope & opt-out:** reporting runs in the background on official production domains only (no Settings UI toggle), respects browser **Do Not Track**, and can be disabled at build time with `VITE_TELEMETRY=off`. Full details are documented in [Privacy & security](./06-privacy-and-security.md#anonymous-usage-counts-how-the-owner-measures-usage).
