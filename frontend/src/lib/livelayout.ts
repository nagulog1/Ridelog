/* The live ride card's layout, chosen by the rider and kept on this device:
   which stat is the big number, which sits beside it, which tiles fill the row below, and how tall the card is. */
import { useSyncExternalStore } from 'react';
import { clock, distNum, du, km, kmh, su } from './ride';

export type StatId = 'speed' | 'top' | 'avg' | 'dist' | 'time' | 'moving' | 'brakes' | 'pace' | 'clock';
export type CardSize = 'compact' | 'standard' | 'big';
export type LiveLayout = { big: StatId; side: StatId | null; tiles: StatId[]; size: CardSize; status: boolean };

/** What the card reads from: speeds in m/s, distance in m, times in s. */
export type LiveVals = { speed: number; max: number; avgKmh: number; dist: number; elapsed: number; moving: number; brakes: number; now: number };

export const STATS: Record<StatId, { label: string; read: (v: LiveVals) => { n: string | number; unit?: string; brake?: boolean } }> = {
  speed: { label: 'Speed', read: v => ({ n: kmh(v.speed * 3.6), unit: su() }) },
  top: { label: 'Top', read: v => ({ n: kmh(v.max * 3.6), unit: su() }) },
  avg: { label: 'Average', read: v => ({ n: kmh(v.avgKmh), unit: su() }) },
  dist: { label: 'Distance', read: v => ({ n: km(v.dist), unit: du() }) },
  time: { label: 'Time', read: v => ({ n: clock(v.elapsed) }) },
  moving: { label: 'Moving', read: v => ({ n: clock(v.moving) }) },
  brakes: { label: 'Hard brakes', read: v => ({ n: v.brakes, brake: v.brakes > 0 }) },
  pace: { label: 'Pace', read: v => { const d = distNum(v.dist); return { n: d >= 0.05 && v.moving > 0 ? clock(v.moving / d) : '–', unit: '/' + du() } } },
  clock: { label: 'Clock', read: v => ({ n: new Date(v.now).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) }) },
};
export const STAT_IDS = Object.keys(STATS) as StatId[];
export const MAX_TILES = 6;

const KEY = 'ridelog.liveLayout';
export const DEFAULT_LAYOUT: LiveLayout = { big: 'speed', side: 'top', tiles: ['dist', 'avg', 'brakes'], size: 'standard', status: true };

/** Drops anything unknown, so an old or hand-edited value can't break the card. */
export function clean(x: Partial<LiveLayout> | null | undefined): LiveLayout {
  const ok = (s: unknown): s is StatId => typeof s === 'string' && s in STATS;
  const d = DEFAULT_LAYOUT, o = x ?? {};
  const tiles = Array.isArray(o.tiles) ? [...new Set(o.tiles.filter(ok))].slice(0, MAX_TILES) : d.tiles;
  return {
    big: ok(o.big) ? o.big : d.big,
    side: o.side === null ? null : ok(o.side) ? o.side : d.side,
    tiles,
    size: o.size === 'compact' || o.size === 'big' || o.size === 'standard' ? o.size : d.size,
    status: typeof o.status === 'boolean' ? o.status : d.status,
  };
}

let layout: LiveLayout = DEFAULT_LAYOUT;
try { layout = clean(JSON.parse(localStorage.getItem(KEY) || 'null')) } catch { /* private mode */ }
const subs = new Set<() => void>();
export const liveLayout = () => layout;
export function setLiveLayout(p: Partial<LiveLayout>) {
  layout = clean({ ...layout, ...p });
  try { localStorage.setItem(KEY, JSON.stringify(layout)) } catch { /* private mode */ }
  subs.forEach(f => f());
}
export const resetLiveLayout = () => setLiveLayout(DEFAULT_LAYOUT);
export const useLiveLayout = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, liveLayout, () => DEFAULT_LAYOUT);

/** A few starting points, so nobody has to build a layout from scratch. */
export const PRESETS: { name: string; l: LiveLayout }[] = [
  { name: 'Classic', l: DEFAULT_LAYOUT },
  { name: 'Speed only', l: { big: 'speed', side: null, tiles: [], size: 'big', status: false } },
  { name: 'Touring', l: { big: 'dist', side: 'speed', tiles: ['time', 'avg', 'pace'], size: 'standard', status: true } },
  { name: 'Safety', l: { big: 'speed', side: 'brakes', tiles: ['top', 'dist'], size: 'compact', status: true } },
];
export const same = (a: LiveLayout, b: LiveLayout) => JSON.stringify(a) === JSON.stringify(b);
