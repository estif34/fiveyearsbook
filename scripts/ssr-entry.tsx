import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Route, Routes, StaticRouter } from 'react-router-dom';
import { ThemeProvider } from '../src/context/ThemeContext';
import { ToastProvider } from '../src/context/ToastContext';
import { JournalProvider } from '../src/context/JournalContext';
import { LandingPage } from '../src/pages/LandingPage';
import { DocsPage } from '../src/pages/DocsPage';

/**
 * Server-side render entry for static prerendering at build time (pure Node — no headless browser needed).
 * Uses renderToStaticMarkup (not hydration markers): client `createRoot` replaces #root on load.
 */
export function renderRouteHtml(routePath: string): string {
  return renderToStaticMarkup(
    <ThemeProvider>
      <ToastProvider>
        <JournalProvider>
          <StaticRouter location={routePath}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/docs/:slug" element={<DocsPage />} />
            </Routes>
          </StaticRouter>
        </JournalProvider>
      </ToastProvider>
    </ThemeProvider>,
  );
}
