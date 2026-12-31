import React, { useMemo, useState } from 'react';
import { Hourglass } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import type { JournalEntry } from '../../lib/types';
import { useJournal } from '../../context/JournalContext';
import { useToast } from '../../context/ToastContext';
import { EntryCard } from '../../components/EntryCard';
import { EntryEditor } from '../../components/EntryEditor';
import { AppLink } from '../../components/AppLink';
import {
  addDays,
  daysInYear,
  diffDays,
  formatFullDate,
  formatMonthDay,
  isValidDateKey,
  monthDayOf,
  todayKey,
  yearOf,
} from '../../lib/date';
import { computeYearBreakdown, entriesByYear } from '../../lib/stats';

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function MemoriesPage() {
  const { entries, getEntriesForDate } = useJournal();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab: 'day' | 'future' | 'years' = tabParam === 'future' || tabParam === 'years' ? tabParam : 'day';

  const setTab = (next: string) => {
    setSearchParams({ tab: next }, { replace: true });
  };

  const today = todayKey();
  const [selMonth, setSelMonth] = useState(Number(today.slice(5, 7)));
  const [selDay, setSelDay] = useState(Number(today.slice(8, 10)));

  const maxDay = new Date(2024, selMonth, 0).getDate();
  const safeDay = Math.min(selDay, maxDay);
  const mm = String(selMonth).padStart(2, '0');
  const dd = String(safeDay).padStart(2, '0');
  const onThisDayKey = `${new Date().getFullYear()}-${mm}-${dd}`;

  const onThisDayEntries = useMemo(() => {
    const out: JournalEntry[] = [];
    for (const e of entries) {
      if (e.content.trim() && monthDayOf(e.date) === `${mm}-${dd}`) out.push(e);
    }
    return out.sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [entries, mm, dd]);

  const onThisDayByYear = useMemo(() => {
    const m = new Map<number, JournalEntry[]>();
    for (const e of onThisDayEntries) {
      const y = yearOf(e.date);
      const arr = m.get(y) || [];
      arr.push(e);
      m.set(y, arr);
    }
    return Array.from(m.entries()).sort((a, b) => b[0] - a[0]);
  }, [onThisDayEntries]);

  const futureEntries = useMemo(
    () => entries.filter((e) => e.content.trim() && e.date > today).sort((a, b) => (a.date < b.date ? -1 : 1)),
    [entries, today],
  );

  const [futureTargetDate, setFutureTargetDate] = useState<string>(() => {
    const d = addDays(today, 365);
    return d;
  });
  const [futureEditorOpen, setFutureEditorOpen] = useState(false);

  const pastByYear = useMemo(() => {
    const map = entriesByYear(entries);
    return Array.from(map.entries())
      .filter(([y]) => y <= Number(today.slice(0, 4)))
      .sort((a, b) => b[0] - a[0]);
  }, [entries, today]);

  const [expandedYear, setExpandedYear] = useState<number | null>(null);
  const [showAllInYear, setShowAllInYear] = useState(false);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Past, memories &amp; future</h1>
          <p className="page-subtitle">Reflect on days long ago, rediscover other years outside your current five-year window, or write to your future self.</p>
        </div>
      </div>

      <div className="chip-filter-row" style={{ marginBottom: 24 }}>
        <button type="button" className={`filter-chip ${tab === 'day' ? 'active' : ''}`} onClick={() => setTab('day')}>
          On this day ({onThisDayEntries.length})
        </button>
        <button type="button" className={`filter-chip ${tab === 'future' ? 'active' : ''}`} onClick={() => setTab('future')}>
          Future notes ({futureEntries.length})
        </button>
        <button type="button" className={`filter-chip ${tab === 'years' ? 'active' : ''}`} onClick={() => setTab('years')}>
          Past years ({pastByYear.length})
        </button>
      </div>

      {tab === 'day' && (
        <div>
          <div className="card card-pad" style={{ marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
            <div>
              <h2 className="section-card-title" style={{ fontSize: 20 }}>
                Every {MONTH_NAMES[selMonth - 1]} {safeDay} in your journal
              </h2>
              <p className="section-card-sub" style={{ marginBottom: 0 }}>
                Includes years both inside and outside your current five-year log window.
              </p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <select className="select" style={{ width: 'auto' }} value={selMonth} onChange={(e) => setSelMonth(Number(e.target.value))} aria-label="Month">
                {MONTH_NAMES.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
              <select className="select" style={{ width: 78 }} value={safeDay} onChange={(e) => setSelDay(Number(e.target.value))} aria-label="Day of month">
                {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setSelMonth(Number(today.slice(5, 7))); setSelDay(Number(today.slice(8, 10))); }}>
                Today
              </button>
            </div>
          </div>

          {onThisDayByYear.length === 0 ? (
            <div className="card empty-state">
              <h3>No memories for {MONTH_NAMES[selMonth - 1]} {safeDay} yet</h3>
              <p style={{ marginBottom: 18 }}>Open this date on the Five-Year Log to add a reflection for any year.</p>
              <AppLink to={`?date=${onThisDayKey}&write=1`} className="btn btn-primary">Write for {MONTH_NAMES[selMonth - 1]} {safeDay}</AppLink>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              {onThisDayByYear.map(([year, list]) => {
                const thisYearNum = new Date().getFullYear();
                return (
                  <div key={year}>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10, gap: 12, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
                        <span style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 500, letterSpacing: '-0.02em' }}>{year}</span>
                        <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>
                          {year < thisYearNum ? `${thisYearNum - year} ${thisYearNum - year === 1 ? 'year' : 'years'} ago` : year === thisYearNum ? 'This year' : `${year - thisYearNum} years ahead`}
                        </span>
                      </div>
                      <AppLink to={`?date=${year}-${mm}-${dd}`} className="btn btn-ghost btn-sm">Open in Five-Year Log</AppLink>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 14 }}>
                      {list.map((e) => <EntryCard key={e.id} entry={e} />)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'future' && (
        <div>
          <div className="card card-pad" style={{ marginBottom: 24, borderColor: 'var(--accent-soft)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 14 }}>
              <div>
                <h2 className="section-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Hourglass size={19} color="var(--accent-text)" /> Write to your future self
                </h2>
                <p className="section-card-sub" style={{ marginBottom: 0 }}>
                  Saved on the exact calendar date you choose. It appears in that future year’s Five-Year Log column as soon as that year arrives.
                </p>
              </div>
            </div>
            <div className="chip-filter-row" style={{ marginBottom: futureEditorOpen ? 14 : 0 }}>
              {[
                { label: 'In 1 year', date: addDays(today, 365) },
                { label: 'In 3 years', date: addDays(today, 1096) },
                { label: 'In 5 years', date: `${Number(today.slice(0, 4)) + 5}-${today.slice(5)}` },
                { label: 'Next year’s today', date: `${Number(today.slice(0, 4)) + 1}-${today.slice(5)}` },
              ].map((preset) => {
                let safeDate = preset.date;
                if (!isValidDateKey(safeDate)) safeDate = `${preset.date.slice(0, 8)}28`;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    className={`filter-chip ${futureTargetDate === safeDate && futureEditorOpen ? 'active' : ''}`}
                    onClick={() => {
                      setFutureTargetDate(safeDate);
                      setFutureEditorOpen(true);
                    }}
                  >
                    {preset.label} · <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>{safeDate}</span>
                  </button>
                );
              })}
              <input
                type="date"
                className="input"
                style={{ width: 'auto', padding: '6px 10px' }}
                value={futureTargetDate}
                min={today}
                onChange={(e) => {
                  if (e.target.value && isValidDateKey(e.target.value)) {
                    setFutureTargetDate(e.target.value);
                    setFutureEditorOpen(true);
                  }
                }}
                aria-label="Custom future date"
              />
            </div>
            {futureEditorOpen && (
              <EntryEditor
                key={futureTargetDate}
                date={futureTargetDate}
                onSaved={(saved) => {
                  setFutureEditorOpen(false);
                  if (saved) toast(`Note saved for ${formatFullDate(saved.date)}.`, 'success');
                }}
                onCancel={() => setFutureEditorOpen(false)}
              />
            )}
          </div>

          {futureEntries.length === 0 ? (
            <div className="card empty-state">
              <h3>No notes to the future yet</h3>
              <p style={{ maxWidth: 460, margin: '0 auto 18px' }}>
                Write a hope, a question, or a reminder for the person you’ll be in a year or five. Future notes never affect your reflection streak.
              </p>
            </div>
          ) : (
            <div>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14 }}>
                {futureEntries.length} {futureEntries.length === 1 ? 'note' : 'notes'} waiting for the right date
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 14 }}>
                {futureEntries.map((e) => {
                  const daysAway = diffDays(e.date, today);
                  return (
                    <div key={e.id}>
                      <div className="pill pill-accent pill-mono" style={{ marginBottom: 8 }}>
                        <Hourglass size={11} /> {daysAway.toLocaleString()} {daysAway === 1 ? 'day' : 'days'} away
                      </div>
                      <EntryCard entry={e} showDate />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'years' && (
        <div>
          {pastByYear.length === 0 ? (
            <div className="card empty-state">
              <h3>No past entries yet</h3>
              <p>Once you write entries across years, they’ll be organized here by year and month.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {pastByYear.map(([year, list]) => {
                const b = computeYearBreakdown(list, [year])[0];
                const isOpen = expandedYear === year;
                const monthCounts = Array(12).fill(0) as number[];
                for (const e of list) monthCounts[Number(e.date.slice(5, 7)) - 1]++;
                return (
                  <div key={year} className="card" style={{ overflow: 'hidden' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setExpandedYear(isOpen ? null : year);
                        setShowAllInYear(false);
                      }}
                      style={{
                        width: '100%',
                        background: 'transparent',
                        border: 'none',
                        padding: '18px 22px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 16,
                        textAlign: 'left',
                        flexWrap: 'wrap',
                      }}
                      aria-expanded={isOpen}
                    >
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 14 }}>
                        <span style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 500 }}>{year}</span>
                        <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                          {b.daysWritten} days written · {b.words.toLocaleString()} words · {year === Number(today.slice(0, 4)) ? `${Math.round((b.daysWritten / daysInYear(year)) * 100)}% of year covered` : ''}
                        </span>
                      </div>
                      <span className="btn btn-ghost btn-sm">{isOpen ? 'Collapse' : 'Browse year'}</span>
                    </button>
                    {isOpen && (
                      <div style={{ padding: '0 22px 22px', borderTop: '1px solid var(--border)' }}>
                        <div className="chip-filter-row" style={{ marginTop: 16, marginBottom: 16 }}>
                          {MONTH_NAMES.map((m, i) => (
                            <AppLink
                              key={m}
                              to={`?date=${year}-${String(i + 1).padStart(2, '0')}-01`}
                              className="pill"
                              style={{
                                opacity: monthCounts[i] ? 1 : 0.45,
                                background: monthCounts[i] ? 'var(--accent-soft)' : undefined,
                                color: monthCounts[i] ? 'var(--accent-text)' : undefined,
                              }}
                              title={`${m} ${year}: ${monthCounts[i]} ${monthCounts[i] === 1 ? 'entry' : 'entries'}`}
                            >
                              {m.slice(0, 3)} {monthCounts[i] ? `(${monthCounts[i]})` : ''}
                            </AppLink>
                          ))}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 12 }}>
                          {(showAllInYear ? list : list.slice(0, 12)).map((e) => (
                            <EntryCard key={e.id} entry={e} showDate compact />
                          ))}
                        </div>
                        <div style={{ marginTop: 14, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          <AppLink to={`/print?year=${year}`} className="btn btn-secondary btn-sm">
                            Print {year} / Save as PDF
                          </AppLink>
                        </div>
                        {list.length > 12 && !showAllInYear && (
                          <div style={{ textAlign: 'center', marginTop: 16 }}>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setShowAllInYear(true)}>
                              Show all {list.length} entries from {year}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
