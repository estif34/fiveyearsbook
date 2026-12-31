import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { useJournal } from '../../context/JournalContext';
import { Heatmap } from '../../components/Heatmap';
import { AppLink } from '../../components/AppLink';
import {
  addDays,
  daysInYear,
  formatMonthDay,
  formatShortDate,
  getISOWeek,
  getMonthDays,
  monthLeadingBlanks,
  todayKey,
  weekdayOrder,
  yearOf,
} from '../../lib/date';
import { MOODS } from '../../components/EntryEditor';

type RangeMode = 'year' | '6m' | '12m';

export function CalendarPage() {
  const { entries, settings, entriesByDate } = useJournal();
  const today = todayKey();
  const thisYear = Number(today.slice(0, 4));

  const [rangeMode, setRangeMode] = useState<RangeMode>('6m');
  const [heatYear, setHeatYear] = useState(thisYear);

  const [viewYear, setViewYear] = useState(thisYear);
  const [viewMonth, setViewMonth] = useState(Number(today.slice(5, 7))); // 1-12

  const heatRange = useMemo(() => {
    if (rangeMode === '6m') {
      return { start: addDays(today, -181), end: today, label: `Last 6 months` };
    }
    if (rangeMode === '12m') {
      return { start: addDays(today, -364), end: today, label: 'Last 12 months' };
    }
    return { start: `${heatYear}-01-01`, end: `${heatYear}-12-31`, label: `Calendar year ${heatYear}` };
  }, [rangeMode, today, heatYear]);

  const writtenInRange = useMemo(() => {
    const dates = new Set<string>();
    for (const e of entries) {
      if (e.content.trim() && e.date >= heatRange.start && e.date <= heatRange.end) dates.add(e.date);
    }
    return dates.size;
  }, [entries, heatRange]);

  const monthDays = useMemo(() => getMonthDays(viewYear, viewMonth), [viewYear, viewMonth]);
  const blanks = monthLeadingBlanks(viewYear, viewMonth, settings.weekStart);
  const monthLabel = new Date(viewYear, viewMonth - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  const shiftMonth = (delta: number) => {
    const total = viewYear * 12 + (viewMonth - 1) + delta;
    setViewYear(Math.floor(total / 12));
    setViewMonth((total % 12) + 1);
  };

  const availableYears = useMemo(() => {
    const set = new Set<number>([thisYear]);
    for (const k of entriesByDate.keys()) set.add(yearOf(k));
    return Array.from(set).sort((a, b) => b - a);
  }, [entriesByDate, thisYear]);

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Calendar &amp; Heatmap</h1>
          <p className="page-subtitle">See your reflection rhythm at a glance. Click any day to open it on the Five-Year Log.</p>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
          <div>
            <h2 className="section-card-title">Reflection heatmap</h2>
            <p className="section-card-sub" style={{ marginBottom: 0 }}>
              {heatRange.label}: <strong>{writtenInRange}</strong> {writtenInRange === 1 ? 'day' : 'days'} written
            </p>
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <MetricQuickSwitch />
            <div className="segmented" role="group" aria-label="Heatmap range">
              <button type="button" className={rangeMode === 'year' ? 'active' : ''} onClick={() => setRangeMode('year')}>Year</button>
              <button type="button" className={rangeMode === '6m' ? 'active' : ''} onClick={() => setRangeMode('6m')}>6 months</button>
              <button type="button" className={rangeMode === '12m' ? 'active' : ''} onClick={() => setRangeMode('12m')}>12 months</button>
            </div>
            {rangeMode === 'year' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <button type="button" className="icon-btn" onClick={() => setHeatYear((y) => y - 1)} aria-label="Previous heatmap year">
                  <ChevronLeft size={18} />
                </button>
                <span className="pill pill-mono">{heatYear}</span>
                <button type="button" className="icon-btn" onClick={() => setHeatYear((y) => y + 1)} aria-label="Next heatmap year" disabled={heatYear >= thisYear + 1}>
                  <ChevronRight size={18} />
                </button>
              </div>
            )}
          </div>
        </div>

        <Heatmap
          entries={entries}
          startDate={heatRange.start}
          endDate={heatRange.end}
          today={today}
          weekStart={settings.weekStart}
          metric={settings.heatmapMetric}
        />
      </div>

      <div className="card card-pad">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CalendarDays size={19} style={{ color: 'var(--accent-text)' }} />
            <h2 className="section-card-title" style={{ fontSize: 21 }}>{monthLabel}</h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <select
              className="select"
              style={{ width: 'auto', padding: '5px 10px', fontSize: 13 }}
              value={viewYear}
              onChange={(e) => setViewYear(Number(e.target.value))}
              aria-label="Calendar year"
            >
              {Array.from(new Set([...availableYears, viewYear, thisYear - 1, thisYear, thisYear + 1])).sort((a, b) => b - a).map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            {(viewMonth !== Number(today.slice(5, 7)) || viewYear !== thisYear) && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setViewYear(thisYear);
                  setViewMonth(Number(today.slice(5, 7)));
                }}
              >
                This month
              </button>
            )}
            <button type="button" className="icon-btn" onClick={() => shiftMonth(-1)} aria-label="Previous month">
              <ChevronLeft size={19} />
            </button>
            <button type="button" className="icon-btn" onClick={() => shiftMonth(1)} aria-label="Next month">
              <ChevronRight size={19} />
            </button>
          </div>
        </div>

        <div className="calendar-grid">
          {weekdayOrder(settings.weekStart).map((d) => (
            <div key={d} className="calendar-weekday-head">{d}</div>
          ))}
          {Array.from({ length: blanks }, (_, i) => (
            <div key={`blank-${i}`} className="calendar-day-cell other-month" style={{ cursor: 'default' }} />
          ))}
          {monthDays.map((d) => {
            const dayEntries = entriesByDate.get(d) || [];
            const first = dayEntries[0];
            const isToday = d === today;
            const isFuture = d > today;
            const mood = first?.mood ? MOODS.find((m) => m.value === first.mood) : null;
            const dt = new Date(viewYear, Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
            const dow = dt.getDay();
            const showWeek = settings.weekStart === 'monday' ? dow === 1 : dow === 0;

            return (
              <AppLink
                key={d}
                to={`?date=${d}`}
                className={`calendar-day-cell ${isToday ? 'is-today' : ''} ${dayEntries.length ? 'written' : ''}`}
                title={`${formatMonthDay(d)} — ${dayEntries.length ? `${dayEntries.length} ${dayEntries.length === 1 ? 'entry' : 'entries'}` : 'Open on Five-Year Log'}`}
              >
                <div className="cal-cell-top">
                  <span>{Number(d.slice(8, 10))}</span>
                  {dayEntries.length > 1 ? (
                    <span className="pill pill-accent pill-mono" style={{ fontSize: 9.5, padding: '0 5px' }}>{dayEntries.length}</span>
                  ) : mood ? (
                    <span className="mood-dot-mini" style={{ background: mood.color }} />
                  ) : showWeek ? (
                    <span className="cal-week-mini">W{getISOWeek(d).week}</span>
                  ) : null}
                </div>
                {first && (
                  <div className="cal-preview">
                    {first.content.slice(0, 110)}
                  </div>
                )}
                {!first && !isFuture && !isToday && <div style={{ flex: 1 }} />}
              </AppLink>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function MetricQuickSwitch() {
  const { settings, updateSettings } = useJournal();
  return (
    <div className="segmented" role="group" aria-label="Heatmap intensity">
      <button
        type="button"
        className={settings.heatmapMetric === 'activity' ? 'active' : ''}
        onClick={() => updateSettings({ heatmapMetric: 'activity' })}
        title="Color by number of entries per day"
      >
        Entries
      </button>
      <button
        type="button"
        className={settings.heatmapMetric === 'words' ? 'active' : ''}
        onClick={() => updateSettings({ heatmapMetric: 'words' })}
        title="Color by words written per day (50 / 150 / 300+)"
      >
        Words
      </button>
    </div>
  );
}
