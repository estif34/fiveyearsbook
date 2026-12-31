import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { AppearanceSettings } from '../lib/types';

const STORAGE_KEY = 'fyb.appearance.v3';
const LEGACY_STORAGE_KEYS = ['fyb.appearance.v2', 'fyb.appearance.v1'];
const VALID_ACCENTS = ['teal', 'indigo', 'forest', 'plum', 'burgundy', 'ink'];

const DEFAULT_APPEARANCE: AppearanceSettings = {
  mode: 'light',
  accent: 'teal',
  fontSize: 'medium',
};

interface ThemeContextValue {
  appearance: AppearanceSettings;
  resolvedTheme: 'light' | 'dark';
  setMode: (mode: AppearanceSettings['mode']) => void;
  toggleTheme: () => void;
  setAccent: (accent: AppearanceSettings['accent']) => void;
  setFontSize: (fontSize: AppearanceSettings['fontSize']) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readAppearance(): AppearanceSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // Keep light/dark and font-size preferences from previous versions, adopt new default theme.
      let base: Partial<AppearanceSettings> = {};
      for (const key of LEGACY_STORAGE_KEYS) {
        const legacy = localStorage.getItem(key);
        if (legacy) {
          const parsed = JSON.parse(legacy) as Partial<AppearanceSettings>;
          base = { mode: parsed.mode, fontSize: parsed.fontSize };
          break;
        }
      }
      return {
        ...DEFAULT_APPEARANCE,
        mode: ['light', 'dark', 'system'].includes(base.mode || '') ? (base.mode as AppearanceSettings['mode']) : 'light',
        fontSize: ['small', 'medium', 'large'].includes(base.fontSize || '') ? (base.fontSize as AppearanceSettings['fontSize']) : 'medium',
      };
    }
    const parsed = JSON.parse(raw) as Partial<AppearanceSettings>;
    return {
      mode: ['light', 'dark', 'system'].includes(parsed.mode || '') ? (parsed.mode as AppearanceSettings['mode']) : 'light',
      accent: VALID_ACCENTS.includes(parsed.accent || '') ? (parsed.accent as AppearanceSettings['accent']) : 'teal',
      fontSize: ['small', 'medium', 'large'].includes(parsed.fontSize || '') ? (parsed.fontSize as AppearanceSettings['fontSize']) : 'medium',
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [appearance, setAppearance] = useState<AppearanceSettings>(readAppearance);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)').matches : false,
  );

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: 'light' | 'dark' = appearance.mode === 'system' ? (systemDark ? 'dark' : 'light') : appearance.mode;

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
    document.documentElement.dataset.accent = appearance.accent;
    document.documentElement.dataset.fontSize = appearance.fontSize;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
    } catch {
      // storage blocked
    }
    // Keep Android system status/navigation bars and PWA title bar in sync with surface color
    // so there is never a stuck strip below the bottom navigation when switching themes.
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', resolvedTheme === 'dark' ? '#211e1b' : '#fcfaf5');
  }, [appearance, resolvedTheme]);

  const setMode = useCallback((mode: AppearanceSettings['mode']) => setAppearance((a) => ({ ...a, mode })), []);
  const toggleTheme = useCallback(() => {
    setAppearance((a) => ({ ...a, mode: (a.mode === 'system' ? (systemDark ? 'dark' : 'light') : a.mode) === 'dark' ? 'light' : 'dark' }));
  }, [systemDark]);
  const setAccent = useCallback((accent: AppearanceSettings['accent']) => setAppearance((a) => ({ ...a, accent })), []);
  const setFontSize = useCallback((fontSize: AppearanceSettings['fontSize']) => setAppearance((a) => ({ ...a, fontSize })), []);

  const value = useMemo(
    () => ({ appearance, resolvedTheme, setMode, toggleTheme, setAccent, setFontSize }),
    [appearance, resolvedTheme, setMode, toggleTheme, setAccent, setFontSize],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
