import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { appTarget } from './urls';

/** Navigate to the Five-Year Log for a specific calendar date, whether on /app or an app subdomain. */
export function useOpenLogDate() {
  const navigate = useNavigate();
  return useCallback(
    (date: string, openEditor = false) => {
      const target = appTarget(`?date=${date}${openEditor ? '&write=1' : ''}`);
      if (target.external) window.location.href = target.href;
      else navigate(target.href);
    },
    [navigate],
  );
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
