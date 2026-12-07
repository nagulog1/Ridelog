/* The rider's icon on the map: a dot, the nav arrow, or a vehicle seen from above (design A, chosen in Adobe Express).
   Vehicles and the arrow point "up" and turn with the rider's heading. Kept on this device. */
import { useSyncExternalStore } from 'react';

export type RiderIcon = 'dot' | 'arrow' | 'motorbike' | 'scooter' | 'bicycle' | 'car';
const L = 'var(--amber)', K = 'var(--ink)';
const SVG: Record<Exclude<RiderIcon, 'dot'>, string> = {
  motorbike: `<rect x="17" y="1.5" width="6" height="10" rx="3" fill="${K}"/><rect x="10" y="10" width="20" height="3.2" rx="1.6" fill="${K}"/><path d="M20 8c6 0 7 6 6.2 14l-.9 10c-.6 4-10 4-10.6 0l-.9-10C13 14 14 8 20 8z" fill="${L}" stroke="${K}" stroke-width="2.4"/><circle cx="20" cy="19.5" r="5.2" fill="${K}"/><rect x="19" y="14.6" width="2" height="9.8" rx="1" fill="${L}"/><rect x="17" y="30.5" width="6" height="8.5" rx="3" fill="${K}"/>`,
  scooter: `<rect x="17.5" y="1.5" width="5" height="8" rx="2.5" fill="${K}"/><rect x="11" y="8" width="18" height="3.2" rx="1.6" fill="${K}"/><path d="M20 9c5 0 7 3 7 7v15c0 5-14 5-14 0V16c0-4 2-7 7-7z" fill="${L}" stroke="${K}" stroke-width="2.4"/><circle cx="20" cy="23" r="5" fill="${K}"/><rect x="19" y="18.3" width="2" height="9.4" rx="1" fill="${L}"/><rect x="17.5" y="32" width="5" height="7" rx="2.5" fill="${K}"/>`,
  bicycle: `<rect x="18.3" y="1" width="3.4" height="12" rx="1.7" fill="${K}"/><rect x="18.3" y="27" width="3.4" height="12" rx="1.7" fill="${K}"/><rect x="11" y="10.5" width="18" height="3" rx="1.5" fill="${K}"/><path d="M12.5 18.5c0-3 3.4-4.5 7.5-4.5s7.5 1.5 7.5 4.5-3.4 6.5-7.5 6.5-7.5-3.5-7.5-6.5z" fill="${L}" stroke="${K}" stroke-width="2.4"/><circle cx="20" cy="17.5" r="3.6" fill="${K}"/>`,
  car: `<rect x="9.5" y="2.5" width="21" height="35" rx="7" fill="${L}" stroke="${K}" stroke-width="2.4"/><path d="M12.5 13.5Q20 10 27.5 13.5L26 18.5H14z" fill="${K}"/><path d="M14 29h12l1.3 3.6Q20 35 12.7 32.6z" fill="${K}"/><rect x="8" y="14" width="2.5" height="4" rx="1" fill="${K}"/><rect x="29.5" y="14" width="2.5" height="4" rx="1" fill="${K}"/>`,
  arrow: `<path d="M20 3l14 33-14-8-14 8z" fill="${L}" stroke="${K}" stroke-width="3" stroke-linejoin="round"/>`,
};
export const ICONS: { id: RiderIcon; label: string }[] = [
  { id: 'dot', label: 'Dot' }, { id: 'arrow', label: 'Arrow' }, { id: 'motorbike', label: 'Motorbike' },
  { id: 'scooter', label: 'Scooter' }, { id: 'bicycle', label: 'Bicycle' }, { id: 'car', label: 'Car' },
];
/** Does this icon turn with the rider? The dot doesn't. */
export const turns = (i: RiderIcon) => i !== 'dot';
export const iconSvg = (i: RiderIcon, px = 40) => i === 'dot' ? '' : `<svg viewBox="0 0 40 40" width="${px}" height="${px}" aria-hidden="true">${SVG[i]}</svg>`;

/** The map marker's element. */
export function riderEl(i: RiderIcon) {
  const d = document.createElement('div');
  if (i === 'dot') { d.className = 'me'; return d }
  d.className = 'rider-icon'; d.innerHTML = iconSvg(i, i === 'arrow' ? 34 : 50); return d;
}

const KEY = 'ridelog.riderIcon';
let icon: RiderIcon = 'dot';
try { const v = localStorage.getItem(KEY) as RiderIcon | null; if (v && ICONS.some(x => x.id === v)) icon = v } catch { /* private mode */ }
const subs = new Set<() => void>();
export const riderIcon = () => icon;
export function setRiderIcon(i: RiderIcon) { icon = i; try { localStorage.setItem(KEY, i) } catch { /* private mode */ } subs.forEach(f => f()) }
export const useRiderIcon = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, riderIcon, () => 'dot' as RiderIcon);
