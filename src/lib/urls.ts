export const MAIN_DOMAIN = 'fiveyearsbook.com';
export const APP_DOMAIN = 'app.fiveyearsbook.com';
export const MAIN_ORIGIN = `https://${MAIN_DOMAIN}`;
export const APP_ORIGIN = `https://${APP_DOMAIN}`;
export const GITHUB_URL = 'https://github.com/estif34/fiveyearsbook';
export const GITHUB_ISSUES_URL = 'https://github.com/estif34/fiveyearsbook/issues';

/** Base path for subpath deployments like GitHub Pages (/fiveyearsbook). Always '' or '/prefix'. */
export function getBasePath(): string {
  const raw = (import.meta.env?.BASE_URL as string | undefined) || '/';
  if (raw === '/' || raw === '') return '';
  return raw.endsWith('/') ? raw.slice(0, -1) : raw;
}

export function hostname(): string {
  return typeof window !== 'undefined' ? window.location.hostname : MAIN_DOMAIN;
}

export function isAppSubdomain(): boolean {
  return hostname().startsWith('app.');
}

export function isProductionMainHost(): boolean {
  return hostname() === MAIN_DOMAIN || hostname() === `www.${MAIN_DOMAIN}`;
}

export function isProductionAppHost(): boolean {
  return hostname() === APP_DOMAIN;
}

export interface NavTarget {
  href: string;
  external: boolean;
}

/** Join an app base path ('' for root, or '/app') with a subPath or '?query' cleanly. */
function joinAppBase(base: string, subPath: string): string {
  const root = base || '/';
  if (!subPath || subPath === '/') return root;
  if (subPath.startsWith('?') || subPath.startsWith('#')) return `${root}${subPath}`;
  const clean = subPath.startsWith('/') ? subPath : `/${subPath}`;
  return `${base}${clean}`;
}

/** Link to the main Five-Year Log application. */
export function appTarget(subPath = ''): NavTarget {
  const h = hostname();

  // Production: route between fiveyearsbook.com and app.fiveyearsbook.com.
  if (isProductionMainHost()) {
    return { href: `${APP_ORIGIN}${joinAppBase('', subPath)}`, external: true };
  }
  // On any app.* subdomain, the app lives at the root of that origin.
  if (isAppSubdomain()) {
    if (h === 'app.localhost') {
      return { href: joinAppBase('', subPath), external: false };
    }
    return { href: joinAppBase('', subPath), external: false };
  }
  // Local development and GitHub Pages: app lives under /app on the same origin.
  // Router basename already includes Vite base (e.g. /fiveyearsbook), so never prefix basePath for <Link>.
  return { href: joinAppBase('/app', subPath), external: false };
}

export function appHref(subPath = ''): string {
  return appTarget(subPath).href;
}

/** Link to the marketing homepage. */
export function homeTarget(): NavTarget {
  if (isProductionAppHost()) {
    return { href: `${MAIN_ORIGIN}/`, external: true };
  }
  if (hostname() === 'app.localhost') {
    return { href: 'http://localhost:5173/', external: true };
  }
  return { href: '/', external: false };
}

/** Link to the DOCS site. */
export function docsTarget(docPath = ''): NavTarget {
  const clean = docPath ? (docPath.startsWith('/') ? docPath : `/${docPath}`) : '';
  if (isProductionAppHost() || hostname() === 'app.localhost') {
    return { href: `${MAIN_ORIGIN}/docs${clean}`, external: true };
  }
  return { href: `/docs${clean}`, external: false };
}

export function docsHref(docPath = ''): string {
  return docsTarget(docPath).href;
}

export function isAppRoute(pathname: string): boolean {
  if (isAppSubdomain()) {
    // On an app subdomain, the root origin serves the app (except explicit landing/docs paths if visited).
    return pathname !== '/landing' && !pathname.startsWith('/docs');
  }
  return pathname === '/app' || pathname.startsWith('/app/');
}
