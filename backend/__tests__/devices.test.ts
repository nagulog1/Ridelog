import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { fakeDb } from './fakedb';

/* RideLog Device pairing and bearer-token uploads, with a fake database and fake sign-in (see api.test.ts). */
const h = vi.hoisted(() => ({ session: null as null | { user: { id: string } }, fake: null as any }));
vi.mock('../db/client.js', async () => {
  const { fakeDb } = await import('./fakedb');
  h.fake = fakeDb();
  return { db: h.fake.db, sql: {}, schema: await import('../db/schema.js') };
});
vi.mock('../auth.js', () => ({
  auth: { api: { getSession: vi.fn(async () => h.session), signInSocial: vi.fn() }, handler: vi.fn(async () => new Response('{}')) },
  enabledProviders: [],
}));
vi.mock('../limit.js', () => ({
  limit: () => async (_c: unknown, next: () => Promise<void>) => next(),
  limitAll: () => async (_c: unknown, next: () => Promise<void>) => next(),
}));

const { default: app } = await import('../app.js');
const { bearer, newCode, newToken, sha256, MAX_DEVICES } = await import('../devices.js');
const db = () => h.fake as ReturnType<typeof fakeDb>;
/** Every string inside a value (Drizzle's SQL objects are circular, so JSON.stringify can't look inside them). */
function strings(v: unknown, seen = new Set<unknown>(), out: string[] = []): string[] {
  if (typeof v === 'string') out.push(v);
  else if (v && typeof v === 'object' && !seen.has(v)) { seen.add(v); for (const x of Object.values(v)) strings(x, seen, out) }
  return out;
}

const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  app.request(path, {
    method, headers: { 'content-type': 'application/json', origin: 'http://localhost', ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
const TOKEN = 'rld_' + 'a'.repeat(43);
const auth = { authorization: 'Bearer ' + TOKEN };
const ride = (o: Record<string, unknown> = {}) => ({
  id: 'Ab3dEf6hIj9k', name: 'Morning ride', start: 1_750_000_000_000, end: 1_750_000_600_000, dist: 4200, moving: 540, elapsed: 600,
  max: 38, avg: 28, pts: [[48.1, 11.5, 0, 0], [48.11, 11.51, 1, 20], [48.12, 11.52, 2, 30]], brakes: [], ...o,
});

beforeEach(() => { h.session = { user: { id: 'me' } }; db().reset() });

describe('codes and tokens', () => {
  it('makes 6-digit codes, zero padded', () => {
    for (let i = 0; i < 200; i++) expect(newCode()).toMatch(/^\d{6}$/);
  });
  it('makes long random tokens that bearer() accepts', () => {
    const a = newToken(), b = newToken();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^rld_[A-Za-z0-9_-]{43}$/);
    expect(bearer('Bearer ' + a)).toBe(a);
  });
  it('ignores headers that are not device tokens', () => {
    for (const hdr of [undefined, '', 'Bearer', 'Basic abc', 'Bearer short', 'Bearer rld_bad token', 'Bearer xyz_' + 'a'.repeat(43)]) expect(bearer(hdr)).toBeNull();
  });
  it('hashes with SHA-256', () => {
    expect(sha256('123456')).toBe('8d969eef6ecad3c29a3a629280e686cf0c3f5d5a86aff3ca12020c923adc6c92');
  });
});

describe('POST /api/devices/code', () => {
  it('needs a signed-in rider', async () => {
    h.session = null;
    expect((await call('POST', '/api/devices/code')).status).toBe(401);
    expect(db().queries).toHaveLength(0);
  });
  it('stores only the hash of a fresh code, valid for 10 minutes', async () => {
    db().queue([{ n: 0 }]);
    const t = Date.now();
    const res = await call('POST', '/api/devices/code');
    expect(res.status).toBe(200);
    const { code, expiresAt } = await res.json();
    expect(code).toMatch(/^\d{6}$/);
    expect(expiresAt - t).toBeGreaterThan(9.9 * 60_000);
    expect(expiresAt - t).toBeLessThanOrEqual(10 * 60_000 + 1000);
    const [[row]] = db().args('values') as any;
    expect(row).toMatchObject({ codeHash: sha256(code), userId: 'me' });
    expect(strings(db().queries)).not.toContain(code);
  });
  it('stops at the device limit', async () => {
    db().queue([{ n: MAX_DEVICES }]);
    expect((await call('POST', '/api/devices/code')).status).toBe(409);
    expect(db().args('values')).toHaveLength(0);
  });
  it('draws again when a code clashes', async () => {
    db().queue([{ n: 0 }], [], Object.assign(new Error('dup'), { code: '23505' }), []);
    expect((await call('POST', '/api/devices/code')).status).toBe(200);
    expect(db().args('values')).toHaveLength(2);
  });
});

describe('POST /api/devices/pair', () => {
  it('trades a live code for a token, and stores only the token hash', async () => {
    h.session = null; // the device has no session
    db().queue([{ userId: 'me' }], [{ n: 1 }], [], [{ name: 'Nagul', units: 'km' }]);
    const res = await call('POST', '/api/devices/pair', { code: '042917', name: 'Handlebar', firmware: '0.2.0' });
    expect(res.status).toBe(200);
    const out = await res.json();
    expect(out.token).toMatch(/^rld_/);
    expect(out.device.name).toBe('Handlebar');
    expect(out.rider).toEqual({ name: 'Nagul', units: 'km' });
    const [[row]] = db().args('values') as any;
    expect(row).toMatchObject({ userId: 'me', name: 'Handlebar', firmware: '0.2.0', tokenHash: sha256(out.token) });
    expect(JSON.stringify(row)).not.toContain(out.token);
  });
  it('refuses a wrong or expired code', async () => {
    db().queue([]);
    const res = await call('POST', '/api/devices/pair', { code: '000000' });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/wrong or has expired/);
    expect(db().args('values')).toHaveLength(0);
  });
  it.each([['letters', 'abcdef'], ['5 digits', '12345'], ['7 digits', '1234567']])('refuses a code with %s', async (_w, code) => {
    expect((await call('POST', '/api/devices/pair', { code })).status).toBe(400);
    expect(db().queries).toHaveLength(0);
  });
  it('refuses a firmware string with odd characters', async () => {
    expect((await call('POST', '/api/devices/pair', { code: '123456', firmware: '<script>' })).status).toBe(400);
  });
  it('stops at the device limit', async () => {
    db().queue([{ userId: 'me' }], [{ n: MAX_DEVICES }]);
    expect((await call('POST', '/api/devices/pair', { code: '123456' })).status).toBe(409);
    expect(db().args('values')).toHaveLength(0);
  });
});

describe('uploads with a device token', () => {
  beforeEach(() => { h.session = null });
  it('saves a ride to the token\'s rider', async () => {
    db().queue([{ id: 'dev1', userId: 'rider-9' }], [], [{ n: 0, pts: 0 }], []);
    const res = await call('PUT', '/api/rides/Ab3dEf6hIj9k', ride(), auth);
    expect(res.status).toBe(200);
    const [[row]] = db().args('values') as any;
    expect(row).toMatchObject({ id: 'Ab3dEf6hIj9k', userId: 'rider-9', pointCount: 3 });
    // the lookup is by hash, and marks the device as seen
    expect(strings(db().queries[0])).toContain(sha256(TOKEN));
    expect(strings(db().queries)).not.toContain(TOKEN);
    expect(db().args('set')[0][0]).toHaveProperty('lastSeenAt');
  });
  it('refuses an unknown or revoked token', async () => {
    db().queue([]);
    const res = await call('PUT', '/api/rides/Ab3dEf6hIj9k', ride(), auth);
    expect(res.status).toBe(401);
    expect(db().args('values')).toHaveLength(0);
  });
  it.each([
    ['GET', '/api/rides'], ['GET', '/api/rides/Ab3dEf6hIj9k'], ['DELETE', '/api/rides/Ab3dEf6hIj9k'],
    ['PATCH', '/api/rides/Ab3dEf6hIj9k'], ['POST', '/api/rides/import'], ['PUT', '/api/rides/Ab3dEf6hIj9k/kudos'],
  ])('can\'t %s %s', async (method, path) => {
    const res = await call(method, path, method === 'GET' ? undefined : {}, auth);
    expect(res.status).toBe(401);
    expect(db().queries).toHaveLength(0);
  });
  it('can\'t reach the Profile routes', async () => {
    expect((await call('GET', '/api/devices', undefined, auth)).status).toBe(401);
    expect((await call('POST', '/api/devices/code', undefined, auth)).status).toBe(401);
    expect((await call('PATCH', '/api/me', { name: 'x' }, auth)).status).toBe(401);
  });
  it('GET /api/devices/self tells the device who it belongs to', async () => {
    db().queue([{ id: 'dev1', userId: 'me' }], [{ id: 'dev1', name: 'Handlebar' }], [{ name: 'Nagul', units: 'mi' }]);
    const res = await call('GET', '/api/devices/self', undefined, auth);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ device: { id: 'dev1', name: 'Handlebar' }, rider: { name: 'Nagul', units: 'mi' } });
  });
  it('GET /api/devices/self says when the device was removed', async () => {
    db().queue([]);
    expect((await call('GET', '/api/devices/self', undefined, auth)).status).toBe(401);
  });
});

describe('the Profile list', () => {
  it('lists my devices with times as epoch ms', async () => {
    db().queue([{ id: 'dev1', name: 'Handlebar', firmware: '0.2.0', createdAt: new Date(1000), lastSeenAt: null }]);
    expect(await (await call('GET', '/api/devices')).json()).toEqual({ devices: [{ id: 'dev1', name: 'Handlebar', firmware: '0.2.0', createdAt: 1000, lastSeenAt: null }] });
  });
  it('removes only my own device', async () => {
    expect((await call('DELETE', '/api/devices/dev1')).status).toBe(200);
    const where = strings(db().args('where')[0]);
    expect(where).toContain('me');
    expect(where).toContain('dev1');
  });
});
