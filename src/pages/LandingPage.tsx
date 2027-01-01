import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Check,
  Compass,
  Hourglass,
  Moon,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { LogoWordmark, ThemeToggle } from '../components/Logo';
import { GithubIcon } from '../components/GithubIcon';
import { useTheme } from '../context/ThemeContext';
import { useJournal } from '../context/JournalContext';
import { useToast } from '../context/ToastContext';
import {
  diffDays,
  formatMonthDay,
  getPerspectiveAnchor,
  getWeekInfo,
  getYearProgress,
  monthDayOf,
  todayKey,
} from '../lib/date';
import { appTarget, docsTarget, GITHUB_URL } from '../lib/urls';
import { AppLink, SmartLink } from '../components/AppLink';
import { ShortcutsModal } from '../components/ShortcutsModal';
import { ACCENT_THEMES } from '../lib/types';

const TODAY_NEW_YEAR_LINE = 'New year, clean page — writing the first line.';

const PAST_NEW_YEAR_POOL = [
  'First light of the year on a clean kitchen counter.',
  'Stayed up too late, woke up hopeful anyway.',
  'Wrote three resolutions and crossed out the dramatic one.',
  'Called my sister before noon — first call of the year.',
  'Long walk in cold air, hot coffee after.',
  'Found last year’s list in an old coat pocket. Half came true.',
  'Quiet house, snow outside, new planner open.',
  'Promised less rushing. Starting with breakfast.',
  'Moved the furniture around to start fresh.',
  'Rain on New Year’s morning. Soup on the stove.',
  'One year wiser, or so I tell myself.',
  'Small goal this year: keep writing, even boring days.',
  'Went to bed before midnight and didn’t miss the noise.',
  'New year, same favorite mug. That feels like something.',
  'Decluttered one shelf and felt ten pounds lighter.',
  'Took my first January photo — gray sky, good light.',
  'Spent New Year’s with old friends and long stories.',
  'Wrote down one word for the year: steady.',
];

function pickDistinctRandom(pool: string[], count: number): string[] {
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

export function LandingPage() {
  const navigate = useNavigate();
  const { appearance, resolvedTheme, setAccent, setMode } = useTheme();
  const { ready, saveEntry, saveNow, settings, getEntriesForDate } = useJournal();
  const { toast } = useToast();

  const now = useMemo(() => new Date(), []);
  const thisYear = now.getFullYear();
  const today = todayKey(now);
  const mmdd = monthDayOf(today);
  const week = getWeekInfo(today, settings.weekConvention || 'iso', settings.weekStart || 'monday');
  const progress = getYearProgress(thisYear, now);
  const { baseYear, isNewYearsEve } = getPerspectiveAnchor(now);

  const [selectedOffset, setSelectedOffset] = useState(0);
  const [activeRow, setActiveRow] = useState(4);
  const [firstLine, setFirstLine] = useState('');
  const [pastYearLines] = useState<string[]>(() => pickDistinctRandom(PAST_NEW_YEAR_POOL, 4));
  const [savingFirst, setSavingFirst] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const spreadYears = [thisYear - 4, thisYear - 3, thisYear - 2, thisYear - 1, thisYear];

  const targetDateForOffset = (offset: number) => {
    const year = baseYear + offset;
    const candidate = `${year}-${mmdd}`;
    const test = new Date(year, Number(mmdd.slice(0, 2)) - 1, Number(mmdd.slice(3)));
    return test.getDate() !== Number(mmdd.slice(3)) ? `${year}-02-28` : candidate;
  };

  const selectedYear = baseYear + selectedOffset;
  const selectedDateKey = targetDateForOffset(selectedOffset);
  const daysDiff = Math.abs(diffDays(selectedDateKey, today));

  const openAppTarget = (sub = '') => {
    const target = appTarget(sub);
    if (target.external) window.location.href = target.href;
    else navigate(target.href);
  };

  const handleKeepFirstLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstLine.trim()) {
      openAppTarget();
      return;
    }
    if (!ready) {
      toast('Setting up your local database — one second…', 'info');
      return;
    }
    setSavingFirst(true);
    try {
      saveEntry({ date: today, content: firstLine.trim() });
      await saveNow();
      toast('Saved to your journal.', 'success');
      openAppTarget(`?date=${today}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save entry', 'error');
    } finally {
      setSavingFirst(false);
    }
  };

  const selectedLine =
    selectedOffset === 0
      ? isNewYearsEve
        ? `Counting from tomorrow (${baseYear}): ${baseYear - 5} is behind, ${baseYear + 5} is ahead.`
        : `${baseYear - 5} is five years back from ${baseYear}; ${baseYear + 5} is five years ahead.`
      : selectedOffset < 0
        ? `${selectedYear} — ${daysDiff.toLocaleString()} days ago. A lot has changed since then.`
        : `${selectedYear} — ${daysDiff.toLocaleString()} days away. You can leave a note for it today.`;

  return (
    <div className="landing">
      <header className="landing-nav">
        <div className="landing-nav-inner">
          <a
            href="#"
            className="brand-home"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <LogoWordmark />
          </a>
          <nav className="landing-links" aria-label="Main sections">
            <a href="#how-it-works">How it works</a>
            <a href="#features">Features</a>
            <SmartLink target={{ href: '/demo', external: false }} className="nav-demo-link">Demo</SmartLink>
            <a href="#privacy">Privacy</a>
            <SmartLink target={docsTarget()}>Docs</SmartLink>
          </nav>
          <div className="landing-nav-actions">
            <a
              href={GITHUB_URL}
              target="_blank"
              rel="noreferrer"
              className="icon-btn"
              aria-label="Open GitHub repository"
              title="Open source on GitHub"
            >
              <GithubIcon size={19} />
            </a>
            <ThemeToggle />
            <SmartLink target={appTarget()} className="btn btn-primary">
              <span>Open app</span>
              <ArrowUpRight size={15} />
            </SmartLink>
          </div>
        </div>
      </header>

      <main>
        {/* HERO — headline IS the time comparison */}
        <section className="hero compact-hero">
          <div className="container-narrow hero-grid">
            <div>
              <h1 className="hero-title compact-hero-title">
                <span className="hero-year-accent">{baseYear - 5}</span> is as far behind as{' '}
                <span className="hero-year-accent">{baseYear + 5}</span> is ahead.
              </h1>
              <p className="hero-action-line">Own your time. Log every day.</p>
              <p className="hero-subtitle compact-sub">
                Look back and see where your time went. A private five-year journal right in your browser.
              </p>
              <div className="hero-ctas">
                <SmartLink target={appTarget()} className="btn btn-primary btn-lg">
                  Start writing <ArrowRight size={17} />
                </SmartLink>
                <SmartLink target={{ href: '/demo', external: false }} className="btn btn-lg btn-hero-demo hero-demo-link">
                  Try the demo <ArrowRight size={17} />
                </SmartLink>
                <SmartLink target={appTarget('?tour=1')} className="btn btn-secondary btn-lg">
                  Take a tour
                </SmartLink>
              </div>

              <div className="theme-try-bar compact-theme-bar">
                <div className="theme-chips" role="group" aria-label="Choose accent theme">
                  <span className="theme-try-label" style={{ marginRight: 4 }}>Theme</span>
                  {ACCENT_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`theme-chip ${appearance.accent === t.id ? 'active' : ''}`}
                      style={{ ['--chip-color' as string]: t.swatch }}
                      onClick={() => setAccent(t.id)}
                      aria-pressed={appearance.accent === t.id}
                      title={t.description}
                    >
                      <span className="theme-chip-dot" />
                      {t.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 30, height: 30 }}
                    onClick={() => setMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
                    aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                    title={resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}
                  >
                    {resolvedTheme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                  </button>
                </div>
              </div>
            </div>

            <div>
              <div className="spread-card" aria-label="Five-year spread preview">
                <div className="spread-top">
                  <div className="spread-date">{formatMonthDay(today)}</div>
                  <span className="spread-week-badge">{week.label}</span>
                </div>
                <div className="spread-years">
                  {spreadYears.map((year, idx) => (
                    <button
                      type="button"
                      key={year}
                      className={`spread-year-row ${activeRow === idx ? 'active' : ''} ${idx === 4 ? 'is-now' : ''}`}
                      onClick={() => setActiveRow(idx)}
                      title={`Preview ${year}`}
                    >
                      <span className="spread-year-num">{year}</span>
                      <span className="spread-year-text">{idx === 4 ? TODAY_NEW_YEAR_LINE : pastYearLines[idx]}</span>
                    </button>
                  ))}
                </div>
                <form className="spread-composer" onSubmit={handleKeepFirstLine}>
                  <label htmlFor="first-line-input">Write a line for {thisYear}</label>
                  <input
                    id="first-line-input"
                    value={firstLine}
                    onChange={(e) => setFirstLine(e.target.value)}
                    placeholder={mmdd === '01-01' ? 'Your first line of the new year…' : 'What happened today?'}
                    maxLength={400}
                  />
                  <div className="spread-composer-footer">
                    <span className="spread-composer-hint">Local to this browser</span>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={savingFirst}>
                      {firstLine.trim() ? 'Save & open' : 'Open app'} <ArrowRight size={13} />
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </section>

        {/* COMPACT TIMELINE */}
        <section className="compact-timeline-section" aria-label="Timeline from 5 years back to 5 years ahead">
          <div className="container-narrow">
            <div className="timeline-card compact-timeline">
              <div className="timeline-track-wrap">
                <div className="timeline-axis" />
                <div className="timeline-ticks" role="group" aria-label="Eleven-year timeline">
                  {Array.from({ length: 11 }, (_, i) => i - 5).map((offset) => {
                    const year = baseYear + offset;
                    return (
                      <button
                        key={year}
                        type="button"
                        className={`timeline-tick ${selectedOffset === offset ? 'selected' : ''} ${offset === 0 ? 'is-now' : ''}`}
                        onClick={() => setSelectedOffset(offset)}
                        aria-pressed={selectedOffset === offset}
                        aria-label={`Year ${year}`}
                      >
                        <span className="timeline-dot" />
                        <span className="timeline-year-label">{year}</span>
                        <span className="timeline-now-tag">{offset === 0 ? (isNewYearsEve ? 'Tomorrow' : 'Now') : ''}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="timeline-detail compact-detail">
                <p className="timeline-detail-text">{selectedLine}</p>
                <SmartLink target={appTarget(`?date=${selectedDateKey}&write=1`)} className="btn btn-secondary btn-sm">
                  {selectedOffset < 0 ? `Write about ${selectedYear}` : selectedOffset > 0 ? `Note for ${selectedYear}` : 'Write today'}
                  <ArrowRight size={14} />
                </SmartLink>
              </div>
            </div>

            <div className="slim-stats-row">
              <span>{thisYear}: <strong>{Math.min(99.9, progress.percent).toFixed(1)}%</strong> gone</span>
              <span aria-hidden="true">·</span>
              <span>Week <strong>{week.label}</strong> of W{week.totalWeeks}</span>
              <span aria-hidden="true">·</span>
              <span><strong>1,826</strong> days in 5 years</span>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section className="section compact-section" id="how-it-works">
          <div className="container-narrow">
            <h2 className="section-title compact-section-title">How it works</h2>
            <div className="features-grid grid-3">
              <div className="feature-card compact-feature">
                <div className="feature-icon"><SlidersHorizontal size={19} /></div>
                <h3>1. Open today</h3>
                <p>Today’s month and day across five years, one card per year.</p>
              </div>
              <div className="feature-card compact-feature">
                <div className="feature-icon"><Compass size={19} /></div>
                <h3>2. Write a little</h3>
                <p>One line is enough. Daily question optional. Saves on your device.</p>
              </div>
              <div className="feature-card compact-feature">
                <div className="feature-icon"><Hourglass size={19} /></div>
                <h3>3. Read next year</h3>
                <p>Last year’s entry sits right beside what you write today.</p>
              </div>
            </div>
          </div>
        </section>

        {/* FEATURES */}
        <section className="section compact-section" id="features">
          <div className="container-narrow">
            <div className="compact-head-row">
              <h2 className="section-title compact-section-title" style={{ margin: 0 }}>What’s inside</h2>
              <SmartLink target={appTarget('?tour=1')} className="btn btn-ghost btn-sm">
                Take a tour <ArrowRight size={13} />
              </SmartLink>
            </div>
            <div className="features-grid grid-4" style={{ marginTop: 20 }}>
              <div className="feature-card compact-feature">
                <div className="feature-icon"><SlidersHorizontal size={19} /></div>
                <h3>Custom start year</h3>
                <p>Past, coming, or custom five-year spans — adjustable in Settings.</p>
              </div>
              <div className="feature-card compact-feature">
                <div className="feature-icon"><BarChart3 size={19} /></div>
                <h3>Streaks &amp; heatmaps</h3>
                <p>Streaks, W1–W53 weeks, year progress, and calendar heatmaps.</p>
              </div>
              <div className="feature-card compact-feature">
                <div className="feature-icon"><Hourglass size={19} /></div>
                <h3>Past &amp; future</h3>
                <p>Fill missed days or leave notes for future years. Fuzzy search finds typos.</p>
              </div>
              <div className="feature-card compact-feature">
                <div className="feature-icon"><Check size={19} /></div>
                <h3>SQLite .zip backups</h3>
                <p>Real SQLite database in a .zip — optional password, JSON &amp; Markdown too.</p>
              </div>
            </div>
          </div>
        </section>

        {/* PRIVACY */}
        <section className="compact-privacy-wrap" id="privacy">
          <div className="container-narrow">
            <div className="ownership-band compact-band">
              <div>
                <h2 className="compact-band-title">Your entries stay on your device.</h2>
                <p className="compact-band-sub">
                  Local SQLite database. No account, no cloud upload of your entries. Back up with .zip — and move devices with .zip merge. Anonymous usage counts never include entry text or dates; Do Not Track is respected.
                </p>
              </div>
              <div className="ownership-list compact-pills">
                <span><Check size={14} /> MIT open source</span>
                <span><Check size={14} /> Optional AES-256 encryption</span>
                <span><Check size={14} /> Works offline &amp; installable</span>
              </div>
            </div>
          </div>
        </section>

        {/* COMPACT SHORTCUTS + CTA STRIP */}
        <section className="compact-cta-strip">
          <div className="container-narrow">
            <div className="compact-cta-bar">
              <div className="compact-shortcut-chips">
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShortcutsOpen(true)}>
                  <kbd className="kbd">?</kbd> Shortcuts
                </button>
                <span className="compact-shortcut-inline"><kbd className="kbd">/</kbd> search</span>
                <span className="compact-shortcut-inline"><kbd className="kbd">Ctrl+S</kbd> save</span>
                <span className="compact-shortcut-inline"><kbd className="kbd">T</kbd> today</span>
              </div>
              <SmartLink target={appTarget()} className="btn btn-primary">
                Start writing <ArrowRight size={16} />
              </SmartLink>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer compact-footer">
        <div className="container-narrow compact-footer-inner">
          <LogoWordmark />
          <div className="compact-footer-links">
            <AppLink to="">App</AppLink>
            <SmartLink target={docsTarget()}>Docs</SmartLink>
            <a href={GITHUB_URL} target="_blank" rel="noreferrer">GitHub</a>
            <span>© {thisYear} Fiveyearsbook · MIT</span>
          </div>
        </div>
      </footer>

      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
    </div>
  );
}
