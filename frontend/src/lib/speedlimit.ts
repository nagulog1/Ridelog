/* Speed limits for the live ride: the road's posted limit from OpenStreetMap (maxspeed, via the Overpass API),
   or the rider's own fallback limit where the road has none. No key needed. */
import { useSyncExternalStore } from 'react';

/* ---------- rider settings, kept on this device ---------- */
export type AlertPrefs = { on: boolean; sound: boolean; fallback: number /* km/h, 0 = none */; margin: number /* km/h over before warning */ };
const KEY = 'ridelog.speedAlerts';
const DEFAULTS: AlertPrefs = { on: true, sound: true, fallback: 0, margin: 3 };
let prefs: AlertPrefs = DEFAULTS;
try { prefs = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { /* private mode */ }
const subs = new Set<() => void>();
export const alertPrefs = () => prefs;
export function setAlertPrefs(p: Partial<AlertPrefs>) {
  prefs = { ...prefs, ...p };
  try { localStorage.setItem(KEY, JSON.stringify(prefs)) } catch { /* private mode */ }
  subs.forEach(f => f());
}
export const useAlertPrefs = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f) }, alertPrefs, () => DEFAULTS);

/* ---------- reading OSM maxspeed tags ---------- */
// Implicit limits for the zone codes OSM uses most (maxspeed=DE:urban and friends). Anything else unknown is skipped.
const ZONES: Record<string, number> = {
  urban: 50, rural: 100, motorway: 130, trunk: 100, living_street: 7, walk: 7, bicycle_road: 30, zone30: 30, zone20: 20,
};
const ZONE_BY_COUNTRY: Record<string, Record<string, number>> = {
  GB: { nsl_single: 96.6, nsl_dual: 112.7, motorway: 112.7, urban: 48.3 }, UK: { nsl_single: 96.6, nsl_dual: 112.7, motorway: 112.7 },
  IN: { urban: 50, rural: 70, motorway: 120 }, US: { urban: 40.2 }, DE: { rural: 100, motorway: 0 /* no general limit */ },
  AT: { rural: 100, motorway: 130 }, FR: { rural: 80, motorway: 130 }, IT: { rural: 90, motorway: 130 }, NL: { rural: 80, motorway: 100 },
  ES: { rural: 90, motorway: 120 }, BE: { rural: 70, motorway: 120 }, CH: { rural: 80, motorway: 120 }, PL: { rural: 90, motorway: 140 },
};

/** km/h from a maxspeed value: "50", "30 mph", "DE:urban". null when there's no usable number (none, signals, variable). */
export function parseMaxspeed(raw: string | undefined): number | null {
  if (!raw) return null;
  const v = raw.split(';')[0].trim();
  let m = v.match(/^(\d+(?:\.\d+)?)\s*(mph|km\/h|kmh|knots)?$/i);
  if (m) { const n = parseFloat(m[1]); const u = (m[2] || '').toLowerCase(); return n <= 0 ? null : u === 'mph' ? n * 1.609344 : u === 'knots' ? n * 1.852 : n }
  m = v.match(/^([A-Z]{2}):([a-z_0-9]+)$/i);
  if (m) {
    const z = m[2].toLowerCase(), c = ZONE_BY_COUNTRY[m[1].toUpperCase()];
    const n = c?.[z] ?? ZONES[z]; return n ? n : null;
  }
  return null;
}

/* ---------- nearest road with a limit ---------- */
type Way = { limit: number; name?: string; geom: { lat: number; lon: number }[] };
const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const RADIUS = 600, REFRESH_AT = 350, MIN_GAP_MS = 10_000, MATCH_M = 22;

function metres(lat0: number) { const k = Math.cos(lat0 * Math.PI / 180); return (a: { lat: number; lng: number }, b: { lat: number; lon: number }) => [(b.lon - a.lng) * 111320 * k, (b.lat - a.lat) * 110540] as const }
/** Distance in metres from p to the polyline. */
function distTo(p: { lat: number; lng: number }, geom: Way['geom']) {
  const xy = metres(p.lat); let best = Infinity;
  for (let i = 1; i < geom.length; i++) {
    const [ax, ay] = xy(p, geom[i - 1]), [bx, by] = xy(p, geom[i]);
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}
const far = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => Math.hypot((b.lng - a.lng) * 111320 * Math.cos(a.lat * Math.PI / 180), (b.lat - a.lat) * 110540);

export type Limit = { kmh: number; source: 'road' | 'yours'; road?: string } | null;

/** Fetches the posted limits around the rider in one go (about 600 m), then matches each GPS fix to the nearest road locally.
 *  A new area is fetched only after riding ~350 m from the last one, and never more than once every 10 s. */
export class SpeedLimits {
  ways: Way[] = []; center: { lat: number; lng: number } | null = null; last = 0; busy = false; failures = 0;
  private ep = 0;
  constructor(private onData: () => void = () => {}) {}

  at(p: { lat: number; lng: number }, now = Date.now()): Limit {
    if (!this.busy && now - this.last > MIN_GAP_MS * (1 + Math.min(this.failures, 5)) && (!this.center || far(this.center, p) > REFRESH_AT)) this.fetch(p, now);
    let best: Way | null = null, bd = MATCH_M;
    if (this.center && far(this.center, p) < RADIUS) for (const w of this.ways) { const d = distTo(p, w.geom); if (d < bd) { bd = d; best = w } }
    if (best) return { kmh: best.limit, source: 'road', road: best.name };
    const fb = alertPrefs().fallback;
    return fb > 0 ? { kmh: fb, source: 'yours' } : null;
  }

  private async fetch(p: { lat: number; lng: number }, now: number) {
    this.busy = true; this.last = now;
    const q = `[out:json][timeout:10];way(around:${RADIUS},${p.lat.toFixed(5)},${p.lng.toFixed(5)})[highway][~"^maxspeed(:forward|:backward)?$"~"."];out tags geom;`;
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 12_000);
      const res = await fetch(ENDPOINTS[this.ep], { method: 'POST', body: new URLSearchParams({ data: q }), signal: ctl.signal }).finally(() => clearTimeout(to));
      if (!res.ok) throw new Error(String(res.status));
      const j = await res.json();
      const ways: Way[] = [];
      for (const e of j.elements ?? []) {
        if (e.type !== 'way' || !e.geometry?.length) continue;
        const t = e.tags ?? {};
        const lims = [t.maxspeed, t['maxspeed:forward'], t['maxspeed:backward']].map(parseMaxspeed).filter((n): n is number => n != null);
        if (lims.length) ways.push({ limit: Math.min(...lims), name: t.name || t.ref, geom: e.geometry });
      }
      this.ways = ways; this.center = { ...p }; this.failures = 0; this.onData();
    } catch {
      this.failures++; this.ep = (this.ep + 1) % ENDPOINTS.length; // try the other server next time
    } finally { this.busy = false }
  }
}

/* ---------- the alert itself: a beep and a buzz ---------- */
let audio: AudioContext | null = null;
/** Call from a tap (Start ride): browsers only allow sound from a context that a user gesture unlocked. */
export function unlockSound() {
  try { audio ??= new (window.AudioContext || (window as any).webkitAudioContext)(); if (audio.state === 'suspended') audio.resume() } catch { audio = null }
}
export function warn() {
  try { navigator.vibrate?.([140, 90, 140]) } catch { /* no vibration */ }
  if (!prefs.sound || !audio) return;
  try {
    const t = audio.currentTime;
    for (const [at, hz] of [[0, 880], [0.18, 1175]] as const) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = 'square'; o.frequency.value = hz; o.connect(g); g.connect(audio.destination);
      g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(0.18, t + at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.14);
      o.start(t + at); o.stop(t + at + 0.16);
    }
  } catch { /* sound unavailable */ }
}
