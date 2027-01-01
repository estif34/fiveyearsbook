import React from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CalendarDays,
  Compass,
  Download,
  Flame,
  Hourglass,
  Keyboard,
  Lock,
  Rows3,
  Search,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import { LogoWordmark, ThemeToggle } from '../../components/Logo';
import { TourOverlay } from '../../components/TourOverlay';
import { ShortcutsModal } from '../../components/ShortcutsModal';
import { HomeLink } from '../../components/AppLink';
import { useJournal } from '../../context/JournalContext';
import { useToast } from '../../context/ToastContext';
import { calculateStreaks } from '../../lib/stats';
import { downloadBlob, formatFileTimestamp } from '../../lib/backup';
import { getWeekInfo, todayKey } from '../../lib/date';
import { computeBackupReminder, getLastBackupAtMs, getNonEmptyEntryCount, recordBackupCompleted } from '../../lib/backupReminder';
import { appTarget, isAppSubdomain } from '../../lib/urls';
import { AppBaseContext } from '../../context/AppBaseContext';

const ONBOARDING_KEY = 'fyb.onboarding.v1';

function hasSeenWelcomeNudge(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === 'done';
  } catch {
    return true; // if storage is blocked, don't nag on every render
  }
}

function markWelcomeNudgeDone(): void {
  try {
    localStorage.setItem(ONBOARDING_KEY, 'done');
  } catch {
    // ignore
  }
}

export function AppLayout({ demo = false }: { demo?: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { ready, initError, entries, settings, saveState, exportZip, vaultConfig, lockNow } = useJournal();
  const { toast } = useToast();
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);
  const [tourOpen, setTourOpen] = React.useState(false);
  const [welcomeNudgeVisible, setWelcomeNudgeVisible] = React.useState(false);
  const [lastBackupMs, setLastBackupMs] = React.useState<number | null>(() => getLastBackupAtMs());
  const onSubdomain = isAppSubdomain();
  const base = demo ? '/demo' : onSubdomain ? '' : '/app';
  const rootTo = demo ? '/demo' : onSubdomain ? '/' : '/app';

  React.useEffect(() => {
    const refresh = () => setLastBackupMs(getLastBackupAtMs());
    window.addEventListener('fyb:backup-done', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.removeEventListener('fyb:backup-done', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  // Industry-standard first-visit onboarding:
  // - Never block the marketing homepage with a modal.
  // - Show a small, non-blocking welcome card the first time a user opens the app (once ever).
  // - Explicit ?tour=1 links skip straight into the tour instead of showing the card.
  React.useEffect(() => {
    if (demo) return;
    if (!ready || tourOpen) return;
    if (searchParams.get('tour') === '1') return;
    if (!hasSeenWelcomeNudge()) {
      const id = window.setTimeout(() => setWelcomeNudgeVisible(true), 900);
      return () => window.clearTimeout(id);
    }
  }, [ready, tourOpen, searchParams]);

  const dismissNudge = () => {
    markWelcomeNudgeDone();
    setWelcomeNudgeVisible(false);
  };

  const startTourFromNudge = () => {
    markWelcomeNudgeDone();
    setWelcomeNudgeVisible(false);
    setTourOpen(true);
  };

  // Support ?tour=1 deep links (e.g. "Take a tour" button on the homepage).
  React.useEffect(() => {
    if (searchParams.get('tour') === '1') {
      markWelcomeNudgeDone();
      setTourOpen(true);
    }
  }, [searchParams]);

  // Custom events from Settings or modal so any child can open the tour / shortcuts.
  React.useEffect(() => {
    const onStartTour = () => {
      markWelcomeNudgeDone();
      setShortcutsOpen(false);
      setTourOpen(true);
    };
    const onOpenShortcuts = () => setShortcutsOpen(true);
    window.addEventListener('fyb:start-tour', onStartTour);
    window.addEventListener('fyb:open-shortcuts', onOpenShortcuts);
    return () => {
      window.removeEventListener('fyb:start-tour', onStartTour);
      window.removeEventListener('fyb:open-shortcuts', onOpenShortcuts);
    };
  }, []);

  const closeTour = React.useCallback(() => {
    setTourOpen(false);
    if (searchParams.get('tour') === '1') {
      const next = new URLSearchParams(searchParams);
      next.delete('tour');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === '/') {
        e.preventDefault();
        navigate(`${base}/search?focus=1`);
      } else if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);



  const navItems = [
    { to: rootTo, end: true, label: 'Five-Year Log', short: 'Log', icon: Rows3, key: 'log' },
    { to: `${base}/calendar`, end: false, label: 'Calendar', short: 'Calendar', icon: CalendarDays, key: 'calendar' },
    { to: `${base}/insights`, end: false, label: 'Insights', short: 'Insights', icon: TrendingUp, key: 'insights' },
    { to: `${base}/memories`, end: false, label: 'Past & future', short: 'Memories', icon: Hourglass, key: 'memories' },
    { to: `${base}/search`, end: false, label: 'Search', short: 'Search', icon: Search, key: 'search' },
    { to: `${base}/settings`, end: false, label: 'Settings', short: 'Settings', icon: SlidersHorizontal, key: 'settings' },
  ];

  const today = todayKey();
  const streaks = calculateStreaks(entries, today);
  const week = getWeekInfo(today, settings.weekConvention, settings.weekStart);

  const currentItem =
    navItems.find((item) => (item.end ? location.pathname === item.to || location.pathname === `${item.to}/` : location.pathname.startsWith(item.to))) ||
    navItems[0];

  const reminder = computeBackupReminder({
    lastBackupAtMs: lastBackupMs,
    nonEmptyEntryCount: getNonEmptyEntryCount(entries),
    nowMs: Date.now(),
  });

  const handleQuickBackup = async () => {
    try {
      const zipBytes = await exportZip();
      downloadBlob(zipBytes, `fiveyearsbook-${formatFileTimestamp()}.zip`, 'application/zip');
      if (!demo) recordBackupCompleted();
      toast('Backup downloaded as a SQLite .zip archive.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Backup failed', 'error');
    }
  };

  return (
    <AppBaseContext.Provider value={demo ? '/demo' : null}>
    <div className="app-shell">
      <aside className="app-sidebar" aria-label="Application navigation">
        <div className="sidebar-brand">
          <div className="sidebar-brand-row">
            <HomeLink>
              <LogoWordmark />
            </HomeLink>
          </div>
          <div className="journal-title-small" title={settings.journalTitle}>{settings.journalTitle.trim() || 'My Five-Year Journal'}</div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} end={item.end} data-nav={item.key} className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
                <Icon size={18} strokeWidth={1.8} />
                <span>{item.label}</span>
                {item.label === 'Search' && <kbd style={{ marginLeft: 'auto', fontSize: 10, opacity: 0.6 }}>/</kbd>}
              </NavLink>
            );
          })}
        </nav>

        <div style={{ display: 'flex', gap: 4, marginTop: 10, padding: '0 4px' }}>
          <button type="button" className="btn btn-ghost btn-sm" style={{ flex: 1, justifyContent: 'flex-start' }} onClick={() => { markWelcomeNudgeDone(); setTourOpen(true); }} title="Take a short guided tour of the app">
            <Compass size={14} /> Take a tour
          </button>
          <button type="button" className="icon-btn" style={{ width: 30, height: 30 }} onClick={() => setShortcutsOpen(true)} title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">
            <Keyboard size={16} />
          </button>
        </div>

        <div className="sidebar-spacer" />

        <div className="sidebar-streak-card">
          <div className="sidebar-streak-top">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Flame size={13} color={streaks.currentStreak > 0 ? 'var(--accent)' : 'currentColor'} /> Streak
            </span>
            <span className="pill pill-mono" style={{ padding: '1px 7px', fontSize: 10.5 }}>{week.label}</span>
          </div>
          <div className="sidebar-streak-num">{streaks.currentStreak} {streaks.currentStreak === 1 ? 'day' : 'days'}</div>
          <div className="sidebar-streak-sub">
            {streaks.writtenToday ? 'Written today.' : streaks.currentStreak > 0 ? 'Write today to extend.' : 'One line starts it.'}
          </div>
          <NavLink to={`${base}/insights`} className="btn btn-subtle btn-sm" style={{ width: '100%' }}>
            View insights
          </NavLink>
        </div>

        <div className="sidebar-footer-links" style={{ justifyContent: 'flex-start' }}>
          <HomeLink>← Back to homepage</HomeLink>
        </div>
      </aside>

      <div className="app-main-col">
        {demo && searchParams.get('clean') !== '1' && (
          <div className="demo-banner" role="region" aria-label="Demo mode notice">
            <div className="demo-banner-text">
              <span className="demo-banner-pill">Demo</span>
              <span>Sample journal in memory — try anything, nothing here touches your real entries.</span>
            </div>
            <div className="demo-banner-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.location.reload()}>Reset demo</button>
              <a href={appTarget().href} className="btn btn-primary btn-sm">Open real app</a>
            </div>
          </div>
        )}
        <header className="app-topbar">
          <div className="topbar-left">
            <div className="topbar-mobile-brand">
              <HomeLink>
                <LogoWordmark compact />
              </HomeLink>
            </div>
            <span className="topbar-title">{currentItem.label}</span>
          </div>
          <div className="topbar-right">
            <div className={`save-pill ${saveState}`} title="Your journal autosaves to a local SQLite database in this browser">
              <span className="save-dot" />
              <span className="save-text-full">
                {demo ? (saveState === 'saved' ? 'Demo session' : 'Updating…') : saveState === 'saved' ? 'Saved locally' : saveState === 'saving' ? 'Saving to SQLite…' : 'Autosaving…'}
              </span>
              <span className="save-mobile-short" style={{ display: 'none' }}>{saveState === 'saved' ? 'Saved' : 'Saving…'}</span>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm topbar-backup-btn"
              style={{ position: 'relative' }}
              onClick={handleQuickBackup}
              title={reminder.due ? 'It’s been a while since your last .zip backup — click to download one now' : 'Download a .zip backup containing your SQLite database'}
              disabled={!ready}
            >
              <Download size={14} />
              <span>Backup .zip</span>
              {reminder.due && <span className="backup-due-dot" aria-label="Backup recommended" />}
            </button>
            {vaultConfig.mode !== 'off' && (
              <button type="button" className="icon-btn" onClick={() => void lockNow()} title="Lock journal now" aria-label="Lock journal now">
                <Lock size={17} />
              </button>
            )}
            <button type="button" className="icon-btn" onClick={() => setShortcutsOpen(true)} title="Keyboard shortcuts (?)" aria-label="Keyboard shortcuts">
              <Keyboard size={18} />
            </button>
            <ThemeToggle />
          </div>
        </header>

        <main className="app-content">
          {initError ? (
            <div className="card card-pad empty-state" style={{ maxWidth: 560, margin: '60px auto' }}>
              <h3>Could not open your local journal</h3>
              <p style={{ marginBottom: 20 }}>{initError}</p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
                <button className="btn btn-primary" onClick={() => window.location.reload()}>Reload app</button>
              </div>
            </div>
          ) : !ready ? (
            <div className="app-boot">
              <div className="spinner" />
              <p style={{ fontFamily: 'var(--font-serif)', fontSize: 18, margin: 0 }}>Opening your five-year book…</p>
              <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: 0 }}>Loading SQLite locally on your device</p>
            </div>
          ) : (
            <Outlet />
          )}
        </main>
      </div>

      {welcomeNudgeVisible && !tourOpen && !shortcutsOpen && (
        <div className="welcome-nudge card" role="region" aria-label="Welcome to Fiveyearsbook">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
            <strong style={{ fontSize: 14, fontWeight: 600 }}>New to Fiveyearsbook?</strong>
            <button type="button" className="icon-btn" style={{ width: 24, height: 24, margin: '-4px -6px 0 0' }} onClick={dismissNudge} aria-label="Dismiss welcome card">
              <span style={{ fontSize: 16, lineHeight: 1 }}>×</span>
            </button>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '6px 0 12px', lineHeight: 1.5 }}>
            A quick tour of the log, search, stats, and backups — or start writing now.
          </p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={startTourFromNudge}>
              <Compass size={13} /> Start tour
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={dismissNudge}>
              Start writing
            </button>
          </div>
        </div>
      )}

      {tourOpen && <TourOverlay onClose={closeTour} />}
      <ShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        onStartTour={() => setTourOpen(true)}
      />

      <nav className="app-mobile-bottom-nav" aria-label="Mobile navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `mobile-tab ${isActive ? 'active' : ''}`}>
              <Icon size={19} strokeWidth={1.8} />
              <span>{item.short}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
    </AppBaseContext.Provider>
  );
}
