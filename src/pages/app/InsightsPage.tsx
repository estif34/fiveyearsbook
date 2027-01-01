import React, { useMemo, useState } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Flame, Sparkles, Trophy } from 'lucide-react';
import { useJournal } from '../../context/JournalContext';
import { useToast } from '../../context/ToastContext';
import { Heatmap } from '../../components/Heatmap';
import { MoodHeatmap } from '../../components/MoodHeatmap';
import { useOpenLogDate } from '../../lib/hooks';
import { AppLink } from '../../components/AppLink';
import { MOODS } from '../../components/EntryEditor';
import {
  calculateStreaks,
  computeMoodDistribution,
  computeSpanProgress,
  computeTagFrequency,
  computeWeekdayRhythm,
  computeYearBreakdown,
  totalWords,
} from '../../lib/stats';
import {
  addDays,
  computeSpan,
  daysInYear,
  getISOWeek,
  getWeekInfo,
  getYearProgress,
  todayKey,
  yearOf,
} from '../../lib/date';

export function InsightsPage() {
  const { entries, settings, loadSampleJournal } = useJournal();
  const { toast } = useToast();
  const today = todayKey();
  const now = new Date();
  const thisYear = now.getFullYear();

  const [heatYear, setHeatYear] = useState(thisYear);
  const [heatRangeMode, setHeatRangeMode] = useState<'year' | '6m' | '12m'>('year');
  const [moodRangeMode, setMoodRangeMode] = useState<'year' | '6m' | '12m'>('6m');
  const [moodYear, setMoodYear] = useState(thisYear);
  const openLogDate = useOpenLogDate();
  const [yearScope, setYearScope] = useState<'span' | 'all'>('span');

  const streaks = useMemo(() => calculateStreaks(entries, today), [entries, today]);
  const yp = getYearProgress(thisYear, now);
  const wi = getWeekInfo(today, settings.weekConvention, settings.weekStart);
  const weekInfo = { week: wi.week, total: wi.totalWeeks, label: wi.label, kind: settings.weekConvention === 'iso' ? 'ISO-8601' : 'Calendar' };

  const span = computeSpan(settings.spanPreset, settings.customStartYear);
  const spanProgress = computeSpanProgress(span.startYear, entries, today);
  const moodDist = useMemo(() => computeMoodDistribution(entries), [entries]);
  const topTags = useMemo(() => computeTagFrequency(entries, 14), [entries]);
  const rhythm = useMemo(() => computeWeekdayRhythm(entries), [entries]);

  const activeYears = useMemo(() => {
    const s = new Set<number>();
    for (const e of entries) if (e.content.trim()) s.add(yearOf(e.date));
    return Array.from(s).sort((a, b) => a - b);
  }, [entries]);

  const breakdownYears = yearScope === 'span' ? span.years : (activeYears.length ? activeYears : span.years);
  const breakdown = useMemo(() => computeYearBreakdown(entries, breakdownYears), [entries, breakdownYears]);
  const maxBreakdownDays = Math.max(1, ...breakdown.map((b) => b.daysWritten));
  const totalWrittenWords = useMemo(() => totalWords(entries), [entries]);
  const maxRhythm = Math.max(1, ...rhythm.map((r) => r.count));

  // Per-year fill percentage for the 5 segment bar
  const segmentPercents = span.years.map((y) => {
    const p = getYearProgress(y, now);
    return Math.min(100, Math.max(0, p.percent));
  });

  const heatRange = heatRangeMode === 'year'
    ? { start: `${heatYear}-01-01`, end: `${heatYear}-12-31` }
    : heatRangeMode === '6m'
      ? { start: addDays(today, -181), end: today }
      : { start: addDays(today, -364), end: today };

  const moodRange = moodRangeMode === 'year'
    ? { start: `${moodYear}-01-01`, end: `${moodYear}-12-31` }
    : moodRangeMode === '6m'
      ? { start: addDays(today, -181), end: today }
      : { start: addDays(today, -364), end: today };

  if (entries.length === 0) {
    return (
      <div>
        <div className="page-head">
          <div>
            <h1 className="page-title">Insights</h1>
            <p className="page-subtitle">Streaks, week numbers, year progress, and patterns across your five-year book.</p>
          </div>
        </div>
        <div className="card empty-state" style={{ marginTop: 24 }}>
          <h3>Your story hasn’t filled a page yet</h3>
          <p style={{ maxWidth: 440, margin: '0 auto 22px' }}>
            Write a single line today and your insights — streaks, W-week badges, heatmaps, and year progress — come alive immediately.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
            <AppLink to="" className="btn btn-primary">Write today’s entry</AppLink>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={async () => {
                try {
                  const n = await loadSampleJournal();
                  toast(`Loaded ${n} sample entries. Remove them anytime in Settings.`, 'success');
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Failed to load sample', 'error');
                }
              }}
            >
              <Sparkles size={14} /> Explore with sample journal
            </button>
          </div>
        </div>
      </div>
    );
  }

  const orderedRhythm = settings.weekStart === 'monday' ? [...rhythm.slice(1), rhythm[0]] : rhythm;

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">Reflection analytics</h1>
          <p className="page-subtitle">Streaks, weeks, and writing habits.</p>
        </div>
        <div className="page-head-actions">
          <AppLink to="/print" className="btn btn-secondary btn-sm">
            Print / Save as PDF
          </AppLink>
        </div>
      </div>

      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">
            <span>Current streak</span>
            <Flame size={16} color={streaks.currentStreak > 0 ? 'var(--accent)' : 'var(--text-muted)'} />
          </div>
          <div className="kpi-value">{streaks.currentStreak}<small>{streaks.currentStreak === 1 ? 'day' : 'days'}</small></div>
          <div className="kpi-sub">
            {streaks.writtenToday ? 'Written today' : streaks.currentStreak > 0 ? 'Write today to extend' : 'Write today to start'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Longest streak</span>
            <Trophy size={16} />
          </div>
          <div className="kpi-value">{streaks.longestStreak}<small>{streaks.longestStreak === 1 ? 'day' : 'days'}</small></div>
          <div className="kpi-sub">{streaks.totalDaysWritten.toLocaleString()} days written total</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Year progress</span>
            <BookOpen size={16} />
          </div>
          <div className="kpi-value">{yp.percent.toFixed(1)}<small>%</small></div>
          <div className="progress-track" style={{ margin: '10px 0 8px' }}>
            <div className="progress-fill" style={{ width: `${yp.percent}%` }} />
          </div>
          <div className="kpi-sub">
            Day {yp.dayOfYear} of {daysInYear(thisYear)}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>Week of year</span>
            <span className="pill pill-accent pill-mono" style={{ fontSize: 10 }}>{weekInfo.kind}</span>
          </div>
          <div className="kpi-value" style={{ fontFamily: 'var(--font-mono)', fontSize: 36 }}>{weekInfo.label}</div>
          <div className="kpi-sub">
            Week {weekInfo.week} of {weekInfo.total} in {thisYear}
          </div>
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 className="section-card-title">Your five-year span · {spanProgress.label}</h2>
            <p className="section-card-sub" style={{ marginBottom: 0 }}>
              {spanProgress.status === 'active'
                ? `Year ${spanProgress.activeYearOfFive} of 5 — ${spanProgress.percent}% through this five-year book`
                : spanProgress.status === 'upcoming'
                  ? `Starts in ${spanProgress.startYear} — the first blank page is waiting`
                  : `Completed — all five years are in your archive`}
              {' · '}{spanProgress.daysWrittenInSpan.toLocaleString()} days recorded in this span
            </p>
          </div>
          <AppLink to="/settings" className="btn btn-ghost btn-sm">Adjust span</AppLink>
        </div>
        <div className="span-segments" aria-label="Progress across each of the five years">
          {segmentPercents.map((pct, i) => (
            <div key={i} className="span-segment" title={`${span.years[i]}: ${pct.toFixed(1)}% of year elapsed`}>
              <div className="span-segment-fill" style={{ width: `${pct}%` }} />
            </div>
          ))}
        </div>
        <div className="span-segment-labels">
          {span.years.map((y) => (
            <span key={y} style={y === thisYear ? { color: 'var(--accent-text)', fontWeight: 600 } : undefined}>{y}</span>
          ))}
        </div>
      </div>

      <div className="insights-grid-2">
        <div className="card card-pad">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <h2 className="section-card-title">Writing across years</h2>
              <p className="section-card-sub" style={{ marginBottom: 12 }}>Days written per year</p>
            </div>
            <div className="segmented">
              <button type="button" className={yearScope === 'span' ? 'active' : ''} onClick={() => setYearScope('span')}>5-year span</button>
              <button type="button" className={yearScope === 'all' ? 'active' : ''} onClick={() => setYearScope('all')}>All years</button>
            </div>
          </div>
          <div style={{ marginTop: 10 }}>
            {breakdown.map((row) => (
              <div key={row.year} className="bar-row">
                <span className="bar-row-label" style={row.year === thisYear ? { color: 'var(--accent-text)', fontWeight: 600 } : undefined}>{row.year}</span>
                <div className="bar-row-track">
                  <div className="bar-row-fill" style={{ width: `${Math.max(row.daysWritten > 0 ? 2 : 0, (row.daysWritten / maxBreakdownDays) * 100)}%` }} />
                </div>
                <span className="bar-row-val">{row.daysWritten}d · {row.words.toLocaleString()}w</span>
              </div>
            ))}
          </div>
          <div className="divider" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, fontSize: 12.5 }}>
            <div>
              <div style={{ color: 'var(--text-muted)' }}>Total entries</div>
              <strong style={{ fontSize: 18, fontFamily: 'var(--font-display)' }}>{streaks.totalEntries.toLocaleString()}</strong>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)' }}>Words written</div>
              <strong style={{ fontSize: 18, fontFamily: 'var(--font-display)' }}>{totalWrittenWords.toLocaleString()}</strong>
            </div>
            <div>
              <div style={{ color: 'var(--text-muted)' }}>Avg words / day</div>
              <strong style={{ fontSize: 18, fontFamily: 'var(--font-display)' }}>
                {streaks.totalDaysWritten ? Math.round(totalWrittenWords / streaks.totalDaysWritten) : 0}
              </strong>
            </div>
          </div>
        </div>

        <div className="card card-pad">
          <h2 className="section-card-title">Mood &amp; rhythm</h2>
          <p className="section-card-sub">By weekday and mood</p>

          <div className="rhythm-bars">
            {orderedRhythm.map((r) => (
              <div key={r.day} className="rhythm-bar-col" title={`${r.label}: ${r.count} entries`}>
                <span style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{r.count || ''}</span>
                <div className="rhythm-bar" style={{ height: `${Math.max(r.count ? 8 : 3, (r.count / maxRhythm) * 78)}px`, opacity: r.count ? 0.82 : 0.25 }} />
                <span className="rhythm-label">{r.label}</span>
              </div>
            ))}
          </div>

          <div className="divider" style={{ margin: '18px 0 14px' }} />
          {moodDist.every((m) => m.count === 0) ? (
            <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: 0 }}>
              No moods logged yet. Add an optional mood dot in the editor to track emotional patterns over five years.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {moodDist.map((m) => {
                const info = MOODS.find((x) => x.value === m.mood)!;
                const totalMood = moodDist.reduce((s, x) => s + x.count, 0);
                return (
                  <div key={m.mood} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5 }}>
                    <span className="mood-dot-mini" style={{ background: info.color, width: 9, height: 9 }} />
                    <span style={{ width: 48, color: 'var(--text-secondary)' }}>{info.label}</span>
                    <div className="bar-row-track" style={{ flex: 1, height: 8 }}>
                      <div className="bar-row-fill" style={{ width: `${(m.count / Math.max(1, totalMood)) * 100}%`, background: info.color }} />
                    </div>
                    <span className="bar-row-val" style={{ width: 32 }}>{m.count}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="card card-pad" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
          <div>
            <h2 className="section-card-title">Consistency heatmap</h2>
            <p className="section-card-sub" style={{ marginBottom: 0 }}>
              {heatRangeMode === 'year' ? `${heatYear} calendar year` : heatRangeMode === '6m' ? 'Past 6 months' : 'Past 12 months'} · click a day to open it
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="segmented">
              <button type="button" className={heatRangeMode === 'year' ? 'active' : ''} onClick={() => setHeatRangeMode('year')}>Year</button>
              <button type="button" className={heatRangeMode === '6m' ? 'active' : ''} onClick={() => setHeatRangeMode('6m')}>6 months</button>
              <button type="button" className={heatRangeMode === '12m' ? 'active' : ''} onClick={() => setHeatRangeMode('12m')}>12 months</button>
            </div>
            {heatRangeMode === 'year' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <button type="button" className="icon-btn" onClick={() => setHeatYear((y) => y - 1)} aria-label="Previous heatmap year"><ChevronLeft size={18} /></button>
                <span className="pill pill-mono">{heatYear}</span>
                <button type="button" className="icon-btn" onClick={() => setHeatYear((y) => y + 1)} aria-label="Next heatmap year"><ChevronRight size={18} /></button>
              </div>
            )}
          </div>
        </div>
        <OpenDateHeatmap entries={entries} range={heatRange} today={today} settings={settings} />
      </div>

      <div className="card card-pad" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
          <div>
            <h2 className="section-card-title">Mood heatmap</h2>
            <p className="section-card-sub" style={{ marginBottom: 0 }}>
              Colored by how days felt, not how much you wrote — see the emotional big picture at a glance.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="segmented">
              <button type="button" className={moodRangeMode === '6m' ? 'active' : ''} onClick={() => setMoodRangeMode('6m')}>6 months</button>
              <button type="button" className={moodRangeMode === '12m' ? 'active' : ''} onClick={() => setMoodRangeMode('12m')}>12 months</button>
              <button type="button" className={moodRangeMode === 'year' ? 'active' : ''} onClick={() => setMoodRangeMode('year')}>Year</button>
            </div>
            {moodRangeMode === 'year' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                <button type="button" className="icon-btn" onClick={() => setMoodYear((y) => y - 1)} aria-label="Previous mood heatmap year"><ChevronLeft size={18} /></button>
                <span className="pill pill-mono">{moodYear}</span>
                <button type="button" className="icon-btn" onClick={() => setMoodYear((y) => y + 1)} aria-label="Next mood heatmap year"><ChevronRight size={18} /></button>
              </div>
            )}
          </div>
        </div>
        <MoodHeatmap
          entries={entries}
          startDate={moodRange.start}
          endDate={moodRange.end}
          today={today}
          weekStart={settings.weekStart}
          periodNoun={moodRangeMode === 'year' ? 'year' : moodRangeMode === '6m' ? '6 months' : '12 months'}
          onSelectDate={(d) => openLogDate(d)}
        />
      </div>

      {topTags.length > 0 && (
        <div className="card card-pad">
          <h2 className="section-card-title">Recurring themes &amp; tags</h2>
          <p className="section-card-sub">Click to search</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {topTags.map(([tag, count]) => (
              <AppLink key={tag} to={`/search?tag=${encodeURIComponent(tag)}`} className="pill" style={{ padding: '6px 13px', fontSize: 13 }}>
                #{tag} <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>{count}</span>
              </AppLink>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

import type { JournalEntry, JournalSettings } from '../../lib/types';
function OpenDateHeatmap({ entries, range, today, settings }: { entries: JournalEntry[]; range: { start: string; end: string }; today: string; settings: JournalSettings }) {
  const openDate = useOpenLogDate();
  return (
    <Heatmap
      entries={entries}
      startDate={range.start}
      endDate={range.end}
      today={today}
      weekStart={settings.weekStart}
      metric={settings.heatmapMetric}
      onSelectDate={(d) => openDate(d)}
    />
  );
}
