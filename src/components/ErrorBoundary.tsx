import React from 'react';
import { AlertTriangle, Download, RotateCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  /** Optional emergency backup callback (e.g. export current live SQLite DB to .zip). */
  onDownloadBackup?: () => Promise<void>;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  downloading: boolean;
}

/**
 * Catches React render errors below it and shows a calm recovery screen
 * instead of a blank white page. Saved data in IndexedDB is untouched; when
 * `onDownloadBackup` is supplied (inside JournalProvider), user can immediately
 * download a .zip backup of the in-memory database before reloading.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '', downloading: false };

  static getDerivedStateFromError(error: unknown): Partial<ErrorBoundaryState> {
    return { hasError: true, message: error instanceof Error ? error.message : String(error) };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught render error:', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="app-boot" style={{ minHeight: '100vh', padding: 24 }}>
        <div className="card card-pad" style={{ maxWidth: 480, textAlign: 'center' }} role="alert">
          <AlertTriangle size={28} style={{ color: 'var(--warning)', marginBottom: 12 }} />
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 600, margin: '0 0 10px' }}>
            Something went wrong displaying the app
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, lineHeight: 1.6, marginBottom: 22 }}>
            Your saved journal on this device is untouched. Download an emergency backup for extra safety, then reload.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            {this.props.onDownloadBackup && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={this.state.downloading}
                onClick={async () => {
                  this.setState({ downloading: true });
                  try {
                    await this.props.onDownloadBackup?.();
                  } catch (e) {
                    console.error('Emergency backup failed', e);
                  } finally {
                    this.setState({ downloading: false });
                  }
                }}
              >
                <Download size={15} /> {this.state.downloading ? 'Preparing…' : 'Download emergency .zip'}
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
              <RotateCw size={15} /> Reload app
            </button>
          </div>
          {this.state.message && (
            <details style={{ marginTop: 20, textAlign: 'left', fontSize: 12, color: 'var(--text-muted)' }}>
              <summary style={{ cursor: 'pointer' }}>Technical details</summary>
              <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', marginTop: 8 }}>{this.state.message}</pre>
            </details>
          )}
        </div>
      </div>
    );
  }
}
