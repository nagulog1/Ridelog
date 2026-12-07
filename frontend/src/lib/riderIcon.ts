/* The rider's icon on the map: the dot, the arrow, or a vehicle in a coin (design D "Lime coin", made in Adobe Express).
   Vehicles are side views that stay upright; a notch on the coin's edge turns to show the heading.
   Fixed colours, not theme tokens: the white outer ring keeps the icon visible on both the dark and light maps. */
import { useSyncExternalStore } from 'react';

export type RiderIcon = 'dot' | 'arrow' | 'motorbike' | 'scooter' | 'bicycle' | 'car';
const L = '#d4ff3a', K = '#0b0b0a', W = '#f3f0e8';
const COIN_BG = L, GLYPH = K, HUB = L; // design E would swap these: K, L, K

/** Side-view vehicles, 48×48, facing right. */
const GLYPHS: Record<'motorbike' | 'scooter' | 'bicycle' | 'car', (f: string, h: string) => string> = {
  motorbike: (f, h) => `<circle cx="11" cy="33" r="7" fill="${f}"/><circle cx="37" cy="33" r="7" fill="${f}"/><circle cx="11" cy="33" r="2.6" fill="${h}"/><circle cx="37" cy="33" r="2.6" fill="${h}"/><path d="M13 27L20 20.5 30 19.5 36 22.5 41 27.5H34L29 31H18z" fill="${f}"/><path d="M37 33L33.5 21" stroke="${f}" stroke-width="3" stroke-linecap="round"/><circle cx="26.5" cy="11.5" r="4.3" fill="${f}"/><path d="M21 21L25.5 15.5 29.5 17 26.5 22z" fill="${f}"/><path d="M28.5 17.5L34 21" stroke="${f}" stroke-width="2.6" stroke-linecap="round"/>`,
  scooter: (f, h) => `<circle cx="12" cy="35" r="5.8" fill="${f}"/><circle cx="37" cy="35" r="5.8" fill="${f}"/><circle cx="12" cy="35" r="2.1" fill="${h}"/><circle cx="37" cy="35" r="2.1" fill="${h}"/><path d="M5 31C5 23 11 20.5 17 21.5L25 31z" fill="${f}"/><path d="M8 19.5H20.5" stroke="${f}" stroke-width="4" stroke-linecap="round"/><path d="M17 31.5H33" stroke="${f}" stroke-width="4" stroke-linecap="round"/><path d="M30 33L34 13.5H38.5L40.5 31z" fill="${f}"/><path d="M33 11.5H41" stroke="${f}" stroke-width="3" stroke-linecap="round"/>`,
  bicycle: f => `<g fill="none" stroke="${f}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="32" r="7.5"/><circle cx="37" cy="32" r="7.5"/><path d="M11 32L18.5 21H31.5L37 32M18.5 21L24 32H11M31.5 21L29.5 15H34M16 17.5H22"/></g><circle cx="24" cy="32" r="2.2" fill="${f}"/>`,
  car: (f, h) => `<path d="M3.5 32V26.5C3.5 24.5 5 23.3 8 22.6L14.5 15.2C15.6 14 17.2 13.3 19 13.3H30.5C32.3 13.3 33.8 14 34.8 15.3L40.6 22.5C43 23 44.5 24.3 44.5 26.5V32z" fill="${f}"/><path d="M16.5 21.5L20 16.6H25.5V21.5zM28 16.6H30.8L34.6 21.5H28z" fill="${h}"/><circle cx="13" cy="33" r="5.3" fill="${f}"/><circle cx="35" cy="33" r="5.3" fill="${f}"/><circle cx="13" cy="33" r="2.2" fill="${h}"/><circle cx="35" cy="33" r="2.2" fill="${h}"/>`,
};

export const ICONS: { id: RiderIcon; label: string }[] = [
  { id: 'dot', label: 'Dot' }, { id: 'arrow', label: 'Arrow' }, { id: 'motorbike', label: 'Motorbike' },
  { id: 'scooter', label: 'Scooter' }, { id: 'bicycle', label: 'Bicycle' }, { id: 'car', label: 'Car' },
];
const isVehicle = (i: RiderIcon): i is keyof typeof GLYPHS => i in GLYPHS;
/** The arrow turns as a whole; vehicles turn only their notch; the dot doesn't turn. */
export const turns = (i: RiderIcon) => i === 'arrow';

/** The icon as SVG, for the map and the picker. viewBox is centred on the rider. */
export function iconSvg(i: RiderIcon, px = 40) {
  if (i === 'dot') return '';
  if (i === 'arrow') return `<svg viewBox="-20 -20 40 40" width="${px}" height="${px}" aria-hidden="true"><path d="M0-17l14 33-14-8-14 8z" fill="${L}" stroke="${W}" stroke-width="7" stroke-linejoin="round"/><path d="M0-17l14 33-14-8-14 8z" fill="${L}" stroke="${K}" stroke-width="3" stroke-linejoin="round"/></svg>`;
  return `<svg viewBox="-30 -30 60 60" width="${px}" height="${px}" aria-hidden="true"><circle r="29" fill="${W}"/><circle r="26.5" fill="${K}"/><circle r="23.5" fill="${COIN_BG}"/><g transform="translate(-19.5 -21.5) scale(.82)">${GLYPHS[i](GLYPH, HUB)}</g></svg>`;
}

/** The map marker's element. For vehicles, call setHeading(deg relative to the screen) to turn the notch. */
export function riderEl(i: RiderIcon): HTMLDivElement & { setHeading?: (deg: number | null) => void } {
  const d = document.createElement('div') as HTMLDivElement & { setHeading?: (deg: number | null) => void };
  if (i === 'dot') { d.className = 'me'; return d }
  if (i === 'arrow') { d.className = 'rider-icon'; d.innerHTML = iconSvg(i, 38); return d }
  d.className = 'rider-coin';
  d.innerHTML = `<div class="rider-notch"><svg viewBox="-12 -8 24 16" width="24" height="16"><path d="M0-6.5L9.5 6.5H-9.5z" fill="${L}" stroke="${K}" stroke-width="2.6" stroke-linejoin="round"/></svg></div>${iconSvg(i, 50)}`;
  const notch = d.firstElementChild as HTMLElement;
  d.setHeading = deg => { notch.style.display = deg == null ? 'none' : ''; if (deg != null) notch.style.transform = `rotate(${deg}deg)` };
  d.setHeading(null);
  return d;
}

const KEY = 'ridelog.riderIcon';
let icon: RiderIcon = 'dot';
try { const v = localStorage.getItem(KEY) as RiderIcon | null; if (v && ICONS.some(x => x.id === v)) icon = v } catch { /* private mode */ }
const subs = new Set<() => void>();
export const riderIcon = () => icon;
export function setRiderIcon(i: RiderIcon) { icon = i; try { localStorage.setItem(KEY, i) } catch { /* private mode */ } subs.forEach(f => f()) }
export const useRiderIcon = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, riderIcon, () => 'dot' as RiderIcon);
export { isVehicle };
