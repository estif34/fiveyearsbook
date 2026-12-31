import React, { useCallback, useLayoutEffect, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { isAppSubdomain } from '../lib/urls';

interface TourStep {
  title: string;
  body: string;
  route: string;
  selectors: string[];
}

const TOUR_STEPS: TourStep[] = [
  {
    title: 'The Five-Year Log',
    route: '',
    selectors: ['[data-nav="log"]', '.log-toolbar'],
    body: 'One date across five years. Write in any year’s card — past or future. Stack is default; Columns is up top.',
  },
  {
    title: 'Prompts & writing',
    route: '',
    selectors: ['.prompt-banner', '.year-column.is-current-year'],
    body: 'Each date has an optional question that returns every year. One line is plenty — or ignore it and write freely.',
  },
  {
    title: 'Your five-year window',
    route: '',
    selectors: ['.span-bar'],
    body: 'Shift which five years you’re viewing here, or set a start year permanently in Settings.',
  },
  {
    title: 'Calendar & heatmap',
    route: '/calendar',
    selectors: ['[data-nav="calendar"]', '.heatmap-wrap'],
    body: 'See days you wrote on over 6 or 12 months, or a full year. Click any day to open it.',
  },
  {
    title: 'Streaks & year progress',
    route: '/insights',
    selectors: ['[data-nav="insights"]', '.kpi-grid'],
    body: 'Current and longest streaks, week number (W1–W53), and percentage of the year gone.',
  },
  {
    title: 'Past days & future notes',
    route: '/memories',
    selectors: ['[data-nav="memories"]', '.filter-chip'],
    body: 'Every entry on a given date across all years, plus notes you’ve written to your future self.',
  },
  {
    title: 'Backups & settings',
    route: '',
    selectors: ['[data-nav="settings"]', '.topbar-backup-btn'],
    body: 'Your entries live on this device only. Export .zip backups regularly — and press ? anytime for shortcuts.',
  },
];

interface SpotRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const PAD = 6;

export function TourOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [rects, setRects] = useState<SpotRect[] | null>(null);
  const [measuredStep, setMeasuredStep] = useState<number | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const attemptsRef = useRef(0);

  const base = isAppSubdomain() ? '' : '/app';
  const step = TOUR_STEPS[stepIndex];

  // Reset to step 1 whenever the tour opens (marks ready flag to avoid flash).
  useEffect(() => {
    if (open) {
      setStepIndex(0);
      attemptsRef.current = 0;
    }
  }, [open]);

  const measureNow = useCallback(() => {
    const found: SpotRect[] = [];
    for (const sel of step.selectors) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue; // hidden on mobile sidebar, etc.
      found.push({
        x: Math.max(4, r.left - PAD),
        y: Math.max(4, r.top - PAD),
        w: Math.min(r.width + PAD * 2, window.innerWidth - Math.max(4, r.left - PAD) - 4),
        h: Math.min(r.height + PAD * 2, window.innerHeight - Math.max(4, r.top - PAD) - 4),
      });
    }
    return found;
  }, [step]);

  // Runs synchronously BEFORE browser paint -> text card and spotlight appear in the exact same frame.
  useLayoutEffect(() => {
    if (!open) {
      setRects(null);
      return;
    }
    attemptsRef.current = 0;

    let cancelled = false;
    let timer: number | null = null;

    const tick = () => {
      if (cancelled) return;
      const targetPath = step.route ? `${base}${step.route}` : base || '/';
      const clean = (p: string) => p.replace(/\/+$/, '') || '/';

      if (clean(location.pathname) !== clean(targetPath)) {
        navigate(targetPath);
        timer = window.setTimeout(tick, 25);
        return;
      }

      const measured = measureNow();
      if (measured.length > 0) {
        // Instant scroll only (never smooth — smooth scroll causes 400ms lag and moving targets).
        const lastSel = step.selectors[step.selectors.length - 1];
        const anchorEl = document.querySelector(lastSel);
        if (anchorEl) {
          const r = anchorEl.getBoundingClientRect();
          if (r.top < 90 || r.bottom > window.innerHeight - 80) {
            anchorEl.scrollIntoView({ behavior: 'auto', block: 'center' });
          }
        }
        // Measure immediately after any scroll — same frame as card render.
        const finalRects = measureNow();
        setRects(finalRects.length ? finalRects : measured);
        setMeasuredStep(stepIndex);
        return;
      }

      attemptsRef.current += 1;
      if (attemptsRef.current < 20) {
        timer = window.setTimeout(tick, 35);
      } else {
        setRects([]); // element not present — show centered card without spotlight
        setMeasuredStep(stepIndex);
      }
    };

    tick();
    return () => {
      cancelled = true;
      if (timer != null) window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stepIndex, location.pathname]);

  // Keep spotlights aligned on resize/scroll without re-running navigation.
  useEffect(() => {
    if (!open || !rects || rects.length === 0) return;
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const next = measureNow();
        if (next.length) setRects(next);
      });
    };
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, rects !== null, measureNow]);

  const next = useCallback(() => {
    if (stepIndex < TOUR_STEPS.length - 1) {
      attemptsRef.current = 0;
      setRects((prev) => prev); // keep existing spotlights until next frame swaps in new ones (no dim flash)
      setStepIndex((i) => i + 1);
    } else {
      onClose();
    }
  }, [stepIndex, onClose]);

  const prev = useCallback(() => {
    if (stepIndex > 0) {
      attemptsRef.current = 0;
      setStepIndex((i) => i - 1);
    }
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

  const showSpots = Boolean(rects && rects.length > 0 && measuredStep === stepIndex);
  const textReady = measuredStep === stepIndex;

  return (
    <div className="tour-layer" role="dialog" aria-modal="true" aria-label="App tour">
      <svg
        style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', zIndex: 1501, pointerEvents: 'none' }}
        aria-hidden="true"
      >
        <defs>
          <mask id="fyb-tour-mask" maskUnits="userSpaceOnUse">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {showSpots &&
              rects!.map((r, i) => (
                <rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} rx={12} fill="black" />
              ))}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(14, 18, 15, 0.52)"
          mask="url(#fyb-tour-mask)"
          style={showSpots ? undefined : { display: 'none' }}
        />
        {showSpots &&
          rects!.map((r, i) => (
            <rect
              key={`b-${i}`}
              x={r.x}
              y={r.y}
              width={r.w}
              height={r.h}
              rx={12}
              fill="none"
              stroke="var(--accent-button-bg)"
              strokeWidth={2}
            />
          ))}
      </svg>

      <div className="tour-card tour-card-docked">
        <div className="tour-card-top">
          <span className="tour-step-count">Step {stepIndex + 1} of {TOUR_STEPS.length}</span>
          <button type="button" className="icon-btn" style={{ width: 28, height: 28 }} onClick={onClose} aria-label="Close tour">
            <X size={16} />
          </button>
        </div>
        <h3 className="tour-title" style={{ visibility: textReady ? 'visible' : 'hidden' }}>{step.title}</h3>
        <p className="tour-body" style={{ visibility: textReady ? 'visible' : 'hidden' }}>{step.body}</p>
        <div className="tour-progress-track">
          <div className="tour-progress-fill" style={{ width: `${((stepIndex + 1) / TOUR_STEPS.length) * 100}%` }} />
        </div>
        <div className="tour-footer">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Skip
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            {stepIndex > 0 && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={prev}>
                <ArrowLeft size={14} /> Back
              </button>
            )}
            <button type="button" className="btn btn-primary btn-sm" onClick={next}>
              {stepIndex === TOUR_STEPS.length - 1 ? 'Done' : 'Next'}
              {stepIndex < TOUR_STEPS.length - 1 && <ArrowRight size={14} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
