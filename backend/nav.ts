/* Navigation: place search and turn-by-turn routes, proxied so the routing key never reaches a browser or the app.

   Routes come from openrouteservice (HeiGIT, free key, about 2,000 routes a day). The key lives in the
   ORS_API_KEY environment variable on Vercel. Search uses openrouteservice's geocoder when the key is set,
   and Photon (komoot's free OpenStreetMap search) when it isn't, so search works before a key exists. */
import { Hono } from 'hono';
import { z } from 'zod';
import { auth } from './auth.js';
import { limit } from './limit.js';

type Vars = { userId: string };
const nav = new Hono<{ Variables: Vars }>();
// HeiGIT moved openrouteservice to api.heigit.org in 2026; the old api.openrouteservice.org host answers 410 Gone.
const HEIGIT = process.env.ORS_API_URL?.replace(/\/$/, '') || 'https://api.heigit.org';
const ORS = `${HEIGIT}/openrouteservice`, PELIAS = `${HEIGIT}/pelias/v1`;
const key = () => process.env.ORS_API_KEY?.trim() || '';
const UA = 'RideLog/2 (ride diary; https://ridelog-lime.vercel.app)';

// Signed-in riders are counted per account, everyone else per IP (see limit.ts).
nav.use('*', async (c, next) => {
  try { const s = await auth.api.getSession({ headers: c.req.raw.headers }); if (s) c.set('userId', s.user.id) } catch { /* signed out */ }
  await next();
});
nav.get('/search', limit('nav-search', 60, 60));
nav.get('/reverse', limit('nav-reverse', 30, 60));
nav.post('/route', limit('nav-route', 20, 60));
nav.post('/route', limit('nav-route-day', 300, 60 * 60 * 24));

export type Place = { name: string; label: string; lat: number; lng: number };
const lat = z.coerce.number().min(-90).max(90), lng = z.coerce.number().min(-180).max(180);

async function get(url: string, headers: Record<string, string> = {}) {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json', ...headers }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw Object.assign(new Error(`upstream ${r.status}`), { status: r.status });
  return r.json() as Promise<any>;
}

/** GeoJSON features from either geocoder, flattened into names a rider recognises. */
function fromOrs(f: any): Place | null {
  const [x, y] = f?.geometry?.coordinates ?? []; const p = f?.properties ?? {};
  if (typeof x !== 'number' || typeof y !== 'number') return null;
  const name = String(p.name ?? p.label ?? 'Pinned spot');
  const rest = [p.locality ?? p.county, p.region, p.country].filter((v: unknown) => v && v !== name);
  return { name, label: [...new Set(rest)].join(', '), lat: y, lng: x };
}
function fromPhoton(f: any): Place | null {
  const [x, y] = f?.geometry?.coordinates ?? []; const p = f?.properties ?? {};
  if (typeof x !== 'number' || typeof y !== 'number') return null;
  const street = p.street ? [p.street, p.housenumber].filter(Boolean).join(' ') : null;
  const name = String(p.name ?? street ?? p.city ?? 'Pinned spot');
  const rest = [p.name ? street : null, p.district, p.city, p.state, p.country].filter((v: unknown) => v && v !== name);
  return { name, label: [...new Set(rest)].join(', '), lat: y, lng: x };
}

nav.get('/search', async (c) => {
  const q = z.string().trim().min(2).max(120).safeParse(c.req.query('q'));
  if (!q.success) return c.json({ places: [] });
  const fl = lat.safeParse(c.req.query('lat')), fg = lng.safeParse(c.req.query('lng'));
  const focus = fl.success && fg.success ? { lat: fl.data, lng: fg.data } : undefined;
  try {
    let places: Place[];
    const photon = async () => {
      const u = new URLSearchParams({ q: q.data, limit: '8' });
      if (focus) { u.set('lat', String(focus.lat)); u.set('lon', String(focus.lng)) }
      return ((await get(`https://photon.komoot.io/api/?${u}`)).features ?? []).map(fromPhoton);
    };
    if (key()) {
      const u = new URLSearchParams({ api_key: key(), text: q.data, size: '8' });
      if (focus) { u.set('focus.point.lat', String(focus.lat)); u.set('focus.point.lon', String(focus.lng)) }
      // Pelias autocomplete first, then its full search, then Photon, so one service hiccup doesn't break search.
      places = await get(`${PELIAS}/autocomplete?${u}`, { authorization: key() })
        .catch(() => get(`${PELIAS}/search?${u}`, { authorization: key() }))
        .then(j => (j.features ?? []).map(fromOrs))
        .catch(e => { console.error('nav search pelias', e); return photon() });
    } else places = await photon();
    const out = places.filter((p): p is Place => !!p);
    return c.json({ places: out.slice(0, 8) }, 200, { 'cache-control': 'private, max-age=300' });
  } catch (e) {
    console.error('nav search', e);
    return c.json({ error: 'Search isn’t answering right now. Try again, or long-press the map to pick a spot.' }, 502);
  }
});

nav.get('/reverse', async (c) => {
  const a = lat.safeParse(c.req.query('lat')), b = lng.safeParse(c.req.query('lng'));
  if (!a.success || !b.success) return c.json({ error: 'Bad position.' }, 400);
  try {
    let p: Place | null = null;
    if (key()) p = await get(`${PELIAS}/reverse?${new URLSearchParams({ api_key: key(), 'point.lat': String(a.data), 'point.lon': String(b.data), size: '1' })}`, { authorization: key() })
      .then(j => fromOrs(j.features?.[0])).catch(() => null);
    if (!p) p = fromPhoton((await get(`https://photon.komoot.io/reverse?${new URLSearchParams({ lat: String(a.data), lon: String(b.data), limit: '1' })}`)).features?.[0]);
    return c.json({ place: p ? { ...p, lat: a.data, lng: b.data } : null }, 200, { 'cache-control': 'private, max-age=3600' });
  } catch { return c.json({ place: null }) }
});

const routeIn = z.object({
  from: z.tuple([lng, lat]),
  to: z.tuple([lng, lat]),
  /** degrees, the way the rider is heading, so a reroute doesn't start with a U-turn */
  heading: z.number().min(0).max(360).nullish(),
  avoid: z.array(z.enum(['highways', 'tollways', 'ferries'])).max(3).optional(),
});

/** Turn kinds, from openrouteservice's instruction types (docs: "Instruction Types"). */
const KIND = ['left', 'right', 'sharp-left', 'sharp-right', 'slight-left', 'slight-right', 'straight', 'roundabout', 'exit-roundabout', 'uturn', 'arrive', 'depart', 'keep-left', 'keep-right'] as const;
export type Step = { kind: (typeof KIND)[number]; text: string; road: string; dist: number; dur: number; at: number; exit?: number };

nav.post('/route', async (c) => {
  const body = routeIn.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'Bad route request.' }, 400);
  if (!key()) return c.json({ error: 'Turn-by-turn needs a routing key, which hasn’t been added yet. Use Open in Google Maps for now.', code: 'no_key' }, 503);
  const { from, to, heading, avoid } = body.data;
  const req: Record<string, unknown> = {
    coordinates: [from, to], instructions: true, language: 'en', units: 'm', geometry_simplify: false,
    radiuses: [500, 2000], // start can be a car park, the end a pin dropped in a field
  };
  if (heading != null) req.bearings = [[Math.round(heading), 60], []];
  if (avoid?.length) req.options = { avoid_features: avoid };
  try {
    let r = await fetch(`${ORS}/v2/directions/driving-car/geojson`, {
      method: 'POST', headers: { authorization: key(), 'content-type': 'application/json', accept: 'application/geo+json', 'user-agent': UA },
      body: JSON.stringify(req), signal: AbortSignal.timeout(10000),
    });
    // A heading that no road matches (stopped in a car park) makes the router give up: try again without it.
    if (!r.ok && req.bearings) { delete req.bearings; r = await fetch(`${ORS}/v2/directions/driving-car/geojson`, { method: 'POST', headers: { authorization: key(), 'content-type': 'application/json', accept: 'application/geo+json', 'user-agent': UA }, body: JSON.stringify(req), signal: AbortSignal.timeout(10000) }) }
    if (!r.ok) {
      const j: any = await r.json().catch(() => ({}));
      console.error('nav route', r.status, JSON.stringify(j).slice(0, 300));
      const code = j?.error?.code;
      if (r.status === 429 || r.status === 403) return c.json({ error: 'Today’s free routing allowance is used up. Use Open in Google Maps for now.', code: 'quota' }, 503);
      if (code === 2010 || code === 2009 || code === 2004) return c.json({ error: 'No road route found to that spot. Try a point closer to a road.', code: 'no_route' }, 422);
      return c.json({ error: 'The route service isn’t answering right now. Try again in a moment.' }, 502);
    }
    const j: any = await r.json();
    const f = j.features?.[0];
    const coords: [number, number][] = (f?.geometry?.coordinates ?? []).map((p: number[]) => [+p[0].toFixed(6), +p[1].toFixed(6)]);
    const seg = f?.properties?.segments ?? [];
    const steps: Step[] = seg.flatMap((s: any) => s.steps ?? []).map((s: any) => ({
      kind: KIND[s.type] ?? 'straight', text: String(s.instruction ?? ''), road: s.name && s.name !== '-' ? String(s.name) : '',
      dist: Math.round(s.distance ?? 0), dur: Math.round(s.duration ?? 0), at: s.way_points?.[0] ?? 0, ...(s.exit_number ? { exit: s.exit_number } : {}),
    }));
    if (coords.length < 2) return c.json({ error: 'No road route found to that spot.', code: 'no_route' }, 422);
    const sum = f.properties?.summary ?? {};
    return c.json({ coords, steps, dist: Math.round(sum.distance ?? 0), dur: Math.round(sum.duration ?? 0) });
  } catch (e) {
    console.error('nav route', e);
    return c.json({ error: 'The route service isn’t answering right now. Try again in a moment.' }, 502);
  }
});

export default nav;
