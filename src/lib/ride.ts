/* Ride maths: GPS fixes in, distance / speed / hard-brake events out. No DOM, no React. */

export type Point = [lat: number, lng: number, s: number, kmh: number];
export type Brake = { lat: number; lng: number; s: number; from: number; to: number; g: number; jolt: boolean };
export type Ride = {
  id: string; name: string; start: number; end: number;
  dist: number; moving: number; elapsed: number; max: number; avg: number;
  pts?: Point[]; preview?: [number, number][]; brakes: Brake[];
  demo?: boolean; sample?: boolean;
  /** local-only flags */
  synced?: boolean; owner?: string;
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
      id: newId(tEnd), name: 'Ride', start: t0, end: tEnd, dist: this.dist, moving: this.moving,
      elapsed: (tEnd - this.t0) / 1000, max: this.max * 3.6, avg: this.avg,
      pts: this.pts.map(p => [+p.lat.toFixed(6), +p.lng.toFixed(6), Math.round((p.t - t0) / 100) / 10, Math.round(p.v * 36) / 10] as Point),
      brakes: this.brakes.map(b => ({ lat: +b.lat.toFixed(6), lng: +b.lng.toFixed(6), s: Math.round((b.t - t0) / 1000), from: Math.round(b.from), to: Math.round(b.to), g: Math.round(b.g * 100) / 100, jolt: b.jolt })),
      ...extra,
    };
  }
}

export function newId(t = Date.now()) {
  const rnd = (globalThis.crypto?.getRandomValues?.(new Uint32Array(2)) ?? [Math.random() * 2 ** 32, Math.random() * 2 ** 32]);
  return 'r' + t.toString(36) + Array.from(rnd, n => (n >>> 0).toString(36)).join('').slice(0, 10);
}

/* ---------- demo ride simulator ---------- */
export type Sim = { fixes: Fix[]; motion: { t: number; mag: number }[]; end: number };
export function simulate(seed: number, t0: number, o: { lat?: number; lng?: number; km?: number; hards?: number } = {}): Sim {
  let s = seed; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  const lat0 = o.lat || 48.1372, lng0 = o.lng || 11.5755, target = o.km || 18000;
  const fixes: Fix[] = [], motion: Sim['motion'] = [];
  let x = 0, y = 0, hd = rnd() * Math.PI * 2, v = 0, t = 0, dist = 0, hards = 0;
  const push = () => { const jx = (rnd() - .5) * 3, jy = (rnd() - .5) * 3; fixes.push({ lat: lat0 + (y + jy) / 111320, lng: lng0 + (x + jx) / (111320 * Math.cos(rad(lat0))), t: t0 + t * 1000, speed: Math.max(0, v + (rnd() - .5) * .3), acc: 5 }) };
  const step = (a: number, turn: number) => {
    v = Math.max(0, v + a); const d = v; x += Math.cos(hd) * d; y += Math.sin(hd) * d; hd += turn; dist += d; t += 1;
    motion.push({ t: t0 + t * 1000, mag: a < -4 ? -a + rnd() : 0.4 + rnd() * 1.3 }); push();
  };
  push();
  while (dist < target) {
    const cruise = (28 + rnd() * 34) / 3.6, len = 500 + rnd() * 1500, end = rnd();
    const kind = (end < .22 && hards < (o.hards ?? 3)) ? 'hard' : end < .5 ? 'stop' : 'none';
    const vEnd = kind === 'hard' ? (14 + rnd() * 10) / 3.6 : kind === 'stop' ? 0 : cruise;
    const dec = kind === 'hard' ? 5.2 + rnd() * 1.3 : 1.7;
    let segD = 0; const bend = (rnd() - .5) * .012;
    while (segD < len && dist < target) {
      const brakeDist = (v * v - vEnd * vEnd) / (2 * dec);
      const a = (kind !== 'none' && len - segD <= brakeDist + v) ? -Math.min(dec, v - vEnd) : Math.min(1.8, cruise - v) + (rnd() - .5) * .4;
      const before = dist; step(a, bend); segD += dist - before;
      if (v <= vEnd + .1 && kind !== 'none' && len - segD <= brakeDist + v) break;
    }
    if (kind !== 'none') while (v > vEnd + .3) step(-Math.min(dec, v - vEnd), 0);
    if (kind === 'hard') hards++;
    if (kind === 'stop') { const w = 8 + Math.floor(rnd() * 25); for (let i = 0; i < w; i++) step(0, 0) }
    if (rnd() < .55) hd += (rnd() < .5 ? 1 : -1) * Math.PI / 2 * (0.85 + rnd() * .3);
    if (dist > target * .5) { const back = Math.atan2(-y, -x); let df = back - hd; while (df > Math.PI) df -= 2 * Math.PI; while (df < -Math.PI) df += 2 * Math.PI; hd += df * .45 }
  }
  for (let i = 0; i < 6 && v > 0; i++) step(-Math.min(2, v), 0);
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
