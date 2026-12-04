/* Strava-style numbers worked out from the rides on hand: splits, best efforts, records, badges and the year.
   Nothing here is stored; it's all recomputed from the GPS points, so old rides get it too. */
import { distNum, du, getUnits, hav, per10, type Ride } from './ride';
import { weekStart, riderStats } from './stats';

const DAY = 86400000;
/** One distance unit (1 km or 1 mile) in metres. */
export const unitM = () => getUnits() === 'mi' ? 1609.344 : 1000;

/** Distance along the ride (m) and time (s) at every GPS point. */
function track(r: Ride) {
  const p = r.pts ?? []; const d = [0], t = p.map(x => x[2]);
  for (let i = 1; i < p.length; i++) {
    const s = hav({ lat: p[i - 1][0], lng: p[i - 1][1] }, { lat: p[i][0], lng: p[i][1] });
    // the recorder ignores creep while standing still; do the same so splits add up to the ride distance
    d.push(d[i - 1] + (p[i][3] > 2.9 || s > 8 ? s : 0));
  }
  return { d, t, n: p.length };
}
/** Time (s) when the rider had covered x metres. */
function timeAt(tr: ReturnType<typeof track>, x: number, from = 1) {
  let i = Math.max(1, from); while (i < tr.n - 1 && tr.d[i] < x) i++;
  const f = (x - tr.d[i - 1]) / ((tr.d[i] - tr.d[i - 1]) || 1);
  return { s: tr.t[i - 1] + (tr.t[i] - tr.t[i - 1]) * Math.min(1, Math.max(0, f)), i };
}

export type Split = { n: number; len: number; secs: number; kmh: number; brakes: number; partial: boolean };
/** Per-km (or per-mile) splits. The last one is kept if it's at least a fifth of a unit. */
export function splits(r: Ride): Split[] {
  const tr = track(r); if (tr.n < 2) return [];
  const U = unitM(), total = tr.d[tr.n - 1], out: Split[] = [];
  let a = 0, ta = tr.t[0], i = 1;
  for (let k = 1; a < total; k++) {
    const b = Math.min(total, k * U), len = b - a; if (len < U * .2 && out.length) break;
    const at = timeAt(tr, b, i); i = at.i;
    const secs = Math.max(1, at.s - ta);
    out.push({ n: k, len, secs, kmh: len / secs * 3.6, brakes: r.brakes.filter(x => x.s >= ta && x.s < at.s).length, partial: len < U - 1 });
    a = b; ta = at.s;
  }
  return out;
}

/** The best-effort distances, in metres, in the rider's units. */
export function effortDists() { const U = unitM(); return getUnits() === 'mi' ? [1, 5, 10, 25].map(x => x * U) : [1, 5, 10, 20, 40].map(x => x * U) }
export const effortLabel = (m: number) => `${Math.round(m / unitM())} ${du()}`;

const cache = new WeakMap<Ride, Record<number, number>>();
/** Fastest time (s) over each effort distance inside this ride; missing when the ride is shorter. */
export function efforts(r: Ride): Record<number, number> {
  const key = getUnits(); const hit = cache.get(r); if (hit && (hit as any)._u === key) return hit;
  const tr = track(r), out: Record<number, number> = {}; (out as any)._u = key;
  for (const D of effortDists()) {
    if (tr.d[tr.n - 1] < D) continue;
    let best = Infinity, i = 0;
    for (let j = 1; j < tr.n; j++) {
      if (tr.d[j] < D) continue;
      while (i + 1 < j && tr.d[j] - tr.d[i + 1] >= D) i++;
      // start part-way between point i and i+1 so the window is exactly D long
      const need = tr.d[j] - D, f = (need - tr.d[i]) / ((tr.d[i + 1] - tr.d[i]) || 1);
      const ts = tr.t[i] + (tr.t[i + 1] - tr.t[i]) * Math.min(1, Math.max(0, f));
      best = Math.min(best, tr.t[j] - ts);
    }
    if (isFinite(best) && best > 0) out[D] = best;
  }
  cache.set(r, out); return out;
}

export type Medal = 1 | 2 | 3;
export type Achievement = { what: string; medal: Medal };
const counted = (all: Ride[]) => all.filter(r => !r.demo).sort((a, b) => a.start - b.start);

/** For one ride: where its efforts and totals ranked against every ride before it (1 = new personal best). */
export function achievements(r: Ride, all: Ride[]): Achievement[] {
  if (r.demo) return [];
  const before = counted(all).filter(x => x.start < r.start && x.id !== r.id), out: Achievement[] = [];
  const rank = (mine: number, theirs: number[], lowerWins: boolean) => 1 + theirs.filter(v => lowerWins ? v < mine : v > mine).length;
  if (r.pts) {
    const e = efforts(r);
    for (const D of effortDists()) {
      if (!e[D]) continue;
      const k = rank(e[D], before.filter(x => x.pts).map(x => efforts(x)[D]).filter(Boolean), true);
      if (k <= 3) out.push({ what: `${effortLabel(D)} effort`, medal: k as Medal });
    }
  }
  if (before.length) {
    const kd = rank(r.dist, before.map(x => x.dist), false); if (kd === 1) out.push({ what: 'Longest ride', medal: 1 });
    const ks = rank(r.max, before.map(x => x.max), false); if (ks === 1) out.push({ what: 'Top speed', medal: 1 });
  }
  return out.sort((a, b) => a.medal - b.medal);
}

/** All-time bests, each pointing at the ride that set it. */
export function records(all: Ride[]) {
  const rides = counted(all);
  const best = <T,>(f: (r: Ride) => number | undefined, lowerWins = false) => {
    let w: Ride | null = null, v = 0;
    for (const r of rides) { const x = f(r); if (x == null || !x) continue; if (!w || (lowerWins ? x < v : x > v)) { w = r; v = x } }
    return w ? { ride: w, v } : null;
  };
  return {
    efforts: effortDists().map(D => ({ D, best: best(r => r.pts ? efforts(r)[D] : undefined, true) })),
    longest: best(r => r.dist),
    fastest: best(r => r.max),
    longestTime: best(r => r.moving),
    smoothest: best(r => r.dist >= 2000 ? per10(r) + 1e-6 : undefined, true),
  };
}

export type Badge = { id: string; name: string; how: string; got: boolean; progress: number };
/** Milestones. progress runs 0..1 so the locked ones can show how close you are. */
export function badges(all: Ride[], now = Date.now()): Badge[] {
  const rides = counted(all), s = riderStats(all, now), U = unitM();
  const dist = rides.reduce((a, r) => a + r.dist, 0), hour = (r: Ride) => new Date(r.start).getHours();
  const longest = Math.max(0, ...rides.map(r => r.dist));
  const calm = rides.some(r => r.dist >= 5 * U && r.brakes.length === 0);
  const p = (v: number, goal: number) => Math.min(1, v / goal);
  const b = (id: string, name: string, how: string, progress: number): Badge => ({ id, name, how, progress, got: progress >= 1 });
  return [
    b('first', 'First ride', 'Record your first ride', p(rides.length, 1)),
    b('ten', 'Ten rides', 'Ride 10 times', p(rides.length, 10)),
    b('fifty', 'Fifty rides', 'Ride 50 times', p(rides.length, 50)),
    b('d100', `100 ${du()}`, `Ride 100 ${du()} in total`, p(dist, 100 * U)),
    b('d1000', `1,000 ${du()}`, `Ride 1,000 ${du()} in total`, p(dist, 1000 * U)),
    b('long', 'Long haul', `One ride of 50 ${du()} or more`, p(longest, 50 * U)),
    b('smooth', 'Smooth operator', `${5} ${du()} or more without a hard brake`, calm ? 1 : 0),
    b('streak', 'Four in a row', 'Ride every week for 4 weeks', p(s.streak, 4)),
    b('early', 'Early bird', 'Start a ride before 7 AM', rides.some(r => hour(r) >= 4 && hour(r) < 7) ? 1 : 0),
    b('night', 'Night owl', 'Start a ride after 9 PM', rides.some(r => hour(r) >= 21 || hour(r) < 4) ? 1 : 0),
  ];
}

/** This year by month, the same stretch last year, and a day-by-day grid of the last 53 weeks. */
export function year(all: Ride[], now = Date.now()) {
  const rides = counted(all), y = new Date(now).getFullYear();
  const months = Array.from({ length: 12 }, (_, m) => {
    const s = new Date(y, m, 1).getTime(), e = new Date(y, m + 1, 1).getTime();
    const rs = rides.filter(r => r.start >= s && r.start < e);
    return { m, dist: rs.reduce((a, r) => a + r.dist, 0), count: rs.length, future: s > now };
  });
  const y0 = new Date(y, 0, 1).getTime(), ly0 = new Date(y - 1, 0, 1).getTime(), lyNow = new Date(now).setFullYear(y - 1);
  const sum = (a: number, b: number) => rides.filter(r => r.start >= a && r.start < b);
  const thisYear = sum(y0, now + 1), lastYear = sum(ly0, lyNow);
  // grid: columns are weeks (Monday first), oldest on the left
  const end = weekStart(now), first = end - 52 * 7 * DAY, byDay = new Map<number, number>();
  for (const r of rides) { const d = new Date(r.start); d.setHours(0, 0, 0, 0); byDay.set(d.getTime(), (byDay.get(d.getTime()) ?? 0) + r.dist) }
  const weeks = Array.from({ length: 53 }, (_, w) => Array.from({ length: 7 }, (_, d) => {
    const t = new Date(first + (w * 7 + d) * DAY + 12 * 3600000); t.setHours(0, 0, 0, 0);
    return { t: t.getTime(), dist: byDay.get(t.getTime()) ?? 0, future: t.getTime() > now };
  }));
  const activeDays = [...byDay.keys()].filter(t => t >= first).length;
  return {
    y, months,
    dist: thisYear.reduce((a, r) => a + r.dist, 0), count: thisYear.length, moving: thisYear.reduce((a, r) => a + r.moving, 0),
    lastDist: lastYear.reduce((a, r) => a + r.dist, 0),
    weeks, activeDays,
  };
}

/** Pace in the rider's units: minutes per km or per mile. */
export function pace(secs: number, metres: number) {
  const per = secs / (distNum(metres) || 1); const m = Math.floor(per / 60), s = Math.round(per % 60);
  return `${s === 60 ? m + 1 : m}:${String(s === 60 ? 0 : s).padStart(2, '0')}`;
}
