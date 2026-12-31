import React from 'react';

export function LogoMark({ size = 30 }: { size?: number }) {
  // Slanted full fountain pen (cap barrel, clip, collar band, nib) on a theme-colored tile.
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="logo-mark">
      <rect width="64" height="64" rx="16" fill="var(--accent-button-bg)" />
      <g transform="rotate(38 32 32)">
        <path d="M38.5 10.5 H40.8 C41.8 10.5 42.3 11.1 42.3 12.1 V26" stroke="#fbfaf6" strokeWidth="2.8" strokeLinecap="round" fill="none" />
        <rect x="25" y="8" width="14" height="24" rx="4.5" fill="#fbfaf6" />
        <rect x="25" y="31" width="14" height="5" fill="#fbfaf6" />
        <line x1="25.6" y1="33.5" x2="38.4" y2="33.5" stroke="var(--accent-button-bg)" strokeWidth="1.3" />
        <path d="M26.2 36 L37.8 36 C38.2 41 35.5 46.8 32 50.5 C28.5 46.8 25.8 41 26.2 36 Z" fill="#fbfaf6" />
        <circle cx="32" cy="40.5" r="1.7" fill="var(--accent-button-bg)" />
        <line x1="32" y1="42.4" x2="32" y2="49.3" stroke="var(--accent-button-bg)" strokeWidth="1.8" strokeLinecap="round" />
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
