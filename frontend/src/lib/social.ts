/* Following riders and kudos. Everything here needs an account, so it talks to the API directly. */
import type { Ride } from './ride';

export type Rider = { username: string | null; name: string; image: string | null; following?: boolean };
export type FeedRide = Ride & { rider: Rider; kudos: number; kudoed: boolean };

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch('/api' + path, { credentials: 'include', ...init, headers: { 'content-type': 'application/json', ...(init.headers || {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body as T;
}

export const social = {
  me: () => api<{ following: number; followers: number; list: Rider[] }>('/social/me'),
  search: (q: string) => api<{ riders: Rider[] }>('/social/search?q=' + encodeURIComponent(q)).then(r => r.riders),
  follow: (u: string) => api('/social/follow/' + encodeURIComponent(u), { method: 'PUT' }),
  unfollow: (u: string) => api('/social/follow/' + encodeURIComponent(u), { method: 'DELETE' }),
  feed: (before?: number) => api<{ rides: FeedRide[] }>('/social/feed' + (before ? '?before=' + before : '')).then(r => r.rides),
  kudos: (id: string, on: boolean) => api(`/rides/${encodeURIComponent(id)}/kudos`, { method: on ? 'PUT' : 'DELETE' }),
  whoKudoed: (id: string) => api<{ riders: Rider[] }>(`/rides/${encodeURIComponent(id)}/kudos`).then(r => r.riders),
};
