/* Friends and kudos. Everything here needs an account, so it talks to the API directly. */
import { useSyncExternalStore } from 'react';
import type { Ride } from './ride';
import { weekStart } from './stats';

export type FriendState = 'none' | 'friends' | 'sent' | 'received';
export type Rider = { id: string; username: string | null; name: string; image: string | null; state?: FriendState };
/** The few numbers friends see: this week's and total distance (m), ride count, longest ride (m). */
export type FriendStats = { week: number; total: number; rides: number; longest: number };
export type Friend = Rider & { since: number; stats: FriendStats };
export type Request = Rider & { at: number };
export type Friends = { friends: Friend[]; incoming: Request[]; outgoing: Request[] };
export type FeedRide = Ride & { rider: Rider; kudos: number; kudoed: boolean };

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch('/api' + path, { credentials: 'include', ...init, headers: { 'content-type': 'application/json', ...(init.headers || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body.error || `Request failed (${res.status})`), { status: res.status });
  return body as T;
}
const id = (r: Rider) => encodeURIComponent(r.id);

/* Requests waiting on you, shared by the tab bar badge and the Friends page. */
let pending = 0;
const subs = new Set<() => void>();
const setPending = (n: number) => { if (n !== pending) { pending = n; subs.forEach(f => f()) } };
export const usePendingRequests = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => pending);

export const social = {
  friends: () => api<Friends>('/friends?week=' + weekStart(Date.now())).then(r => { setPending(r.incoming.length); return r }),
  pending: () => api<{ n: number }>('/friends/pending').then(r => { setPending(r.n); return r.n }),
  search: (q: string) => api<{ riders: Rider[] }>('/friends/search?q=' + encodeURIComponent(q)).then(r => r.riders),
  /** Send a request, or accept theirs if they already asked. */
  add: (r: Rider) => api<{ state: FriendState }>('/friends/' + id(r), { method: 'PUT' }).then(x => x.state),
  accept: (r: Rider) => api<{ state: FriendState }>(`/friends/${id(r)}/accept`, { method: 'POST' }).then(x => x.state),
  /** Decline, cancel a sent request, or unfriend. */
  remove: (r: Rider) => api<{ state: FriendState }>('/friends/' + id(r), { method: 'DELETE' }).then(x => x.state),
  feed: (before?: number) => api<{ rides: FeedRide[] }>('/friends/feed' + (before ? '?before=' + before : '')).then(r => r.rides),
  kudos: (rid: string, on: boolean) => api(`/rides/${encodeURIComponent(rid)}/kudos`, { method: on ? 'PUT' : 'DELETE' }),
  whoKudoed: (rid: string) => api<{ riders: Rider[] }>(`/rides/${encodeURIComponent(rid)}/kudos`).then(r => r.riders),
  setPending,
};
