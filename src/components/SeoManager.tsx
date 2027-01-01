import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { MAIN_ORIGIN, isAppSubdomain } from '../lib/urls';
import { LANDING_SEO, getDocList } from '../lib/docMeta';

function setMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(href: string) {
  let el = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

/**
 * Keeps title, meta description, canonical URL, robots meta, and social tags in sync
 * with the active SPA route. App routes and app.* subdomains are always noindex.
 */
export function SeoManager() {
  const location = useLocation();

  useEffect(() => {
    const path = location.pathname;
    const onAppSubdomain = isAppSubdomain();
    const isAppRoute = onAppSubdomain || path === '/app' || path.startsWith('/app/') || path === '/demo' || path.startsWith('/demo/');

    if (isAppRoute) {
      document.title = 'Five-Year Log — Fiveyearsbook';
      setMetaTag('name', 'robots', 'noindex, nofollow');
      setCanonical(`${MAIN_ORIGIN}/`);
      setMetaTag('property', 'og:title', document.title);
      setMetaTag('property', 'og:url', `${MAIN_ORIGIN}/`);
      return;
    }

    if (path === '/' || path === '') {
      document.title = LANDING_SEO.title;
      setMetaTag('name', 'description', LANDING_SEO.description);
      setMetaTag('name', 'robots', 'index, follow');
      setCanonical(LANDING_SEO.canonical);
      setMetaTag('property', 'og:title', LANDING_SEO.title);
      setMetaTag('property', 'og:description', LANDING_SEO.description);
      setMetaTag('property', 'og:url', LANDING_SEO.canonical);
      setMetaTag('name', 'twitter:title', LANDING_SEO.title);
      setMetaTag('name', 'twitter:description', LANDING_SEO.description);
      return;
    }

    if (path === '/docs' || path === '/docs/') {
      const docsTitle = 'Documentation — Fiveyearsbook Five-Year Journal';
      document.title = docsTitle;
      setMetaTag('name', 'description', 'Guides and documentation for Fiveyearsbook: the five-year journal format, backups, security, privacy, and settings.');
      setMetaTag('name', 'robots', 'index, follow');
      setCanonical(`${MAIN_ORIGIN}/docs`);
      setMetaTag('property', 'og:title', docsTitle);
      setMetaTag('property', 'og:url', `${MAIN_ORIGIN}/docs`);
      return;
    }

    if (path.startsWith('/docs/')) {
      const slug = path.replace(/^\/docs\//, '').replace(/\/$/, '');
      const doc = getDocList().find((d) => d.slug === slug);
      if (doc) {
        const title = `${doc.title} — Fiveyearsbook Docs`;
        document.title = title;
        setMetaTag('name', 'description', doc.description);
        setMetaTag('name', 'robots', 'index, follow');
        setCanonical(`${MAIN_ORIGIN}/docs/${doc.slug}`);
        setMetaTag('property', 'og:title', title);
        setMetaTag('property', 'og:description', doc.description);
        setMetaTag('property', 'og:url', `${MAIN_ORIGIN}/docs/${doc.slug}`);
        return;
      }
      // Unknown docs slug (SPA fallback): canonicalize to /docs and noindex thin/duplicate 404 view
      document.title = 'Page not found — Fiveyearsbook Docs';
      setMetaTag('name', 'robots', 'noindex, follow');
      setCanonical(`${MAIN_ORIGIN}/docs`);
      return;
    }

    // Any other fallback route: noindex to avoid duplicate content indexing
    document.title = LANDING_SEO.title;
    setMetaTag('name', 'robots', 'noindex, follow');
    setCanonical(LANDING_SEO.canonical);
  }, [location.pathname]);

  return null;
}
