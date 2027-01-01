import { createContext, useContext } from 'react';
import { appTarget, type NavTarget } from '../lib/urls';

/**
 * Overrides the base path for internal app links (e.g. '/demo' inside the Demo sandbox).
 * null = default host-aware routing (/ on app subdomain, /app on main domain).
 */
export const AppBaseContext = createContext<string | null>(null);

export function useAppBasePath(): string | null {
  return useContext(AppBaseContext);
}

export function useAppTarget(subPath = ''): NavTarget {
  const base = useContext(AppBaseContext);
  if (base) {
    if (!subPath || subPath === '/') return { href: base, external: false };
    const suffix = subPath.startsWith('/') || subPath.startsWith('?') ? subPath : `/${subPath}`;
    return { href: `${base}${suffix}`, external: false };
  }
  // Query-only targets like '?date=...' must resolve against the app root, not the current route
  // (otherwise '?date=' on /calendar or /insights would stay on that page).
  if (subPath.startsWith('?')) {
    const root = appTarget('');
    if (root.external) return { href: `${root.href}${subPath}`, external: true };
    return { href: `${root.href}${subPath}`, external: false };
  }
  return appTarget(subPath);
}
