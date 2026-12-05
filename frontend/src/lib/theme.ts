/* Light or dark look, kept on this device. "auto" follows the phone's own setting. The resolved theme goes on
   <html data-theme>, which swaps the colour tokens in styles.css, and maps switch basemap when it changes. */
import { useLayoutEffect, useSyncExternalStore } from 'react';

export type ThemePref = 'auto' | 'light' | 'dark';
export type Theme = 'light' | 'dark';
const KEY = 'ridelog.theme';
const subs = new Set<() => void>();
const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : null;

let forced = 0;
let pref: ThemePref = 'dark';
try { const v = localStorage.getItem(KEY); if (v === 'auto' || v === 'light' || v === 'dark') pref = v } catch { /* private mode */ }

const resolve = (): Theme => pref === 'auto' ? (mq?.matches ? 'light' : 'dark') : pref;
let theme: Theme = resolve();

function apply() {
  theme = resolve();
  if (forced) { subs.forEach(f => f()); return }
  const html = document.documentElement;
  html.dataset.theme = theme;
  html.style.colorScheme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f3f0e8' : '#0b0b0a');
  subs.forEach(f => f());
}
apply();
mq?.addEventListener?.('change', () => { if (pref === 'auto') apply() });

export function setThemePref(p: ThemePref) {
  pref = p;
  try { localStorage.setItem(KEY, p) } catch { /* private mode */ }
  apply();
}
export const getTheme = () => theme;
export const isDarkTheme = () => theme === 'dark';
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } };
export const useTheme = () => useSyncExternalStore(sub, () => theme, () => 'dark' as Theme);
export const useThemePref = () => useSyncExternalStore(sub, () => pref, () => 'dark' as ThemePref);

/** The landing page is built on dark night photos, so it stays dark whatever the switch says. */
export function useForceDark() {
  useLayoutEffect(() => {
    forced++; document.documentElement.dataset.theme = 'dark'; document.documentElement.style.colorScheme = 'dark';
    return () => { if (--forced === 0) apply() };
  }, []);
}
