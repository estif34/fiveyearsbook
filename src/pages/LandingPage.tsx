import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  Check,
  Columns3,
  Database,
  FileArchive,
  Hourglass,
  Lock,
  Moon,
  NotebookPen,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { LogoWordmark, ThemeToggle } from '../components/Logo';
import { GithubIcon } from '../components/GithubIcon';
import { useTheme } from '../context/ThemeContext';
import { useJournal } from '../context/JournalContext';
import { useToast } from '../context/ToastContext';
import {
  diffDays,
  formatMonthDay,
  getISOWeek,
  getWeekInfo,
  getYearProgress,
  monthDayOf,
  todayKey,
  yearOf,
} from '../lib/date';
import { appHref, appTarget, docsTarget, GITHUB_URL } from '../lib/urls';
import type { JournalSettings } from '../lib/types';

const SAMPLE_SPREAD = [
  { offset: -4, text: 'Moved into the second-floor apartment. Boxes everywhere, but from the window I can finally see trees.' },
  { offset: -3, text: 'Started the new job. Still nervous in meetings, though I already know more than I think.' },
  { offset: -2, text: 'Walked along the river after dinner and booked train tickets for spring before bed.' },
  { offset: -1, text: 'Made pasta and called an old friend. Life feels less urgent than it used to.' },
  { offset: 0, text: 'Today, right here — what happened that you want to remember?' },
];

const PERSPECTIVE_LINES: Record<number, string> = {
  [-5]: 'Five years ago has already happened — yet if I asked you about an ordinary week back then, you could almost taste it. Five years is not as far away as it sounds.',
  [-4]: 'Four years ago, a different season of your life was normal. People change jobs, cities, and minds faster than they expect.',
  [-3]: 'Three years ago you had worries that have since faded or been solved. Today’s heavy things may become next year’s footnote.',
  [-2]: 'Two years ago feels recent — and two years from now will arrive just as quickly.',
  [-1]: 'Last year you were already becoming who you are today. A single sentence from then can bring the whole year rushing back.',
  [0]: 'You are standing in the exact middle of ten years: five behind you, five ahead. Today is the hinge between them.',
  [1]: 'In one year from today, you will want to remember something small about right now. You just don’t know which detail yet.',
  [2]: 'Two years from today is as close to you now as the day two years ago. Someone you love will say something you’ll want to remember.',
  [3]: 'Three years ahead, today will feel like a different life — or the foundation of it. Write a line so you can find your way back.',
  [4]: 'Four years from now, who will be sitting next to you? What will you have built, and what will have surprised you?',
  [5]: 'Five years from now is just as close as five years ago. Your future self is waiting to hear from you.',
};

function SmartLink({ target, children, className, onClick }: { target: { href: string; external: boolean }; children: React.ReactNode; className?: string; onClick?: () => void }) {
  if (target.external) {
    return (
      <a href={target.href} className={className} onClick={onClick}>
        {children}
      </a>
    );
  }
  return (
    <Link to={target.href} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}

export function LandingPage() {
  const navigate = useNavigate();
  const { appearance, resolvedTheme } = useTheme();
  const { ready, saveEntry, saveNow, settings, getEntriesForDate } = useJournal();
  const { toast } = useToast();

  const now = useMemo(() => new Date(), []);
  const thisYear = now.getFullYear();
  const today = todayKey(now);
  const mmdd = monthDayOf(today);
  const week = getWeekInfo(today, settings.weekConvention || 'iso', settings.weekStart || 'monday');
  const progress = getYearProgress(thisYear, now);

  const [selectedOffset, setSelectedOffset] = useState(0);
  const [activeRow, setActiveRow] = useState(4);
  const [firstLine, setFirstLine] = useState('');
  const [savingFirst, setSavingFirst] = useState(false);

  const spreadYears = [thisYear - 4, thisYear - 3, thisYear - 2, thisYear - 1, thisYear];

  const targetDateForOffset = (offset: number) => {
    const year = thisYear + offset;
    const candidate = `${year}-${mmdd}`;
    const test = new Date(year, Number(mmdd.slice(0, 2)) - 1, Number(mmdd.slice(3)));
    return test.getDate() !== Number(mmdd.slice(3)) ? `${year}-02-28` : candidate;
  };

  const selectedYear = thisYear + selectedOffset;
  const selectedDateKey = targetDateForOffset(selectedOffset);
  const daysDiff = Math.abs(diffDays(selectedDateKey, today));

  const handleKeepFirstLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firstLine.trim()) {
      navigate(appHref());
      return;
    }
    if (!ready) {
      toast('Finishing local database setup — one moment…', 'info');
      return;
    }
    setSavingFirst(true);
    try {
      const existing = getEntriesForDate(today);
      saveEntry({ date: today, content: firstLine.trim() });
      await saveNow();
      toast(existing.length ? 'Added to today’s page in your journal.' : 'Your first page is saved in Fiveyearsbook.', 'success');
      navigate(appHref(`?date=${today}`));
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
          <a href={window.location.hostname.startsWith('app.') ? 'https://fiveyearsbook.com/' : '#'} className="brand-home" onClick={(e) => {
            if (!window.location.hostname.startsWith('app.')) {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }
          }}>
            <LogoWordmark />
          </a>
          <nav className="landing-links" aria-label="Main sections">
            <a href="#perspective">Perspective</a>
            <a href="#ritual">The ritual</a>
            <a href="#features">Why Fiveyearsbook</a>
            <a href="#ownership">Privacy & backups</a>
            <SmartLink target={docsTarget()}>Docs</SmartLink>
          </nav>
          <div className="landing-nav-actions">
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
              <div className="hero-eyebrow">
                <BookOpen size={14} />
                The five-year memory book, thoughtfully digital
              </div>
              <h1 className="hero-title">
                Five years pass quietly. <em>Read them all on one page.</em>
              </h1>
              <p className="hero-subtitle">
                A classic five-year diary asks one gentle question: <em>what happened on this day?</em> Fiveyearsbook puts five years side by side for every date — so a thirty-second note tonight becomes a conversation with yourself for years to come.
              </p>
              <div className="hero-ctas">
                <SmartLink target={appTarget()} className="btn btn-primary btn-lg">
                  Start your five-year log
                  <ArrowRight size={17} />
                </SmartLink>
                <a href="#perspective" className="btn btn-secondary btn-lg">
                  See where time stands
                </a>
              </div>
              <div className="hero-trust">
                <span><Check size={13} /> Free & open source</span>
                <span><Check size={13} /> Local-first — no account</span>
                <span><Check size={13} /> SQLite .zip backups</span>
              </div>
            </div>

            <div>
              <div className="spread-card" aria-label="Interactive five-year spread preview">
                <div className="spread-top">
                  <div className="spread-date">{formatMonthDay(today)}</div>
                  <span className="spread-week-badge">{week.label} · Five years</span>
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
                  <label htmlFor="first-line-input">Your {thisYear} line · try it right here</label>
                  <input
                    id="first-line-input"
                    value={firstLine}
                    onChange={(e) => setFirstLine(e.target.value)}
                    placeholder={`What do you want to remember about ${formatMonthDay(today)}?`}
                    maxLength={400}
                  />
                  <div className="spread-composer-footer">
                    <span className="spread-composer-hint">Saved on this device — never uploaded</span>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={savingFirst}>
                      {firstLine.trim() ? 'Keep this page' : 'Open journal'}
                      <ArrowRight size={13} />
                    </button>
                  </div>
                </form>
              </div>
              <p className="spread-caption">
                {thisYear - 4} to {thisYear} — five answers to the same day, stacked like pages of a real book.
              </p>
            </div>
          </div>
        </section>

        {/* TIME PERSPECTIVE */}
        <section className="section" id="perspective">
          <div className="container-narrow">
            <div className="eyebrow" style={{ textAlign: 'center' }}>The five-year perspective</div>
            <h2 className="perspective-statement">
              <span className="perspective-year">{thisYear - 5}</span> is as far behind you as{' '}
              <span className="perspective-year">{thisYear + 5}</span> is ahead.
            </h2>
            <p className="perspective-sub">
              Ten years sounds like a lifetime. Yet five years ago already happened — and five years from today is the exact same distance. Time doesn’t ask permission; it just quietly becomes memory.
            </p>

            <div className="timeline-card">
              <div className="timeline-track-wrap">
                <div className="timeline-axis" />
                <div className="timeline-ticks" role="group" aria-label="Ten-year timeline">
                  {Array.from({ length: 11 }, (_, i) => i - 5).map((offset) => {
                    const year = thisYear + offset;
                    const isSelected = selectedOffset === offset;
                    const isNow = offset === 0;
                    return (
                      <button
                        key={year}
                        type="button"
                        className={`timeline-tick ${isSelected ? 'selected' : ''} ${isNow ? 'is-now' : ''}`}
                        onClick={() => setSelectedOffset(offset)}
                        aria-pressed={isSelected}
                        aria-label={`Year ${year}`}
                      >
                        <span className="timeline-dot" />
                        <span className="timeline-year-label">{year}</span>
                        <span className="timeline-now-tag">{isNow ? 'Now' : ''}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="timeline-detail">
                <div>
                  <div className="timeline-detail-kicker">
                    {selectedOffset === 0
                      ? `TODAY · ${formatMonthDay(today).toUpperCase()} · ${yearOf(today)}`
                      : selectedOffset < 0
                        ? `${daysDiff.toLocaleString()} DAYS AGO · ${formatMonthDay(selectedDateKey).toUpperCase()} ${selectedYear}`
                        : `IN ${daysDiff.toLocaleString()} DAYS · ${formatMonthDay(selectedDateKey).toUpperCase()} ${selectedYear}`}
                  </div>
                  <p className="timeline-detail-text">{PERSPECTIVE_LINES[selectedOffset]}</p>
                </div>
                <SmartLink
                  target={appTarget(`?date=${selectedDateKey}`)}
                  className={`btn ${selectedOffset === 0 ? 'btn-primary' : 'btn-secondary'}`}
                >
                  {selectedOffset < 0
                    ? `Reflect on ${selectedYear}`
                    : selectedOffset > 0
                      ? `Write to your ${selectedYear} self`
                      : `Write for today`}
                  <ArrowRight size={15} />
                </SmartLink>
              </div>
            </div>

            <div className="live-tickers">
              <div className="live-ticker">
                <div className="live-ticker-label">This year has already gone</div>
                <div className="live-ticker-value">{progress.percent.toFixed(2)}%</div>
                <div className="live-ticker-sub">
                  Day {progress.dayOfYear} of {progress.daysInYear} · {progress.remainingDays} days left after today
                </div>
              </div>
              <div className="live-ticker">
                <div className="live-ticker-label">Where you are in the week count</div>
                <div className="live-ticker-value">
                  {week.label} <span style={{ fontSize: 17, color: 'var(--text-muted)' }}>of W{week.totalWeeks}</span>
                </div>
                <div className="live-ticker-sub">
                  {settings.weekConvention === 'iso'
                    ? `ISO week ${week.week} (${getISOWeek(today).weeksInYear}-week year)`
                    : `Calendar week ${week.week} of ${week.totalWeeks}`}
                </div>
              </div>
              <div className="live-ticker">
                <div className="live-ticker-label">What five years really is</div>
                <div className="live-ticker-value">1,825 <span style={{ fontSize: 17, color: 'var(--text-muted)' }}>pages</span></div>
                <div className="live-ticker-sub">At 30 seconds a day, five years costs ~15 hours total</div>
              </div>
            </div>
          </div>
        </section>

        {/* THE RITUAL */}
        <section className="section" id="ritual">
          <div className="container-narrow ritual-grid">
            <div>
              <div className="eyebrow">How a five-year diary works</div>
              <h2 className="section-title">
                One date. Five columns. <em>A whole life in perspective.</em>
              </h2>
              <p className="section-lead">
                Born from the beloved paper five-year memory books and <em>Q&amp;A a Day</em> journals, this method trades blank-page pressure for something much gentler: a small box for today, and the voices of your past selves beside it.
              </p>
              <div className="steps-list">
                <div className="step-item">
                  <span className="step-num">01</span>
                  <div>
                    <h3>Open today’s page</h3>
                    <p>Fiveyearsbook opens straight into your five-year log — today highlighted, past years beside it, coming years ready when you are.</p>
                  </div>
                </div>
                <div className="step-item">
                  <span className="step-num">02</span>
                  <div>
                    <h3>Write a line, or lose track of time</h3>
                    <p>Answer the recurring daily question, jot one honest sentence, or write three pages. Add tags, a mood, or nothing at all. Autosave handles the rest.</p>
                  </div>
                </div>
                <div className="step-item">
                  <span className="step-num">03</span>
                  <div>
                    <h3>Watch the years rhyme</h3>
                    <p>Next year on this exact date, today’s words greet you at the top. You’ll notice patterns no single year could show you.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="ritual-visual">
              <div className="ritual-prompt-box">
                <div className="eyebrow">Daily question · returns every {formatMonthDay(today)}</div>
                <p className="ritual-prompt-text">“What is something ordinary today that you might miss someday?”</p>
              </div>
              <div className="ritual-columns">
                {[
                  ['Y1', 'I would miss this small kitchen and how loud the kettle is.', false],
                  ['Y2', 'Still here. Kettle broke and got replaced — I missed the old sound.', false],
                  ['Y3', 'Morning light on the floor at 7:40. The dog sleeping through it.', false],
                  ['Y4', 'We live somewhere else now. I do miss that noisy kettle.', false],
                  ['Y5', 'Your turn — keep it short or write a page.', true],
                ].map(([yr, body, hl]) => (
                  <div key={String(yr)} className={`ritual-col ${hl ? 'highlight' : ''}`}>
                    <span className="ritual-col-year">{yr}</span>
                    <span className="ritual-col-body">{body}</span>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 18, fontSize: 12, color: 'var(--text-muted)' }}>
                <span>366 questions included — or write your own</span>
                <span>Freeform always welcome</span>
              </div>
            </div>
          </div>
        </section>

        {/* FEATURES */}
        <section className="section" id="features">
          <div className="container-narrow">
            <div className="section-head">
              <div className="eyebrow">Built like a real product</div>
              <h2 className="section-title">
                Minimal on the surface. <em>Thoughtful underneath.</em>
              </h2>
              <p className="section-lead">
                Everything a paper five-year journal does well — and the things paper always wished it could do.
              </p>
            </div>

            <div className="features-grid">
              <div className="feature-card">
                <div>
                  <div className="feature-icon"><Columns3 size={20} /></div>
                  <h3>A five-year log that bends to your life</h3>
                  <p>Past five years ending this year, the next five starting now, complete past years, or any custom start year. Shift windows with one click — the main page is always your five-year spread.</p>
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
                  <div className="feature-icon"><TrendingUp size={20} /></div>
                  <h3>Reflection analytics that mean something</h3>
                  <p>Current & longest streaks, week badges from W1 to W52 or W53, exact year progress, and a GitHub-style heatmap for the calendar year or past 6/12 months.</p>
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
                  <h3>Past, present &amp; future on equal footing</h3>
                  <p>Fill in forgotten days from 2019, revisit what happened on this day across all years, or write notes and time capsules to your self in 2031.</p>
                </div>
                <div className="feature-art" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <span className="pill"><CalendarDays size={12} /> Past days</span>
                  <span className="pill pill-accent"><Sparkles size={12} /> Future notes</span>
                </div>
              </div>

              <div className="feature-card wide">
                <div>
                  <div className="feature-icon"><FileArchive size={20} /></div>
                  <h3>Backups you can hold in your hand — Actual Budget style</h3>
                  <p>
                    Export a <strong>.zip containing a real SQLite database</strong> plus a checksummed manifest, optionally protected with AES-256 password encryption. Import back with preview and smart merge, or export human-readable Markdown and JSON. Automatic local snapshots protect you before every destructive action.
                  </p>
                </div>
                <div className="feature-art mini-zip">
                  <div className="mini-zip-row header"><FileArchive size={13} /> fiveyearsbook-{today}.zip</div>
                  <div className="mini-zip-row" style={{ paddingLeft: 12 }}><Database size={13} /> fiveyearsbook.sqlite <span style={{ color: 'var(--text-muted)' }}>— standard SQLite 3</span></div>
                  <div className="mini-zip-row" style={{ paddingLeft: 12 }}><ShieldCheck size={13} /> manifest.json <span style={{ color: 'var(--text-muted)' }}>— SHA-256 verified</span></div>
                  <div className="mini-zip-row" style={{ paddingLeft: 12 }}><Lock size={13} /> AES-256-GCM <span style={{ color: 'var(--text-muted)' }}>— optional password</span></div>
                </div>
              </div>

              <div className="feature-card">
                <div>
                  <div className="feature-icon">{appearance.mode === 'dark' || resolvedTheme === 'dark' ? <Moon size={20} /> : <Sun size={20} />}</div>
                  <h3>Warm light &amp; calm dark</h3>
                  <p>Paper-inspired cream by day, soft warm ink by night — never blinding white, never pure black. Pick your accent and reading size.</p>
                </div>
                <div className="feature-art mini-swatches">
                  <div className="swatch-box light">
                    Light
                    <div className="swatch-bar" />
                  </div>
                  <div className="swatch-box dark">
                    Dark
                    <div className="swatch-bar" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* OWNERSHIP */}
        <section className="section" id="ownership" style={{ borderTop: 'none', paddingTop: 24 }}>
          <div className="container-narrow">
            <div className="ownership-band">
              <div className="ownership-grid">
                <div>
                  <div className="eyebrow">Private by architecture, not by promise</div>
                  <h2>Your diary lives on your device. Not on our servers.</h2>
                  <p>
                    There is no Fiveyearsbook cloud account and no server database holding your memories. Your journal is stored locally in a genuine SQLite database and never leaves your browser unless <em>you</em> export it.
                  </p>
                  <ul className="ownership-list">
                    <li><Check size={16} /> <span><strong>Open source (MIT)</strong> — read every line and verify how your data is handled.</span></li>
                    <li><Check size={16} /> <span><strong>Zero lock-in</strong> — your export opens in any SQLite viewer, forever.</span></li>
                    <li><Check size={16} /> <span><strong>Optional password encryption</strong> — AES-256-GCM with PBKDF2 key derivation on exported backups.</span></li>
                    <li><Check size={16} /> <span><strong>Honest about local-first</strong> — we remind you to keep offline .zip backups, and keep 20 rolling local snapshots automatically.</span></li>
                  </ul>
                </div>
                <div className="code-window">
                  <div className="code-window-bar">
                    <NotebookPen size={13} />
                    <span>terminal — verify your own backup</span>
                  </div>
                  <pre>
                    <code>
                      <span className="code-comment"># Unzip your Fiveyearsbook backup</span>{'\n'}
                      <span className="code-cmd">$</span> unzip fiveyearsbook-{today}.zip{'\n\n'}
                      <span className="code-comment"># Read your entries with standard SQLite</span>{'\n'}
                      <span className="code-cmd">$</span> sqlite3 fiveyearsbook.sqlite \{'\n'}
                      {'  '}"SELECT date, content FROM entries LIMIT 3;"{'\n\n'}
                      <span className="code-comment"># Verify file integrity yourself</span>{'\n'}
                      <span className="code-cmd">$</span> sqlite3 fiveyearsbook.sqlite "PRAGMA integrity_check;"{'\n'}
                      ok{'\n'}
                    </code>
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FINAL CTA */}
        <section className="final-cta">
          <div className="eyebrow" style={{ marginBottom: 14 }}>{thisYear + 5} is closer than it looks</div>
          <h2>
            Start page one <em>today.</em>
          </h2>
          <p>Five years from now, on this exact date, imagine opening Fiveyearsbook and meeting yourself here.</p>
          <div className="hero-ctas" style={{ justifyContent: 'center' }}>
            <SmartLink target={appTarget()} className="btn btn-primary btn-lg">
              Open your Five-Year Log <ArrowRight size={17} />
            </SmartLink>
            <SmartLink target={docsTarget()} className="btn btn-ghost btn-lg">
              Read the documentation
            </SmartLink>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container-narrow">
          <div className="footer-grid">
            <div className="footer-col">
              <LogoWordmark />
              <p style={{ marginTop: 14, maxWidth: 280, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                A quiet, local-first five-year journal. Five years of your life, on one page.
              </p>
            </div>
            <div className="footer-col">
              <h4>Product</h4>
              <ul>
                <li><SmartLink target={appTarget()}>Open the app</SmartLink></li>
                <li><SmartLink target={appTarget()}>Five-Year Log</SmartLink></li>
                <li><SmartLink target={appTarget('/insights')}>Reflection analytics</SmartLink></li>
                <li><SmartLink target={appTarget('/settings')}>Backups &amp; settings</SmartLink></li>
              </ul>
            </div>
            <div className="footer-col">
              <h4>Resources</h4>
              <ul>
                <li><SmartLink target={docsTarget()}>Documentation (DOCS)</SmartLink></li>
                <li><SmartLink target={docsTarget('07-architecture')}>Architecture</SmartLink></li>
                <li><SmartLink target={docsTarget('05-backups-and-data')}>SQLite data format</SmartLink></li>
                <li><SmartLink target={docsTarget('06-privacy-and-security')}>Security model</SmartLink></li>
              </ul>
            </div>
            <div className="footer-col">
              <h4>Open source</h4>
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
            <span>© {thisYear} Fiveyearsbook. Crafted for the long now.</span>
            <span>{appearance.mode === 'system' ? 'Following system theme' : resolvedTheme === 'dark' ? 'Warm Ink dark mode' : 'Warm Paper light mode'} · Local-first · Zero tracking</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
