// Copied from KalNote (apps/extension/src/lib/theme.ts).
export type ThemePref = 'light' | 'dark' | 'system';

// The theme lives in localStorage, read before the first paint so the splash
// already uses the right colours.
const KEY = 'kalhub.theme';
const media = () => matchMedia('(prefers-color-scheme: dark)');
let current: ThemePref = 'system';

function paint() {
  const dark = current === 'dark' || (current === 'system' && media().matches);
  const html = document.documentElement;
  html.classList.add('theme-switching');
  html.classList.toggle('dark', dark);
  html.style.colorScheme = dark ? 'dark' : 'light';
  requestAnimationFrame(() => html.classList.remove('theme-switching'));
}

export function applyTheme(pref: ThemePref) {
  current = pref;
  try {
    localStorage.setItem(KEY, pref);
  } catch {
    /* ignore */
  }
  paint();
}

export function initTheme() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') current = saved;
  } catch {
    /* ignore */
  }
  paint();
  media().addEventListener('change', () => current === 'system' && paint());
}

/** KalHub addition: the saved preference, for the theme switcher's initial state. */
export function currentTheme(): ThemePref {
  return current;
}
