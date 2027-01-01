import React, { useCallback, useLayoutEffect, useEffect, useRef, useState } from 'react';
import { useAppBasePath } from '../context/AppBaseContext';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { isAppSubdomain } from '../lib/urls';

interface TourStep {
  title: string;
  body: string;
  route: string;
  selector: string;
}

/**
 * Revised tour: one spotlight target per step, focused only on the core parts of the app.
 * (Log -> Write -> Search -> Insights -> Start-year preferences -> SQLite .zip backups)
 */
const TOUR_STEPS: TourStep[] = [
  {
    title: 'The Five-Year Log',
    route: '',
    selector: '.log-toolbar',
    body: 'Main page: one date across five years. Switch days here — press T for today, or [ and ] for previous/next day.',
  },
  {
    title: 'Write & daily question',
    route: '',
    selector: '.year-column.is-current-year',
    body: 'Write in this card for today. The daily question is optional and returns every year on this date.',
  },
  {
    title: 'Search',
    route: '/search',
    selector: '.search-bar-wrap',
    body: 'Find any entry instantly — typos are okay. Press / anywhere in the app to jump straight to search.',
  },
  {
    title: 'Streaks & insights',
    route: '/insights',
    selector: '.kpi-grid',
    body: 'Current and longest streaks, percentage of the year gone, and week number (W1 to W53).',
  },
  {
    title: 'Start year preferences',
    route: '/settings',
    selector: '.preset-options',
    body: 'Choose which five years your log shows — past five years, coming five years, or any custom start year.',
  },
  {
    title: 'SQLite .zip backups',
    route: '/settings',
    selector: '.export-card.recommended',
    body: 'Export your whole journal as a .zip with a real SQLite database, optionally password-protected. Keep backups somewhere safe.',
  },
];

interface SpotRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function TourOverlay({ onClose }: { onClose: () => void }) {
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<SpotRect | null>(null);
  const [measuredStep, setMeasuredStep] = useState<number | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const attemptsRef = useRef(0);

  const open = true;
  const demoBase = useAppBasePath();
  const base = demoBase !== null ? demoBase : isAppSubdomain() ? '' : '/app';
  const step = TOUR_STEPS[stepIndex];

  // Synchronous layout effect: instant scroll + measure before browser paint so spotlight & text appear together.
  useLayoutEffect(() => {
    if (!open) {
      setRect(null);
      setMeasuredStep(null);
      return;
    }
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

      const el = document.querySelector(step.selector) as HTMLElement | null;
      if (el) {
        // Always center the target in the viewport so sticky headers/cards never cover it.
        el.scrollIntoView({ behavior: 'auto', block: 'center' });
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
          setMeasuredStep(stepIndex);
          return;
        }
      }

      attemptsRef.current += 1;
      if (attemptsRef.current < 20) {
        timer = window.setTimeout(tick, 35);
      } else {
        setRect(null);
        setMeasuredStep(stepIndex);
      }
    };

    attemptsRef.current = 0;
    tick();

    return () => {
      cancelled = true;
      if (timer != null) window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stepIndex, location.pathname]);

  // Keep spotlight attached to the element if window resizes or user scrolls.
  useEffect(() => {
    if (!open || measuredStep !== stepIndex || !rect) return;
    let raf = 0;
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = document.querySelector(step.selector) as HTMLElement | null;
        if (!el) return;
        const r = el.getBoundingClientRect();
        if (r.width > 0) setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      });
    };
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, measuredStep, stepIndex, step.selector, Boolean(rect)]);

  const next = useCallback(() => {
    if (stepIndex < TOUR_STEPS.length - 1) {
      attemptsRef.current = 0;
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

  const ready = measuredStep === stepIndex;
  const showSpot = Boolean(ready && rect);

  const pad = 8;
  let spotlightStyle: React.CSSProperties | null = null;
  let cardStyle: React.CSSProperties = {
    left: '50%',
    top: '50%',
    transform: 'translate(-50%, -50%)',
    width: Math.min(380, window.innerWidth - 32),
  };

  if (showSpot && rect) {
    const sl = Math.max(6, rect.left - pad);
    const st = Math.max(6, rect.top - pad);
    const sw = Math.min(rect.width + pad * 2, window.innerWidth - sl - 6);
    const sh = Math.min(rect.height + pad * 2, window.innerHeight - st - 6);
    spotlightStyle = {
      position: 'fixed',
      top: st,
      left: sl,
      width: sw,
      height: sh,
      zIndex: 1501,
    };

    const cardWidth = Math.min(380, window.innerWidth - 32);
    const clampedLeft = Math.max(16, Math.min(sl + sw / 2 - cardWidth / 2, window.innerWidth - cardWidth - 16));
    const spaceBelow = window.innerHeight - (st + sh);
    const spaceAbove = st;

    if (spaceBelow >= 230) {
      cardStyle = { left: clampedLeft, top: st + sh + 14, width: cardWidth };
    } else if (spaceAbove >= 230) {
      // CSS transform pulls card up by its own height so its bottom sits 14px above the spotlight.
      cardStyle = { left: clampedLeft, top: st - 14, transform: 'translateY(-100%)', width: cardWidth };
    } else {
      // Very small screen where neither side fits a full card cleanly: pin below top bar, clear of target center.
      cardStyle = { left: '50%', bottom: 20, transform: 'translateX(-50%)', width: cardWidth, top: 'auto' };
    }
  }

  return (
    <div className="tour-layer" role="dialog" aria-modal="true" aria-label="App tour">
      {showSpot ? (
        <div className="tour-spotlight" style={spotlightStyle!} aria-hidden="true" />
      ) : (
        <div className="tour-dim-full" style={{ zIndex: 1500 }} />
      )}

      <div
        className="tour-card tour-card-floating"
        style={{ ...cardStyle, position: 'fixed', zIndex: 1502, visibility: ready ? 'visible' : 'hidden' }}
      >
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
