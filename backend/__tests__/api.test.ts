import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeDb } from './fakedb';

/* The API with its database and Better Auth swapped for fakes: nothing here reaches Neon or the network. */
const h = vi.hoisted(() => ({ session: null as null | { user: { id: string } }, fake: null as any }));
vi.mock('../db/client.js', async () => {
  const { fakeDb } = await import('./fakedb');
  h.fake = fakeDb();
  return { db: h.fake.db, sql: {}, schema: await import('../db/schema.js') };
});
vi.mock('../auth.js', () => ({
  auth: { api: { getSession: vi.fn(async () => h.session), signInSocial: vi.fn() }, handler: vi.fn(async () => new Response('{}')) },
  enabledProviders: ['google', 'github'],
}));
vi.mock('../limit.js', () => ({
  limit: () => async (_c: unknown, next: () => Promise<void>) => next(),
  limitAll: () => async (_c: unknown, next: () => Promise<void>) => next(),
}));

const { default: app, preview } = await import('../app.js');
const db = () => h.fake as ReturnType<typeof fakeDb>;

const ORIGIN = 'http://localhost';
const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  app.request(path, {
    method, headers: { 'content-type': 'application/json', origin: ORIGIN, ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
const ride = (o: Record<string, unknown> = {}) => ({
  id: 'ride_1', name: 'Morning ride', start: 1_750_000_000_000, end: 1_750_000_600_000, dist: 4200, moving: 540, elapsed: 600,
  max: 38, avg: 28, pts: [[48.1, 11.5, 0, 0], [48.11, 11.51, 1, 20], [48.12, 11.52, 2, 30]], brakes: [], ...o,
});

beforeEach(() => { h.session = { user: { id: 'me' } }; db().reset() });

describe('public routes', () => {
  it('answers the health check', async () => {
    const res = await call('GET', '/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
  it('lists the sign-in providers', async () => {
    expect(await (await call('GET', '/api/auth-providers')).json()).toEqual({ providers: ['google', 'github'] });
  });
  it('keeps Better Auth\'s update-user endpoint closed', async () => {
    expect((await call('POST', '/api/auth/update-user', { name: 'x' })).status).toBe(404);
  });
  it('sends a bad app sign-in start back to the app', async () => {
    const res = await call('GET', '/api/app-auth/start?provider=myspace&challenge=x');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/app-return?error=1');
  });
});

describe('cross-site protection', () => {
  it('blocks a form post from another site', async () => {
    const res = await call('POST', '/api/rides/import', 'rides=1', { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://evil.example' });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Request blocked.' });
  });
});

describe('sign-in is required', () => {
  beforeEach(() => { h.session = null });
  it.each([
    ['GET', '/api/rides', 'Sign in to sync rides.'],
    ['PUT', '/api/rides/ride_1', 'Sign in to sync rides.'],
    ['PATCH', '/api/me', 'Sign in to edit your profile.'],
    ['GET', '/api/friends', 'Sign in to add friends.'],
    ['GET', '/api/places', 'Sign in to save places to your account.'],
  ])('%s %s', async (method, path, msg) => {
    const res = await call(method, path, method === 'GET' ? undefined : {});
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: msg });
    expect(db().queries).toHaveLength(0);
  });
});

describe('PUT /api/rides/:id', () => {
  it('saves a valid ride with a thumbnail preview and a point count', async () => {
    db().queue([], [{ n: 3, pts: 1000 }], []);
    const res = await call('PUT', '/api/rides/ride_1', ride());
    expect(res.status).toBe(200);
    const [[row]] = db().args('values') as any;
    expect(row).toMatchObject({ id: 'ride_1', userId: 'me', pointCount: 3, distanceM: 4200, demo: false, weather: null });
    expect(row.preview).toEqual([[48.1, 11.5], [48.11, 11.51], [48.12, 11.52]]);
  });
  it.each([
    ['a different id from the URL', { id: 'ride_2' }],
    ['an id with odd characters', { id: 'ride 1/../x' }],
    ['an empty name', { name: '   ' }],
    ['a top speed over 400 km/h', { max: 401 }],
    ['fewer than 2 points', { pts: [[48, 11, 0, 0]] }],
    ['extra weather fields', { weather: { t: 10, code: 0, wind: 5, dir: 90, rain: 0, day: true, html: '<b>' } }],
  ])('refuses %s', async (_what, o) => {
    const res = await call('PUT', '/api/rides/ride_1', ride(o));
    expect(res.status).toBe(400);
    expect(db().args('values')).toHaveLength(0);
  });
  it('refuses a body that is not JSON', async () => {
    expect((await call('PUT', '/api/rides/ride_1', '{nope')).status).toBe(400);
  });
  it('never overwrites another rider\'s ride', async () => {
    db().queue([{ id: 'ride_1', userId: 'someone-else' }]);
    const res = await call('PUT', '/api/rides/ride_1', ride());
    expect(res.status).toBe(409);
    expect(db().args('values')).toHaveLength(0);
  });
  it('stops at the storage quota', async () => {
    db().queue([], [{ n: 2000, pts: 0 }]);
    const res = await call('PUT', '/api/rides/ride_1', ride());
    expect(res.status).toBe(413);
    expect((await res.json()).error).toMatch(/logbook is full/);
  });
  it('keeps saved weather when a ride is re-uploaded without it', async () => {
    db().queue([{ id: 'ride_1', userId: 'me' }], [{ n: 0, pts: 0 }], []);
    await call('PUT', '/api/rides/ride_1', ride());
    const [[conflict]] = db().args('onConflictDoUpdate') as any;
    expect(conflict.set).not.toHaveProperty('weather');
    expect(conflict.set.userId).toBeUndefined();
  });
});

describe('other ride routes', () => {
  it('404s a ride that isn\'t yours', async () => {
    db().queue([]);
    expect((await call('GET', '/api/rides/nope')).status).toBe(404);
  });
  it('renames a ride, and checks the name', async () => {
    db().queue([{ id: 'ride_1' }]);
    expect((await call('PATCH', '/api/rides/ride_1', { name: 'Lake loop' })).status).toBe(200);
    expect((await call('PATCH', '/api/rides/ride_1', {})).status).toBe(400);
    expect((await call('PATCH', '/api/rides/ride_1', { name: 'x'.repeat(61) })).status).toBe(400);
    db().queue([]);
    expect((await call('PATCH', '/api/rides/gone', { name: 'Lake loop' })).status).toBe(404);
  });
  it('imports at most 200 rides at once', async () => {
    const many = Array.from({ length: 201 }, (_, i) => ride({ id: 'ride_' + i }));
    expect((await call('POST', '/api/rides/import', { rides: many })).status).toBe(400);
  });
  it('turns a database failure into a plain 500', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    db().queue(new Error('connection lost'));
    const res = await call('GET', '/api/rides');
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Something went wrong on the server.' });
  });
});

describe('profile, friends and places checks', () => {
  it('checks usernames', async () => {
    for (const [u, ok] of [['ab', false], ['nagul.rides', true], ['.dot', false], ['a..b', false], ['admin', false], ['Has Space', false]] as const) {
      db().reset();
      const res = await call('GET', '/api/username?u=' + encodeURIComponent(u));
      expect((await res.json()).available, u).toBe(ok);
    }
    db().reset(); db().queue([{ id: 'someone' }]);
    expect(await (await call('GET', '/api/username?u=taken_name')).json()).toEqual({ available: false, reason: 'That username is taken.' });
  });
  it('won\'t let you add yourself as a friend', async () => {
    const res = await call('PUT', '/api/friends/me');
    expect(res.status).toBe(400);
  });
  it('checks place ids and captions', async () => {
    const place = { lat: 48.1, lng: 11.5, caption: 'Coffee', shared: false };
    expect((await call('PUT', '/api/places/x', place)).status).toBe(400);
    expect((await call('PUT', '/api/places/place_1', { ...place, caption: 'x'.repeat(141) })).status).toBe(400);
    expect((await call('PUT', '/api/places/place_1', { ...place, lat: 91 })).status).toBe(400);
  });
});

describe('preview', () => {
  it('keeps short routes as they are', () => {
    expect(preview([[1, 2, 0, 0], [3, 4, 1, 0]])).toEqual([[1, 2], [3, 4]]);
  });
  it('thins long routes to about 80 points and always keeps the end', () => {
    const pts = Array.from({ length: 1001 }, (_, i) => [i, i, i, 0] as [number, number, number, number]);
    const out = preview(pts);
    expect(out.length).toBeLessThanOrEqual(82);
    expect(out[0]).toEqual([0, 0]);
    expect(out[out.length - 1]).toEqual([1000, 1000]);
  });
});
