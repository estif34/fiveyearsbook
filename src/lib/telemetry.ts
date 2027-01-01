/**
 * Browser-side anonymous usage counter client.
 *
 * - Only active on production fiveyearsbook.com / app.fiveyearsbook.com hosts.
 * - Never runs on localhost, GitHub Pages mirrors, or preview domains.
 * - Respects Settings opt-out (fyb.telemetry.optOut.v1) and browser Do Not Track.
 * - Sends strictly { e, r, vid } to same-origin POST /api/t with credentials omitted.
 * - Never throws, never blocks UI, and never includes journal content or query params.
 */
import {
  TELEMETRY_EVENTS,
  TELEMETRY_ROUTES,
  isUuid,
  routeGroupForPath,
  validateTelemetryPayload,
  type TelemetryEventName,
  type TelemetryRoute,
} from './telemetrySchema';
import { APP_DOMAIN, MAIN_DOMAIN, isAppRoute, isAppSubdomain } from './urls';

export const TELEMETRY_OPT_OUT_KEY = 'fyb.telemetry.optOut.v1';
const VID_KEY = 'fyb.telemetry.vid.v1';
const FIRST_ENTRY_KEY = 'fyb.telemetry.firstEntry.v1';
const LAST_ACTIVE_DAY_KEY = 'fyb.telemetry.lastActiveDay.v1';
const SESSION_OPEN_KEY = 'fyb.telemetry.sessionAppOpen.v1';

const ALLOWED_HOSTS = new Set([MAIN_DOMAIN, `www.${MAIN_DOMAIN}`, APP_DOMAIN]);

function safeStorage(kind: 'local' | 'session'): Storage | null {
  try {
    if (typeof window === 'undefined') return null;
    return kind === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function isTelemetryHost(): boolean {
  if (typeof window === 'undefined') return false;
  if ((import.meta.env?.VITE_TELEMETRY as string | undefined) === 'off') return false;
  return ALLOWED_HOSTS.has(window.location.hostname);
}

export function getTelemetryOptOut(): boolean {
  return safeStorage('local')?.getItem(TELEMETRY_OPT_OUT_KEY) === '1';
}

export function isDntActive(): boolean {
  if (typeof navigator === 'undefined') return false;
  return navigator.doNotTrack === '1' || (navigator as Navigator & { msDoNotTrack?: string }).msDoNotTrack === '1';
}

export function isTelemetryEnabled(): boolean {
  if (!isTelemetryHost()) return false;
  if (getTelemetryOptOut()) return false;
  if (isDntActive()) return false;
  return true;
}

export function setTelemetryOptOut(optOut: boolean): void {
  const local = safeStorage('local');
  if (!local) return;
  if (optOut) {
    local.setItem(TELEMETRY_OPT_OUT_KEY, '1');
    // Remove the anonymous identifier from this device immediately.
    local.removeItem(VID_KEY);
    local.removeItem(LAST_ACTIVE_DAY_KEY);
    safeStorage('session')?.removeItem(SESSION_OPEN_KEY);
  } else {
    local.removeItem(TELEMETRY_OPT_OUT_KEY);
  }
}

function getOrCreateVid(): string | null {
  const local = safeStorage('local');
  if (!local) return null;
  try {
    const existing = local.getItem(VID_KEY);
    if (existing && isUuid(existing)) return existing;
    let next = '';
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      next = crypto.randomUUID();
    } else if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
      next = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    } else {
      return null;
    }
    local.setItem(VID_KEY, next);
    return next;
  } catch {
    return null;
  }
}

export function sendTelemetry(event: TelemetryEventName, route: TelemetryRoute = 'other'): void {
  if (!TELEMETRY_EVENTS.includes(event) || !TELEMETRY_ROUTES.includes(route)) return;
  if (!isTelemetryEnabled()) return;
  const vid = getOrCreateVid();
  if (!vid) return;
  const payload = validateTelemetryPayload({ e: event, r: route, vid });
  if (!payload || typeof fetch === 'undefined') return;

  try {
    void fetch('/api/t', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
      credentials: 'omit',
    }).catch(() => {
      // Analytics must never surface errors in a journal app.
    });
  } catch {
    // Offline or blocked — ignore silently.
  }
}

function currentRouteGroup(pathname: string): TelemetryRoute {
  return routeGroupForPath(pathname, isAppRoute(pathname) || isAppSubdomain());
}

export function trackPageView(pathname: string): void {
  sendTelemetry('page_view', currentRouteGroup(pathname));
}

/** Fires once-per-UTC-day active_day and once-per-session app_opened when on an app route. */
export function trackAppSessionActivity(pathname: string): void {
  if (!isTelemetryEnabled()) return;
  const local = safeStorage('local');
  const session = safeStorage('session');
  const today = new Date().toISOString().slice(0, 10);
  const route = currentRouteGroup(pathname);

  try {
    if (local && local.getItem(LAST_ACTIVE_DAY_KEY) !== today) {
      local.setItem(LAST_ACTIVE_DAY_KEY, today);
      sendTelemetry('active_day', route);
    }
    if (isAppRoute(pathname) && session && session.getItem(SESSION_OPEN_KEY) !== '1') {
      session.setItem(SESSION_OPEN_KEY, '1');
      sendTelemetry('app_opened', route);
    }
  } catch {
    // Storage unavailable — skip session counters quietly.
  }
}

/** Called after a real (non-sample) journal entry is saved. Fires at most once per browser. */
export function notifyFirstEntrySaved(): void {
  const local = safeStorage('local');
  if (!local || local.getItem(FIRST_ENTRY_KEY) === '1') return;
  if (!isTelemetryEnabled()) return;
  local.setItem(FIRST_ENTRY_KEY, '1');
  sendTelemetry('first_entry', 'log');
}
