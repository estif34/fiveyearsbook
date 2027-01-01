/**
 * Shared, pure telemetry contract between the browser client (telemetry.ts),
 * the Cloudflare Worker (worker.ts), and unit tests.
 *
 * Privacy invariants enforced here:
 * - Strict allowlists of event names and coarse route groups only.
 * - Payloads may contain ONLY { e, r, vid } — extra keys are rejected outright.
 * - vid must match canonical UUID format — never user text.
 * - No entry text, dates, prompts, tags, moods, word counts, or query strings.
 */

export const TELEMETRY_EVENTS = [
  'page_view',
  'active_day',
  'app_opened',
  'first_entry',
  'backup_exported',
  'vault_enabled',
  'pwa_installed',
] as const;

export type TelemetryEventName = (typeof TELEMETRY_EVENTS)[number];

export const TELEMETRY_ROUTES = [
  'landing',
  'docs',
  'log',
  'calendar',
  'insights',
  'memories',
  'search',
  'settings',
  'print',
  'other',
] as const;

export type TelemetryRoute = (typeof TELEMETRY_ROUTES)[number];

const EVENT_SET = new Set<string>(TELEMETRY_EVENTS);
const ROUTE_SET = new Set<string>(TELEMETRY_ROUTES);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface TelemetryPayload {
  e: TelemetryEventName;
  r: TelemetryRoute;
  vid: string;
}

export function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

/**
 * Maps a pathname to a coarse, non-identifying route group.
 * Query strings (like ?date=YYYY-MM-DD) and hash fragments are NEVER included.
 */
export function routeGroupForPath(pathname: string, isAppContext: boolean): TelemetryRoute {
  const clean = (pathname.split('?')[0].split('#')[0] || '/').replace(/\/+$/, '') || '/';

  if (clean === '/docs' || clean.startsWith('/docs/')) return 'docs';
  if (clean === '/home') return 'landing';

  const underAppPath = clean === '/app' || clean.startsWith('/app/');
  if (clean === '/') return isAppContext ? 'log' : 'landing';
  if (underAppPath && (clean === '/app')) return 'log';

  const sub = underAppPath ? clean.slice('/app'.length) || '/' : clean;
  switch (sub) {
    case '/calendar':
      return 'calendar';
    case '/insights':
      return 'insights';
    case '/memories':
      return 'memories';
    case '/search':
      return 'search';
    case '/settings':
      return 'settings';
    case '/print':
      return 'print';
    default:
      // On app subdomains unknown paths are app routes; on main domain they fall back to landing/other.
      if (isAppContext && clean !== '/') return sub === '/' ? 'log' : 'other';
      return clean === '/' ? (isAppContext ? 'log' : 'landing') : 'other';
  }
}

export function validateTelemetryPayload(input: unknown): TelemetryPayload | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const obj = input as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length !== 3) return null;
  for (const k of keys) {
    if (k !== 'e' && k !== 'r' && k !== 'vid') return null;
  }
  if (typeof obj.e !== 'string' || !EVENT_SET.has(obj.e)) return null;
  if (typeof obj.r !== 'string' || !ROUTE_SET.has(obj.r)) return null;
  if (typeof obj.vid !== 'string' || !isUuid(obj.vid)) return null;
  return { e: obj.e as TelemetryEventName, r: obj.r as TelemetryRoute, vid: obj.vid.toLowerCase() };
}

export function normalizeCountry(raw: unknown): string {
  return typeof raw === 'string' && /^[A-Za-z]{2}$/.test(raw) ? raw.toUpperCase() : '';
}

export function parseStatsDays(raw: string | null): number {
  if (raw === '7') return 7;
  if (raw === '90') return 90;
  return 30;
}

export const TELEMETRY_RETENTION_DAYS = 400;

export const DDL_STATEMENTS: string[] = [
  `CREATE TABLE IF NOT EXISTS telemetry_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day TEXT NOT NULL,
    ts INTEGER NOT NULL,
    host TEXT NOT NULL,
    event TEXT NOT NULL,
    route TEXT NOT NULL DEFAULT '',
    vid TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS idx_telemetry_day ON telemetry_events(day)`,
  `CREATE INDEX IF NOT EXISTS idx_telemetry_day_event ON telemetry_events(day, event)`,
  `CREATE INDEX IF NOT EXISTS idx_telemetry_vid ON telemetry_events(vid)`,
];

export const INSERT_EVENT_SQL = `INSERT INTO telemetry_events (day, ts, host, event, route, vid, country) VALUES (?, ?, ?, ?, ?, ?, ?)`;

export const PRUNE_EVENTS_SQL = `DELETE FROM telemetry_events WHERE ts < ?`;

export const SUMMARY_SQL = `
  SELECT
    SUM(CASE WHEN event = 'page_view' THEN 1 ELSE 0 END) AS page_views,
    SUM(CASE WHEN event = 'app_opened' THEN 1 ELSE 0 END) AS app_opens,
    SUM(CASE WHEN event = 'first_entry' THEN 1 ELSE 0 END) AS first_entries,
    SUM(CASE WHEN event = 'backup_exported' THEN 1 ELSE 0 END) AS backups,
    SUM(CASE WHEN event = 'vault_enabled' THEN 1 ELSE 0 END) AS vaults,
    COUNT(DISTINCT vid) AS active_devices
  FROM telemetry_events
  WHERE day >= ?1
`;

export const NEW_DEVICES_SQL = `
  SELECT COUNT(*) AS new_devices
  FROM (
    SELECT vid FROM telemetry_events GROUP BY vid HAVING MIN(day) >= ?1
  )
`;

export const DAILY_SQL = `
  SELECT
    day,
    SUM(CASE WHEN event = 'page_view' THEN 1 ELSE 0 END) AS page_views,
    COUNT(DISTINCT vid) AS active_devices,
    SUM(CASE WHEN event = 'first_entry' THEN 1 ELSE 0 END) AS first_entries
  FROM telemetry_events
  WHERE day >= ?1
  GROUP BY day
  ORDER BY day DESC
`;

export const BY_EVENT_SQL = `
  SELECT event, COUNT(*) AS count, COUNT(DISTINCT vid) AS devices
  FROM telemetry_events
  WHERE day >= ?1
  GROUP BY event
  ORDER BY count DESC
`;

export const BY_ROUTE_SQL = `
  SELECT route, COUNT(*) AS views
  FROM telemetry_events
  WHERE day >= ?1 AND event = 'page_view'
  GROUP BY route
  ORDER BY views DESC
`;

export const BY_COUNTRY_SQL = `
  SELECT country, COUNT(DISTINCT vid) AS devices
  FROM telemetry_events
  WHERE day >= ?1 AND country != ''
  GROUP BY country
  ORDER BY devices DESC
  LIMIT 10
`;
