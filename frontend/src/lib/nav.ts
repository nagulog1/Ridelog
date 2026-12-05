/* Turn-by-turn navigation: pick a destination, fetch a route through our API (openrouteservice behind it),
   then follow the rider's GPS fixes along it: next turn and distance, spoken prompts, reroute when off course.
   GPS comes from the ride recorder, so navigating also records the ride, with the screen off in the Android app. */
import { useSyncExternalStore } from 'react';
import { du, getUnits } from './ride';
import { speak, hush } from './speak';

export type Dest = { name: string; label?: string; lat: number; lng: number };
export type StepKind = 'left' | 'right' | 'sharp-left' | 'sharp-right' | 'slight-left' | 'slight-right' | 'straight' | 'roundabout' | 'exit-roundabout' | 'uturn' | 'arrive' | 'depart' | 'keep-left' | 'keep-right';
export type Step = { kind: StepKind; text: string; road: string; dist: number; dur: number; at: number; exit?: number };
export type Route = { coords: [number, number][]; steps: Step[]; dist: number; dur: number; cum: number[] };
export type Progress = {
  along: number; off: number; seg: number; step: number; next: Step | null; toNext: number; then: Step | null;
  remain: number; eta: number; pos: [number, number]; bearing: number;
};
export type NavState = {
  phase: 'preview' | 'active' | 'arrived';
  dest: Dest; route: Route | null; loading: boolean; error: string | null; code?: string;
  avoidHighways: boolean; progress: Progress | null; rerouting: boolean; offSince?: number; demo?: boolean;
};

/* ---------- geometry in local metres (plenty accurate over a few kilometres) ---------- */
const M = 111_320;
const rad = (d: number) => d * Math.PI / 180;
export function metres(a: [number, number], b: [number, number]) {
  const k = Math.cos(rad((a[1] + b[1]) / 2)); return Math.hypot((b[0] - a[0]) * k * M, (b[1] - a[1]) * M);
}
export function bearingOf(a: [number, number], b: [number, number]) {
  const k = Math.cos(rad((a[1] + b[1]) / 2)); return (Math.atan2((b[0] - a[0]) * k, b[1] - a[1]) * 180 / Math.PI + 360) % 360;
}
export function withCum(r: Omit<Route, 'cum'>): Route {
  const cum = [0]; for (let i = 1; i < r.coords.length; i++) cum.push(cum[i - 1] + metres(r.coords[i - 1], r.coords[i]));
  return { ...r, cum };
}
/** Nearest point on the route to `p`: which segment, how far along the route, how far off it. */
export function snap(r: Route, p: [number, number], hint = -1) {
  const n = r.coords.length;
  const scan = (from: number, to: number) => {
    let best = { seg: 0, t: 0, off: Infinity };
    const k = Math.cos(rad(p[1]));
    for (let i = Math.max(0, from); i < Math.min(n - 1, to); i++) {
      const a = r.coords[i], b = r.coords[i + 1];
      const ax = (a[0] - p[0]) * k * M, ay = (a[1] - p[1]) * M, bx = (b[0] - p[0]) * k * M, by = (b[1] - p[1]) * M;
      const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
      const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
      const off = Math.hypot(ax + t * dx, ay + t * dy);
      if (off < best.off) best = { seg: i, t, off };
    }
    return best;
  };
  // Look just behind and ahead of where we were first, so a road that loops back on itself can't steal the snap.
  let b = hint >= 0 ? scan(hint - 3, hint + 80) : scan(0, n);
  if (hint >= 0 && b.off > 40) { const all = scan(0, n); if (all.off < b.off - 15) b = all }
  const a = r.coords[b.seg], c = r.coords[Math.min(n - 1, b.seg + 1)];
  const along = r.cum[b.seg] + (r.cum[Math.min(n - 1, b.seg + 1)] - r.cum[b.seg]) * b.t;
  return { seg: b.seg, off: b.off, along, pos: [a[0] + (c[0] - a[0]) * b.t, a[1] + (c[1] - a[1]) * b.t] as [number, number], bearing: bearingOf(a, c) };
}
/** Where the rider is on the route: the turn coming up, how far to it, what's after it, what's left. */
export function progressAt(r: Route, p: [number, number], hint = -1, speed = 0): Progress {
  const s = snap(r, p, hint);
  let step = 0;
  for (let i = 0; i < r.steps.length; i++) if (r.cum[Math.min(r.steps[i].at, r.coords.length - 1)] <= s.along + 1) step = i;
  const next = r.steps[step + 1] ?? null, then = r.steps[step + 2] ?? null;
  const toNext = next ? Math.max(0, r.cum[Math.min(next.at, r.coords.length - 1)] - s.along) : 0;
  const remain = Math.max(0, r.dist - s.along);
  // ETA from the route's own pace for what's left, nudged by how fast the rider is actually going.
  const planned = r.dist ? r.dur * remain / r.dist : 0;
  const eta = speed > 3 ? planned * .6 + (remain / speed) * .4 : planned;
  return { along: s.along, off: s.off, seg: s.seg, step, next, toNext, then, remain, eta, pos: s.pos, bearing: s.bearing };
}
/** Just the part of the route still ahead, for drawing. */
export function ahead(r: Route, pr: Progress | null): [number, number][] {
  if (!pr) return r.coords;
  return [pr.pos, ...r.coords.slice(pr.seg + 1)];
}

/* ---------- words ---------- */
export function sayDist(m: number) {
  if (getUnits() === 'mi') {
    const ft = m * 3.28084;
    if (ft < 1000) return `${Math.max(50, Math.round(ft / 50) * 50)} feet`;
    const mi = m / 1609.344; return mi < 9.5 ? `${(Math.round(mi * 10) / 10).toString()} miles`.replace(/^1 miles/, '1 mile') : `${Math.round(mi)} miles`;
  }
  if (m < 950) return `${Math.max(50, Math.round(m / (m < 300 ? 50 : 100)) * (m < 300 ? 50 : 100))} metres`;
  const k = m / 1000; return k < 9.5 ? `${(Math.round(k * 10) / 10).toString()} kilometres`.replace(/^1 kilometres/, '1 kilometre') : `${Math.round(k)} kilometres`;
}
/** Short distance for the banner: "250 m", "1.4 km", "800 ft", "0.6 mi". */
export function showDist(m: number) {
  if (getUnits() === 'mi') { const ft = m * 3.28084; return ft < 1000 ? `${Math.max(10, Math.round(ft / (ft < 300 ? 10 : 50)) * (ft < 300 ? 10 : 50))} ft` : `${(m / 1609.344).toFixed(m < 16093 ? 1 : 0)} mi` }
  return m < 950 ? `${Math.max(10, Math.round(m / (m < 300 ? 10 : 50)) * (m < 300 ? 10 : 50))} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} ${du()}`;
}
const ord = (n: number) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
const VERB: Record<StepKind, string> = {
  left: 'Turn left', right: 'Turn right', 'sharp-left': 'Turn sharp left', 'sharp-right': 'Turn sharp right', 'slight-left': 'Bear left', 'slight-right': 'Bear right',
  straight: 'Continue straight', roundabout: 'At the roundabout', 'exit-roundabout': 'Exit the roundabout', uturn: 'Make a U-turn', arrive: 'Arrive', depart: 'Head off', 'keep-left': 'Keep left', 'keep-right': 'Keep right',
};
/** "Turn left onto MG Road", "At the roundabout, take the 2nd exit onto NH 44", "Arrive at Home". */
export function phrase(s: Step, dest?: string) {
  if (s.kind === 'arrive') return dest ? `Arrive at ${dest}` : 'Arrive at your destination';
  if (s.kind === 'roundabout') return `At the roundabout, take the ${ord(s.exit ?? 1)} exit${s.road ? ` onto ${s.road}` : ''}`;
  return VERB[s.kind] + (s.road ? ` onto ${s.road}` : '');
}

const lc = (w: string) => w.replace(/^./, c => c.toLowerCase());

/* ---------- the store ---------- */
let state: NavState | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());
const set = (p: Partial<NavState> | null) => { state = p === null ? null : { ...(state as NavState), ...p }; emit() };
export const useNav = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, () => state, () => null);
export const navState = () => state;

/** Destinations picked before, newest first, kept on this phone. */
const RECENT = 'ridelog.nav.recent';
export function recentDests(): Dest[] { try { return JSON.parse(localStorage.getItem(RECENT) || '[]') } catch { return [] } }
function remember(d: Dest) {
  const list = [d, ...recentDests().filter(x => metres([x.lng, x.lat], [d.lng, d.lat]) > 30)].slice(0, 6);
  try { localStorage.setItem(RECENT, JSON.stringify(list)) } catch { /* storage full */ }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch('/api/nav' + path, { credentials: 'include', ...init, headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'Navigation isn’t answering right now.'), { code: j.code });
  return j as T;
}
export const searchPlaces = (q: string, near?: { lat: number; lng: number } | null, signal?: AbortSignal) =>
  call<{ places: Dest[] }>(`/search?${new URLSearchParams({ q, ...(near ? { lat: near.lat.toFixed(4), lng: near.lng.toFixed(4) } : {}) })}`, { signal }).then(r => r.places);
export const reverse = (lat: number, lng: number) => call<{ place: Dest | null }>(`/reverse?lat=${lat.toFixed(6)}&lng=${lng.toFixed(6)}`).then(r => r.place).catch(() => null);

/** Where the rider is: the latest recorded fix while riding, else one quick GPS read. */
let lastFix: { lat: number; lng: number; t: number; speed: number; heading: number | null } | null = null;
export const lastPosition = () => lastFix;
export function herePosition(): Promise<{ lat: number; lng: number }> {
  if (lastFix && Date.now() - lastFix.t < 60_000) return Promise.resolve(lastFix);
  return new Promise((ok, bad) => {
    if (!('geolocation' in navigator)) return bad(new Error('This browser has no GPS access.'));
    navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude }),
      e => bad(new Error(e.code === 1 ? 'Location is blocked, so RideLog can’t plan a route from here. Allow location and try again.' : 'Couldn’t get your position. Try again with a view of the sky.')),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 30000 });
  });
}

let reqId = 0;
async function fetchRoute(from: { lat: number; lng: number }, heading: number | null = null) {
  const s = state; if (!s) return null;
  const id = ++reqId;
  const r = await call<Omit<Route, 'cum'>>('/route', { method: 'POST', body: JSON.stringify({ from: [from.lng, from.lat], to: [s.dest.lng, s.dest.lat], heading, avoid: s.avoidHighways ? ['highways'] : undefined }) });
  return id === reqId ? withCum(r) : null;
}

/** Choose a destination and fetch a route to it from where the rider is. */
export async function planTo(dest: Dest) {
  remember(dest); hush();
  state = { phase: 'preview', dest, route: null, loading: true, error: null, avoidHighways: state?.avoidHighways ?? false, progress: null, rerouting: false }; emit();
  try {
    const here = await herePosition();
    const route = await fetchRoute(here);
    if (route && state?.dest === dest) set({ route, loading: false, progress: progressAt(route, [here.lng, here.lat]) });
  } catch (e: any) { if (state?.dest === dest) set({ loading: false, error: e.message, code: e.code }) }
}
export function setAvoidHighways(v: boolean) { if (!state) return; set({ avoidHighways: v }); planTo(state.dest) }
export function cancelNav() { reqId++; hush(); set(null) }

/* ---------- following the route ---------- */
type Spoken = { step: number; stages: Set<string> };
let spoken: Spoken = { step: -1, stages: new Set() };
let lastReroute = 0;

/** Start guiding. The caller starts the ride recorder (real or demo) so fixes arrive here. */
export function startGuidance(demo = false) {
  if (!state?.route) return;
  lastReroute = 0;
  const pr = lastFix ? progressAt(state.route, [lastFix.lng, lastFix.lat]) : state.progress;
  spoken = { step: pr?.step ?? 0, stages: new Set(['far']) }; // the opening line already names the first turn
  set({ phase: 'active', demo, progress: pr });
  const s0 = state.route.steps[0], first = state.route.steps[1], name = state.dest.name;
  let words = `Starting route to ${name}.`;
  if (first) words += ` ${s0?.road ? `Head along ${s0.road}. ` : ''}In ${sayDist(s0?.dist ?? 0)}, ${lc(phrase(first, name))}.`;
  speak(words);
}
/** The ride ended (or the demo finished): stop guiding but keep nothing half-done on screen. */
export function rideEnded() { if (state && state.phase !== 'preview') { hush(); set(null) } }

/** Every GPS fix the recorder accepts lands here. */
export function onFix(f: { lat: number; lng: number; t: number; speed: number | null; acc: number | null }) {
  const prev = lastFix;
  let heading = prev?.heading ?? null;
  if (prev && metres([prev.lng, prev.lat], [f.lng, f.lat]) > 4) heading = bearingOf([prev.lng, prev.lat], [f.lng, f.lat]);
  const speed = f.speed != null && f.speed >= 0 ? f.speed : prev && f.t > prev.t ? metres([prev.lng, prev.lat], [f.lng, f.lat]) / ((f.t - prev.t) / 1000) : 0;
  lastFix = { lat: f.lat, lng: f.lng, t: f.t, speed, heading };
  const s = state; if (!s || s.phase !== 'active' || !s.route) return;
  const r = s.route, pr = progressAt(r, [f.lng, f.lat], s.progress?.seg ?? -1, speed);

  // Arrived: close to the pin, or at the end of the line.
  if (metres([f.lng, f.lat], [s.dest.lng, s.dest.lat]) < 35 || (pr.remain < 30 && pr.off < 40)) {
    speak(`You have arrived at ${s.dest.name}.`);
    set({ phase: 'arrived', progress: { ...pr, remain: 0, eta: 0, toNext: 0 } }); return;
  }

  // Off route: well clear of the line (allowing for GPS accuracy) for a few seconds, then ask for a new route.
  const limit = Math.max(40, Math.min(90, (f.acc ?? 15) * 1.5));
  if (pr.off > limit) {
    const since = s.offSince ?? f.t;
    set({ offSince: since, progress: { ...pr, bearing: heading ?? pr.bearing } });
    if (f.t - since > 4000 && !s.rerouting && Date.now() - lastReroute > 10_000) reroute(f, heading);
    return;
  }
  set({ offSince: undefined, progress: { ...pr, bearing: pr.off < 25 ? pr.bearing : heading ?? pr.bearing } });
  prompt(pr, speed, s.dest.name);
}

async function reroute(f: { lat: number; lng: number }, heading: number | null) {
  lastReroute = Date.now(); set({ rerouting: true }); speak('Rerouting.');
  try {
    const route = await fetchRoute(f, heading);
    if (route && state?.phase === 'active') { spoken = { step: -1, stages: new Set() }; set({ route, rerouting: false, offSince: undefined, error: null, progress: progressAt(route, [f.lng, f.lat]) }) }
  } catch (e: any) { if (state) set({ rerouting: false, error: e.message }) }
}

/** Speaks each turn up to three times: early (if there's time), shortly before, and at the turn. */
function prompt(pr: Progress, v: number, dest: string) {
  const next = pr.next; if (!next) return;
  if (spoken.step !== pr.step) {
    // A new stretch: if the next turn is a long way off, say so once.
    const fresh = spoken.step !== -1;
    spoken = { step: pr.step, stages: new Set() };
    if (fresh && pr.toNext > 2500) { speak(`Continue for ${sayDist(pr.toNext)}.`); spoken.stages.add('cont') }
  }
  const words = phrase(next, dest);
  const far = v > 20 ? 1500 : 600, near = Math.max(150, v * 12), now = Math.max(35, v * 4.5);
  const st = spoken.stages;
  if (pr.toNext <= now) {
    if (next.kind === 'arrive') return; // "You have arrived" covers it
    if (!st.has('now')) { st.add('now'); st.add('near'); st.add('far'); speak(nowPhrase(pr, dest)) }
  } else if (pr.toNext <= near) {
    if (!st.has('near')) { st.add('near'); st.add('far'); speak(`In ${sayDist(pr.toNext)}, ${lc(words)}.`) }
  } else if (pr.toNext <= far && pr.toNext > near + 150) {
    if (!st.has('far')) { st.add('far'); speak(`In ${sayDist(pr.toNext)}, ${lc(words)}.`) }
  }
}
/** At the turn itself, add what comes right after when it's close ("Turn left, then turn right"). */
function nowPhrase(pr: Progress, dest: string) {
  const w = phrase(pr.next!, dest);
  const t = pr.then; if (!t || !pr.next) return w + '.';
  return pr.next.dist < 120 ? `${w}, then ${lc(phrase(t, dest))}.` : w + '.';
}

/** Google Maps directions to the destination, opened in the Maps app when it's installed. */
export const googleMapsUrl = (d: Dest) => `https://www.google.com/maps/dir/?api=1&destination=${d.lat.toFixed(6)},${d.lng.toFixed(6)}&travelmode=driving&dir_action=navigate`;

/** A demo ride along the planned route, so the guidance can be tried from the sofa. Fixes every second. */
export function simulateAlong(r: Route, t0: number) {
  const fixes: { lat: number; lng: number; t: number; speed: number; acc: number }[] = [];
  const turnAt = new Set(r.steps.map(s => r.cum[Math.min(s.at, r.coords.length - 1)]));
  const turns = [...turnAt].sort((a, b) => a - b);
  let d = 0, t = t0, v = 6;
  const at = (x: number): [number, number] => {
    let i = 0; while (i < r.cum.length - 2 && r.cum[i + 1] < x) i++;
    const L = r.cum[i + 1] - r.cum[i] || 1, k = Math.max(0, Math.min(1, (x - r.cum[i]) / L));
    return [r.coords[i][0] + (r.coords[i + 1][0] - r.coords[i][0]) * k, r.coords[i][1] + (r.coords[i + 1][1] - r.coords[i][1]) * k];
  };
  while (d < r.dist) {
    const nextTurn = turns.find(x => x > d + 1) ?? r.dist;
    const target = nextTurn - d < 60 ? 6 : 14; // slow for turns, about 50 km/h between them
    v += Math.max(-2.5, Math.min(1.5, target - v));
    d = Math.min(r.dist, d + v); t += 1000;
    const [lng, lat] = at(d);
    fixes.push({ lat, lng, t, speed: v, acc: 5 });
  }
  return fixes;
}
