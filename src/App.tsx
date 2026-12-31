import React from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LandingPage } from './pages/LandingPage';
import { isAppSubdomain } from './lib/urls';

/**
 * Host-aware routing:
 * - app.fiveyearsbook.com (or app.localhost): "/" IS the Five-Year Log app.
 * - fiveyearsbook.com, localhost, GitHub Pages: "/" is landing, "/app" is the app, "/docs" is documentation.
 */
export default function App() {
  const location = useLocation();
  const onSubdomain = isAppSubdomain();

  if (onSubdomain) {
    return (
      <Routes>
        <Route path="/docs/*" element={<ExternalRedirect to="https://fiveyearsbook.com/docs" />} />
        <Route path="/*" element={<LandingPage />} />
      </Routes>
    );
  }

  // Keep location referenced so future scroll restoration stays tidy.
  void location;

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/app" element={<div style={{ padding: 40 }}>App coming next</div>} />
      <Route path="/app/*" element={<div style={{ padding: 40 }}>App coming next</div>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function ExternalRedirect({ to }: { to: string }) {
  React.useEffect(() => {
    window.location.replace(to);
  }, [to]);
  return <div style={{ padding: 40 }}>Opening documentation…</div>;
}
