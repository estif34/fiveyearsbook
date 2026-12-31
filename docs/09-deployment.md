# Deployment

Fiveyearsbook is a **static single-page application (SPA)** — a folder of HTML, CSS, JS, and one `.wasm` binary. You can host it on any static host, CDN, or your own Nginx/Caddy server.

## Target architecture

We recommend this production layout:

- `https://fiveyearsbook.com/` → **Landing page** (marketing homepage)
- `https://fiveyearsbook.com/docs` → **DOCS** site
- `https://app.fiveyearsbook.com/` → **Main application**, opening directly into the Five-Year Log

Both hostnames serve the **exact same `dist/` build**. The app decides what to render from `window.location.hostname`:

- Host starts with `app.` → router mounts the application at `/` (`/`, `/calendar`, `/insights`, `/memories`, `/search`, `/settings`). Visiting `/docs` on the app subdomain redirects to `https://fiveyearsbook.com/docs`.
- Any other host → `/` is the landing page, `/app` is the application, `/docs` is DOCS.

This means `https://fiveyearsbook.com/app` **also works** as a fallback URL on the root domain.

## 1. Build locally

```bash
npm ci
npm run build
```

### Deploying to a domain other than `fiveyearsbook.com`

Domain constants default to `fiveyearsbook.com` and `app.fiveyearsbook.com`, but you can override them at **build time** using environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_MAIN_DOMAIN` | `fiveyearsbook.com` | Root domain hosting the landing page and `/docs` |
| `VITE_APP_DOMAIN` | `app.<VITE_MAIN_DOMAIN>` | Subdomain hosting the main app |

If you use another domain (say `myjournal.com`), set `VITE_MAIN_DOMAIN=myjournal.com` in your host's build environment. Even without it, `/app` on any domain works, and any host starting with `app.` automatically serves the app at `/`.

Output is in `dist/`:

- `dist/index.html` — entry HTML (note the inline pre-paint theme script that prevents dark-mode flash)
- `dist/assets/index-*.js`, `dist/assets/index-*.css` — content-hashed bundles
- `dist/assets/sql-wasm-*.wasm` — SQLite engine
- `dist/favicon.svg`, `dist/404.html` (auto-generated SPA fallback), `dist/_headers`, `dist/robots.txt`, `dist/sitemap.xml` (`_headers` sets immutable year-long caching on hashed `/assets/*` and revalidation on `index.html`/`sw.js`)

## 2. SPA fallback (required)

Because Fiveyearsbook uses `BrowserRouter` (clean URLs, no `#`), any route like `/app/settings` or `/docs/05-backups-and-data` must return `index.html` with HTTP 200 on a hard refresh — while real static assets (`.js`, `.css`, `.wasm`, `.svg`) are served directly.

### Cloudflare Workers Static Assets (current default for Workers & Pages Git builds)

Cloudflare's current Git integration deploys via `npx wrangler deploy` using **Workers Static Assets** (Wrangler v4+). Our repo includes a `wrangler.jsonc`:

```jsonc
{
  "name": "fiveyearsbook",
  "compatibility_date": "2026-12-17",
  "assets": {
    "directory": "./dist",
    "not_found_handling": "single-page-application"
  }
}
```

- `not_found_handling: "single-page-application"` makes Cloudflare serve `index.html` for application routes natively — no catch-all rewrite needed.
- Do **not** add `public/_redirects` with `/* /index.html 200` for Workers Static Assets: Wrangler's `_redirects` validator rejects it as an infinite loop (`code: 100324`: *"This would cause a redirect to strip `.html` or `/index` and end up triggering this rule again"*). Because `wrangler.jsonc` is committed, Wrangler also skips its interactive Vite plugin auto-setup (which would otherwise rewrite `package.json` scripts and inject `@cloudflare/vite-plugin`).
- The project name in `wrangler.jsonc` must match the Worker name in your Cloudflare dashboard (`fiveyearsbook`).

### Netlify

Already handled via `netlify.toml` at the repo root (which sets build command, `dist` publish folder, Node 22, and the `/* → /index.html` 200 rewrite without touching `_redirects`). Netlify also reads `public/_headers`.

### Classic Cloudflare Pages (legacy)

Classic Pages projects work with the generated `404.html` SPA fallback (`vite.pwa.ts` writes `dist/404.html` automatically on every build). Do not add a catch-all `/* /index.html 200` to `_redirects` if any route would hit Workers Static Assets validation. Clean URLs like `/app` work via the 404 → SPA router fallback (HTTP status 404 with correct HTML body — the same mechanism GitHub Pages uses), or keep classic Pages projects on native SPA handling if migrated to Workers Static Assets.

### Vercel

Add a `vercel.json` at the repository root:

```json
{
  "rewrites": [
    { "source": "/((?!assets/|favicon.svg|robots.txt|sitemap.xml).*)", "destination": "/index.html" }
  ]
}
```

### Nginx (recommended self-hosted setup)

Serve the **same `dist` directory** from two `server` blocks. Both use `try_files $uri $uri/ /index.html` — client-side hostname detection handles the rest.

```nginx
# HTTP -> HTTPS redirect
server {
    listen 80;
    listen [::]:80;
    server_name fiveyearsbook.com www.fiveyearsbook.com app.fiveyearsbook.com;
    return 301 https://$host$request_uri;
}

# Main domain: landing page + /docs + /app fallback
server {
    listen 443 ssl http2;
    server_name fiveyearsbook.com www.fiveyearsbook.com;

    root /var/www/fiveyearsbook/dist;
    index index.html;

    ssl_certificate     /etc/letsencrypt/live/fiveyearsbook.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/fiveyearsbook.com/privkey.pem;

    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml application/wasm;

    # Never cache index.html so deploys take effect immediately
    location = /index.html {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
    }

    # Hashed Vite assets can be cached immutably for a year
    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}

# App subdomain: same build, opens straight into Five-Year Log
server {
    listen 443 ssl http2;
    server_name app.fiveyearsbook.com;

    root /var/www/fiveyearsbook/dist;
    index index.html;

    ssl_certificate     /etc/letsencrypt/live/fiveyearsbook.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/fiveyearsbook.com/privkey.pem;

    location = /index.html {
        add_header Cache-Control "no-cache, no-store, must-revalidate";
        # Keep the private journal out of public search indexes
        add_header X-Robots-Tag "noindex, nofollow" always;
    }

    location /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    location / {
        add_header X-Robots-Tag "noindex, nofollow" always;
        try_files $uri $uri/ /index.html;
    }
}
```

> [!TIP]
> Issue a certificate covering both names with Certbot: `certbot --nginx -d fiveyearsbook.com -d www.fiveyearsbook.com -d app.fiveyearsbook.com`. TLS (HTTPS) is also required for Web Crypto (`crypto.subtle`) on non-localhost origins — without HTTPS, encrypted backups won't work in most browsers.

## 3. DNS configuration for `fiveyearsbook.com` and `app.fiveyearsbook.com`

Add DNS records at your registrar/DNS provider:

| Type | Name / Host | Value / Target | Purpose |
| --- | --- | --- | --- |
| `A` (or `ALIAS`/`ANAME` at root) | `@` | Your server's IPv4 address (or host's root IP) | `fiveyearsbook.com` → landing + `/docs` |
| `CNAME` | `www` | `fiveyearsbook.com` | Redirects `www.fiveyearsbook.com` |
| `CNAME` | `app` | `fiveyearsbook.com` (if same server) or your host's target (e.g. `<project>.pages.dev` / `<project>.netlify.app`) | `app.fiveyearsbook.com` → the app |

**On Cloudflare Pages:** in your Pages project → *Custom domains*, add **both** `fiveyearsbook.com` and `app.fiveyearsbook.com`. Cloudflare creates the CNAME records automatically if your DNS is hosted on Cloudflare, and provisions certificates for both.

**On Netlify:** add `fiveyearsbook.com`, `www.fiveyearsbook.com`, and `app.fiveyearsbook.com` under *Domain management*, then point `app` CNAME to your Netlify site hostname.

## Step-by-step runbook: Namecheap domain → Cloudflare DNS → Cloudflare Pages

This is the recommended production path for `fiveyearsbook.com` + `app.fiveyearsbook.com`. It costs **$0/month** for hosting on Cloudflare's Free plan, and your domain **stays registered and renewing at Namecheap** (you are not transferring the domain, only changing which company serves DNS).

Why change nameservers from Namecheap BasicDNS to Cloudflare? Because standard DNS does not allow a `CNAME` record on a root/apex domain (`fiveyearsbook.com`), and Cloudflare Pages does not give fixed root A-record IPs. Cloudflare DNS uses **CNAME flattening** at the apex, and integrating Cloudflare DNS with Cloudflare Pages auto-creates DNS records and auto-issues SSL for both the root domain and `app` subdomain in one click.

### Step 1 — Add the domain to Cloudflare (free)

1. Sign in (or sign up) at [dash.cloudflare.com](https://dash.cloudflare.com).
2. Go to **Domains → Onboard a domain** (or **Add a site**) and enter `fiveyearsbook.com`.
3. Choose the **Free** plan.
4. Cloudflare scans existing DNS records and displays **two Cloudflare nameservers** specific to your account (for example `ada.ns.cloudflare.com` and `bob.ns.cloudflare.com`). Copy both exactly as Cloudflare gives them to you.

### Step 2 — Point Namecheap nameservers to Cloudflare

1. Sign in to [namecheap.com](https://www.namecheap.com) → **Domain List**.
2. Click **Manage** next to `fiveyearsbook.com`.
3. Find **Nameservers** → change the dropdown from `Namecheap BasicDNS` to **Custom DNS**.
4. Paste the **two nameservers from Cloudflare** (one per line/field). Remove `dns1.registrar-servers.com` and `dns2.registrar-servers.com` from the list.
5. Click the **green checkmark (✓)** to save.

Propagation usually completes in **5–30 minutes** (occasionally up to a few hours). Return to Cloudflare's domain **Overview** page — once it says **Active**, DNS is live. Verify from any terminal with:

```bash
curl -s "https://dns.google/resolve?name=fiveyearsbook.com&type=NS"
# Answer "data" should contain your *.ns.cloudflare.com nameservers, not registrar-servers.com
```

### Step 3 — Connect the GitHub repo to Cloudflare Pages

1. In Cloudflare dashboard go to **Workers & Pages → Create** → choose **Pages** → **Connect to Git** (in newer UI: **Create application → Pages → Connect to Git**).
2. Authorize the Cloudflare GitHub integration and select repository **`estif34/fiveyearsbook`**.
3. Set build settings:
   - **Project name:** e.g. `fiveyearsbook` (becomes `fiveyearsbook.pages.dev`)
   - **Production branch:** `main`
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - Do **not** set `VITE_BASE` (it defaults to `/`, which is what root domains need).
4. Under **Settings → Environment variables (or Variables and Secrets) → Production**, add:
   - `NODE_VERSION` = `22` (Vite 8 requires Node `^20.19` or `>=22.12`).
5. Click **Save and Deploy**. The first build takes ~1–2 minutes and publishes to `https://<project-name>.pages.dev`.

Our `wrangler.jsonc` (`not_found_handling: "single-page-application"`), generated `dist/404.html`, and `public/_headers` ensure clean SPA routes (`/app/settings`, `/docs/...`) work on refresh and hashed assets are cached immutably.

### Step 4 — Attach custom domains to your project

Where to click depends on which flow created your project:
- **Workers Builds (current default — deploy command `npx wrangler deploy`):** go to **Workers & Pages** in the left sidebar, click your project **`fiveyearsbook`**, then **Settings → Domains & Routes** → **Add → Custom domain**. (You can also view its `https://fiveyearsbook.workers.dev` URL here.)
- **Classic Cloudflare Pages:** open your Pages project → **Custom domains** tab → **Set up a custom domain**.

Add each of these (one at a time) and confirm when prompted to add its DNS record and activate SSL:

1. `fiveyearsbook.com` — serves the landing page and `/docs`
2. `app.fiveyearsbook.com` — serves the Five-Year Log app at `/` (auto-redirects "Homepage" and "Docs" links back to `fiveyearsbook.com`)
3. *(Optional)* `www.fiveyearsbook.com` — also works as a landing page URL

Because the DNS zone is on Cloudflare, each CNAME is added automatically and a Universal SSL certificate is issued for each hostname within a few minutes.

In Cloudflare's domain zone under **SSL/TLS → Edge Certificates**, also turn **Always Use HTTPS** ON so `http://` links redirect to `https://`. HTTPS is required by browsers for the Web Crypto API (`crypto.subtle`) used by password-encrypted backups.

### Step 5 — Verify and move any test entries

Checklist after SSL finishes provisioning:

- `https://fiveyearsbook.com` loads the landing page.
- Clicking **Open app** on the landing page goes to `https://app.fiveyearsbook.com/` (Five-Year Log, not landing).
- On `https://app.fiveyearsbook.com`, click the logo → goes back to `https://fiveyearsbook.com/`; click Docs → `https://fiveyearsbook.com/docs`.
- Hard refresh on `https://app.fiveyearsbook.com/insights` works without a 404.
- Padlock icon shows valid HTTPS on both domains.

> [!NOTE]
> Browser storage (IndexedDB and `localStorage`) is scoped per origin. Any test entries saved on `estif34.github.io/fiveyearsbook` stay on that domain. To move them to `fiveyearsbook.com`, open Settings on the old URL, click **Download SQLite .zip**, then on `fiveyearsbook.com` or `app.fiveyearsbook.com` go to Settings → drop that `.zip` into Import and choose **Merge**.

### Ongoing deploys

Once connected via Git, every `git push` to `main` automatically builds and deploys to Cloudflare Pages (~1 minute) — no GitHub Actions secrets needed. Pull requests automatically get preview URLs like `https://<hash>.<project>.pages.dev`. Our GitHub Pages workflow can keep running alongside it as a separate backup preview mirror.

---

## 4. GitHub Pages (free preview URL before DNS is ready)

This repository includes `.github/workflows/deploy-pages.yml` which builds and deploys to GitHub Pages.

### How GitHub Pages deployment works

- GitHub Pages serves project sites under a subpath like `/fiveyearsbook/` unless a custom domain is set.
- The workflow therefore runs `VITE_BASE=/fiveyearsbook/ npm run build` so asset URLs, router `basename`, and WASM paths all include `/fiveyearsbook/`.
- It copies `dist/index.html` to `dist/404.html` so GitHub Pages serves the SPA for client-side routes (`/fiveyearsbook/app/insights`, `/fiveyearsbook/docs/…`) instead of showing a 404 page.
- On `https://estif34.github.io/fiveyearsbook/`, the landing page is at `/fiveyearsbook/`, the app at `/fiveyearsbook/app`, and DOCS at `/fiveyearsbook/docs` — and `appTarget()` keeps all links inside that origin.

### Enabling GitHub Pages

1. Push the repository to GitHub.
2. Run once with `gh` CLI (or in GitHub Settings → Pages → Build and deployment → Source → **GitHub Actions**):
   ```bash
   gh api repos/estif34/fiveyearsbook/pages \
     --method POST \
     -f build_type=workflow
   ```
3. Every push to `main` runs tests and publishes to GitHub Pages automatically.

### Switching GitHub Pages to `fiveyearsbook.com` later

When you are ready to serve from GitHub Pages on your custom domains:

1. Point DNS `A`/`CNAME` records for `fiveyearsbook.com` to GitHub Pages IPs and `app` CNAME to `estif34.github.io`.
2. Add `public/CNAME` containing `fiveyearsbook.com`, and add `app.fiveyearsbook.com` as a second custom domain via GitHub's Pages API/UI (note: GitHub Pages natively binds one `CNAME` domain per site, so for two custom domains — `fiveyearsbook.com` and `app.fiveyearsbook.com` — **Cloudflare Pages, Netlify, or your own Nginx/VPS is simpler and cleaner**).
3. With `base` back to `/` (default when `VITE_BASE` is unset), rebuild and deploy.

> [!IMPORTANT]
> Do not commit `public/CNAME` until your DNS actually points at the hosting provider — otherwise GitHub Pages switches its canonical URL immediately, before your domain resolves.
