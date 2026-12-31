import React from 'react';

export function LogoMark({ size = 30 }: { size?: number }) {
  // Classic rounded-cigar fountain pen (no pocket clip): smooth rounded cap, band ring, leaf nib.
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="logo-mark">
      <rect width="64" height="64" rx="16" fill="var(--logo-tile-bg, #17746d)" />
      <g transform="rotate(38 32 32)">
        <path d="M25.5 13 C25.5 8 28.2 6.5 32 6.5 C35.8 6.5 38.5 8 38.5 13 V28 H25.5 Z" fill="#fbfaf6" />
        <rect x="25.2" y="28" width="13.6" height="5" fill="#fbfaf6" />
        <line x1="25.8" y1="30.5" x2="38.2" y2="30.5" stroke="var(--logo-tile-bg, #17746d)" strokeWidth="1.2" />
        <path d="M26 33 H38 C38.5 39 35.4 46 32 50 C28.6 46 25.5 39 26 33 Z" fill="#fbfaf6" />
        <circle cx="32" cy="39.2" r="1.7" fill="var(--logo-tile-bg, #17746d)" />
        <line x1="32" y1="41.1" x2="32" y2="49" stroke="var(--logo-tile-bg, #17746d)" strokeWidth="1.8" strokeLinecap="round" />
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
