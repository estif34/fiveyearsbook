/**
 * Apply Android / browser system status & navigation bar theme colors.
 *
 * Android Chrome / WebAPK quirk: mutating `content` on an existing
 * `<meta name="theme-color">` via setAttribute does not reliably trigger the
 * 3-button system navigation bar to repaint (and `color-scheme` meta controls
 * dark vs light system button icons). Replacing fresh meta elements forces Chrome
 * to re-evaluate system bars immediately.
 *
 * Colors match the app's solid bottom bar surface (`--bg-elevated`) so the app
 * bottom navigation and the OS navigation bar form one seamless bar.
 */
export function applySystemBarsTheme(theme: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  const surfaceColor = theme === 'dark' ? '#211e1b' : '#fcfaf5';
  applyFreshMeta('theme-color', surfaceColor);
  applyFreshMeta('color-scheme', theme);
}

function applyFreshMeta(name: string, content: string): void {
  const fresh = document.createElement('meta');
  fresh.setAttribute('name', name);
  fresh.setAttribute('content', content);
  const existing = document.head.querySelectorAll(`meta[name="${name}"]`);
  if (existing.length > 0) {
    existing[0].replaceWith(fresh);
    existing.forEach((el, idx) => {
      if (idx > 0) el.remove();
    });
  } else {
    document.head.appendChild(fresh);
  }
}
