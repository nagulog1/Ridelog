/* Pinned places: a spot on the map with a caption. Saved on the phone first (so pinning works with no signal),
   then synced to the rider's account. Private unless the rider shares it with friends. */
import { useSyncExternalStore } from 'react';
import { newId } from './ride';
import { api, type Rider } from './social';

export type Place = { id: string; lat: number; lng: number; caption: string; shared: boolean; created: number; owner?: string; synced?: boolean };
export type FriendPlace = Place & { rider: Rider };
type State = { mine: Place[]; friends: FriendPlace[]; user: string | null; error: string | null };

const KEY = 'ridelog.places.v1', GONE = 'ridelog.places.deleted';
let state: State = { mine: [], friends: [], user: null, error: null };
const subs = new Set<() => void>();
const emit = () => { state = { ...state }; subs.forEach(f => f()) };
const read = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d } catch { return d } };
/** Deletes made offline, sent when the connection is back. */
let gone: string[] = read(GONE, []);
state.mine = read<Place[]>(KEY, []);
function save() {
  state.mine = [...state.mine].sort((a, b) => b.created - a.created);
  try { localStorage.setItem(KEY, JSON.stringify(state.mine)); localStorage.setItem(GONE, JSON.stringify(gone)) } catch { /* storage full */ }
  emit();
}
const wire = (p: Place) => JSON.stringify({ lat: p.lat, lng: p.lng, caption: p.caption, shared: p.shared, created: Math.round(p.created) });
async function push(p: Place) {
  if (!state.user || p.owner !== state.user) return;
  await api(`/places/${p.id}`, { method: 'PUT', body: wire(p) });
  p.synced = true;
}

export const places = {
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f) } },
  get: () => state,

  /** Signing in moves this phone's pins into the account. */
  async setUser(id: string | null) {
    if (state.user === id) return;
    state.user = id; state.friends = []; state.error = null; emit();
    if (!id) return;
    for (const p of state.mine) if (!p.owner) { p.owner = id; p.synced = false }
    save();
    await places.pull().catch(e => { state.error = e.message; emit() });
  },

  async pull() {
    if (!state.user) return;
    const uid = state.user;
    for (const g of [...gone]) { try { await api(`/places/${g}`, { method: 'DELETE' }); gone = gone.filter(x => x !== g) } catch { break } }
    const res = await api<{ mine: Place[]; friends: FriendPlace[] }>('/places');
    const local = new Map(state.mine.map(p => [p.id, p]));
    const server = new Set(res.mine.map(p => p.id));
    const merged: Place[] = res.mine.filter(p => !gone.includes(p.id)).map(p => { const l = local.get(p.id); return l && l.synced === false ? l : { ...p, owner: uid, synced: true } });
    for (const p of state.mine) {
      if (server.has(p.id)) continue;
      if (p.owner && p.owner !== uid) { merged.push(p); continue } // another account's pins stay on the phone, hidden
      if (p.owner === uid && p.synced === false) { try { await push(p) } catch { /* next time */ } merged.push(p) }
      // synced before but gone from the server: deleted on another device
    }
    state.mine = merged; state.friends = res.friends; save();
  },

  async add(p: { lat: number; lng: number; caption?: string; shared?: boolean }): Promise<Place> {
    const place: Place = { id: newId().replace(/^r/, 'p'), lat: p.lat, lng: p.lng, caption: (p.caption ?? '').trim().slice(0, 140), shared: !!p.shared, created: Date.now(), owner: state.user ?? undefined, synced: false };
    state.mine = [place, ...state.mine]; save();
    try { await push(place); save() } catch { state.error = 'Pinned on this phone. It will sync when you’re back online.'; emit() }
    return place;
  },

  async update(id: string, patch: Partial<Pick<Place, 'caption' | 'shared' | 'lat' | 'lng'>>) {
    const p = state.mine.find(x => x.id === id); if (!p) return;
    Object.assign(p, patch, { synced: false }); if (patch.caption != null) p.caption = patch.caption.trim().slice(0, 140);
    save();
    try { await push(p); save() } catch { state.error = 'Saved on this phone. It will sync when you’re back online.'; emit() }
  },

  async remove(id: string) {
    const p = state.mine.find(x => x.id === id);
    state.mine = state.mine.filter(x => x.id !== id);
    if (p?.owner && state.user === p.owner) { gone.push(id); save(); try { await api(`/places/${id}`, { method: 'DELETE' }); gone = gone.filter(x => x !== id) } catch { /* retried on the next pull */ } }
    save();
  },
  clearError() { state.error = null; emit() },
};

if (typeof window !== 'undefined') window.addEventListener('online', () => { places.pull().catch(() => {}) });

/** This viewer's own pins (their account's when signed in, the phone's otherwise) and friends' shared pins. */
export function usePlaces() {
  const s = useSyncExternalStore(places.subscribe, places.get);
  return { ...s, list: s.mine.filter(p => s.user ? p.owner === s.user : !p.owner) };
}

/** One GPS reading for "pin where I am". Rejects with a sentence the page can show. */
export function hereNow(): Promise<{ lat: number; lng: number; acc: number }> {
  return new Promise((ok, no) => {
    if (!('geolocation' in navigator)) return no(new Error('This browser has no GPS access. Long-press the map to pin a spot instead.'));
    navigator.geolocation.getCurrentPosition(p => ok({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      e => no(new Error(e.code === 1 ? 'Location is off for RideLog. Turn it on, or long-press the map to pin a spot.' : 'Couldn’t get your location. Long-press the map to pin a spot instead.')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
  });
}

/** Opens turn-by-turn directions to a spot in the phone's maps app. */
export const directionsUrl = (p: { lat: number; lng: number }) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
