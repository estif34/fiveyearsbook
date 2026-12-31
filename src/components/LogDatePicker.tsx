import React, { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { formatMonthDay, isValidDateKey, parseDateKey, yearOf } from '../lib/date';

interface LogDatePickerProps {
  dateKey: string;
  today: string;
  onSelectDate: (date: string, openEditor?: boolean) => void;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function LogDatePicker({ dateKey, today, onSelectDate }: LogDatePickerProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const dt = parseDateKey(dateKey) || parseDateKey(today)!;
  const [year, setYear] = useState(dt.getFullYear());
  const [month, setMonth] = useState(dt.getMonth() + 1);
  const [day, setDay] = useState(dt.getDate());

  // Sync local popover state when external date changes
  useEffect(() => {
    const parsed = parseDateKey(dateKey) || parseDateKey(today)!;
    setYear(parsed.getFullYear());
    setMonth(parsed.getMonth() + 1);
    setDay(parsed.getDate());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateKey, today]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const daysInMonth = new Date(year, month, 0).getDate();
  const safeDay = Math.min(day, daysInMonth);
  const candidate = `${year}-${String(month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;

  const label = formatMonthDay(dateKey);
  const yearLabel = yearOf(dateKey) === yearOf(today) ? '' : `, ${yearOf(dateKey)}`;

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <button
        type="button"
        className={`log-date-trigger ${open ? 'open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Choose a date to view across five years"
      >
        <span>{label}{yearLabel}</span>
        <ChevronDown size={17} style={{ color: 'var(--text-muted)' }} />
      </button>

      {open && (
        <div className="log-date-popover" role="dialog" aria-label="Choose date">
          <div className="field-label" style={{ marginBottom: 4 }}>Jump to a date on your log</div>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '0 0 14px', lineHeight: 1.5 }}>
            The month &amp; day set the page. Year columns always show five consecutive years from your span.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 72px 96px', gap: 8, marginBottom: 14 }}>
            <select className="select" value={month} onChange={(e) => setMonth(Number(e.target.value))} aria-label="Month">
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>{m}</option>
              ))}
            </select>
            <select className="select" value={safeDay} onChange={(e) => setDay(Number(e.target.value))} aria-label="Day">
              {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <input
              type="number"
              className="input"
              min={1000}
              max={9999}
              value={year}
              onChange={(e) => setYear(Math.min(9999, Math.max(1000, Number(e.target.value) || yearOf(today))))}
              aria-label="Year"
            />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ width: '100%' }}
              onClick={() => {
                if (isValidDateKey(candidate)) {
                  onSelectDate(candidate, false);
                  setOpen(false);
                }
              }}
            >
              <CalendarDays size={14} /> View {MONTHS[month - 1].slice(0, 3)} {safeDay} on the log
            </button>
            <button
              type="button"
              className="btn btn-subtle btn-sm"
              style={{ width: '100%' }}
              onClick={() => {
                if (isValidDateKey(candidate)) {
                  onSelectDate(candidate, true);
                  setOpen(false);
                }
              }}
            >
              View &amp; write for {candidate}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
