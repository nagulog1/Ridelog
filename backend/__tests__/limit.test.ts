import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { fakeDb } from './fakedb';

/* The rate limiter with a fake database: the counter row Postgres would return is queued by hand. */
const h = vi.hoisted(() => ({ fake: null as any }));
vi.mock('../db/client.js', async () => {
  const { fakeDb } = await import('./fakedb');
  h.fake = fakeDb();
  return { db: h.fake.db, sql: {}, schema: await import('../db/schema.js') };
});
const { hit, limit, clientIp } = await import('../limit.js');
const db = () => h.fake as ReturnType<typeof fakeDb>;

beforeEach(() => { db().reset(); vi.useRealTimers() });

describe('hit', () => {
  it('allows requests up to the limit', async () => {
    db().queue([{ count: 5, windowStart: Date.now() }]);
    expect(await hit('k', 5, 60)).toBe(0);
    const [[row]] = db().args('values') as any;
    expect(row).toMatchObject({ key: 'k', count: 1 });
  });
  it('says how long to wait once over the limit', async () => {
    vi.useFakeTimers(); vi.setSystemTime(1_000_000);
    db().queue([{ count: 6, windowStart: 1_000_000 - 20_000 }]);
    expect(await hit('k', 5, 60)).toBe(40);
  });
  it('always waits at least a second', async () => {
    vi.useFakeTimers(); vi.setSystemTime(1_000_000);
    db().queue([{ count: 6, windowStart: 1_000_000 - 60_000 }]);
    expect(await hit('k', 5, 60)).toBe(1);
  });
});

describe('clientIp', () => {
  const ipOf = async (headers: Record<string, string>) => {
    const app = new Hono().get('/', (c) => c.text(clientIp(c)));
    return (await app.request('/', { headers })).text();
  };
  it('prefers Vercel\'s header and takes the first address', async () => {
    expect(await ipOf({ 'x-vercel-forwarded-for': '1.1.1.1, 2.2.2.2', 'x-forwarded-for': '3.3.3.3' })).toBe('1.1.1.1');
    expect(await ipOf({ 'x-forwarded-for': ' 3.3.3.3 ,4.4.4.4' })).toBe('3.3.3.3');
    expect(await ipOf({})).toBe('unknown');
  });
});

describe('limit middleware', () => {
  const app = new Hono<{ Variables: { userId: string } }>()
    .use('/me', async (c, next) => { c.set('userId', 'rider1'); await next() })
    .use('*', limit('test', 2, 60))
    .get('*', (c) => c.text('ok'));
  it('lets requests through under the limit, keyed by rider or IP', async () => {
    db().queue([{ count: 1, windowStart: Date.now() }], [{ count: 1, windowStart: Date.now() }]);
    expect((await app.request('/me')).status).toBe(200);
    expect((await app.request('/open', { headers: { 'x-forwarded-for': '9.9.9.9' } })).status).toBe(200);
    expect((db().args('values') as any).map(([v]: any) => v.key)).toEqual(['test:rider1', 'test:ip:9.9.9.9']);
  });
  it('answers 429 with Retry-After once over', async () => {
    db().queue([{ count: 3, windowStart: Date.now() }]);
    const res = await app.request('/me');
    expect(res.status).toBe(429);
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThanOrEqual(59);
    expect(await res.json()).toEqual({ error: 'Too many requests. Try again in a moment.' });
  });
});
