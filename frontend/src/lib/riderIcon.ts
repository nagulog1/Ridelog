/* The rider's icon on the map: a dot, the nav arrow, or a vehicle seen from above (design A, chosen by nagul).
   Vehicles and the arrow point "up" and turn with the rider's heading. Kept on this device.
   Fixed colours, not theme tokens, and every icon gets a white outline (an SVG dilate filter) plus a dark shadow,
   so it stands out on both the dark and the light map. */
import { useSyncExternalStore } from 'react';

export type RiderIcon = 'dot' | 'arrow' | 'motorbike' | 'scooter' | 'bicycle' | 'car';
const L = '#d4ff3a', K = '#0b0b0a', W = '#f3f0e8';

/** Top-down shapes in a 40×48 box, front at the top. */
const SVG: Record<Exclude<RiderIcon, 'dot'>, string> = {
  // front tyre, bars with grips, tank, rider (shoulders, arms, helmet with visor), seat, rear tyre
  motorbike: `<rect x="17" y="0" width="6" height="12" rx="3" fill="${K}"/><rect x="7" y="10" width="26" height="3.4" rx="1.7" fill="${K}"/><rect x="5" y="9.6" width="5" height="4.2" rx="2" fill="${L}" stroke="${K}" stroke-width="1.6"/><rect x="30" y="9.6" width="5" height="4.2" rx="2" fill="${L}" stroke="${K}" stroke-width="1.6"/><path d="M20 12c4.5 0 6 3 6 7l-1 15c-.3 4-9.7 4-10 0l-1-15c0-4 1.5-7 6-7z" fill="${L}" stroke="${K}" stroke-width="2.2"/><path d="M11 24c0-3 4-5 9-5s9 2 9 5-4 5-9 5-9-2-9-5z" fill="${K}"/><path d="M12.5 22L9 13M27.5 22L31 13" stroke="${K}" stroke-width="3" stroke-linecap="round"/><circle cx="20" cy="21" r="5.2" fill="${K}" stroke="${L}" stroke-width="1.6"/><path d="M16.4 18.6a5 5 0 0 1 7.2 0" stroke="${L}" stroke-width="2" fill="none" stroke-linecap="round"/><rect x="17" y="36" width="6" height="12" rx="3" fill="${K}"/>`,
  // front tyre, bars, wide leg shield, floorboard, rider, rear tyre
  scooter: `<rect x="17.5" y="0" width="5" height="9" rx="2.5" fill="${K}"/><rect x="9" y="7.5" width="22" height="3.4" rx="1.7" fill="${K}"/><path d="M11 13c0-2 3-3.5 9-3.5s9 1.5 9 3.5v4H11z" fill="${L}" stroke="${K}" stroke-width="2.2"/><path d="M14 17h12v19c0 5-12 5-12 0z" fill="${L}" stroke="${K}" stroke-width="2.2"/><path d="M11.5 27c0-3 3.8-5 8.5-5s8.5 2 8.5 5-3.8 4.5-8.5 4.5-8.5-1.5-8.5-4.5z" fill="${K}"/><path d="M13 25L10 11M27 25L30 11" stroke="${K}" stroke-width="2.8" stroke-linecap="round"/><circle cx="20" cy="24.5" r="4.8" fill="${K}" stroke="${L}" stroke-width="1.6"/><path d="M16.8 22.3a4.5 4.5 0 0 1 6.4 0" stroke="${L}" stroke-width="1.8" fill="none" stroke-linecap="round"/><rect x="17.5" y="39" width="5" height="9" rx="2.5" fill="${K}"/>`,
  // thin tyres, wide bars, rider in a lime jersey with a black helmet
  bicycle: `<rect x="18.4" y="0" width="3.2" height="15" rx="1.6" fill="${K}"/><rect x="18.4" y="33" width="3.2" height="15" rx="1.6" fill="${K}"/><rect x="8" y="12" width="24" height="3" rx="1.5" fill="${K}"/><path d="M12 25c0-4.5 3.6-7 8-7s8 2.5 8 7-3.6 7-8 7-8-2.5-8-7z" fill="${L}" stroke="${K}" stroke-width="2.2"/><path d="M13.5 21.5L10 13.5M26.5 21.5L30 13.5" stroke="${K}" stroke-width="2.8" stroke-linecap="round"/><ellipse cx="20" cy="22" rx="4.6" ry="5.4" fill="${K}"/><path d="M17 19.5h6" stroke="${L}" stroke-width="1.6" stroke-linecap="round"/>`,
  // body, headlights, windscreen, roof, rear window, mirrors
  car: `<rect x="7" y="9.6" width="4" height="3.4" rx="1.4" fill="${K}"/><rect x="29" y="9.6" width="4" height="3.4" rx="1.4" fill="${K}"/><rect x="9" y="1" width="22" height="46" rx="8" fill="${L}" stroke="${K}" stroke-width="2.2"/><rect x="11.5" y="3" width="5" height="2.6" rx="1.3" fill="${W}" stroke="${K}" stroke-width="1"/><rect x="23.5" y="3" width="5" height="2.6" rx="1.3" fill="${W}" stroke="${K}" stroke-width="1"/><path d="M12 15.5Q20 11.5 28 15.5L26.6 21H13.4z" fill="${K}"/><rect x="13.4" y="22.5" width="13.2" height="12" rx="2" fill="${L}" stroke="${K}" stroke-width="1.6"/><path d="M13.4 36.5h13.2l1.2 4Q20 43 12.2 40.5z" fill="${K}"/>`,
  arrow: `<path d="M20 4l14 36-14-9-14 9z" fill="${L}" stroke="${K}" stroke-width="3" stroke-linejoin="round"/>`,
};
export const ICONS: { id: RiderIcon; label: string }[] = [
  { id: 'dot', label: 'Dot' }, { id: 'arrow', label: 'Arrow' }, { id: 'motorbike', label: 'Motorbike' },
  { id: 'scooter', label: 'Scooter' }, { id: 'bicycle', label: 'Bicycle' }, { id: 'car', label: 'Car' },
];
/** Does this icon turn with the rider? The dot doesn't. */
export const turns = (i: RiderIcon) => i !== 'dot';

let uid = 0;
/** The icon as SVG, for the map and the picker. The white outline comes from a dilate filter around the whole shape. */
export function iconSvg(i: RiderIcon, px = 40) {
  if (i === 'dot') return '';
  const id = `rio${++uid}`;
  return `<svg viewBox="-6 -4 52 56" width="${px}" height="${px}" aria-hidden="true"><defs><filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feMorphology in="SourceAlpha" operator="dilate" radius="2.6" result="d"/><feFlood flood-color="${W}"/><feComposite in2="d" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs><g filter="url(#${id})">${SVG[i]}</g></svg>`;
}

/** The map marker's element. */
export function riderEl(i: RiderIcon) {
  const d = document.createElement('div');
  if (i === 'dot') { d.className = 'me'; return d }
  d.className = 'rider-icon'; d.innerHTML = iconSvg(i, i === 'arrow' ? 40 : 56); return d;
}

const KEY = 'ridelog.riderIcon';
let icon: RiderIcon = 'dot';
try { const v = localStorage.getItem(KEY) as RiderIcon | null; if (v && ICONS.some(x => x.id === v)) icon = v } catch { /* private mode */ }
const subs = new Set<() => void>();
export const riderIcon = () => icon;
export function setRiderIcon(i: RiderIcon) { icon = i; try { localStorage.setItem(KEY, i) } catch { /* private mode */ } subs.forEach(f => f()) }
export const useRiderIcon = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, riderIcon, () => 'dot' as RiderIcon);
