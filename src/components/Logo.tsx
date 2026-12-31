import React from 'react';

export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="logo-mark">
      <rect width="64" height="64" rx="16" fill="var(--bg-subtle)" stroke="var(--border-strong)" strokeWidth="1.5" />
      <rect x="11" y="15" width="6" height="34" rx="3" fill="var(--border-strong)" />
      <rect x="21" y="15" width="6" height="34" rx="3" fill="var(--text-muted)" opacity="0.55" />
      <rect x="31" y="12" width="7" height="40" rx="3.5" fill="var(--accent)" />
      <rect x="41" y="15" width="6" height="34" rx="3" fill="var(--text-muted)" opacity="0.55" />
      <rect x="51" y="15" width="4" height="34" rx="2" fill="var(--border-strong)" />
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
