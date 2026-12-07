/* The rider's icon on the map: a dot, the nav arrow, or a vehicle seen from above.
   Round 4 (nagul found the outlined icons cartoonish): F "Realistic" (shaded, like a ride-hailing app) and G "Minimal" (flat silhouette).
   Vehicles and the arrow point "up" and turn with the rider's heading. Kept on this device.
   Fixed colours, not theme tokens; a thin white keyline (dilate filter) plus a soft shadow keeps them visible on both maps. */
import { useSyncExternalStore } from 'react';

export type RiderIcon = 'dot' | 'arrow' | 'motorbike' | 'scooter' | 'bicycle' | 'car';
type Shape = Exclude<RiderIcon, 'dot'>;
const STYLE: 'F' | 'G' = 'F';
const L = '#d4ff3a', K = '#0b0b0a', W = '#f3f0e8';

// shared defs per svg
const defs = (id: string) => `<defs>
<linearGradient id="${id}b" x1="0" x2="1"><stop offset="0" stop-color="#8fae16"/><stop offset=".28" stop-color="${L}"/><stop offset=".5" stop-color="#ecffa0"/><stop offset=".72" stop-color="${L}"/><stop offset="1" stop-color="#8fae16"/></linearGradient>
<linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3d33"/><stop offset="1" stop-color="${K}"/></linearGradient>
<linearGradient id="${id}t" x1="0" x2="1"><stop offset="0" stop-color="#000"/><stop offset=".5" stop-color="#3a3a36"/><stop offset="1" stop-color="#000"/></linearGradient>
<radialGradient id="${id}h" cx=".38" cy=".32" r=".7"><stop offset="0" stop-color="#5a5d52"/><stop offset=".45" stop-color="#16170f"/><stop offset="1" stop-color="${K}"/></radialGradient>
<radialGradient id="${id}j" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="#e6ff8a"/><stop offset=".6" stop-color="${L}"/><stop offset="1" stop-color="#8fae16"/></radialGradient>
<filter id="${id}s" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="0" dy="1.2" stdDeviation="1.4" flood-color="#000" flood-opacity=".55"/></filter>
<filter id="${id}k" x="-30%" y="-30%" width="160%" height="160%"><feMorphology in="SourceAlpha" operator="dilate" radius="1.4" result="d"/><feFlood flood-color="${W}"/><feComposite in2="d" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>`;
const F: Record<Shape, (id: string) => string> = {
 car: id => `<g filter="url(#${id}s)"><path d="M12 3.5C14 1.5 26 1.5 28 3.5c2.2 2 3 6 3 10v22c0 5-1 8.5-3 10-2 1.5-14 1.5-16 0-2-1.5-3-5-3-10v-22c0-4 .8-8 3-10z" fill="url(#${id}b)" stroke="#5e7410" stroke-width=".6"/>
<path d="M12.2 15.5c4-2.2 11.6-2.2 15.6 0l-1.6 6.5c-3.6-1-8.8-1-12.4 0z" fill="url(#${id}g)"/><path d="M14 16.3c2-.7 4-.9 6-.9" stroke="#fff" stroke-opacity=".35" stroke-width=".8" fill="none"/>
<path d="M13.6 23.5c3.6-.8 9.2-.8 12.8 0v11c-3.6.6-9.2.6-12.8 0z" fill="${L}" opacity=".5"/><path d="M13.8 23.5c3.6-.8 8.8-.8 12.4 0" stroke="#8fae16" stroke-width=".6" fill="none"/>
<path d="M13.8 36.5c3.6.8 8.8.8 12.4 0l1 4.5c-4.4 1.6-10 1.6-14.4 0z" fill="url(#${id}g)"/>
<path d="M11.6 16.5l1.4 6v12l-1.4 4.5M28.4 16.5l-1.4 6v12l1.4 4.5" stroke="#1d2408" stroke-width=".9" fill="none" opacity=".8"/>
<path d="M8.4 13.6l-1.8.4v2l2 .1M31.6 13.6l1.8.4v2l-2 .1" fill="#1d2408" stroke="#1d2408" stroke-width=".6"/>
<path d="M12.5 3.2c1.5-.8 3-.9 4-.6l-.6 1.8c-1.4 0-2.6.2-3.6.7zM27.5 3.2c-1.5-.8-3-.9-4-.6l.6 1.8c1.4 0 2.6.2 3.6.7z" fill="${W}"/></g>`,
 motorbike: id => `<g filter="url(#${id}s)"><rect x="18" y="0.5" width="4" height="11" rx="2" fill="url(#${id}t)"/><rect x="18" y="36.5" width="4" height="11.5" rx="2" fill="url(#${id}t)"/>
<path d="M8.5 11.6l11.5-1.2 11.5 1.2" stroke="#2b2c27" stroke-width="1.6" fill="none" stroke-linecap="round"/><rect x="6.6" y="10.6" width="3.2" height="2.2" rx="1" fill="#2b2c27"/><rect x="30.2" y="10.6" width="3.2" height="2.2" rx="1" fill="#2b2c27"/>
<path d="M20 11c3.6 0 5 2.6 5 6.5l-.8 9H15.8l-.8-9c0-3.9 1.4-6.5 5-6.5z" fill="url(#${id}b)"/>
<path d="M15.5 26.5h9l-.8 9.5c-.4 2-7 2-7.4 0z" fill="#1c1d18"/>
<path d="M12.4 25c-.4-3.4 3.4-6 7.6-6s8 2.6 7.6 6c-.4 3.6-3.6 6.5-7.6 6.5s-7.2-2.9-7.6-6.5z" fill="url(#${id}j)"/>
<path d="M13.2 23.2L9 12.6M26.8 23.2L31 12.6" stroke="#2b2c27" stroke-width="2.4" stroke-linecap="round"/>
<circle cx="20" cy="21.6" r="4.7" fill="url(#${id}h)"/></g>`,
 scooter: id => `<g filter="url(#${id}s)"><rect x="18.2" y="0.8" width="3.6" height="8" rx="1.8" fill="url(#${id}t)"/><rect x="18.2" y="39.5" width="3.6" height="8.5" rx="1.8" fill="url(#${id}t)"/>
<path d="M10 9.4l10-1.2 10 1.2" stroke="#2b2c27" stroke-width="1.6" fill="none" stroke-linecap="round"/>
<path d="M12 12c0-1.8 3.4-3 8-3s8 1.2 8 3l-.6 5H12.6z" fill="url(#${id}b)"/>
<path d="M14.4 17h11.2l-.4 21c-.4 3-10 3-10.4 0z" fill="url(#${id}b)"/><path d="M16.5 30h7l-.4 8c-.6 1.5-5.6 1.5-6.2 0z" fill="#1c1d18"/>
<path d="M13 26.5c-.3-3 3-5 7-5s7.3 2 7 5c-.3 3-3.2 5-7 5s-6.7-2-7-5z" fill="url(#${id}j)"/>
<path d="M13.8 25L10.8 10.4M26.2 25L29.2 10.4" stroke="#2b2c27" stroke-width="2.2" stroke-linecap="round"/>
<circle cx="20" cy="24" r="4.3" fill="url(#${id}h)"/></g>`,
 bicycle: id => `<g filter="url(#${id}s)"><rect x="19" y="0.5" width="2" height="15" rx="1" fill="url(#${id}t)"/><rect x="19" y="32.5" width="2" height="15.5" rx="1" fill="url(#${id}t)"/>
<path d="M9.5 13.6l10.5-.8 10.5.8" stroke="#2b2c27" stroke-width="1.4" fill="none" stroke-linecap="round"/>
<path d="M13.4 25.5c-.4-4 2.8-6.6 6.6-6.6s7 2.6 6.6 6.6c-.4 3.6-3 6.2-6.6 6.2s-6.2-2.6-6.6-6.2z" fill="url(#${id}j)"/>
<path d="M14.4 22.4L10.6 13.8M25.6 22.4L29.4 13.8" stroke="#2b2c27" stroke-width="2" stroke-linecap="round"/>
<ellipse cx="20" cy="21.4" rx="3.9" ry="4.6" fill="url(#${id}h)"/><path d="M18.4 17.6v7.6M21.6 17.6v7.6" stroke="${L}" stroke-opacity=".5" stroke-width=".6"/></g>`,
 arrow: id => `<g filter="url(#${id}s)"><path d="M20 3l13 37-13-8.5L7 40z" fill="url(#${id}b)"/><path d="M20 3v28.5L7 40z" fill="#000" opacity=".18"/></g>`,
};
const G: Record<Shape, string> = {
 car: `<path d="M12 3.5C14 1.5 26 1.5 28 3.5c2.2 2 3 6 3 10v22c0 5-1 8.5-3 10-2 1.5-14 1.5-16 0-2-1.5-3-5-3-10v-22c0-4 .8-8 3-10z" fill="${L}"/><path d="M12.6 15.5c4-2 10.8-2 14.8 0l-1.4 6c-3.6-.9-8.4-.9-12 0zM13.8 36.5c3.6.7 8.8.7 12.4 0l.9 4c-4.4 1.4-9.8 1.4-14.2 0z" fill="${K}"/>`,
 motorbike: `<rect x="18" y="0.5" width="4" height="11" rx="2" fill="${L}"/><rect x="18" y="36.5" width="4" height="11.5" rx="2" fill="${L}"/><path d="M7 11.2h26" stroke="${L}" stroke-width="2.4" stroke-linecap="round"/><path d="M20 10.5c3.6 0 5 2.6 5 6.5l-.6 18.6c-.4 2.6-8.4 2.6-8.8 0L15 17c0-3.9 1.4-6.5 5-6.5z" fill="${L}"/><path d="M12.4 25c-.4-3.4 3.4-6 7.6-6s8 2.6 7.6 6c-.4 3.6-3.6 6.5-7.6 6.5s-7.2-2.9-7.6-6.5z" fill="${L}"/><path d="M13.5 22.5L9.5 12M26.5 22.5L30.5 12" stroke="${L}" stroke-width="2.6" stroke-linecap="round"/><circle cx="20" cy="21.6" r="4.2" fill="${K}"/>`,
 scooter: `<rect x="18.2" y="0.8" width="3.6" height="8" rx="1.8" fill="${L}"/><rect x="18.2" y="39.5" width="3.6" height="8.5" rx="1.8" fill="${L}"/><path d="M9 9.2h22" stroke="${L}" stroke-width="2.4" stroke-linecap="round"/><path d="M12 12c0-1.8 3.4-3 8-3s8 1.2 8 3l-.6 5h-1l-.6 21c-.4 3-9.2 3-9.6 0l-.6-21h-1z" fill="${L}"/><path d="M13 26.5c-.3-3 3-5 7-5s7.3 2 7 5c-.3 3-3.2 5-7 5s-6.7-2-7-5z" fill="${L}"/><path d="M14 24.5L10.6 10.4M26 24.5L29.4 10.4" stroke="${L}" stroke-width="2.4" stroke-linecap="round"/><circle cx="20" cy="24" r="3.8" fill="${K}"/>`,
 bicycle: `<rect x="18.8" y="0.5" width="2.4" height="15" rx="1.2" fill="${L}"/><rect x="18.8" y="32.5" width="2.4" height="15.5" rx="1.2" fill="${L}"/><path d="M9 13.4h22" stroke="${L}" stroke-width="2.2" stroke-linecap="round"/><path d="M13.4 25.5c-.4-4 2.8-6.6 6.6-6.6s7 2.6 6.6 6.6c-.4 3.6-3 6.2-6.6 6.2s-6.2-2.6-6.6-6.2z" fill="${L}"/><path d="M14.6 22.4L10.6 13.6M25.4 22.4L29.4 13.6" stroke="${L}" stroke-width="2.4" stroke-linecap="round"/><ellipse cx="20" cy="21.4" rx="3.5" ry="4.1" fill="${K}"/>`,
 arrow: `<path d="M20 3l13 37-13-8.5L7 40z" fill="${L}"/>`,
};
export const ICONS: { id: RiderIcon; label: string }[] = [
  { id: 'dot', label: 'Dot' }, { id: 'arrow', label: 'Arrow' }, { id: 'motorbike', label: 'Motorbike' },
  { id: 'scooter', label: 'Scooter' }, { id: 'bicycle', label: 'Bicycle' }, { id: 'car', label: 'Car' },
];
/** Does this icon turn with the rider? The dot doesn't. */
export const turns = (i: RiderIcon) => i !== 'dot';

let uid = 0;
/** The icon as SVG, for the map and the picker. Each copy gets its own gradient/filter ids. */
export function iconSvg(i: RiderIcon, px = 40) {
  if (i === 'dot') return '';
  const id = `rio${++uid}`;
  const body = STYLE === 'F' ? `<g filter="url(#${id}k)">${F[i](id)}</g>` : `<g filter="url(#${id}s)"><g filter="url(#${id}k)">${G[i]}</g></g>`;
  return `<svg viewBox="-5 -3 50 54" width="${px}" height="${px}" aria-hidden="true">${defs(id)}${body}</svg>`;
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
