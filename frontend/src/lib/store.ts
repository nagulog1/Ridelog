/* Ride storage: always saved on the device first, then synced to the rider's account when signed in. */
import { useSyncExternalStore } from 'react';
import { simRide, type Ride } from './ride';
import { lookupWeather } from './weather';

type User = { id: string; name: string; email: string } | null;
type State = { rides: Ride[]; user: User; syncing: boolean; error: string | null; canSave: boolean };

const KEY = 'ridelog.v2.rides', OLD_KEY = 'ridelog.rides.v1', SEEDED = 'ridelog.rides.v1.seeded';
/** Rides whose weather lookup already ran this session, so a failure isn't retried on every render. */
const weatherTried = new Set<string>();
let state: State = { rides: [], user: null, syncing: false, error: null, canSave: true };
const subs = new Set<() => void>();
const emit = () => { state = { ...state }; subs.forEach(f => f()) };
const set = (p: Partial<State>) => { Object.assign(state, p); emit() };

/** Sample rides saved before demo routes followed real streets get redrawn once, keeping their id, name and time. */
const SAMPLES_V = 'ridelog.samples.v', SAMPLE_SEEDS = [7, 31];
function redrawSamples(list: Ride[]): Ride[] {
  if (localStorage.getItem(SAMPLES_V) === '2') return list;
  localStorage.setItem(SAMPLES_V, '2');
  let n = 0;
  return list.map(r => r.sample ? { ...simRide(SAMPLE_SEEDS[n++ % 2], r.start, { name: r.name, sample: true }), id: r.id } : r);
}

function readLocal(): Ride[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return redrawSamples(JSON.parse(raw));
    const old = localStorage.getItem(OLD_KEY); // rides saved by RideLog v1
    if (old) return (JSON.parse(old) as Ride[]).map(r => ({ ...r, synced: false }));
    if (localStorage.getItem(SEEDED) !== '1') {
      localStorage.setItem(SEEDED, '1'); localStorage.setItem(SAMPLES_V, '2');
      const now = Date.now();
      return [simRide(7, now - 86400000 * 2 - 3600000 * 5, { name: 'Saturday loop', sample: true }), simRide(31, now - 86400000 - 3600000 * 4, { name: 'Evening ride', sample: true })];
    }
  } catch { state.canSave = false }
  return [];
}
function writeLocal() {
  const all = [...state.rides].sort((a, b) => b.start - a.start);
  state.rides = all;
  try {
    let json = JSON.stringify(all);
    if (json.length > 4_000_000) { // keep the device cache small: older synced rides keep only their preview
      let kept = 0;
      json = JSON.stringify(all.map(r => (r.synced && r.pts && ++kept > 15) ? { ...r, pts: undefined } : r));
    }
    localStorage.setItem(KEY, json); state.canSave = true;
  } catch { state.canSave = false }
  emit();
}
state.rides = readLocal();
if (typeof window !== 'undefined') writeLocal();

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch('/api' + path, { credentials: 'include', ...init, headers: { 'content-type': 'application/json', ...(init.headers || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || `Request failed (${res.status})`), { status: res.status });
  return body as T;
}
const wire = (r: Ride) => ({ id: r.id, name: r.name, start: Math.round(r.start), end: Math.round(r.end), dist: r.dist, moving: r.moving, elapsed: r.elapsed, max: r.max, avg: r.avg, pts: r.pts, brakes: r.brakes, demo: !!r.demo, ...(r.weather ? { weather: r.weather } : {}) });

/** Splits rides into JSON bodies of at most ~3 MB and 200 rides (the server's limit) each. */
function batches(list: ReturnType<typeof wire>[], maxBytes = 3_000_000, maxRides = 200): string[] {
  const out: string[] = []; let cur: string[] = [], size = 0;
  for (const w of list) {
    const j = JSON.stringify(w);
    if (cur.length && (size + j.length > maxBytes || cur.length >= maxRides)) { out.push(`{"rides":[${cur.join(',')}]}`); cur = []; size = 0 }
    cur.push(j); size += j.length + 1;
  }
  if (cur.length) out.push(`{"rides":[${cur.join(',')}]}`);
  return out;
}

/** The rides this viewer should see: their account's rides when signed in, device rides otherwise. */
export function visible(s: State) { return s.rides.filter(r => s.user ? r.owner === s.user.id : !r.owner) }

async function push(r: Ride) {
  if (!state.user || !r.pts || r.sample) return;
  await api(`/rides/${r.id}`, { method: 'PUT', body: JSON.stringify(wire(r)) });
  r.synced = true;
}

export const rides = {
  subscribe(f: () => void) { subs.add(f); return () => subs.delete(f) },
  get: () => state,

  /** Called whenever the auth session changes. Signing in moves this device's rides into the account. */
  async setUser(user: User) {
    if (state.user?.id === user?.id) return;
    set({ user, error: null });
    if (!user) return;
    set({ syncing: true });
    try {
      const guest = state.rides.filter(r => !r.owner && !r.sample && r.pts);
      if (guest.length) {
        // Vercel rejects request bodies over 4.5 MB, so send the rides in batches that stay well under it.
        const saved = new Set<string>();
        for (const batch of batches(guest.map(wire))) {
          const res = await api<{ saved: string[] }>('/rides/import', { method: 'POST', body: batch });
          res.saved.forEach(id => saved.add(id));
        }
        for (const r of guest) if (saved.has(r.id)) { r.owner = user.id; r.synced = true }
      }
      await rides.pull();
    } catch (e: any) { set({ error: e.message }) }
    finally { set({ syncing: false }); writeLocal() }
  },

  async pull() {
    if (!state.user) return;
    const uid = state.user.id;
    const { rides: server } = await api<{ rides: Ride[] }>('/rides');
    const byId = new Map(state.rides.map(r => [r.id, r]));
    const serverIds = new Set(server.map(r => r.id));
    for (const s of server) { const local = byId.get(s.id); byId.set(s.id, { ...s, pts: local?.pts, weather: s.weather ?? local?.weather, owner: uid, synced: true }) }
    // rides recorded while offline: upload now
    for (const r of byId.values()) if (r.owner === uid && !serverIds.has(r.id) && r.synced === false) { try { await push(r) } catch { /* retry next time */ } }
    // rides deleted on another device
    for (const [id, r] of byId) if (r.owner === uid && r.synced && !serverIds.has(id)) byId.delete(id);
    state.rides = [...byId.values()]; writeLocal();
  },

  async add(r: Ride) {
    r.owner = state.user?.id; r.synced = false;
    state.rides = [r, ...state.rides]; writeLocal();
    try { await push(r); writeLocal() } catch (e: any) { set({ error: 'Saved on this phone. It will upload when you’re back online.' }) }
    rides.weather(r.id);
  },

  /** Look up the weather at ride time once, keep it with the ride, and sync it. Quietly does nothing offline. */
  async weather(id: string) {
    const r = state.rides.find(x => x.id === id);
    if (!r || r.weather || weatherTried.has(id)) return;
    weatherTried.add(id);
    const w = await lookupWeather(r).catch(() => null); if (!w) return;
    const cur = state.rides.find(x => x.id === id); if (!cur) return;
    cur.weather = w; writeLocal();
    if (!state.user || !cur.owner || cur.sample) return;
    try { if (cur.synced) await api(`/rides/${id}`, { method: 'PATCH', body: JSON.stringify({ weather: w }) }); else { await push(cur); writeLocal() } } catch { /* the next full upload carries it */ }
  },

  async rename(id: string, name: string) {
    const r = state.rides.find(x => x.id === id); if (!r) return;
    r.name = name; writeLocal();
    if (!state.user || !r.owner) return;
    // A ride that hasn't reached the server yet would 404 on PATCH: upload it whole, new name included.
    try { if (r.synced) await api(`/rides/${id}`, { method: 'PATCH', body: JSON.stringify({ name }) }); else { await push(r); writeLocal() } }
    catch (e: any) { set({ error: r.synced ? e.message : 'Renamed on this phone. It will upload when you’re back online.' }) }
  },

  async remove(id: string) {
    const r = state.rides.find(x => x.id === id);
    state.rides = state.rides.filter(x => x.id !== id); writeLocal();
    if (state.user && r?.owner) try { await api(`/rides/${id}`, { method: 'DELETE' }) } catch (e: any) { set({ error: e.message }) }
  },

  /** Make sure a ride has its full GPS track (downloads it if this device only has the preview). */
  async full(id: string): Promise<Ride | undefined> {
    const r = state.rides.find(x => x.id === id);
    if (!r || r.pts || !state.user) return r;
    const { ride } = await api<{ ride: Ride }>(`/rides/${id}`);
    r.pts = ride.pts; writeLocal();
    return r;
  },
  /** After an account is deleted, drop its rides from this device's cache too. */
  forget(userId: string) { state.rides = state.rides.filter(r => r.owner !== userId); writeLocal() },
  clearError() { set({ error: null }) },
};

if (typeof window !== 'undefined') window.addEventListener('online', () => { rides.pull().catch(() => {}) });

export function useRides() {
  const s = useSyncExternalStore(rides.subscribe, rides.get);
  return { ...s, list: visible(s) };
}
