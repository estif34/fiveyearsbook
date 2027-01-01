import { describe, expect, it, vi } from 'vitest';
import worker from '../src/worker';
import {
  DDL_STATEMENTS,
  DAILY_SQL,
  INSERT_EVENT_SQL,
  SUMMARY_SQL,
  normalizeCountry,
  parseStatsDays,
  routeGroupForPath,
  validateTelemetryPayload,
} from '../src/lib/telemetrySchema';

const VALID_VID = '123e4567-e89b-42d3-a456-426614174000';

function makeMockD1(overrides?: { batchResults?: Array<{ results?: unknown[] }> }) {
  const runs: Array<{ sql: string; params: unknown[] }> = [];
  const stmt = (sql: string) => {
    const boundParams: unknown[] = [];
    const obj = {
      bind(...vals: unknown[]) {
        boundParams.push(...vals);
        return obj;
      },
      async run() {
        runs.push({ sql, params: [...boundParams] });
        return { success: true };
      },
      async all() {
        return { results: [] };
      },
      async first() {
        return null;
      },
    };
    return obj;
  };
  return {
    runs,
    db: {
      prepare(sql: string) {
        return stmt(sql);
      },
      async batch(stmts: unknown[]) {
        if (overrides?.batchResults) return overrides.batchResults;
        // Return summary-like objects for all batched queries by default
        return stmts.map(() => ({ results: [{ page_views: 12, active_devices: 3, day: '2027-01-01' }] }));
      },
    },
  };
}

const assetOk = {
  fetch: vi.fn(async (req: Request) => {
    const html = '<html><head><meta name="robots" content="index,follow" /></head><body>ok</body></html>';
    const isHtml = req.url.includes('html');
    return new Response(isHtml ? html : 'asset', {
      status: 200,
      headers: { 'Content-Type': isHtml ? 'text/html' : 'application/javascript' },
    });
  }),
};

function postTrack(body: unknown, origin = 'https://app.fiveyearsbook.com', url = 'https://app.fiveyearsbook.com/api/t') {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('telemetrySchema', () => {
  it('accepts clean allowlisted payloads and normalizes UUID case', () => {
    const p = validateTelemetryPayload({ e: 'first_entry', r: 'log', vid: VALID_VID.toUpperCase() });
    expect(p).toEqual({ e: 'first_entry', r: 'log', vid: VALID_VID });
  });

  it('rejects unknown event names, unknown routes, and malformed UUIDs', () => {
    expect(validateTelemetryPayload({ e: 'entry_text_uploaded', r: 'log', vid: VALID_VID })).toBeNull();
    expect(validateTelemetryPayload({ e: 'page_view', r: '/app?date=2027-01-01', vid: VALID_VID })).toBeNull();
    expect(validateTelemetryPayload({ e: 'page_view', r: 'log', vid: 'my-private-diary-text' })).toBeNull();
    expect(validateTelemetryPayload({ e: 'page_view', r: 'log', vid: '' })).toBeNull();
  });

  it('rejects ANY extra keys so journal text/dates/tags can never be smuggled in', () => {
    expect(validateTelemetryPayload({ e: 'page_view', r: 'log', vid: VALID_VID, text: 'Dear diary...' })).toBeNull();
    expect(validateTelemetryPayload({ e: 'page_view', r: 'log', vid: VALID_VID, mood: 3 })).toBeNull();
    expect(validateTelemetryPayload({ e: 'page_view', r: 'log', vid: VALID_VID, extra: undefined })).toBeNull();
  });

  it('normalizes routes to coarse groups and never leaks query strings', () => {
    expect(routeGroupForPath('/', false)).toBe('landing');
    expect(routeGroupForPath('/', true)).toBe('log');
    expect(routeGroupForPath('/app', false)).toBe('log');
    expect(routeGroupForPath('/app/insights', false)).toBe('insights');
    expect(routeGroupForPath('/insights', true)).toBe('insights');
    expect(routeGroupForPath('/docs/privacy', false)).toBe('docs');
    expect(routeGroupForPath('/settings', false)).toBe('settings');
    expect(routeGroupForPath('/some-private-note?date=2027-05-01', false)).toBe('other');
    expect(routeGroupForPath('/app/log?date=2027-05-01', false)).toBe('other');
    // Even if a caller accidentally passes a query string inside pathname, it is stripped.
    expect(routeGroupForPath('/insights?secret=diary', true)).toBe('insights');
  });

  it('validates stats day windows and country codes strictly', () => {
    expect(parseStatsDays('7')).toBe(7);
    expect(parseStatsDays('90')).toBe(90);
    expect(parseStatsDays('30')).toBe(30);
    expect(parseStatsDays('999999')).toBe(30);
    expect(parseStatsDays(null)).toBe(30);
    expect(normalizeCountry('et')).toBe('ET');
    expect(normalizeCountry('United States')).toBe('');
    expect(normalizeCountry(undefined)).toBe('');
  });

  it('uses bound SQL placeholders only and IF NOT EXISTS DDL', () => {
    for (const ddl of DDL_STATEMENTS) expect(ddl).toMatch(/IF NOT EXISTS/i);
    expect(INSERT_EVENT_SQL.match(/\?/g)).toHaveLength(7);
    expect(SUMMARY_SQL).toContain('?1');
    expect(DAILY_SQL).toContain('?1');
  });
});

describe('Cloudflare Worker telemetry endpoints', () => {
  it('POST /api/t rejects non-production or mismatched Origin headers', async () => {
    const { db, runs } = makeMockD1();
    const env = { ASSETS: assetOk, STATS_DB: db, STATS_PASSWORD: 'supersecret' };

    const badOrigin = await worker.fetch(postTrack({ e: 'first_entry', r: 'log', vid: VALID_VID }, 'https://evil.example'), env);
    expect(badOrigin.status).toBe(403);

    const ghPages = await worker.fetch(
      postTrack({ e: 'first_entry', r: 'log', vid: VALID_VID }, 'https://estif34.github.io', 'https://fiveyearsbook.com/api/t'),
      env,
    );
    expect(ghPages.status).toBe(403);

    expect(runs).toHaveLength(0);
  });

  it('POST /api/t returns graceful 503 (never 500/throws) when STATS_DB binding is missing', async () => {
    const res = await worker.fetch(postTrack({ e: 'first_entry', r: 'log', vid: VALID_VID }), { ASSETS: assetOk });
    expect(res.status).toBe(503);
  });

  it('POST /api/t rejects extra-key payloads with 400 and inserts nothing', async () => {
    const { db, runs } = makeMockD1();
    const res = await worker.fetch(
      postTrack({ e: 'page_view', r: 'log', vid: VALID_VID, entryText: 'secret' }),
      { ASSETS: assetOk, STATS_DB: db },
    );
    expect(res.status).toBe(400);
    expect(runs.filter((r) => r.sql === INSERT_EVENT_SQL)).toHaveLength(0);
  });

  it('POST /api/t inserts validated rows with server day/ts, host, and 2-letter country only', async () => {
    const { db, runs } = makeMockD1();
    const req = postTrack({ e: 'first_entry', r: 'log', vid: VALID_VID });
    (req as Request & { cf?: { country: string } }).cf = { country: 'et' };

    const res = await worker.fetch(req, { ASSETS: assetOk, STATS_DB: db });
    expect(res.status).toBe(204);
    expect(res.headers.get('Cache-Control')).toBe('no-store');

    const insert = runs.find((r) => r.sql === INSERT_EVENT_SQL);
    expect(insert).toBeDefined();
    const params = insert!.params;
    expect(params).toHaveLength(7);
    expect(String(params[0])).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(typeof params[1]).toBe('number');
    expect(params[2]).toBe('app');
    expect(params[3]).toBe('first_entry');
    expect(params[4]).toBe('log');
    expect(params[5]).toBe(VALID_VID);
    expect(params[6]).toBe('ET');
  });

  it('hides /stats and /api/stats completely (404) until STATS_PASSWORD secret is configured', async () => {
    const { db } = makeMockD1();
    const env = { ASSETS: assetOk, STATS_DB: db };
    const r1 = await worker.fetch(new Request('https://app.fiveyearsbook.com/stats'), env);
    const r2 = await worker.fetch(new Request('https://app.fiveyearsbook.com/api/stats'), env);
    expect(r1.status).toBe(404);
    expect(r2.status).toBe(404);
  });

  it('protects /stats and /api/stats with Basic Auth (401 without or with wrong password)', async () => {
    const { db } = makeMockD1();
    const env = { ASSETS: assetOk, STATS_DB: db, STATS_PASSWORD: 'supersecret' };

    const noAuth = await worker.fetch(new Request('https://app.fiveyearsbook.com/stats'), env);
    expect(noAuth.status).toBe(401);
    expect(noAuth.headers.get('WWW-Authenticate')).toContain('Basic');

    const wrongAuth = await worker.fetch(
      new Request('https://app.fiveyearsbook.com/stats', { headers: { Authorization: 'Basic ' + btoa('admin:wrongpass') } }),
      env,
    );
    expect(wrongAuth.status).toBe(401);
  });

  it('serves dashboard HTML and JSON aggregates with correct admin credentials', async () => {
    const { db } = makeMockD1();
    const env = { ASSETS: assetOk, STATS_DB: db, STATS_PASSWORD: 'supersecret' };
    const auth = 'Basic ' + btoa('admin:supersecret');

    const page = await worker.fetch(new Request('https://app.fiveyearsbook.com/stats', { headers: { Authorization: auth } }), env);
    expect(page.status).toBe(200);
    expect(page.headers.get('Content-Type')).toContain('text/html');
    expect(page.headers.get('X-Robots-Tag')).toContain('noindex');
    expect(page.headers.get('Cache-Control')).toBe('no-store');
    expect(await page.text()).toContain('Anonymous usage counts');

    const api = await worker.fetch(new Request('https://app.fiveyearsbook.com/api/stats?days=7', { headers: { Authorization: auth } }), env);
    expect(api.status).toBe(200);
    const json = await api.json() as { ok: boolean; days: number; summary: { pageViews: number } };
    expect(json.ok).toBe(true);
    expect(json.days).toBe(7);
    expect(typeof json.summary.pageViews).toBe('number');
  });

  it('still serves static assets with app.* X-Robots-Tag noindex preserved', async () => {
    const { db } = makeMockD1();
    const env = { ASSETS: assetOk, STATS_DB: db };
    const res = await worker.fetch(new Request('https://app.fiveyearsbook.com/insights?html=1'), env);
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(await res.text()).toContain('noindex, nofollow');
  });
});
