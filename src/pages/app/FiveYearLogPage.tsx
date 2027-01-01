import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Columns3,
  Hourglass,
  PenLine,
  Plus,
  RotateCcw,
  Rows3,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { useJournal } from '../../context/JournalContext';
import {
  addDays,
  computeSpan,
  dayOfYear,
  daysInYear,
  diffDays,
  formatFullDate,
  formatMonthDay,
  formatShortDate,
  formatWeekday,
  getWeekInfo,
  isValidDateKey,
  makeDateKey,
  monthDayOf,
  parseDateKey,
  todayKey,
  yearOf,
} from '../../lib/date';
import { getPromptForDate } from '../../lib/prompts';
import { sortEntriesNewestFirst } from '../../lib/entryOrder';
import { computeSpanProgress } from '../../lib/stats';
import { EntryCard } from '../../components/EntryCard';
import { EntryEditor } from '../../components/EntryEditor';
import { AppLink } from '../../components/AppLink';
import { LogDatePicker } from '../../components/LogDatePicker';
import { appTarget } from '../../lib/urls';
import { useAppBasePath } from '../../context/AppBaseContext';
import type { JournalEntry } from '../../lib/types';

const LAYOUT_KEY = 'fyb.logLayout.v1';

export function FiveYearLogPage() {
  const { entries, settings, getEntriesForDate } = useJournal();
  const [searchParams, setSearchParams] = useSearchParams();

  const today = todayKey();
  const thisYear = yearOf(today);

  const initialDate = useMemo(() => {
    const param = searchParams.get('date');
    return param && isValidDateKey(param) ? param : today;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [selectedDate, setSelectedDateState] = useState(initialDate);
  const [spanOffset, setSpanOffset] = useState(0);
  const [layout, setLayout] = useState<'columns' | 'stack'>(() => {
    try {
      const saved = localStorage.getItem(LAYOUT_KEY);
      if (saved === 'columns' || saved === 'stack') return saved;
    } catch { /* ignore */ }
    // Stack is the primary default layout: one clean writing column per year, top to bottom.
    return 'stack';
  });
  const [promptDismissed, setPromptDismissed] = useState(false);
  const [openDates, setOpenDates] = useState<Map<string, string | null>>(() => new Map());
  const navigate = useNavigate();
  const locationKey = useLocation().key;
  const appBaseOverride = useAppBasePath();
  const editorRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const quickComposerRef = useRef<HTMLDivElement>(null);
  const quickTriggerRef = useRef<HTMLButtonElement>(null);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickEpoch, setQuickEpoch] = useState(0);
  const [quickPromptText, setQuickPromptText] = useState<string | null>(null);
  const [quickPromptNonce, setQuickPromptNonce] = useState(0);
  const [quickSavedTick, setQuickSavedTick] = useState(false);

  const writeParam = searchParams.get('write');

  // React to URL ?date= changes (e.g. from search results or heatmap clicks while already mounted).
  useEffect(() => {
    const param = searchParams.get('date');
    if (param && isValidDateKey(param) && param !== selectedDate) {
      setSelectedDateState(param);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Handle ?write=1 (e.g. coming from landing page "Write to your 2031 self").
  useEffect(() => {
    if (writeParam === '1') {
      const md = monthDayOf(selectedDate);
      const targetYear = yearOf(selectedDate);
      if (!baseYears().includes(targetYear)) {
        // If requested year is outside current window, adjust span offset so it's visible.
        const offsetYears = Math.floor((targetYear - baseStartYear()) / 5) * 5;
        setSpanOffset(offsetYears);
      }
      setOpenDates((prev) => {
        const next = new Map(prev);
        if (!next.has(selectedDate)) next.set(selectedDate, prompt?.text ?? null);
        return next;
      });
      setTimeout(() => {
        const el = editorRefs.current.get(selectedDate);
        el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [writeParam, selectedDate]);

  // Reset span offset only when user changes start-year preference in settings (never on mount).
  const prevSpanPrefsRef = useRef({ preset: settings.spanPreset, custom: settings.customStartYear });
  useEffect(() => {
    if (prevSpanPrefsRef.current.preset !== settings.spanPreset || prevSpanPrefsRef.current.custom !== settings.customStartYear) {
      prevSpanPrefsRef.current = { preset: settings.spanPreset, custom: settings.customStartYear };
      setSpanOffset(0);
    }
  }, [settings.spanPreset, settings.customStartYear]);

  const baseSpan = computeSpan(settings.spanPreset, settings.customStartYear);
  function baseStartYear() {
    return computeSpan(settings.spanPreset, settings.customStartYear).startYear;
  }
  function baseYears() {
    return computeSpan(settings.spanPreset, settings.customStartYear).years;
  }

  const viewStartYear = baseSpan.startYear + spanOffset;
  const years = [0, 1, 2, 3, 4].map((i) => viewStartYear + i);

  // Keep selectedDate's year visible inside the five cards. Heatmap/calendar/search clicks often
  // jump to a year outside the current span (e.g. 2023 while viewing 2027–2031) — shift the window
  // in 5-year blocks so that exact date's year card is rendered immediately.
  const targetYearForDate = yearOf(selectedDate);
  // Runs only when selectedDate/base preset changes or router navigation occurs — NEVER when the
  // user clicks −5/+5 years temporary span buttons (those intentionally view other windows).
  useEffect(() => {
    if (targetYearForDate < viewStartYear || targetYearForDate > viewStartYear + 4) {
      setSpanOffset(Math.floor((targetYearForDate - baseSpan.startYear) / 5) * 5);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, targetYearForDate, baseSpan.startYear, locationKey]);

  // Highlight and bring the exact year column into view whenever opened via ?date= (heatmap,
  // calendar, search, or direct deep link). Never fires when no ?date= param is present.
  const [flashTargetDate, setFlashTargetDate] = useState<string | null>(null);
  useEffect(() => {
    const p = searchParams.get('date');
    if (!p || !isValidDateKey(p)) return;
    setFlashTargetDate(p);
    const scrollTimer = window.setTimeout(() => {
      const col = document.querySelector(`.year-column[data-target-date="${p}"]`);
      col?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
    const clearTimer = window.setTimeout(() => setFlashTargetDate(null), 2400);
    return () => {
      window.clearTimeout(scrollTimer);
      window.clearTimeout(clearTimer);
    };
  }, [searchParams, locationKey]);

  const monthDay = monthDayOf(selectedDate);
  const monthDayLabel = formatMonthDay(selectedDate);
  const week = getWeekInfo(selectedDate, settings.weekConvention, settings.weekStart);
  const doy = dayOfYear(selectedDate);
  const diy = daysInYear(yearOf(selectedDate));
  const prompt = getPromptForDate(selectedDate, settings.promptMode, settings.customPrompts);

  const spanProgress = computeSpanProgress(viewStartYear, entries, today);

  const setSelectedDate = (next: string, push = true) => {
    if (!isValidDateKey(next)) return;
    setSelectedDateState(next);
    const params = new URLSearchParams();
    params.set('date', next);
    setSearchParams(params, { replace: !push });
  };

  const changeLayout = (next: 'columns' | 'stack') => {
    setLayout(next);
    try { localStorage.setItem(LAYOUT_KEY, next); } catch { /* ignore */ }
  };

  const openQuickComposer = () => {
    // One click opens today's top editor and closes today's inline editor so only one is active.
    closeEditorFor(today);
    setQuickOpen(true);
  };

  const closeQuickComposer = () => {
    setQuickOpen(false);
    setQuickPromptText(null);
    window.setTimeout(() => quickTriggerRef.current?.focus({ preventScroll: true }), 20);
  };

  const handleQuickSaved = () => {
    setQuickPromptText(null);
    setQuickEpoch((n) => n + 1);
    setQuickOpen(false);
    setQuickSavedTick(true);
    window.setTimeout(() => setQuickSavedTick(false), 3200);
    window.setTimeout(() => quickTriggerRef.current?.focus({ preventScroll: true }), 20);
  };

  const openEditorFor = (dateKey: string, withPrompt: boolean) => {
    setOpenDates((prev) => {
      const next = new Map(prev);
      next.set(dateKey, withPrompt && prompt ? prompt.text : null);
      return next;
    });
  };

  const closeEditorFor = (dateKey: string) => {
    setOpenDates((prev) => {
      const next = new Map(prev);
      next.delete(dateKey);
      return next;
    });
  };

  // Five-Year Log keyboard shortcuts: T = today, [ = previous day, ] = next day.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (e.key === 't' || e.key === 'T') {
        e.preventDefault();
        setSelectedDate(today);
      } else if (e.key === '[') {
        e.preventDefault();
        setSelectedDate(addDays(selectedDate, -1));
      } else if (e.key === ']') {
        e.preventDefault();
        setSelectedDate(addDays(selectedDate, 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, today, searchParams]);

  const relativeDayLabel = () => {
    const diff = diffDays(selectedDate, today);
    if (diff === 0) return 'Today';
    if (diff === -1) return 'Yesterday';
    if (diff === 1) return 'Tomorrow';
    return `${formatWeekday(selectedDate, true)} · ${formatShortDate(selectedDate)}, ${yearOf(selectedDate)}`;
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Five-Year Log</h1>
          <p className="page-subtitle">
            {monthDayLabel} · one date, five years.
          </p>
        </div>
        <div className="page-head-actions">
          <AppLink to="/settings" className="btn btn-ghost btn-sm">
            <SlidersHorizontal size={14} /> Change start year
          </AppLink>
        </div>
      </div>

      <div className="log-toolbar">
        <div className="log-date-nav">
          <button type="button" className="icon-btn" onClick={() => setSelectedDate(addDays(selectedDate, -1))} aria-label="Previous day" title="Previous day">
            <ChevronLeft size={20} />
          </button>
          <LogDatePicker
            dateKey={selectedDate}
            today={today}
            onSelectDate={(date, openEditor) => {
              if (openEditor) {
                if (appBaseOverride) {
                  navigate(`${appBaseOverride}?date=${date}&write=1`);
                  return;
                }
                const rootHref = appTarget('').href;
                const t = appTarget('').external ? { href: `${rootHref}?date=${date}&write=1`, external: true } : { href: `${rootHref}?date=${date}&write=1`, external: false };
                if (t.external) window.location.href = t.href;
                else navigate(t.href);
              } else {
                setSelectedDate(date);
              }
            }}
          />
          <button type="button" className="icon-btn" onClick={() => setSelectedDate(addDays(selectedDate, 1))} aria-label="Next day" title="Next day">
            <ChevronRight size={20} />
          </button>
          {selectedDate !== today && (
            <button type="button" className="btn btn-subtle btn-sm" onClick={() => { setSpanOffset(0); setSelectedDate(today); }} style={{ marginLeft: 6 }}>
              Today
            </button>
          )}
        </div>

        <div className="log-meta-pills">
          <span className="pill pill-accent pill-mono" title={week.convention === 'iso' ? `ISO-8601 week ${week.week} of ${week.totalWeeks}` : `Calendar week ${week.week} of ${week.totalWeeks}`}>
            {week.label}
          </span>
          <span className="pill pill-mono" title={`Day ${doy} of ${diy} in ${yearOf(selectedDate)}`}>
            {relativeDayLabel() === 'Today' || relativeDayLabel() === 'Yesterday' || relativeDayLabel() === 'Tomorrow' ? relativeDayLabel() : `Day ${doy}/${diy}`}
          </span>
          <div className="segmented" role="group" aria-label="Log layout">
            <button type="button" className={layout === 'stack' ? 'active' : ''} onClick={() => changeLayout('stack')} title="Stacked year rows (default)">
              <Rows3 size={14} /> <span className="hide-small">Stack</span>
            </button>
            <button type="button" className={layout === 'columns' ? 'active' : ''} onClick={() => changeLayout('columns')} title="Five columns side by side">
              <Columns3 size={14} /> <span className="hide-small">Columns</span>
            </button>
          </div>
        </div>
      </div>

      <div className="span-bar">
        <div className="span-bar-left">
          <span>
            Viewing span <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--text)' }}>{viewStartYear} – {viewStartYear + 4}</strong>
            {' · '}
            {viewStartYear === baseSpan.startYear ? presetLabel(settings.spanPreset) : 'custom window'}
          </span>
          {viewStartYear === todayYearInSpan(spanProgress) && spanProgress.status === 'active' && (
            <span className="pill" style={{ fontSize: 11 }}>
              Year {spanProgress.activeYearOfFive}/5 · {spanProgress.percent}%
            </span>
          )}
        </div>
        <div className="span-shift-btns">
          {spanOffset !== 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSpanOffset(0)} title="Reset to your default start-year preference">
              <RotateCcw size={13} /> Reset
            </button>
          )}
          <button type="button" className="btn btn-subtle btn-sm" onClick={() => setSpanOffset((o) => o - 5)}>
            −5 years
          </button>
          <button type="button" className="btn btn-subtle btn-sm" onClick={() => setSpanOffset((o) => o + 5)}>
            +5 years
          </button>
        </div>
      </div>

      {settings.promptMode !== 'off' && !promptDismissed && prompt && (
        <div className="prompt-banner">
          <div>
            <div className="prompt-banner-cat">Question for {monthDayLabel} · returns every year</div>
            <p className="prompt-banner-text">“{prompt.text}”</p>
          </div>
          <div className="prompt-banner-actions">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                // Always take the user straight to TODAY's entry with today's question attached.
                setSpanOffset(0);
                setQuickOpen(false);
                setQuickPromptText(null);
                if (selectedDate !== today) {
                  setSelectedDate(today);
                }
                setOpenDates((prev) => {
                  const next = new Map(prev);
                  next.set(today, prompt.text);
                  return next;
                });
                // Scroll today's editor directly into view and focus its textarea.
                window.setTimeout(() => {
                  const container = editorRefs.current.get(today);
                  if (container) {
                    container.scrollIntoView({ behavior: 'auto', block: 'center' });
                    const textarea = container.querySelector('textarea');
                    if (textarea) textarea.focus({ preventScroll: true });
                  }
                }, 60);
              }}
            >
              <Sparkles size={13} /> Answer question
            </button>
            <button type="button" className="icon-btn" onClick={() => setPromptDismissed(true)} aria-label="Hide question for now" title="Hide for now">
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {selectedDate === today && (
        <section className={`today-quick-entry ${quickOpen ? 'is-open' : 'is-collapsed'}`} aria-labelledby="today-quick-heading" ref={quickComposerRef}>
          {!quickOpen ? (
            <button
              ref={quickTriggerRef}
              type="button"
              className="today-quick-trigger"
              onClick={openQuickComposer}
              aria-expanded={false}
            >
              <span className="today-quick-trigger-left">
                <span className="today-quick-icon"><PenLine size={15} /></span>
                <span className="today-quick-trigger-text">
                  <span className="today-quick-trigger-title" id="today-quick-heading">Write for today</span>
                  <span className="today-quick-trigger-sub">{formatFullDate(today)}</span>
                </span>
              </span>
              <span className="today-quick-trigger-right">
                {quickSavedTick && <span className="today-quick-saved" role="status">Added to the top</span>}
                <span className="today-quick-cta">Start writing</span>
                <ChevronDown size={16} />
              </span>
            </button>
          ) : (
            <>
              <div className="today-quick-head">
                <div className="today-quick-title-wrap">
                  <span className="today-quick-icon"><PenLine size={15} /></span>
                  <div>
                    <div className="today-quick-title" id="today-quick-heading">
                      Today
                      <span className="today-quick-date">{formatFullDate(today)}</span>
                    </div>
                  </div>
                </div>
                <div className="today-quick-actions">
                  {settings.promptMode !== 'off' && prompt && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        setQuickPromptText(prompt.text);
                        setQuickPromptNonce((n) => n + 1);
                      }}
                      title="Attach today's daily question to this entry"
                    >
                      <Sparkles size={13} /> Use question
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={closeQuickComposer}
                    aria-label="Fold quick entry"
                    title="Fold back to button (Esc) — unsaved draft stays on this device"
                  >
                    <ChevronUp size={17} />
                  </button>
                </div>
              </div>
              <EntryEditor
                key={`quick-${today}-${quickEpoch}`}
                date={today}
                compact
                draftScope="quick-top"
                hideDateLine
                autoFocus
                initialPromptText={quickPromptText}
                promptNonce={quickPromptNonce}
                onSaved={handleQuickSaved}
                onCancel={closeQuickComposer}
              />
            </>
          )}
        </section>
      )}
      <div className={layout === 'columns' ? 'log-grid' : 'log-stack'}>
        {years.map((year, idx) => {
          const targetDate = makeDateKey(year, monthDay);
          const columnEntries = sortEntriesNewestFirst(getEntriesForDate(targetDate).filter((e) => e.content.trim().length > 0));
          const isCurrentYear = year === thisYear;
          const isPast = year < thisYear;
          const isFuture = year > thisYear;
          const isExplicitOpen = openDates.has(targetDate);
          const showEditor = isExplicitOpen;

          return (
            <section
              key={year}
              className={`year-column ${isCurrentYear ? 'is-current-year' : ''} ${isPast ? 'is-past' : ''} ${isFuture ? 'is-future' : ''} ${flashTargetDate === targetDate ? 'is-date-flash' : ''}`}
              aria-label={`Year ${year}`}
              data-target-date={targetDate}
            >
              <header className="year-col-head">
                <div className="year-col-topline">
                  <span className="year-col-year">{year}</span>
                  <span className="year-col-index">Y{idx + 1}</span>
                </div>
                <div className="year-col-chips">
                  {isCurrentYear ? (
                    <span className="chip-mini now">This year{yearOf(selectedDate) === thisYear ? '' : ''}</span>
                  ) : isPast ? (
                    <span className="chip-mini">{thisYear - year}y ago</span>
                  ) : (
                    <span className="chip-mini future">
                      <Hourglass size={10} /> {year - thisYear}y ahead
                    </span>
                  )}
                  {columnEntries.length > 0 && (
                    <span className="year-col-subnote">
                      {columnEntries.length} {columnEntries.length === 1 ? 'note' : 'notes'}
                    </span>
                  )}
                </div>
              </header>

              <div className="year-col-body">
                {showEditor && (
                  <div
                    ref={(el) => {
                      if (el) editorRefs.current.set(targetDate, el);
                      else editorRefs.current.delete(targetDate);
                    }}
                  >
                    <EntryEditor
                      date={targetDate}
                      compact={layout === 'columns'}
                      autoFocus={isExplicitOpen}
                      initialPromptText={openDates.get(targetDate) ?? null}
                      onSaved={() => {
                        if (isExplicitOpen) closeEditorFor(targetDate);
                      }}
                      onCancel={() => {
                        closeEditorFor(targetDate);
                      }}
                    />
                  </div>
                )}

                {!showEditor && columnEntries.length > 0 && (
                  <button type="button" className="btn btn-ghost btn-sm year-col-add-more" onClick={() => openEditorFor(targetDate, false)}>
                    <Plus size={13} /> {isFuture ? 'Add another note' : 'Add another memory'}
                  </button>
                )}

                {columnEntries.map((entry: JournalEntry) => (
                  <EntryCard key={entry.id} entry={entry} compact={layout === 'columns'} />
                ))}

                {!showEditor && columnEntries.length === 0 && (
                  isFuture ? (
                    <div className="blank-year-box future-box">
                      <span className="blank-year-icon"><Hourglass size={20} strokeWidth={1.6} /></span>
                      <p>Note to your {year} self</p>
                      <button type="button" className="btn btn-subtle btn-sm" onClick={() => openEditorFor(targetDate, false)}>
                        <PenLine size={13} /> Write to future me
                      </button>
                    </div>
                  ) : (
                    <div className="blank-year-box">
                      <p style={{ marginTop: 0 }}>
                        {isCurrentYear ? 'Nothing written yet.' : `Nothing in ${year} yet.`}
                      </p>
                      <button type="button" className={`btn ${isCurrentYear ? 'btn-primary' : 'btn-subtle'} btn-sm`} onClick={() => openEditorFor(targetDate, false)}>
                        <PenLine size={13} /> {isCurrentYear ? 'Write for today' : `Write for ${year}`}
                      </button>
                    </div>
                  )
                )}

                {monthDay === '02-29' && year % 4 !== 0 && (
                  <span className="leap-note">Non-leap year shown on Feb 28</span>
                )}
              </div>
            </section>
          );
        })}
      </div>

      <div style={{ marginTop: 18, display: 'flex', justifyContent: 'flex-end', fontSize: 12, color: 'var(--text-muted)' }}>
        <span>
          <AppLink to={`/memories`} style={{ color: 'var(--accent-text)' }}>
            Browse past &amp; future notes →
          </AppLink>
        </span>
      </div>
      <div className="sr-only" aria-live="polite">
        {parseDateKey(selectedDate) ? `Selected ${formatMonthDay(selectedDate)}` : ''}
      </div>
    </div>
  );
}

function presetLabel(preset: string): string {
  switch (preset) {
    case 'past-ending-this': return 'past 5 years incl. this year';
    case 'next-starting-this': return 'starting this year';
    case 'custom': return 'custom';
    default: return '';
  }
}

function todayYearInSpan(p: { status: string }): number {
  return p.status === 'active' ? new Date().getFullYear() : -1;
}
