import { sql } from 'drizzle-orm';
import type { Context, Next } from 'hono';
import { db, schema } from './db/client.js';

const { apiRateLimit: t } = schema;

/**
 * Counts one hit against `key` in a fixed window, atomically in Postgres so every
 * serverless instance shares the same counter. Returns seconds to wait, or 0 if allowed.
 */
export async function hit(key: string, max: number, windowS: number): Promise<number> {
  const now = Date.now(), win = windowS * 1000, stale = now - win;
  const fresh = sql`${t.windowStart} <= ${stale}`;
  const [row] = await db.insert(t).values({ key, count: 1, windowStart: now })
    .onConflictDoUpdate({
      target: t.key,
      set: {
        count: sql`case when ${fresh} then 1 else ${t.count} + 1 end`,
        windowStart: sql`case when ${fresh} then ${now} else ${t.windowStart} end`,
      },
    })
    .returning({ count: t.count, windowStart: t.windowStart });
  return row.count > max ? Math.max(1, Math.ceil((row.windowStart + win - now) / 1000)) : 0;
}

/** Client IP as Vercel reports it (Vercel overwrites x-forwarded-for, so it can't be spoofed there). */
export const clientIp = (c: Context) =>
  (c.req.header('x-vercel-forwarded-for') ?? c.req.header('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';

/**
 * Middleware: at most `max` requests per `windowS` seconds per signed-in rider (or per IP before sign-in).
 * Runs after the session middleware, so `userId` is set when there is one.
 */
export const limit = (name: string, max: number, windowS: number) => async (c: Context, next: Next) => {
  const who = (c.get('userId') as string | undefined) ?? `ip:${clientIp(c)}`;
  const wait = await hit(`${name}:${who}`, max, windowS);
  if (wait) return c.json({ error: 'Too many requests. Try again in a moment.' }, 429, { 'retry-after': String(wait) });
  await next();
};

/** Middleware: at most `max` requests per `windowS` seconds across everyone (a cap on top of per-IP limits). */
export const limitAll = (name: string, max: number, windowS: number) => async (c: Context, next: Next) => {
  const wait = await hit(`${name}:all`, max, windowS);
  if (wait) return c.json({ error: 'Too many requests. Try again in a moment.' }, 429, { 'retry-after': String(wait) });
  await next();
};
