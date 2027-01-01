import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { trackAppSessionActivity, trackPageView } from '../lib/telemetry';

/**
 * Mounts route-level anonymous usage counters (effect-only, so static prerender never runs it).
 * Depends only on pathname — never fires on ?date=... query changes.
 */
export function TelemetryTracker() {
  const { pathname } = useLocation();
  const lastPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (lastPathRef.current === pathname) return;
    lastPathRef.current = pathname;
    trackAppSessionActivity(pathname);
    trackPageView(pathname);
  }, [pathname]);

  return null;
}
