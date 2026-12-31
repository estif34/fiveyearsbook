import React from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen,
  CalendarDays,
  Columns3,
  Download,
  Flame,
  Hourglass,
  Search,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import { LogoWordmark, ThemeToggle } from '../../components/Logo';
import { GithubIcon } from '../../components/GithubIcon';
import { DocsLink, HomeLink } from '../../components/AppLink';
import { useJournal } from '../../context/JournalContext';
import { useToast } from '../../context/ToastContext';
import { calculateStreaks } from '../../lib/stats';
import { downloadBlob, formatFileTimestamp } from '../../lib/backup';
import { getWeekInfo, todayKey } from '../../lib/date';
import { isAppSubdomain, GITHUB_URL } from '../../lib/urls';

export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { ready, initError, entries, settings, saveState, exportZip } = useJournal();
  const { toast } = useToast();

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      e.preventDefault();
      navigate(`${isAppSubdomain() ? '' : '/app'}/search?focus=1`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  const onSubdomain = isAppSubdomain();
  const base = onSubdomain ? '' : '/app';
  const rootTo = onSubdomain ? '/' : '/app';

  const navItems = [
    { to: rootTo, end: true, label: 'Five-Year Log', short: 'Log', icon: Columns3 },
    { to: `${base}/calendar`, end: false, label: 'Calendar', short: 'Calendar', icon: CalendarDays },
    { to: `${base}/insights`, end: false, label: 'Insights', short: 'Insights', icon: TrendingUp },
    { to: `${base}/memories`, end: false, label: 'Past & future', short: 'Memories', icon: Hourglass },
    { to: `${base}/search`, end: false, label: 'Search', short: 'Search', icon: Search },
    { to: `${base}/settings`, end: false, label: 'Settings', short: 'Settings', icon: SlidersHorizontal },
  ];

  const today = todayKey();
  const streaks = calculateStreaks(entries, today);
  const week = getWeekInfo(today, settings.weekConvention, settings.weekStart);

  const currentItem =
    navItems.find((item) => (item.end ? location.pathname === item.to || location.pathname === `${item.to}/` : location.pathname.startsWith(item.to))) ||
    navItems[0];

  const handleQuickBackup = async () => {
    try {
      const zipBytes = await exportZip();
      downloadBlob(zipBytes, `fiveyearsbook-${formatFileTimestamp()}.zip`, 'application/zip');
      toast('Backup downloaded as a SQLite .zip archive.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Backup failed', 'error');
    }
  };

  return (
    <div className="app-shell">
      <aside className="app-sidebar" aria-label="Application navigation">
        <div className="sidebar-brand">
          <div className="sidebar-brand-row">
            <HomeLink>
              <LogoWordmark />
            </HomeLink>
          </div>
          <div className="journal-title-small" title={settings.journalTitle}>{settings.journalTitle}</div>
        </div>

        <nav className="sidebar-nav">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
                <Icon size={18} strokeWidth={1.8} />
                <span>{item.label}</span>
                {item.label === 'Search' && <kbd style={{ marginLeft: 'auto', fontSize: 10, opacity: 0.6 }}>/</kbd>}
              </NavLink>
            );
          })}
        </nav>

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
            {streaks.writtenToday ? 'Written today — well done.' : streaks.currentStreak > 0 ? 'Write today to keep it alive.' : 'A single line starts one.'}
          </div>
          <NavLink to={`${base}/insights`} className="btn btn-subtle btn-sm" style={{ width: '100%' }}>
            View insights
          </NavLink>
        </div>

        <div className="sidebar-footer-links">
          <HomeLink>Homepage</HomeLink>
          <DocsLink>Docs</DocsLink>
          <a href={GITHUB_URL} target="_blank" rel="noreferrer" aria-label="GitHub repository" title="Open source on GitHub">
            <GithubIcon size={15} />
          </a>
        </div>
      </aside>

      <div className="app-main-col">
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
                {saveState === 'saved' ? 'Saved locally' : saveState === 'saving' ? 'Saving to SQLite…' : 'Autosaving…'}
              </span>
              <span className="save-mobile-short" style={{ display: 'none' }}>{saveState === 'saved' ? 'Saved' : 'Saving…'}</span>
            </div>
            <button type="button" className="btn btn-secondary btn-sm topbar-backup-btn" onClick={handleQuickBackup} title="Download a .zip backup containing your SQLite database" disabled={!ready}>
              <Download size={14} />
              <span>Backup .zip</span>
            </button>
            <ThemeToggle />
            <DocsLink to="" className="icon-btn" >
              <span title="Documentation" style={{ display: 'inline-flex' }}><BookOpen size={18} /></span>
            </DocsLink>
          </div>
        </header>

        <main className="app-content">
          {initError ? (
            <div className="card card-pad empty-state" style={{ maxWidth: 560, margin: '60px auto' }}>
              <h3>Could not open your local journal</h3>
              <p style={{ marginBottom: 20 }}>{initError}</p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
                <button className="btn btn-primary" onClick={() => window.location.reload()}>Reload app</button>
                <DocsLink to="" className="btn btn-secondary">Read troubleshooting docs</DocsLink>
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
  );
}
