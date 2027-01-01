import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { LandingPage } from './pages/LandingPage';
import { DocsPage } from './pages/DocsPage';
import { AppLayout } from './pages/app/AppLayout';
import { FiveYearLogPage } from './pages/app/FiveYearLogPage';
import { CalendarPage } from './pages/app/CalendarPage';
import { InsightsPage } from './pages/app/InsightsPage';
import { MemoriesPage } from './pages/app/MemoriesPage';
import { SearchPage } from './pages/app/SearchPage';
import { SettingsPage } from './pages/app/SettingsPage';
import { PrintReviewPage } from './pages/app/PrintReviewPage';
import { isAppSubdomain, MAIN_ORIGIN } from './lib/urls';
import { JournalProvider } from './context/JournalContext';

function AppRoutes() {
  return (
    <Route path="/" element={<AppLayout />}>
      <Route index element={<FiveYearLogPage />} />
      <Route path="calendar" element={<CalendarPage />} />
      <Route path="insights" element={<InsightsPage />} />
      <Route path="memories" element={<MemoriesPage />} />
      <Route path="search" element={<SearchPage />} />
      <Route path="settings" element={<SettingsPage />} />
      <Route path="print" element={<PrintReviewPage />} />
      <Route path="app" element={<FiveYearLogPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Route>
  );
}

function AppPageRoutes() {
  return (
    <Route path="/app" element={<AppLayout />}>
      <Route index element={<FiveYearLogPage />} />
      <Route path="calendar" element={<CalendarPage />} />
      <Route path="insights" element={<InsightsPage />} />
      <Route path="memories" element={<MemoriesPage />} />
      <Route path="search" element={<SearchPage />} />
      <Route path="settings" element={<SettingsPage />} />
      <Route path="print" element={<PrintReviewPage />} />
      <Route path="*" element={<Navigate to="/app" replace />} />
    </Route>
  );
}

function DemoRoutes() {
  return (
    <Route path="/demo" element={<JournalProvider demo><AppLayout demo /></JournalProvider>}>
      <Route index element={<FiveYearLogPage />} />
      <Route path="calendar" element={<CalendarPage />} />
      <Route path="insights" element={<InsightsPage />} />
      <Route path="memories" element={<MemoriesPage />} />
      <Route path="search" element={<SearchPage />} />
      <Route path="settings" element={<SettingsPage />} />
      <Route path="print" element={<PrintReviewPage />} />
      <Route path="*" element={<Navigate to="/demo" replace />} />
    </Route>
  );
}

function ExternalDocsRedirect({ suffix = '' }: { suffix?: string }) {
  React.useEffect(() => {
    window.location.replace(`${MAIN_ORIGIN}/docs${suffix}`);
  }, [suffix]);
  return (
    <div className="app-boot">
      <div className="spinner" />
      <p>Opening documentation on fiveyearsbook.com…</p>
    </div>
  );
}

/**
 * Host-aware routing:
 * - app.fiveyearsbook.com (or app.localhost): "/" IS the Five-Year Log app.
 * - fiveyearsbook.com, localhost, GitHub Pages: "/" is landing, "/app" is the app, "/docs" is documentation.
 */
export default function App() {
  const onSubdomain = isAppSubdomain();

  if (onSubdomain) {
    return (
      <Routes>
        <Route path="/docs" element={<ExternalDocsRedirect />} />
        <Route path="/docs/:slug" element={<DocsOnSubdomainRedirect />} />
        <Route path="/home" element={<LandingPage />} />
        {DemoRoutes()}
        {AppRoutes()}
      </Routes>
    );
  }

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      {DemoRoutes()}
      <Route path="/docs" element={<DocsPage />} />
      <Route path="/docs/:slug" element={<DocsPage />} />
      {AppPageRoutes()}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function DocsOnSubdomainRedirect() {
  const suffix = window.location.pathname.replace(/^\/docs/, '');
  return <ExternalDocsRedirect suffix={suffix} />;
}
