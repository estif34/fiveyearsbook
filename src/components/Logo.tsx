import React from 'react';

export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="logo-mark">
      <rect width="64" height="64" rx="16" fill="#2f6b4f" />
      <path d="M32 10.5 L42.5 25 C43.2 32 38.4 41 32 47 C25.6 41 20.8 32 21.5 25 Z" fill="#f7fbf8" />
      <circle cx="32" cy="28" r="2.5" fill="#2f6b4f" />
      <line x1="32" y1="30.5" x2="32" y2="46" stroke="#2f6b4f" strokeWidth="2.2" strokeLinecap="round" />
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
