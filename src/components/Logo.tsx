import React from 'react';

export function LogoMark({ size = 30 }: { size?: number }) {
  // Slanted full fountain pen (cap barrel, clip, collar band, nib) on a theme-colored tile.
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="logo-mark">
      <rect width="64" height="64" rx="16" fill="var(--logo-tile-bg, #17746d)" />
      <g transform="rotate(38 32 32)">
        <path d="M37.4 9.5 H39.4 C40.3 9.5 40.8 10.1 40.8 11 V25" stroke="#fbfaf6" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        <rect x="26.5" y="7" width="11" height="25" rx="4" fill="#fbfaf6" />
        <rect x="26.5" y="31" width="11" height="5" fill="#fbfaf6" />
        <line x1="27" y1="33.5" x2="37" y2="33.5" stroke="var(--logo-tile-bg, #17746d)" strokeWidth="1.2" />
        <path d="M26.8 36 L37.2 36 C37.5 40.8 35 46.8 32 50.5 C29 46.8 26.5 40.8 26.8 36 Z" fill="#fbfaf6" />
        <circle cx="32" cy="40.5" r="1.6" fill="var(--logo-tile-bg, #17746d)" />
        <line x1="32" y1="42.3" x2="32" y2="49.3" stroke="var(--logo-tile-bg, #17746d)" strokeWidth="1.7" strokeLinecap="round" />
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
