import React, { useMemo, useState } from 'react';
import type { JournalEntry, WeekStart } from '../lib/types';
import { buildHeatmap, type HeatmapDay } from '../lib/stats';
import { formatFullDate, formatShortDate, getISOWeek, monthDayOf } from '../lib/date';
import { useOpenLogDate } from '../lib/hooks';

interface HeatmapProps {
  entries: JournalEntry[];
  startDate: string;
  endDate: string;
  today: string;
  weekStart: WeekStart;
  metric?: 'activity' | 'words';
  onSelectDate?: (date: string) => void;
}

interface TooltipState {
  x: number;
  y: number;
  day: HeatmapDay;
}

export function Heatmap({ entries, startDate, endDate, today, weekStart, metric = 'activity', onSelectDate }: HeatmapProps) {
  const { weeks, monthLabels } = useMemo(
    () => buildHeatmap(entries, startDate, endDate, weekStart, metric, today),
    [entries, startDate, endDate, weekStart, metric, today],
  );
  const [tip, setTip] = useState<TooltipState | null>(null);
  const openLogDate = useOpenLogDate();

  const dayLabels = weekStart === 'monday' ? ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'] : ['Sun', '', 'Tue', '', 'Thu', '', 'Sat'];

  const showTip = (e: React.MouseEvent, day: HeatmapDay) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setTip({
      x: Math.min(Math.max(rect.left + rect.width / 2, 120), window.innerWidth - 120),
      y: rect.top - 8,
      day,
    });
  };

  return (
    <div className="heatmap-wrap">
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
                    const clickable = day.inRange && !day.isFuture;
                    const cls = `heatmap-cell level-${day.inRange ? day.level : -1} ${day.isToday ? 'is-today' : ''} ${day.isFuture ? 'is-future' : ''}`;
                    return (
                      <button
                        key={day.date}
                        type="button"
                        data-date={day.date}
                        className={cls}
                        onMouseEnter={(e) => showTip(e, day)}
                        onMouseMove={(e) => showTip(e, day)}
                        onMouseLeave={() => setTip(null)}
                        onFocus={(e) => showTip(e as unknown as React.MouseEvent, day)}
                        onBlur={() => setTip(null)}
                        onClick={() => {
                          if (!clickable) return;
                          if (onSelectDate) onSelectDate(day.date);
                          else openLogDate(day.date);
                        }}
                        aria-label={`${formatFullDate(day.date)}: ${day.entries} ${day.entries === 1 ? 'entry' : 'entries'}, ${day.words} words`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="heatmap-legend">
            <span>{metric === 'words' ? 'Word count' : 'Consistency'}</span>
            <span className="heatmap-legend-scale">
              <span className="heatmap-cell level-0" />
              <span className="heatmap-cell level-1" />
              <span className="heatmap-cell level-2" />
              <span className="heatmap-cell level-3" />
              <span className="heatmap-cell level-4" />
            </span>
            <span className="heatmap-legend-hint">
              {metric === 'words' ? '50 · 150 · 300+ words' : 'Written days stand out'}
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
          <strong>{tip.day.date === today ? 'Today · ' : ''}{formatShortDate(tip.day.date)}{tip.day.date.slice(0, 4) !== today.slice(0, 4) || tip.day.date.slice(0, 4) !== startDate.slice(0, 4) ? `, ${tip.day.date.slice(0, 4)}` : ''}</strong>
          {tip.day.isFuture ? (
            <span className="tooltip-muted"> · A day still ahead</span>
          ) : tip.day.inRange ? (
            <span>
              {' '}· {tip.day.entries === 0 ? 'No entry written' : `${tip.day.entries} ${tip.day.entries === 1 ? 'entry' : 'entries'} · ${tip.day.words} words`}
              {tip.day.entries > 0 ? ` · ${monthDayOf(tip.day.date)}` : ''}
            </span>
          ) : (
            <span className="tooltip-muted"> · Outside selected range</span>
          )}
          <div className="tooltip-week">ISO {`W${getISOWeek(tip.day.date).week}`} · click to open day</div>
        </div>
      )}
    </div>
  );
}
