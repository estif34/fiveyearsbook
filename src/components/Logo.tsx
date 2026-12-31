import React from 'react';

export function LogoMark({ size = 30 }: { size?: number }) {
  // Slanted full fountain pen (barrel, clip, collar, nib) on a theme-colored tile.
  // Tile & cutouts follow --accent-button-bg so switching accent themes updates the logo too.
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="logo-mark">
      <rect width="64" height="64" rx="16" fill="var(--accent-button-bg)" />
      <g transform="rotate(38 32 32)">
        <rect x="25" y="8" width="14" height="24" rx="4.5" fill="#fbfaf6" />
        <path d="M39 11 H41.4 C42.1 11 42.5 11.5 42.5 12.2 V27" stroke="#fbfaf6" strokeWidth="2.5" strokeLinecap="round" />
        <rect x="25.8" y="31.5" width="12.4" height="4.5" rx="1.4" fill="var(--accent-button-bg)" opacity="0.28" />
        <path d="M26.4 36 H37.6 C38 41.5 35.3 47 32 50.5 C28.7 47 26 41.5 26.4 36 Z" fill="#fbfaf6" />
        <circle cx="32" cy="40.5" r="1.7" fill="var(--accent-button-bg)" />
        <line x1="32" y1="42.3" x2="32" y2="49.5" stroke="var(--accent-button-bg)" strokeWidth="1.8" strokeLinecap="round" />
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

export function ThemeToggle({ className = '' }: { className?: string }) {
  // Lazy import avoided by taking props via hook in caller or local hook:
  return <ThemeToggleInner className={className} />;
}

import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

function ThemeToggleInner({ className = '' }: { className?: string }) {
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
