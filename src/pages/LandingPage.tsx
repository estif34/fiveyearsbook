import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Check,
  Database,
  FileArchive,
  Hourglass,
  Lock,
  Moon,
  NotebookPen,
  Search,
  ShieldCheck,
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
import { ShortcutsList } from '../components/ShortcutsModal';
import { ACCENT_THEMES } from '../lib/types';

const SAMPLE_SPREAD = [
  { text: 'Moved into a second-floor flat. Boxes everywhere, but the window gets morning sun.' },
  { text: 'Started the new job. Still nervous in meetings, though less than last month.' },
  { text: 'Walked by the river after dinner and booked train tickets for May.' },
  { text: 'Made pasta and called Sam. A quiet day.' },
  { text: 'What happens today goes here.' },
];

function getPerspectiveLine(offset: number, baseYear: number): string {
  switch (offset) {
    case -5:
      return `Five years before ${baseYear} is ${baseYear - 5}. Think about where you lived, who you saw most weeks, and what you worried about then — most of that has changed.`;
    case -4:
      return `Four years before ${baseYear} is ${baseYear - 4}. Jobs, cities, and routines change faster than you notice day by day.`;
    case -3:
      return `Three years before ${baseYear} is ${baseYear - 3}. Problems that felt permanent back then are usually just background now.`;
    case -2:
      return `Two years before ${baseYear} still feels recent, but small daily details from that year fade quickly.`;
    case -1:
      return `One year before ${baseYear} is close enough that a single sentence can bring a whole ordinary day back.`;
    case 0:
      return `${baseYear - 5} is behind you and ${baseYear + 5} is ahead. Today is the middle point — a good place to write one line.`;
    case 1:
      return `One year after ${baseYear} will be here before you expect it. This is the first place your future self can look back to.`;
    case 2:
      return `Two years after ${baseYear}, your routines will likely be different. Write a note today for that date if you want to remember why.`;
    case 3:
      return `Three years after ${baseYear} is ${baseYear + 3}. You can write a note to that date today and it will sit on that page waiting.`;
    case 4:
      return `Four years after ${baseYear} is ${baseYear + 4}. Write down what you hope is still true then so you can check later.`;
    case 5:
      return `Five years after ${baseYear} is as close as ${baseYear - 5} is now. You can leave a note for ${baseYear + 5} today.`;
    default:
      return `Five years is 1,826 days. A short note today is enough.`;
  }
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
  const [savingFirst, setSavingFirst] = useState(false);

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
      const existing = getEntriesForDate(today);
      saveEntry({ date: today, content: firstLine.trim() });
      await saveNow();
      toast(existing.length ? 'Added to today’s page.' : 'Saved. Your first page is in your journal.', 'success');
      openAppTarget(`?date=${today}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save entry', 'error');
    } finally {
      setSavingFirst(false);
    }
  };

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
        {/* HERO */}
        <section className="hero">
          <div className="container-narrow hero-grid">
            <div>
              <h1 className="hero-title">
                Five years of your life, <em>on one page.</em>
              </h1>
              <p className="hero-subtitle">
                Write a line or a page for today. Next year on the same date, you’ll see it right next to what you write then. Fiveyearsbook is a five-year journal that runs in your browser — no account, and nothing uploaded.
              </p>
              <div className="hero-ctas">
                <SmartLink target={appTarget()} className="btn btn-primary btn-lg">
                  Start writing
                  <ArrowRight size={17} />
                </SmartLink>
                <SmartLink target={appTarget('?tour=1')} className="btn btn-secondary btn-lg">
                  Take a tour
                </SmartLink>
              </div>
              <div className="hero-trust">
                <span><Check size={13} /> Free and open source</span>
                <span><Check size={13} /> Works offline</span>
                <span><Check size={13} /> SQLite .zip backups</span>
              </div>

              <div className="theme-try-bar" aria-label="Try a color theme">
                <div className="theme-try-head">
                  <span className="theme-try-label">Try a theme</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
                    aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                  >
                    {resolvedTheme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
                    {resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}
                  </button>
                </div>
                <div className="theme-chips" role="group" aria-label="Choose accent theme">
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
                </div>
                <div className="theme-try-hint" style={{ marginTop: 8 }}>
                  Click a color to preview it on this page. It’s remembered in the app too.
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
                  {spreadYears.map((year, idx) => {
                    const item = SAMPLE_SPREAD[idx];
                    return (
                      <button
                        type="button"
                        key={year}
                        className={`spread-year-row ${activeRow === idx ? 'active' : ''} ${idx === 4 ? 'is-now' : ''}`}
                        onClick={() => setActiveRow(idx)}
                        title={`Preview ${year}`}
                      >
                        <span className="spread-year-num">{year}</span>
                        <span className="spread-year-text">{item.text}</span>
                      </button>
                    );
                  })}
                </div>
                <form className="spread-composer" onSubmit={handleKeepFirstLine}>
                  <label htmlFor="first-line-input">Write a line for {thisYear}</label>
                  <input
                    id="first-line-input"
                    value={firstLine}
                    onChange={(e) => setFirstLine(e.target.value)}
                    placeholder="What happened today?"
                    maxLength={400}
                  />
                  <div className="spread-composer-footer">
                    <span className="spread-composer-hint">Saved only in this browser</span>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={savingFirst}>
                      {firstLine.trim() ? 'Save & open' : 'Open journal'}
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </form>
              </div>
              <p className="spread-caption">
                Example page for {formatMonthDay(today)}, {spreadYears[0]} to {thisYear}.
              </p>
            </div>
          </div>
        </section>

        {/* TIME COMPARISON: 2022 to 2032 */}
        <section className="section" id="perspective">
          <div className="container-narrow">
            <h2 className="perspective-statement">
              <span className="perspective-year">{baseYear - 5}</span> is as far behind {baseYear} as{' '}
              <span className="perspective-year">{baseYear + 5}</span> is ahead.
            </h2>
            <p className="perspective-sub">
              {isNewYearsEve
                ? `Today is New Year’s Eve, so we’re counting from tomorrow, January 1, ${baseYear}. ${baseYear - 5} probably doesn’t feel that far away — and ${baseYear + 5} is the exact same distance.`
                : `${baseYear - 5} is five years back from ${baseYear}, and ${baseYear + 5} is five years ahead. A lot can change in that span — and a short daily note is the easiest way to notice.`}
            </p>

            <div className="timeline-card">
              <div className="timeline-track-wrap">
                <div className="timeline-axis" />
                <div className="timeline-ticks" role="group" aria-label="Eleven-year timeline">
                  {Array.from({ length: 11 }, (_, i) => i - 5).map((offset) => {
                    const year = baseYear + offset;
                    const isSelected = selectedOffset === offset;
                    const isCenter = offset === 0;
                    return (
                      <button
                        key={year}
                        type="button"
                        className={`timeline-tick ${isSelected ? 'selected' : ''} ${isCenter ? 'is-now' : ''}`}
                        onClick={() => setSelectedOffset(offset)}
                        aria-pressed={isSelected}
                        aria-label={`Year ${year}`}
                      >
                        <span className="timeline-dot" />
                        <span className="timeline-year-label">{year}</span>
                        <span className="timeline-now-tag">{isCenter ? (isNewYearsEve ? 'Tomorrow' : 'Now') : ''}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="timeline-detail">
                <div>
                  <div className="timeline-detail-kicker" style={{ textTransform: 'none', fontSize: 13 }}>
                    {selectedOffset === 0
                      ? `Center point · year ${baseYear}`
                      : `${formatMonthDay(selectedDateKey)} ${selectedYear} · ${daysDiff.toLocaleString()} days ${selectedDateKey < today ? 'ago' : 'from today'}`}
                  </div>
                  <p className="timeline-detail-text">{getPerspectiveLine(selectedOffset, baseYear)}</p>
                </div>
                <SmartLink
                  target={appTarget(`?date=${selectedDateKey}&write=1`)}
                  className={`btn ${selectedOffset === 0 ? 'btn-primary' : 'btn-secondary'}`}
                >
                  {selectedOffset < 0
                    ? `Write about ${selectedYear}`
                    : selectedOffset > 0
                      ? `Write a note for ${selectedYear}`
                      : `Write for today`}
                  <ArrowRight size={15} />
                </SmartLink>
              </div>
            </div>

            <div className="live-tickers">
              <div className="live-ticker">
                <div className="live-ticker-label">Of {thisYear} has passed</div>
                <div className="live-ticker-value">{progress.percent.toFixed(2)}%</div>
                <div className="live-ticker-sub">
                  Day {progress.dayOfYear} of {progress.daysInYear} · {progress.remainingDays} days left after today
                </div>
              </div>
              <div className="live-ticker">
                <div className="live-ticker-label">Current week number</div>
                <div className="live-ticker-value">
                  {week.label} <span style={{ fontSize: 17, color: 'var(--text-muted)' }}>of W{week.totalWeeks}</span>
                </div>
                <div className="live-ticker-sub">
                  {settings.weekConvention === 'iso'
                    ? `ISO week ${week.week} of ${week.totalWeeks} in ${thisYear}`
                    : `Calendar week ${week.week} of ${week.totalWeeks} in ${thisYear}`}
                </div>
              </div>
              <div className="live-ticker">
                <div className="live-ticker-label">Five years is</div>
                <div className="live-ticker-value">1,826 <span style={{ fontSize: 17, color: 'var(--text-muted)' }}>days</span></div>
                <div className="live-ticker-sub">30 seconds a day adds up to about 15 hours total</div>
              </div>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section className="section" id="how-it-works">
          <div className="container-narrow ritual-grid">
            <div>
              <h2 className="section-title">How it works</h2>
              <p className="section-lead">
                Fiveyearsbook follows the format of paper five-year diaries (like <em>Q&amp;A a Day</em>): each date of the year has space for five years of entries.
              </p>
              <div className="steps-list">
                <div className="step-item">
                  <span className="step-num">01</span>
                  <div>
                    <h3>Open today’s date</h3>
                    <p>The app opens straight to your Five-Year Log. Today’s month and day appear across five years, stacked one card per year.</p>
                  </div>
                </div>
                <div className="step-item">
                  <span className="step-num">02</span>
                  <div>
                    <h3>Write a line, or more</h3>
                    <p>One sentence is enough. If you want a prompt, there’s a question for each day of the year — the same question comes back next year. You can ignore it and write freely.</p>
                  </div>
                </div>
                <div className="step-item">
                  <span className="step-num">03</span>
                  <div>
                    <h3>Come back and compare</h3>
                    <p>On the same date next year, today’s entry is right there beside your new one. You can also fill in missed days from past years or leave notes for future dates.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="ritual-visual">
              <div className="ritual-prompt-box">
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent-text)' }}>Question for {formatMonthDay(today)}</div>
                <p className="ritual-prompt-text" style={{ fontStyle: 'normal', fontSize: 18 }}>
                  “What would today’s younger self think of your life right now?”
                </p>
              </div>
              <div className="ritual-columns">
                {[
                  ['Y1', 'That I had my own kitchen and a window looking at trees.', false],
                  ['Y2', 'A job I was nervous about, which turned out fine.', false],
                  ['Y3', 'That we thought the train trip next spring was a big deal.', false],
                  ['Y4', 'Mostly ordinary days — and I remember them better than I expected.', false],
                  ['Y5', 'Your answer for this year goes here.', true],
                ].map(([yr, body, hl]) => (
                  <div key={String(yr)} className={`ritual-col ${hl ? 'highlight' : ''}`}>
                    <span className="ritual-col-year">{yr}</span>
                    <span className="ritual-col-body">{body}</span>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 14, fontSize: 12.5, color: 'var(--text-muted)' }}>
                Same question every {formatMonthDay(today)}. Skip it whenever you prefer.
              </div>
            </div>
          </div>
        </section>

        {/* FEATURES */}
        <section className="section" id="features">
          <div className="container-narrow">
            <div className="section-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', maxWidth: 'none', gap: 20, flexWrap: 'wrap', marginBottom: 32 }}>
              <div>
                <h2 className="section-title" style={{ marginBottom: 10 }}>What’s in the app</h2>
                <p className="section-lead" style={{ fontSize: 16 }}>Built for daily writing, not for managing a system.</p>
              </div>
              <SmartLink target={appTarget('?tour=1')} className="btn btn-secondary btn-sm">
                See it in a guided tour <ArrowRight size={14} />
              </SmartLink>
            </div>

            <div className="features-grid">
              <div className="feature-card">
                <div>
                  <div className="feature-icon"><SlidersHorizontal size={20} /></div>
                  <h3>Choose your start year</h3>
                  <p>Past five years, coming five years, or any custom start year in Settings. Shift the five-year window with −5 / +5 year buttons whenever you want.</p>
                </div>
                <div className="feature-art">
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <span className="pill pill-accent pill-mono">{thisYear - 4}–{thisYear}</span>
                    <span className="pill pill-mono">{thisYear}–{thisYear + 4}</span>
                    <span className="pill pill-mono">Custom</span>
                  </div>
                </div>
              </div>

              <div className="feature-card">
                <div>
                  <div className="feature-icon"><BarChart3 size={20} /></div>
                  <h3>Streaks, weeks, and heatmaps</h3>
                  <p>Current and longest streaks, week badges from W1 to W53, percentage of the year passed, and a heatmap for the year or past 6 or 12 months.</p>
                </div>
                <div className="feature-art">
                  <div className="mini-heatmap" aria-hidden="true">
                    {Array.from({ length: 119 }, (_, i) => {
                      const l = [0, 0, 1, 0, 2, 1, 0, 3, 1, 2, 0, 4, 2, 1][(i * 7 + 3) % 14];
                      return <span key={i} className={`mini-heat-cell ${l ? 'l' + l : ''}`} />;
                    })}
                  </div>
                </div>
              </div>

              <div className="feature-card">
                <div>
                  <div className="feature-icon"><Hourglass size={20} /></div>
                  <h3>Past days and future notes</h3>
                  <p>Fill in a date you missed years ago, read everything written on a given month-day across all years, or write a note to yourself for a date five years ahead.</p>
                </div>
                <div className="feature-art" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <span className="pill">Past dates</span>
                  <span className="pill pill-accent">Future notes</span>
                </div>
              </div>

              <div className="feature-card">
                <div>
                  <div className="feature-icon"><Search size={20} /></div>
                  <h3>Search and tags</h3>
                  <p>Search every year instantly in your browser. Filter by year or tag, click #tags anywhere, and press <kbd className="kbd">/</kbd> to jump straight to search.</p>
                </div>
                <div className="feature-art" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 12 }}>
                  <span className="badge-tag">#family</span>
                  <span className="badge-tag">#work</span>
                  <span className="badge-tag">#travel</span>
                </div>
              </div>

              <div className="feature-card">
                <div>
                  <div className="feature-icon"><FileArchive size={20} /></div>
                  <h3>SQLite .zip backups</h3>
                  <p>Export a <strong>.zip containing a real SQLite database</strong> (like Actual Budget), optionally protected with a password. Import with Merge or Replace, plus JSON and Markdown exports.</p>
                </div>
                <div className="feature-art mini-zip" style={{ padding: '10px 12px', fontSize: 11.5 }}>
                  <div className="mini-zip-row header"><FileArchive size={12} /> fiveyearsbook-{today}.zip</div>
                  <div className="mini-zip-row" style={{ paddingLeft: 10 }}><Database size={12} /> fiveyearsbook.sqlite</div>
                  <div className="mini-zip-row" style={{ paddingLeft: 10 }}><ShieldCheck size={12} /> manifest.json</div>
                  <div className="mini-zip-row" style={{ paddingLeft: 10 }}><Lock size={12} /> Optional AES-256 password</div>
                </div>
              </div>

              <div className="feature-card">
                <div>
                  <div className="feature-icon">{resolvedTheme === 'dark' ? <Moon size={20} /> : <Sun size={20} />}</div>
                  <h3>Six themes, light and dark</h3>
                  <p>Pick Teal, Indigo, Forest, Plum, Burgundy, or Ink in light or dark mode. Soft warm paper and warm charcoal backgrounds — not pure white or black.</p>
                </div>
                <div className="feature-art" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {ACCENT_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setAccent(t.id)}
                      title={`Try ${t.label}`}
                      aria-label={`Try ${t.label} theme`}
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: '50%',
                        background: t.swatch,
                        border: appearance.accent === t.id ? '2.5px solid var(--text)' : '2px solid transparent',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* PRIVACY */}
        <section className="section" id="privacy" style={{ borderTop: 'none', paddingTop: 24 }}>
          <div className="container-narrow">
            <div className="ownership-band">
              <div className="ownership-grid">
                <div>
                  <h2>Your entries stay on your device.</h2>
                  <p>
                    Fiveyearsbook stores your journal in a SQLite database inside your browser. There is no account and no Fiveyearsbook server holding your entries. Because there is no cloud copy, you should export backups regularly — if you lose your browser data, we can’t restore it for you.
                  </p>
                  <ul className="ownership-list">
                    <li><Check size={16} /> <span><strong>Open source (MIT)</strong> — read every line on GitHub.</span></li>
                    <li><Check size={16} /> <span><strong>Standard SQLite files</strong> — open your backups with <code>sqlite3</code> or DB Browser.</span></li>
                    <li><Check size={16} /> <span><strong>Optional password encryption</strong> — AES-256-GCM on exported backups.</span></li>
                    <li><Check size={16} /> <span><strong>Safety snapshots</strong> — 20 local snapshots, with one saved automatically before every import or erase.</span></li>
                  </ul>
                </div>
                <div className="code-window">
                  <div className="code-window-bar">
                    <NotebookPen size={13} />
                    <span>terminal — check your own backup</span>
                  </div>
                  <pre>
                    <code>
                      <span className="code-comment"># Unzip a Fiveyearsbook backup</span>{'\n'}
                      <span className="code-cmd">$</span> unzip fiveyearsbook-{today}.zip{'\n\n'}
                      <span className="code-comment"># Read it with standard SQLite</span>{'\n'}
                      <span className="code-cmd">$</span> sqlite3 fiveyearsbook.sqlite \{'\n'}
                      {'  '}"SELECT date, content FROM entries LIMIT 3;"{'\n\n'}
                      <span className="code-comment"># Check file integrity</span>{'\n'}
                      <span className="code-cmd">$</span> sqlite3 fiveyearsbook.sqlite "PRAGMA integrity_check;"{'\n'}
                      ok{'\n'}
                    </code>
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SHORTCUTS */}
        <section className="section" id="shortcuts">
          <div className="container-narrow ritual-grid" style={{ alignItems: 'start' }}>
            <div>
              <h2 className="section-title">Keyboard shortcuts</h2>
              <p className="section-lead" style={{ fontSize: 16 }}>
                Optional — everything in Fiveyearsbook also works with a mouse or touch. Inside the app, press <kbd className="kbd">?</kbd> at any time to open the shortcuts list.
              </p>
              <p style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.7, marginTop: 16 }}>
                You can also start a guided tour from the homepage, from the sidebar (<em>Take a tour</em>), or from Settings.
              </p>
              <div style={{ marginTop: 22, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <SmartLink target={appTarget('?tour=1')} className="btn btn-primary">
                  Start the tour <ArrowRight size={15} />
                </SmartLink>
                <SmartLink target={appTarget()} className="btn btn-secondary">
                  Open app
                </SmartLink>
              </div>
            </div>
            <div className="shortcut-home-card">
              <ShortcutsList />
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="final-cta">
          <h2>Start with today’s date.</h2>
          <p>One sentence today gives your future self something to read.</p>
          <div className="hero-ctas" style={{ justifyContent: 'center' }}>
            <SmartLink target={appTarget()} className="btn btn-primary btn-lg">
              Open the app <ArrowRight size={17} />
            </SmartLink>
            <SmartLink target={appTarget('?tour=1')} className="btn btn-secondary btn-lg">
              Take a tour
            </SmartLink>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container-narrow">
          <div className="footer-grid">
            <div className="footer-col">
              <LogoWordmark />
              <p style={{ marginTop: 14, maxWidth: 270, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                A five-year journal that runs in your browser. Free, open source, and local-first.
              </p>
            </div>
            <div className="footer-col">
              <h4>App</h4>
              <ul>
                <li><AppLink to="">Five-Year Log</AppLink></li>
                <li><AppLink to="/calendar">Calendar &amp; heatmap</AppLink></li>
                <li><AppLink to="/insights">Insights</AppLink></li>
                <li><AppLink to="/settings">Backups &amp; settings</AppLink></li>
              </ul>
            </div>
            <div className="footer-col">
              <h4>Docs</h4>
              <ul>
                <li><SmartLink target={docsTarget()}>Documentation</SmartLink></li>
                <li><SmartLink target={docsTarget('05-backups-and-data')}>SQLite backup format</SmartLink></li>
                <li><SmartLink target={docsTarget('06-privacy-and-security')}>Security model</SmartLink></li>
                <li><SmartLink target={docsTarget('02-getting-started')}>Shortcuts &amp; guide</SmartLink></li>
              </ul>
            </div>
            <div className="footer-col">
              <h4>Source code</h4>
              <ul>
                <li>
                  <a href={GITHUB_URL} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <GithubIcon size={14} /> estif34/fiveyearsbook
                  </a>
                </li>
                <li><a href={`${GITHUB_URL}/issues`} target="_blank" rel="noreferrer">Report an issue</a></li>
                <li><a href={`${GITHUB_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer">MIT License</a></li>
              </ul>
            </div>
          </div>
          <div className="footer-bottom">
            <span>© {thisYear} Fiveyearsbook. MIT License.</span>
            <span>{resolvedTheme === 'dark' ? 'Dark mode' : 'Light mode'} · Local-first · No tracking</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
