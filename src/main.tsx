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
import App from './App';
import { getBasePath, isAppSubdomain } from './lib/urls';

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Missing #root element');

// On an app subdomain the router owns the root paths; on main domains it may be mounted under a base path (GitHub Pages).
const basename = isAppSubdomain() ? '/' : getBasePath() || '/';

createRoot(rootEl).render(
  <React.StrictMode>
    <BrowserRouter basename={basename}>
      <ThemeProvider>
        <ToastProvider>
          <JournalProvider>
            <App />
          </JournalProvider>
        </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
