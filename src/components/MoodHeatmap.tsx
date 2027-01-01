import React, { useMemo, useState } from 'react';
import type { JournalEntry, WeekStart } from '../lib/types';
import { buildHeatmap, computeMoodLandscape } from '../lib/stats';
import { addDays, diffDays, formatFullDate, formatShortDate, getISOWeek } from '../lib/date';
import { MOODS } from './EntryEditor';

interface MoodHeatmapProps {
  entries: JournalEntry[];
  startDate: string;
  endDate: string;
  today: string;
  weekStart: WeekStart;
  periodNoun: string; // e.g. '6 months', '12 months', 'year' — used in "previous …" label
  onSelectDate?: (date: string) => void;
}

interface MoodTipState {
  x: number;
  y: number;
  date: string;
  inRange: boolean;
  isFuture: boolean;
  level: number | null;
  avgMood: number | null;
  moodCount: number;
  entryCount: number;
}

export function MoodHeatmap({ entries, startDate, endDate, today, weekStart, periodNoun, onSelectDate }: MoodHeatmapProps) {
  const { weeks, monthLabels, landscape } = useMemo(() => {
    const spanDays = Math.max(1, diffDays(endDate, startDate) + 1);
    const prevEndDate = addDays(startDate, -1);
    const prevStartDate = addDays(prevEndDate, -(spanDays - 1));
    return {
      ...buildHeatmap(entries, startDate, endDate, weekStart, 'activity', today),
      landscape: computeMoodLandscape(entries, startDate, endDate, prevStartDate, prevEndDate),
    };
  }, [entries, startDate, endDate, today, weekStart]);

  const [tip, setTip] = useState<MoodTipState | null>(null);
  const dayLabels = weekStart === 'monday' ? ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'] : ['Sun', '', 'Tue', '', 'Thu', '', 'Sat'];

  const moodColor = (level: number | null) => (level ? MOODS.find((m) => m.value === level)?.color || null : null);

  const avgMoodLevel = landscape.avgMood !== null ? Math.max(1, Math.min(5, Math.round(landscape.avgMood))) : null;
  const avgMoodLabel = avgMoodLevel ? MOODS.find((m) => m.value === avgMoodLevel)?.label : null;

  const deltaText = () => {
    if (landscape.delta === null) return { text: 'Not enough mood data yet', tone: 'var(--text-muted)' };
    if (landscape.delta > 0) return { text: `Higher by ${landscape.delta.toFixed(1)}`, tone: 'var(--accent-text)' };
    if (landscape.delta < 0) return { text: `Lower by ${Math.abs(landscape.delta).toFixed(1)}`, tone: 'var(--text)' };
    return { text: 'Same as before', tone: 'var(--text)' };
  };
  const delta = deltaText();

  const showTip = (e: React.MouseEvent, dayDate: string, inRange: boolean, isFuture: boolean) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const s = landscape.byDate.get(dayDate);
    setTip({
      x: Math.min(Math.max(rect.left + rect.width / 2, 140), window.innerWidth - 140),
      y: rect.top - 8,
      date: dayDate,
      inRange,
      isFuture,
      level: s?.level ?? null,
      avgMood: s?.avgMood ?? null,
      moodCount: s?.moodCount ?? 0,
      entryCount: s?.entryCount ?? 0,
    });
  };

  return (
    <div>
      {/* Big-picture summary strip */}
      <div className="mood-landscape-strip">
        <div>
          <div className="mood-landscape-label">Average mood in this period</div>
          <div className="mood-landscape-val">
            {avgMoodLabel && avgMoodLevel ? (
              <>
                <span className="mood-dot-mini" style={{ background: moodColor(avgMoodLevel) || undefined }} />
                {avgMoodLabel} <span className="mood-landscape-num">{landscape.avgMood?.toFixed(1)}</span>
              </>
            ) : (
              <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>No moods logged</span>
            )}
          </div>
        </div>
        <div>
          <div className="mood-landscape-label">Compared with previous {periodNoun}</div>
          <div className="mood-landscape-val" style={{ color: delta.tone, fontSize: 16 }}>
            {delta.text}
          </div>
        </div>
        <div>
          <div className="mood-landscape-label">Okay or better days</div>
          <div className="mood-landscape-val">
            {landscape.okayOrBetterPct !== null ? `${landscape.okayOrBetterPct}%` : '—'}
            {landscape.daysWithMood > 0 && (
              <span className="mood-landscape-num">· {landscape.daysWithMood} rated {landscape.daysWithMood === 1 ? 'day' : 'days'}</span>
            )}
          </div>
        </div>
      </div>

      {landscape.ratedEntries === 0 && (
        <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '12px 0 0' }}>
          No moods logged in this window yet. Pick a mood dot when writing to color your days below.
        </p>
      )}

      <div className="heatmap-wrap" style={{ marginTop: 14 }}>
        <div className="heatmap-scroll">
          <div className="heatmap-inner">
            <div className="heatmap-month-row">
              <span className="heatmap-day-label-spacer" />
              <div className="heatmap-month-grid" style={{ gridTemplateColumns: `repeat(${weeks.length}, 13px)` }}>
                {monthLabels.map((m, i) => (
                  <span key={i} className="heatmap-month-label" style={{ gridColumnStart: m.colIndex + 1 }}>
                    {m.label}
                  </span>
                ))}
              </div>
            </div>
            <div className="heatmap-body-row">
              <div className="heatmap-weekday-col">
                {dayLabels.map((lbl, i) => (
                  <span key={i} className="heatmap-weekday-label">{lbl}</span>
                ))}
              </div>
              <div className="heatmap-columns">
                {weeks.map((w, wi) => (
                  <div key={wi} className="heatmap-col">
                    {w.days.map((day) => {
                      const s = day.inRange && !day.isFuture ? landscape.byDate.get(day.date) : undefined;
                      const level = s?.level ?? null;
                      const entryCount = s?.entryCount ?? 0;
                      const clickable = day.inRange && !day.isFuture;

                      const cls = [
                        'heatmap-cell',
                        !day.inRange ? 'level--1' : level !== null ? 'mood-cell-colored' : entryCount > 0 ? 'mood-cell-unrated' : 'level-0',
                        day.isToday ? 'is-today' : '',
                        day.isFuture && day.inRange ? 'is-future' : '',
                      ].filter(Boolean).join(' ');

                      const bg = level !== null ? moodColor(level) : null;

                      return (
                        <button
                          key={day.date}
                          type="button"
                          data-date={day.date}
                          className={cls}
                          style={bg ? { background: bg } : undefined}
                          onMouseEnter={(e) => showTip(e, day.date, day.inRange, day.isFuture)}
                          onMouseMove={(e) => showTip(e, day.date, day.inRange, day.isFuture)}
                          onMouseLeave={() => setTip(null)}
                          onFocus={(e) => showTip(e as unknown as React.MouseEvent, day.date, day.inRange, day.isFuture)}
                          onBlur={() => setTip(null)}
                          onClick={() => {
                            if (onSelectDate && clickable) onSelectDate(day.date);
                          }}
                          aria-label={
                            !day.inRange
                              ? `${formatFullDate(day.date)}: outside range`
                              : day.isFuture
                                ? `${formatFullDate(day.date)}: day ahead`
                                : level !== null
                                  ? `${formatFullDate(day.date)}: mood ${MOODS.find((m) => m.value === level)?.label}${s && s.moodCount > 1 ? ` (avg ${s.avgMood}, ${s.moodCount} rated)` : ''}`
                                  : entryCount > 0
                                    ? `${formatFullDate(day.date)}: wrote ${entryCount} ${entryCount === 1 ? 'entry' : 'entries'}, no mood logged`
                                    : `${formatFullDate(day.date)}: no entry`
                          }
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="heatmap-legend mood-legend" style={{ flexWrap: 'wrap', rowGap: 6 }}>
              <div className="mood-legend-scale">
                {MOODS.map((m) => (
                  <span key={m.value} className="mood-legend-item" title={m.label}>
                    <span className="mood-legend-swatch" style={{ background: m.color }} />
                    {m.label}
                  </span>
                ))}
              </div>
              <span className="mood-legend-item" title="Wrote an entry but did not pick a mood dot">
                <span className="mood-legend-swatch mood-cell-unrated-swatch" />
                Wrote, no mood
              </span>
              <span className="mood-legend-item" title="No entry written">
                <span className="mood-legend-swatch" style={{ background: 'var(--grid-empty)' }} />
                No entry
              </span>
            </div>
          </div>
        </div>

        {tip && (
          <div
            className="heatmap-tooltip"
            style={{ left: tip.x, top: tip.y, transform: 'translate(-50%, -100%)' }}
            role="tooltip"
          >
            <strong>{tip.date === today ? 'Today · ' : ''}{formatShortDate(tip.date)}, {tip.date.slice(0, 4)}</strong>
            {tip.isFuture ? (
              <span className="tooltip-muted"> · A day still ahead</span>
            ) : tip.inRange ? (
              tip.level !== null ? (
                <span>
                  {' '}· {tip.moodCount > 1 ? 'Avg mood' : 'Mood'}: <strong style={{ color: 'inherit' }}>{MOODS.find((m) => m.value === tip.level)?.label}</strong>
                  {tip.moodCount > 1 && tip.avgMood !== null ? ` (${tip.avgMood.toFixed(1)} from ${tip.moodCount} rated)` : ''}
                  {tip.entryCount > tip.moodCount ? ` · ${tip.entryCount - tip.moodCount} unrated` : ''}
                </span>
              ) : tip.entryCount > 0 ? (
                <span className="tooltip-muted"> · Wrote {tip.entryCount} {tip.entryCount === 1 ? 'entry' : 'entries'} · no mood logged</span>
              ) : (
                <span className="tooltip-muted"> · No entry written</span>
              )
            ) : (
              <span className="tooltip-muted"> · Outside selected range</span>
            )}
            <div className="tooltip-week">ISO W{getISOWeek(tip.date).week} · click to open day</div>
          </div>
        )}
      </div>
    </div>
  );
}
