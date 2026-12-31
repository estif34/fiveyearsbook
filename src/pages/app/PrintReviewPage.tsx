import React, { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import { useJournal } from '../../context/JournalContext';
import { computeSpan, formatMonthDay, formatWeekday, getWeekInfo, todayKey } from '../../lib/date';
import { countWords } from '../../lib/stats';
import { MOODS } from '../../components/EntryEditor';
import { AppLink } from '../../components/AppLink';
import type { JournalEntry } from '../../lib/types';

type ScopeMode = 'year' | 'span' | 'all';

export function PrintReviewPage() {
  const { entries, settings } = useJournal();
  const [searchParams, setSearchParams] = useSearchParams();

  const today = todayKey();
  const thisYear = Number(today.slice(0, 4));

  const availableYears = useMemo(() => {
    const set = new Set<number>([thisYear]);
    for (const e of entries) if (e.content.trim()) set.add(Number(e.date.slice(0, 4)));
    return Array.from(set).sort((a, b) => b - a);
  }, [entries, thisYear]);

  const scopeParam = searchParams.get('scope');
  const mode: ScopeMode = scopeParam === 'span' || scopeParam === 'all' ? scopeParam : 'year';
  const yearParam = Number(searchParams.get('year'));
  const selectedYear = Number.isFinite(yearParam) && yearParam >= 100 && yearParam <= 9999 ? yearParam : thisYear;

  const span = computeSpan(settings.spanPreset, settings.customStartYear);

  const setView = (nextMode: ScopeMode, year?: number) => {
    const params = new URLSearchParams();
    if (nextMode !== 'year') params.set('scope', nextMode);
    else params.set('year', String(year ?? selectedYear));
    setSearchParams(params, { replace: true });
  };

  const filtered = useMemo(() => {
    const list: JournalEntry[] = [];
    for (const e of entries) {
      if (!e.content.trim()) continue;
      if (mode === 'year' && !e.date.startsWith(`${selectedYear}-`)) continue;
      if (mode === 'span') {
        const min = `${span.startYear}-01-01`;
        const max = `${span.endYear}-12-31`;
        if (e.date < min || e.date > max) continue;
      }
      list.push(e);
    }
    return list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt.localeCompare(b.createdAt)));
  }, [entries, mode, selectedYear, span.startYear, span.endYear]);

  const byYear = useMemo(() => {
    const map = new Map<number, JournalEntry[]>();
    for (const e of filtered) {
      const y = Number(e.date.slice(0, 4));
      const arr = map.get(y) || [];
      arr.push(e);
      map.set(y, arr);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const totalWords = filtered.reduce((s, e) => s + countWords(e.content), 0);
  const scopeTitle =
    mode === 'year'
      ? String(selectedYear)
      : mode === 'span'
        ? `Five-year span · ${span.label}`
        : 'All years';

  return (
    <div>
      <div className="no-print page-head">
        <div>
          <h1 className="page-title">Print / Year review</h1>
          <p className="page-subtitle">Format your entries like book pages and print them or save them as a PDF using your browser’s “Save as PDF” option.</p>
        </div>
        <div className="page-head-actions">
          <AppLink to="/insights" className="btn btn-ghost btn-sm">
            <ArrowLeft size={14} /> Back
          </AppLink>
          <button type="button" className="btn btn-primary" onClick={() => window.print()} disabled={filtered.length === 0}>
            <Printer size={16} /> Print / Save as PDF
          </button>
        </div>
      </div>

      <div className="no-print card card-pad" style={{ marginBottom: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 14 }}>
        <div className="segmented" role="group" aria-label="Print range">
          <button type="button" className={mode === 'year' ? 'active' : ''} onClick={() => setView('year', selectedYear)}>One year</button>
          <button type="button" className={mode === 'span' ? 'active' : ''} onClick={() => setView('span')}>Five-year span</button>
          <button type="button" className={mode === 'all' ? 'active' : ''} onClick={() => setView('all')}>All years</button>
        </div>
        {mode === 'year' && (
          <select className="select" style={{ width: 'auto' }} value={selectedYear} onChange={(e) => setView('year', Number(e.target.value))} aria-label="Year to print">
            {Array.from(new Set([...availableYears, selectedYear])).sort((a, b) => b - a).map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        )}
      </div>

      <div className="print-sheet">
        <header className="print-cover">
          <div className="print-brand">Fiveyearsbook</div>
          <h1 className="print-title">{settings.journalTitle} — {scopeTitle}</h1>
          <p className="print-meta">
            {filtered.length} {filtered.length === 1 ? 'entry' : 'entries'} · {totalWords.toLocaleString()} words · Generated {today}
          </p>
        </header>

        {filtered.length === 0 ? (
          <div className="empty-state">
            <h3>No entries in this range</h3>
            <p className="no-print">Pick another year or write a few entries first.</p>
          </div>
        ) : (
          byYear.map(([year, list]) => (
            <section key={year} className="print-year-section">
              {mode !== 'year' && <h2 className="print-year-heading">{year}</h2>}
              {list.map((e) => {
                const week = getWeekInfo(e.date, settings.weekConvention, settings.weekStart);
                const mood = e.mood ? MOODS.find((m) => m.value === e.mood) : null;
                return (
                  <article key={e.id} className="print-entry">
                    <div className="print-entry-date">
                      {formatMonthDay(e.date)} {year} · {formatWeekday(e.date, true)} · {week.label}
                    </div>
                    {e.promptText && <div className="print-entry-prompt">“{e.promptText}”</div>}
                    <div className="print-entry-body">{e.content}</div>
                    {(mood || e.tags.length > 0) && (
                      <div className="print-entry-meta">
                        {[mood ? mood.label : null, ...e.tags.map((t) => `#${t}`)].filter(Boolean).join('  ·  ')}
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          ))
        )}
      </div>
    </div>
  );
}
