/* Ride maths: GPS fixes in, distance / speed / hard-brake events out. No DOM, no React. */
import demoRoutes from './demo-routes.json';

export type Point = [lat: number, lng: number, s: number, kmh: number];
export type Brake = { lat: number; lng: number; s: number; from: number; to: number; g: number; jolt: boolean };
/** Weather at ride time (Open-Meteo): °C, km/h, mm, WMO code, wind from-direction in degrees. */
export type Weather = { t: number; feels?: number | null; code: number; wind: number; gust?: number | null; dir: number; rain: number; day: boolean };
export type Ride = {
  id: string; name: string; start: number; end: number;
  dist: number; moving: number; elapsed: number; max: number; avg: number;
  pts?: Point[]; preview?: [number, number][]; brakes: Brake[];
  demo?: boolean; sample?: boolean;
  /** local-only flags */
  synced?: boolean; owner?: string;
  /** from the server: kudos other riders gave this ride */
  kudos?: number;
  weather?: Weather | null;
};
export type Fix = { lat: number; lng: number; t: number; speed: number | null; acc: number | null };

const R = 6371000, rad = (x: number) => x * Math.PI / 180;
export function hav(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const dLa = rad(b.lat - a.lat), dLo = rad(b.lng - a.lng);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Hard brake: losing ≥3.4 m/s² (≈12 km/h per second, 0.35 g) within 3 s from ≥15 km/h,
 *  or ≥2.0 m/s² while the phone felt a jolt of ≥3.5 m/s². Brakes within 6 s merge. */
export const BRAKE_MS2 = 3.4, ASSIST_MS2 = 2.0, JOLT_MS2 = 3.5, MIN_FROM = 15 / 3.6;

type LivePt = { lat: number; lng: number; t: number; v: number };
type LiveBrake = { lat: number; lng: number; t: number; from: number; to: number; g: number; jolt: boolean };

export class Recorder {
  t0: number; pts: LivePt[] = []; brakes: LiveBrake[] = []; dist = 0; max = 0; moving = 0;
  spike: { t: number; mag: number } | null = null; motionSeen = false;
  constructor(t0: number) { this.t0 = t0 }
  motion(t: number, mag: number) {
    this.motionSeen = true;
    if (mag >= JOLT_MS2 && (!this.spike || t - this.spike.t > 1500 || mag > this.spike.mag)) this.spike = { t, mag };
  }
  fix(f: Fix): LivePt | null {
    if (f.acc != null && f.acc > 40) return null;
    const prev = this.pts[this.pts.length - 1];
    let d = 0, dt = 0;
    if (prev) { dt = (f.t - prev.t) / 1000; if (dt <= 0) return null; d = hav(prev, f) }
    const v = (f.speed != null && f.speed >= 0) ? f.speed : (dt ? d / dt : 0);
    if (v > 75) return null;
    if (prev && (v > 0.8 || d > Math.max(f.acc || 0, 8))) { this.dist += d; if (v > 1) this.moving += dt }
    if (this.pts.length > 2) this.max = Math.max(this.max, v);
    const p = { lat: f.lat, lng: f.lng, t: f.t, v }; this.pts.push(p);
    let ref: LivePt | null = null;
    for (let i = this.pts.length - 2; i >= 0; i--) { if (f.t - this.pts[i].t > 3200) break; ref = this.pts[i] }
    if (ref) {
      const w = (f.t - ref.t) / 1000;
      if (w >= 0.8 && ref.v >= MIN_FROM) {
        const dec = (ref.v - v) / w, jolt = !!this.spike && f.t - this.spike.t < 2500;
        if (dec >= BRAKE_MS2 || (dec >= ASSIST_MS2 && jolt)) {
          const g = Math.max(dec, jolt ? this.spike!.mag : 0) / 9.81, last = this.brakes[this.brakes.length - 1];
          if (last && f.t - last.t < 6000) { last.to = Math.min(last.to, v * 3.6); last.g = Math.max(last.g, g); last.t = f.t; last.lat = f.lat; last.lng = f.lng; last.jolt = last.jolt || jolt }
          else this.brakes.push({ lat: f.lat, lng: f.lng, t: f.t, from: ref.v * 3.6, to: v * 3.6, g, jolt });
        }
      }
    }
    return p;
  }
  get avg() { return this.moving > 0 ? this.dist / this.moving * 3.6 : 0 }
  finish(tEnd: number, extra: Partial<Ride> = {}): Ride {
    const t0 = this.pts.length ? this.pts[0].t : this.t0;
    return {
      id: newId(tEnd), name: timeName(t0), start: t0, end: tEnd, dist: this.dist, moving: this.moving,
      elapsed: (tEnd - this.t0) / 1000, max: this.max * 3.6, avg: this.avg,
      pts: this.pts.map(p => [+p.lat.toFixed(6), +p.lng.toFixed(6), Math.round((p.t - t0) / 100) / 10, Math.round(p.v * 36) / 10] as Point),
      brakes: this.brakes.map(b => ({ lat: +b.lat.toFixed(6), lng: +b.lng.toFixed(6), s: Math.round((b.t - t0) / 1000), from: Math.round(b.from), to: Math.round(b.to), g: Math.round(b.g * 100) / 100, jolt: b.jolt })),
      ...extra,
    };
  }
}

/** Strava-ish default names: "Morning ride", "Evening ride". */
export function timeName(t: number) {
  const h = new Date(t).getHours();
  return h < 4 ? 'Night ride' : h < 11 ? 'Morning ride' : h < 14 ? 'Lunch ride' : h < 18 ? 'Afternoon ride' : h < 21 ? 'Evening ride' : 'Night ride';
}

export function newId(t = Date.now()) {
  const rnd = (globalThis.crypto?.getRandomValues?.(new Uint32Array(2)) ?? [Math.random() * 2 ** 32, Math.random() * 2 ** 32]);
  return 'r' + t.toString(36) + Array.from(rnd, n => (n >>> 0).toString(36)).join('').slice(0, 10);
}

/* ---------- demo ride simulator ---------- */
/* Demo and sample rides follow real Chennai streets, baked from OpenStreetMap by scripts/bake-demo-routes.mjs.
   The rider slows for corners, waits at some lights and brakes hard at a few junctions. */
type DemoRoute = { name: string; line: [number, number][]; turns: number[] };
export type Sim = { fixes: Fix[]; motion: { t: number; mag: number }[]; end: number };
export function simulate(seed: number, t0: number, o: { hards?: number } = {}): Sim {
  let s = Math.abs(Math.floor(seed)) % 2147483646 + 1; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  const routes = demoRoutes.routes as DemoRoute[];
  const pick = Math.imul(Math.abs(Math.floor(seed)) | 0, 2654435761) >>> 0 >>> 3 & 0xffff, n = pick % (routes.length * 2), route = routes[n % routes.length], reverse = n >= routes.length;
  // the loop as [lng, lat], ridden either way round, with distance along it in metres
  const line = reverse ? [...route.line].reverse() : route.line;
  const cum = [0]; for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + hav({ lat: line[i - 1][1], lng: line[i - 1][0] }, { lat: line[i][1], lng: line[i][0] }));
  const total = cum[cum.length - 1];
  const turns = (reverse ? route.turns.map(d => total - d).reverse() : route.turns).filter(d => d > 150 && d < total - 150);
  const at = (d: number) => {
    let i = 1; while (i < cum.length - 1 && cum[i] < d) i++;
    const f = Math.min(1, Math.max(0, (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1)));
    return { lng: line[i - 1][0] + (line[i][0] - line[i - 1][0]) * f, lat: line[i - 1][1] + (line[i][1] - line[i - 1][1]) * f };
  };
  // what happens at each corner: a hard brake, a red light, or just slowing to take the turn
  const maxHards = o.hards ?? 3; let hards = 0;
  const events = turns.map(d => {
    const r = rnd();
    if (r < .14 && hards < maxHards && d > total * .1) { hards++; return { d, kind: 'hard' as const, vEnd: (6 + rnd() * 8) / 3.6, dec: 5.2 + rnd() * 1.3 } }
    if (r < .36) return { d, kind: 'stop' as const, vEnd: 0, dec: 1.7 };
    return { d, kind: 'turn' as const, vEnd: (14 + rnd() * 9) / 3.6, dec: 1.7 };
  });
  events.push({ d: total, kind: 'stop', vEnd: 0, dec: 1.7 });

  const fixes: Fix[] = [], motion: Sim['motion'] = [];
  const lat0 = line[0][1], k = 111320 * Math.cos(rad(lat0));
  let d = 0, v = 0, t = 0, ev = 0, cruise = (26 + rnd() * 26) / 3.6;
  const push = () => { const p = at(d); fixes.push({ lat: p.lat + (rnd() - .5) * 3 / 111320, lng: p.lng + (rnd() - .5) * 3 / k, t: t0 + t * 1000, speed: Math.max(0, v + (rnd() - .5) * .3), acc: 5 }) };
  const step = (a: number) => { v = Math.max(0, v + a); d = Math.min(total, d + v); t += 1; motion.push({ t: t0 + t * 1000, mag: a < -4 ? -a + rnd() : 0.4 + rnd() * 1.3 }); push() };
  push();
  while (ev < events.length && t < 4 * 3600) {
    const e = events[ev], gap = e.d - d, brakeDist = (v * v - e.vEnd * e.vEnd) / (2 * e.dec);
    if (gap <= Math.max(v, 4) && v <= e.vEnd + .3) {
      // reached the corner at the right speed
      if (e.kind === 'stop') { const w = ev === events.length - 1 ? 0 : 8 + Math.floor(rnd() * 25); for (let i = 0; i < w; i++) step(0) }
      ev++; cruise = (26 + rnd() * 26) / 3.6; continue;
    }
    if (gap <= brakeDist + v) step(-Math.min(e.dec, v - e.vEnd));
    else step(Math.min(1.8, cruise - v) + (rnd() - .5) * .4);
    if (gap < -5) ev++; // overshot (only on very short gaps): carry on
  }
  return { fixes, motion, end: t0 + t * 1000 };
}

export function simRide(seed: number, t0: number, extra: Partial<Ride> = {}) {
  const sm = simulate(seed, t0); const rec = new Recorder(t0); let mi = 0;
  for (const f of sm.fixes) { while (mi < sm.motion.length && sm.motion[mi].t <= f.t) { rec.motion(sm.motion[mi].t, sm.motion[mi].mag); mi++ } rec.fix(f) }
  return rec.finish(sm.end, extra);
}

/* ---------- formatting ---------- */
/* Distances are stored in metres and speeds in km/h; the rider picks how they're shown. */
export type Units = 'km' | 'mi';
const MI = 1.609344;
let U: Units = 'km';
export const setUnits = (u: Units) => { U = u === 'mi' ? 'mi' : 'km' };
export const getUnits = () => U;
/** distance unit label */
export const du = () => U === 'mi' ? 'mi' : 'km';
/** speed unit label */
export const su = () => U === 'mi' ? 'mph' : 'km/h';
export const distNum = (m: number) => m / 1000 / (U === 'mi' ? MI : 1);
export const speedNum = (v: number) => U === 'mi' ? v / MI : v;
export const km = (m: number) => distNum(m).toFixed(1);
export const kmh = (v: number) => Math.round(speedNum(v));
export function dur(s: number) { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h} h ${String(m).padStart(2, '0')} min` : `${Math.max(1, m)} min` }
export function clock(s: number) { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0') }
export function when(t: number) { const d = new Date(t); return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) }
export const plural = (n: number, w: string) => n + ' ' + w + (n === 1 ? '' : 's');
export const headline = (r: Ride) => `${km(r.dist)} ${du()} in ${dur(r.moving)}, top speed ${kmh(r.max)} ${su()}, ${plural(r.brakes.length, 'hard-braking spot')}.`;
/** Hard brakes per 10 km (or per 10 miles). */
export const per10 = (r: Ride) => r.dist > 0 ? r.brakes.length / (distNum(r.dist) / 10) : 0;
/** Route outline for thumbnails: full points if we have them, else the server preview. */
export const outline = (r: Ride): [number, number][] => r.pts ? r.pts.map(p => [p[0], p[1]]) : (r.preview ?? []);
