import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppBasePath } from '../context/AppBaseContext';
import { appTarget } from './urls';

/** Navigate to the Five-Year Log for a specific calendar date, whether on /app or an app subdomain. */
export function useOpenLogDate() {
  const navigate = useNavigate();
  const base = useAppBasePath();
  return useCallback(
    (date: string, openEditor = false) => {
      if (base) {
        navigate(`${base}?date=${date}${openEditor ? '&write=1' : ''}`);
        return;
      }
      const root = appTarget('');
      const search = `?date=${date}${openEditor ? '&write=1' : ''}`;
      const target = root.external ? { href: `${root.href}${search}`, external: true } : { href: `${root.href}${search}`, external: false };
      if (target.external) window.location.href = target.href;
      else navigate(target.href);
    },
    [navigate, base],
  );
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
