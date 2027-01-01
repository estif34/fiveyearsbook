import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import './styles/tokens.css';
import './styles/base.css';
import './styles/landing.css';
import './styles/app.css';
import './styles/docs.css';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { JournalProvider } from './context/JournalContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SeoManager } from './components/SeoManager';
import { TelemetryTracker } from './components/TelemetryTracker';
import App from './App';
import { getBasePath, isAppSubdomain } from './lib/urls';
import { initPwaListeners } from './lib/installPrompt';

initPwaListeners();

// Register offline service worker only for production builds, after first paint settles.
if (import.meta.env.PROD && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .catch((err) => console.warn('Service worker registration skipped:', err));
  });
}

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Missing #root element');

// On an app subdomain the router owns the root paths; on main domains it may be mounted under a base path (GitHub Pages).
const basename = isAppSubdomain() ? '/' : getBasePath() || '/';

createRoot(rootEl).render(
  <React.StrictMode>
    <BrowserRouter basename={basename}>
      <ThemeProvider>
        <ToastProvider>
          <ErrorBoundary>
          <JournalProvider>
            <SeoManager />
            <TelemetryTracker />
            <App />
          </JournalProvider>
          </ErrorBoundary>
        </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
