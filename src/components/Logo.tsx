import React from 'react';

export function LogoMark({ size = 30 }: { size?: number }) {
  // Classic flat-top fountain pen (no pocket clip): vintage cap, band ring, leaf nib.
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="logo-mark">
      <rect width="64" height="64" rx="16" fill="var(--logo-tile-bg, #17746d)" />
      <g transform="rotate(38 32 32)">
        <rect x="25.2" y="7" width="13.6" height="22.5" rx="3.4" fill="#fbfaf6" />
        <rect x="24.8" y="29.5" width="14.4" height="4.5" fill="#fbfaf6" />
        <line x1="25.4" y1="31.75" x2="38.6" y2="31.75" stroke="var(--logo-tile-bg, #17746d)" strokeWidth="1.2" />
        <path d="M25.8 34 H38.2 C38.6 40 35.4 46.2 32 50 C28.6 46.2 25.4 40 25.8 34 Z" fill="#fbfaf6" />
        <circle cx="32" cy="39.8" r="1.7" fill="var(--logo-tile-bg, #17746d)" />
        <line x1="32" y1="41.7" x2="32" y2="49" stroke="var(--logo-tile-bg, #17746d)" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function LogoWordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`logo-wordmark ${compact ? 'compact' : ''}`}>
      <LogoMark size={32} />
      {!compact && (
        <span className="logo-text">
          five<span className="logo-years">years</span>book
        </span>
      )}
    </span>
  );
}

import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { resolvedTheme, toggleTheme } = useTheme();
  return (
    <button
      type="button"
      className={`icon-btn ${className}`}
      onClick={toggleTheme}
      title={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {resolvedTheme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}
