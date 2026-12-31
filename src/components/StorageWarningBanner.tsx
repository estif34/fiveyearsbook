import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download } from 'lucide-react';

export function StorageWarningBanner({ onDownloadBackup }: { onDownloadBackup: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Push fixed headers/body down so banner never covers navigation.
    const prevBodyPad = document.body.style.paddingTop;
    const prevTopbarTop = document.documentElement.style.getPropertyValue('--topbar-offset');
    document.body.style.paddingTop = '46px';
    document.documentElement.style.setProperty('--topbar-offset', '46px');
    return () => {
      document.body.style.paddingTop = prevBodyPad;
      document.documentElement.style.setProperty('--topbar-offset', prevTopbarTop);
    };
  }, []);

  return (
    <div className="storage-warning-banner" role="alert">
      <AlertTriangle size={17} style={{ flexShrink: 0 }} />
      <span className="storage-warning-text">
        <strong>Storage blocked — this session is in memory only.</strong> Entries are not saved to disk and will be lost if you close this tab. Allow site storage in your browser settings, and download a backup now.
      </span>
      <button
        type="button"
        className="btn btn-sm storage-warning-btn"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await onDownloadBackup();
          } finally {
            setBusy(false);
          }
        }}
      >
        <Download size={14} /> {busy ? 'Preparing…' : 'Download .zip backup now'}
      </button>
    </div>
  );
}
