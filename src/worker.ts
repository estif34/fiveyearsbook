/**
 * Cloudflare Worker entry for Workers Static Assets.
 *
 * Two responsibilities:
 * 1. Serve static assets + SPA fallback (env.ASSETS) with X-Robots-Tag: noindex on app.*.
 * 2. First-party, privacy-preserving anonymous usage counters backed by Cloudflare D1:
 *      POST /api/t      — allowlisted event counter ingestion (strict origin + schema checks)
 *      GET  /api/stats  — JSON aggregates (requires STATS_PASSWORD secret via Basic Auth)
 *      GET  /stats      — self-contained HTML dashboard (same Basic Auth; hidden until configured)
 *
 * Safety defaults:
 * - If STATS_DB binding is absent, /api/t responds 503 (client ignores silently; app unaffected).
 * - If STATS_PASSWORD secret is unset or shorter than 6 chars, /stats and /api/stats return 404.
 * - D1 tables are created lazily (CREATE TABLE IF NOT EXISTS) once per isolate — no manual SQL needed.
 */

import {
  BY_COUNTRY_SQL,
  BY_EVENT_SQL,
  BY_ROUTE_SQL,
  DAILY_SQL,
  DDL_STATEMENTS,
  INSERT_EVENT_SQL,
  NEW_DEVICES_SQL,
  PRUNE_EVENTS_SQL,
  SUMMARY_SQL,
  TELEMETRY_RETENTION_DAYS,
  normalizeCountry,
  parseStatsDays,
  validateTelemetryPayload,
} from './lib/telemetrySchema';

interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results?: T[] }>;
  run(): Promise<unknown>;
}

interface D1DatabaseLike {
  prepare(sql: string): D1PreparedStatementLike;
  batch(statements: D1PreparedStatementLike[]): Promise<Array<{ results?: unknown[] }>>;
}

interface AssetEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  STATS_DB?: D1DatabaseLike;
  STATS_PASSWORD?: string;
}

const OFFICIAL_HOSTS = new Set(['fiveyearsbook.com', 'www.fiveyearsbook.com', 'app.fiveyearsbook.com']);
const schemaPromises = new WeakMap<object, Promise<void>>();

function ensureSchema(db: D1DatabaseLike): Promise<void> {
  let p = schemaPromises.get(db);
  if (!p) {
    p = (async () => {
      for (const sql of DDL_STATEMENTS) {
        await db.prepare(sql).run();
      }
    })().catch((err) => {
      schemaPromises.delete(db);
      throw err;
    });
    schemaPromises.set(db, p);
  }
  return p;
}

function jsonResponse(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      ...extraHeaders,
    },
  });
}

function basicAuthHeader(): Headers {
  return new Headers({
    'WWW-Authenticate': 'Basic realm="Fiveyearsbook stats"',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
  });
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  const max = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < max; i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

function isAuthorized(request: Request, expectedPassword: string): boolean {
  const header = request.headers.get('authorization') || '';
  if (!header.startsWith('Basic ')) return false;
  try {
    const decoded = atob(header.slice(6).trim());
    const sep = decoded.indexOf(':');
    if (sep < 0) return false;
    const user = decoded.slice(0, sep);
    const pass = decoded.slice(sep + 1);
    const enc = new TextEncoder();
    return timingSafeEqual(enc.encode(user), enc.encode('admin')) && timingSafeEqual(enc.encode(pass), enc.encode(expectedPassword));
  } catch {
    return false;
  }
}

async function handleTrack(request: Request, env: AssetEnv, url: URL): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
      },
    });
  }
  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'method_not_allowed' }, 405);
  }

  // Strict same-origin + production host check (blocks GitHub Pages mirrors and third-party spam).
  const originHeader = request.headers.get('origin');
  if (!originHeader || !OFFICIAL_HOSTS.has(url.hostname)) {
    return jsonResponse({ ok: false, error: 'forbidden_origin' }, 403);
  }
  try {
    const originUrl = new URL(originHeader);
    if (originUrl.hostname !== url.hostname || originUrl.protocol !== 'https:') {
      return jsonResponse({ ok: false, error: 'origin_mismatch' }, 403);
    }
  } catch {
    return jsonResponse({ ok: false, error: 'invalid_origin' }, 403);
  }

  if (!env.STATS_DB) {
    return jsonResponse({ ok: false, error: 'stats_not_configured' }, 503);
  }

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return jsonResponse({ ok: false, error: 'bad_body' }, 400);
  }
  if (!raw || raw.length > 512) {
    return jsonResponse({ ok: false, error: 'payload_too_large' }, 400);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return jsonResponse({ ok: false, error: 'invalid_json' }, 400);
  }

  const payload = validateTelemetryPayload(parsed);
  if (!payload) {
    return jsonResponse({ ok: false, error: 'invalid_payload' }, 400);
  }

  const db = env.STATS_DB;
  try {
    await ensureSchema(db);
    const now = Date.now();
    const day = new Date(now).toISOString().slice(0, 10);
    const host = url.hostname.startsWith('app.') ? 'app' : 'web';
    const cf = (request as Request & { cf?: { country?: string } }).cf;
    const country = normalizeCountry(cf?.country);

    await db
      .prepare(INSERT_EVENT_SQL)
      .bind(day, now, host, payload.e, payload.r, payload.vid, country)
      .run();

    // Occasional retention cleanup keeps table small so COUNT(DISTINCT) stays fast.
    if (Math.random() < 0.005) {
      await db
        .prepare(PRUNE_EVENTS_SQL)
        .bind(now - TELEMETRY_RETENTION_DAYS * 86400_000)
        .run();
    }

    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return jsonResponse({ ok: false, error: 'storage_error' }, 500);
  }
}

function cutoffDay(days: number): string {
  const d = new Date(Date.now() - (days - 1) * 86400_000);
  return d.toISOString().slice(0, 10);
}

function num(v: unknown): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

async function handleStatsApi(request: Request, env: AssetEnv, url: URL): Promise<Response> {
  if (!env.STATS_PASSWORD || env.STATS_PASSWORD.length < 6) {
    return new Response('Not found', { status: 404 });
  }
  if (!isAuthorized(request, env.STATS_PASSWORD)) {
    return new Response('Unauthorized', { status: 401, headers: basicAuthHeader() });
  }
  if (!env.STATS_DB) {
    return jsonResponse({ ok: false, error: 'D1 binding STATS_DB is not configured on this Worker yet.' }, 503);
  }

  const days = parseStatsDays(url.searchParams.get('days'));
  const cutoff = cutoffDay(days);
  const db = env.STATS_DB;

  try {
    await ensureSchema(db);
    const bound = (sql: string) => db.prepare(sql).bind(cutoff);
    const results = await db.batch([
      bound(SUMMARY_SQL),
      bound(NEW_DEVICES_SQL),
      bound(DAILY_SQL),
      bound(BY_EVENT_SQL),
      bound(BY_ROUTE_SQL),
      bound(BY_COUNTRY_SQL),
    ]);

    const s = (results[0]?.results?.[0] || {}) as Record<string, unknown>;
    const nd = (results[1]?.results?.[0] || {}) as Record<string, unknown>;

    return jsonResponse({
      ok: true,
      days,
      cutoffDay: cutoff,
      generatedAt: new Date().toISOString(),
      summary: {
        pageViews: num(s.page_views),
        appOpens: num(s.app_opens),
        firstEntries: num(s.first_entries),
        activeDevices: num(s.active_devices),
        newDevices: num(nd.new_devices),
        backups: num(s.backups),
        vaults: num(s.vaults),
      },
      daily: results[2]?.results || [],
      byEvent: results[3]?.results || [],
      byRoute: results[4]?.results || [],
      byCountry: results[5]?.results || [],
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: err instanceof Error ? err.message : 'stats_query_failed' }, 500);
  }
}

const STATS_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Usage counts — Fiveyearsbook</title>
<style>
  :root { color-scheme: light; --bg: #f6f2ea; --card: #fcfaf5; --text: #26221c; --muted: #6e665a; --accent: #17746d; --border: #e5ded0; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; line-height: 1.5; }
  .wrap { max-width: 1100px; margin: 0 auto; padding: 40px 24px 64px; }
  header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 28px; }
  h1 { margin: 0; font-size: 28px; letter-spacing: -0.03em; }
  h2 { margin: 0 0 14px; font-size: 17px; letter-spacing: -0.01em; }
  .sub { color: var(--muted); font-size: 14px; margin-top: 4px; }
  .tabs { display: flex; gap: 8px; flex-wrap: wrap; }
  button { border: 1px solid var(--border); background: var(--card); color: var(--text); border-radius: 999px; padding: 7px 16px; font: inherit; font-size: 14px; cursor: pointer; }
  button.active { background: var(--accent); border-color: var(--accent); color: #fff; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 14px; margin-bottom: 28px; }
  .card, .panel { background: var(--card); border: 1px solid var(--border); border-radius: 16px; padding: 20px; }
  .metric-label { font-size: 12px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
  .metric-value { font-size: 32px; font-weight: 650; letter-spacing: -0.03em; margin-top: 6px; }
  .panels { display: grid; grid-template-columns: 1fr; gap: 18px; }
  @media (min-width: 900px) { .two { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; } }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th { text-align: left; color: var(--muted); font-weight: 500; font-size: 12px; padding: 8px 10px; border-bottom: 1px solid var(--border); }
  td { padding: 9px 10px; border-bottom: 1px solid #f0ebdf; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .empty { color: var(--muted); font-size: 14px; padding: 12px 0; }
  .err { background: #fff2ee; border: 1px solid #ecc4b8; color: #8a3a26; padding: 14px 16px; border-radius: 12px; margin-bottom: 20px; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div>
      <h1>Anonymous usage counts</h1>
      <div class="sub" id="meta">Loading…</div>
    </div>
    <div class="tabs">
      <button type="button" data-days="7">7 days</button>
      <button type="button" data-days="30" class="active">30 days</button>
      <button type="button" data-days="90">90 days</button>
      <button type="button" id="refresh">Refresh</button>
    </div>
  </header>
  <div id="error"></div>
  <div class="grid" id="cards"></div>
  <div class="panels">
    <div class="panel"><h2>Daily activity</h2><div id="daily"></div></div>
    <div class="two">
      <div class="panel"><h2>Events</h2><div id="byEvent"></div></div>
      <div class="panel"><h2>Page views by screen</h2><div id="byRoute"></div></div>
    </div>
    <div class="panel"><h2>Top countries (device counts)</h2><div id="byCountry"></div></div>
  </div>
</div>
<script>
(function () {
  var currentDays = 30;
  var buttons = document.querySelectorAll('button[data-days]');
  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      currentDays = Number(b.getAttribute('data-days'));
      buttons.forEach(function (x) { x.classList.toggle('active', x === b); });
      load();
    });
  });
  document.getElementById('refresh').addEventListener('click', load);

  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function cell(row, text, cls) {
    var td = document.createElement('td');
    td.textContent = text;
    if (cls) td.className = cls;
    row.appendChild(td);
  }
  function table(el, headers, rows, numericCols) {
    clear(el);
    if (!rows.length) { var d = document.createElement('div'); d.className = 'empty'; d.textContent = 'No data recorded in this window yet.'; el.appendChild(d); return; }
    var t = document.createElement('table');
    var thead = document.createElement('thead');
    var hr = document.createElement('tr');
    headers.forEach(function (h, i) { var th = document.createElement('th'); th.textContent = h; if (numericCols[i]) th.className = 'num'; hr.appendChild(th); });
    thead.appendChild(hr); t.appendChild(thead);
    var tb = document.createElement('tbody');
    rows.forEach(function (r) {
      var tr = document.createElement('tr');
      r.forEach(function (v, i) { cell(tr, String(v == null ? 0 : v), numericCols[i] ? 'num' : ''); });
      tb.appendChild(tr);
    });
    t.appendChild(tb); el.appendChild(t);
  }
  function load() {
    var errEl = document.getElementById('error');
    clear(errEl);
    fetch('/api/stats?days=' + currentDays, { credentials: 'same-origin', cache: 'no-store' })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j; }); })
      .then(function (data) {
        document.getElementById('meta').textContent = 'Last ' + data.days + ' days (since ' + data.cutoffDay + ', UTC) · Updated ' + new Date(data.generatedAt).toLocaleString();
        var s = data.summary;
        var rate = s.activeDevices > 0 ? Math.round((s.firstEntries / s.activeDevices) * 1000) / 10 : 0;
        var cards = [
          ['Active devices', s.activeDevices], ['New devices', s.newDevices], ['Page views', s.pageViews],
          ['App opens', s.appOpens], ['First entries', s.firstEntries], ['First-entry / active %', rate + '%'],
          ['Backups exported', s.backups], ['Vaults enabled', s.vaults]
        ];
        var cardsEl = document.getElementById('cards'); clear(cardsEl);
        cards.forEach(function (pair) {
          var d = document.createElement('div'); d.className = 'card';
          var l = document.createElement('div'); l.className = 'metric-label'; l.textContent = pair[0];
          var v = document.createElement('div'); v.className = 'metric-value'; v.textContent = String(pair[1]);
          d.appendChild(l); d.appendChild(v); cardsEl.appendChild(d);
        });
        table(document.getElementById('daily'), ['Day (UTC)', 'Page views', 'Active devices', 'First entries'],
          data.daily.map(function (r) { return [r.day, r.page_views, r.active_devices, r.first_entries]; }), [false, true, true, true]);
        table(document.getElementById('byEvent'), ['Event', 'Count', 'Devices'],
          data.byEvent.map(function (r) { return [r.event, r.count, r.devices]; }), [false, true, true]);
        table(document.getElementById('byRoute'), ['Route group', 'Views'],
          data.byRoute.map(function (r) { return [r.route, r.views]; }), [false, true]);
        table(document.getElementById('byCountry'), ['Country', 'Devices'],
          data.byCountry.map(function (r) { return [r.country, r.devices]; }), [false, true]);
      })
      .catch(function (e) {
        var d = document.createElement('div'); d.className = 'err'; d.textContent = 'Could not load stats: ' + e.message; errEl.appendChild(d);
        document.getElementById('meta').textContent = 'Error';
      });
  }
  load();
})();
</script>
</body>
</html>`;

function handleStatsPage(request: Request, env: AssetEnv): Response {
  if (!env.STATS_PASSWORD || env.STATS_PASSWORD.length < 6) {
    return new Response('Not found', { status: 404 });
  }
  if (!isAuthorized(request, env.STATS_PASSWORD)) {
    return new Response('Unauthorized', { status: 401, headers: basicAuthHeader() });
  }
  return new Response(STATS_HTML, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'",
    },
  });
}

export default {
  async fetch(request: Request, env: AssetEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/t') return handleTrack(request, env, url);
    if (url.pathname === '/api/stats') return handleStatsApi(request, env, url);
    if (url.pathname === '/stats' || url.pathname === '/stats/') return handleStatsPage(request, env);

    const response = await env.ASSETS.fetch(request);

    if (!url.hostname.startsWith('app.')) return response;

    const headers = new Headers(response.headers);
    headers.set('X-Robots-Tag', 'noindex, nofollow');

    const contentType = headers.get('content-type') || '';
    if (contentType.includes('text/html')) {
      let html = await response.text();
      html = html.replace(
        /<meta name="robots" content="[^"]*"\s*\/?>/,
        '<meta name="robots" content="noindex, nofollow" />',
      );
      headers.delete('content-length');
      return new Response(html, { status: response.status, headers });
    }

    return new Response(response.body, { status: response.status, headers });
  },
};
