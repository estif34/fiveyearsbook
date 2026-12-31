import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { isAppSubdomain } from '../lib/urls';

interface TourStep {
  title: string;
  body: string;
  route: string; // relative to app root ('' = Five-Year Log)
  selector?: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    title: 'The Five-Year Log',
    route: '',
    selector: '.log-toolbar',
    body: 'The app opens here every day. You see one date across five years, stacked one year per card. Use the arrows or the date button to move to another day.',
  },
  {
    title: 'A question for today, if you want one',
    route: '',
    selector: '.prompt-banner, .year-column.is-current-year',
    body: 'Each date has a question that returns every year on that same date. Click “Answer question” to attach it, or just write freely in any year’s card. One line is enough.',
  },
  {
    title: 'Your five-year window',
    route: '',
    selector: '.span-bar',
    body: 'These are the five years on screen right now. Shift by five years at a time here, or change the starting year permanently in Settings.',
  },
  {
    title: 'Calendar and heatmap',
    route: '/calendar',
    selector: '.heatmap-wrap',
    body: 'See which days you wrote on over six months, twelve months, or a full year. Click any day in the heatmap or month grid to open it on the Five-Year Log.',
  },
  {
    title: 'Streaks and year progress',
    route: '/insights',
    selector: '.kpi-grid',
    body: 'See your current and longest streak, how far through the year you are in percent, and the week number (W1 to W53). Further down are your five-year span bar and heatmap.',
  },
  {
    title: 'Past years and future notes',
    route: '/memories',
    selector: '.filter-chip',
    body: '“On this day” shows what you wrote on this date in every year of your archive. “Future notes” holds notes you’ve written to yourself for dates in the future.',
  },
  {
    title: 'Keep a backup',
    route: '',
    selector: '.topbar-backup-btn',
    body: 'Your entries only exist on this device. Click “Backup .zip” here to download a SQLite backup you can store somewhere safe. Press ? at any time for keyboard shortcuts.',
  },
];

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function TourOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const timerRefs = useRef<number[]>([]);

  const base = isAppSubdomain() ? '' : '/app';
  const step = TOUR_STEPS[stepIndex];

  const clearTimers = useCallback(() => {
    timerRefs.current.forEach((id) => window.clearTimeout(id));
    timerRefs.current = [];
  }, []);

  useEffect(() => {
    if (open) setStepIndex(0);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    clearTimers();
    setRect(null);

    const targetPath = step.route ? `${base}${step.route}` : base || '/';
    const currentClean = location.pathname.replace(/\/$/, '') || '/';
    const targetClean = targetPath.replace(/\/$/, '') || '/';

    if (currentClean !== targetClean) {
      navigate(targetPath);
    }

    let cancelled = false;
    const findTarget = (attempt: number) => {
      if (cancelled) return;
      const el = step.selector ? document.querySelector(step.selector) : null;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const id = window.setTimeout(() => {
          if (cancelled) return;
          const r = el.getBoundingClientRect();
          setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
        }, 360);
        timerRefs.current.push(id);
        return;
      }
      if (attempt < 30) {
        const id = window.setTimeout(() => findTarget(attempt + 1), 100);
        timerRefs.current.push(id);
      } else {
        setRect(null); // fallback to centered card
      }
    };
    const kickoff = window.setTimeout(() => findTarget(0), 90);
    timerRefs.current.push(kickoff);

    return () => {
      cancelled = true;
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stepIndex]);

  // Keep spotlight aligned on resize and scroll
  useEffect(() => {
    if (!open) return;
    const update = () => {
      if (!step.selector) return;
      const el = document.querySelector(step.selector);
      if (el) {
        const r = el.getBoundingClientRect();
        setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      }
    };
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, step.selector]);

  const next = useCallback(() => {
    if (stepIndex < TOUR_STEPS.length - 1) setStepIndex((i) => i + 1);
    else onClose();
  }, [stepIndex, onClose]);

  const prev = useCallback(() => {
    if (stepIndex > 0) setStepIndex((i) => i - 1);
  }, [stepIndex]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prev();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, next, prev, onClose]);

  if (!open) return null;

  // Position tooltip card without overflowing the viewport.
  const cardWidth = Math.min(360, window.innerWidth - 32);
  let cardStyle: React.CSSProperties;
  if (!rect || rect.height > window.innerHeight * 0.7) {
    cardStyle = { left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: cardWidth };
  } else {
    const pad = 10;
    const spotTop = Math.max(8, rect.top - pad);
    const spotLeft = Math.max(8, rect.left - pad);
    const spotW = Math.min(rect.width + pad * 2, window.innerWidth - spotLeft - 8);
    const spotH = Math.min(rect.height + pad * 2, window.innerHeight - spotTop - 8);
    void spotW;
    void spotH;

    const spaceBelow = window.innerHeight - (spotTop + spotH);
    const estimatedCardH = 250;
    let left = Math.max(16, Math.min(spotLeft, window.innerWidth - cardWidth - 16));
    let top: number;
    if (spaceBelow >= estimatedCardH) {
      top = spotTop + spotH + 14;
    } else if (spotTop >= estimatedCardH + 14) {
      top = Math.max(12, spotTop - estimatedCardH - 14);
    } else {
      top = Math.max(12, Math.min(window.innerHeight - estimatedCardH - 12, spotTop + 24));
    }
    cardStyle = { left, top, width: cardWidth };
  }

  const spotlightStyle: React.CSSProperties | null = rect
    ? {
        position: 'fixed',
        top: Math.max(6, rect.top - 8),
        left: Math.max(6, rect.left - 8),
        width: Math.max(24, Math.min(rect.width + 16, window.innerWidth - Math.max(6, rect.left - 8) - 6)),
        height: Math.max(24, Math.min(rect.height + 16, window.innerHeight - Math.max(6, rect.top - 8) - 6)),
        borderRadius: 14,
        boxShadow: '0 0 0 9999px rgba(14, 18, 15, 0.58)',
        border: '2px solid var(--accent-button-bg)',
        pointerEvents: 'none',
        zIndex: 1501,
        transition: 'top 220ms ease, left 220ms ease, width 220ms ease, height 220ms ease',
      }
    : null;

  return (
    <div className="tour-layer" role="dialog" aria-modal="true" aria-label="App tour">
      {!rect && <div className="tour-dim-full" />}
      {spotlightStyle && <div style={spotlightStyle} className="tour-spotlight" />}

      <div className="tour-card" style={{ ...cardStyle, position: 'fixed', zIndex: 1502 }}>
        <div className="tour-card-top">
          <span className="tour-step-count">Step {stepIndex + 1} of {TOUR_STEPS.length}</span>
          <button type="button" className="icon-btn" style={{ width: 28, height: 28 }} onClick={onClose} aria-label="Close tour">
            <X size={16} />
          </button>
        </div>
        <h3 className="tour-title">{step.title}</h3>
        <p className="tour-body">{step.body}</p>
        <div className="tour-progress-track">
          <div className="tour-progress-fill" style={{ width: `${((stepIndex + 1) / TOUR_STEPS.length) * 100}%` }} />
        </div>
        <div className="tour-footer">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Skip tour
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            {stepIndex > 0 && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={prev}>
                <ArrowLeft size={14} /> Back
              </button>
            )}
            <button type="button" className="btn btn-primary btn-sm" onClick={next} autoFocus>
              {stepIndex === TOUR_STEPS.length - 1 ? 'Finish' : 'Next'}
              {stepIndex < TOUR_STEPS.length - 1 && <ArrowRight size={14} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
