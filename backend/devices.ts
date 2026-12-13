/* RideLog Device pairing (the handlebar unit in firmware/).
   1. A signed-in rider asks for a 6-digit code on the Profile page (POST /api/devices/code). It lives 10 minutes.
   2. The device sends that code to POST /api/devices/pair and gets back a long random token, once.
   3. The device uploads rides to PUT /api/rides/:id with "Authorization: Bearer <token>" (see deviceRider below).
   Only SHA-256 hashes of codes and tokens are stored, so a database leak can't be replayed as a device. */
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { Hono } from 'hono';
import { and, count, desc, eq, gt, lt } from 'drizzle-orm';
import { z } from 'zod';
import { auth } from './auth.js';
import { db, schema } from './db/client.js';
import { limit, limitAll } from './limit.js';

const { device, devicePairCode, user } = schema;

export const MAX_DEVICES = 5;
export const CODE_TTL_MS = 10 * 60 * 1000;
export const TOKEN_PREFIX = 'rld_';

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
/** A 6-digit code, zero padded, from a CSPRNG. */
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, '0');
/** 32 random bytes: far too many to guess, and short enough for the device's flash. */
export const newToken = () => TOKEN_PREFIX + randomBytes(32).toString('base64url');
const newDeviceId = () => 'd' + Date.now().toString(36) + randomBytes(6).toString('base64url');

/** The token from an "Authorization: Bearer rld_..." header, or null. */
export function bearer(header: string | undefined | null): string | null {
  const m = /^Bearer\s+(rld_[A-Za-z0-9_-]{20,100})$/.exec(header ?? '');
  return m ? m[1] : null;
}

/** The rider a device token belongs to (and marks the device as seen), or null for an unknown or revoked token. */
export async function deviceRider(header: string | undefined | null): Promise<{ userId: string; deviceId: string } | null> {
  const token = bearer(header);
  if (!token) return null;
  const [d] = await db.update(device).set({ lastSeenAt: new Date() }).where(eq(device.tokenHash, sha256(token)))
    .returning({ id: device.id, userId: device.userId });
  return d ? { userId: d.userId, deviceId: d.id } : null;
}

type Vars = { userId: string; deviceId: string };
const devices = new Hono<{ Variables: Vars }>();

const signedIn = async (c: any, next: () => Promise<void>) => {
  const s = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!s) return c.json({ error: 'Sign in to manage your devices.' }, 401);
  c.set('userId', s.user.id);
  await next();
};
const asDevice = async (c: any, next: () => Promise<void>) => {
  const d = await deviceRider(c.req.header('authorization'));
  if (!d) return c.json({ error: 'This device isn’t paired. Pair it again from your Profile.' }, 401);
  c.set('userId', d.userId); c.set('deviceId', d.deviceId);
  await next();
};

/* ---------- from the device ---------- */

// Guessing codes: 10 tries per 10 minutes per IP, and 300 per 10 minutes across everyone.
devices.post('/pair', limit('device-pair', 10, 600), limitAll('device-pair-all', 300, 600), async (c) => {
  const body = z.object({
    code: z.string().regex(/^\d{6}$/),
    name: z.string().trim().min(1).max(40).optional(),
    firmware: z.string().trim().regex(/^[\w.+-]{1,24}$/).optional(),
  }).safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'Enter the 6-digit code from your Profile page.' }, 400);
  // Deleting the code is what claims it, so two devices can never use one code.
  const [hit] = await db.delete(devicePairCode)
    .where(and(eq(devicePairCode.codeHash, sha256(body.data.code)), gt(devicePairCode.expiresAt, new Date())))
    .returning({ userId: devicePairCode.userId });
  if (!hit) return c.json({ error: 'That code is wrong or has expired. Get a new one on your Profile page.' }, 400);
  const [{ n }] = await db.select({ n: count() }).from(device).where(eq(device.userId, hit.userId));
  if (n >= MAX_DEVICES) return c.json({ error: `You can pair up to ${MAX_DEVICES} devices. Remove one on your Profile page first.` }, 409);
  const token = newToken(), id = newDeviceId(), name = body.data.name ?? 'RideLog Device';
  await db.insert(device).values({ id, userId: hit.userId, name, tokenHash: sha256(token), firmware: body.data.firmware ?? null, lastSeenAt: new Date() });
  const [u] = await db.select({ name: user.name, units: user.units }).from(user).where(eq(user.id, hit.userId));
  return c.json({ token, device: { id, name }, rider: { name: u?.name ?? '', units: u?.units ?? 'km' } });
});

// The device checks it is still paired, and picks up the rider's name and units for its screen.
devices.get('/self', asDevice, async (c) => {
  const [d] = await db.select({ id: device.id, name: device.name }).from(device).where(eq(device.id, c.get('deviceId')));
  const [u] = await db.select({ name: user.name, units: user.units }).from(user).where(eq(user.id, c.get('userId')));
  return c.json({ device: d, rider: { name: u?.name ?? '', units: u?.units ?? 'km' } });
});

/* ---------- from the Profile page ---------- */

devices.get('/', signedIn, async (c) => {
  const rows = await db.select({ id: device.id, name: device.name, firmware: device.firmware, createdAt: device.createdAt, lastSeenAt: device.lastSeenAt })
    .from(device).where(eq(device.userId, c.get('userId'))).orderBy(desc(device.createdAt));
  return c.json({ devices: rows.map((d) => ({ ...d, createdAt: d.createdAt.getTime(), lastSeenAt: d.lastSeenAt?.getTime() ?? null })) });
});

devices.post('/code', signedIn, limit('device-code', 10, 600), async (c) => {
  const me = c.get('userId');
  const [{ n }] = await db.select({ n: count() }).from(device).where(eq(device.userId, me));
  if (n >= MAX_DEVICES) return c.json({ error: `You can pair up to ${MAX_DEVICES} devices. Remove one first.` }, 409);
  await db.delete(devicePairCode).where(lt(devicePairCode.expiresAt, new Date()));
  const expiresAt = new Date(Date.now() + CODE_TTL_MS);
  // One live code per rider: a new code replaces the old one. Two riders drawing the same code at once is a
  // one-in-a-million clash on the primary key, so draw again.
  for (let i = 0; i < 4; i++) {
    const code = newCode();
    try {
      await db.insert(devicePairCode).values({ codeHash: sha256(code), userId: me, expiresAt })
        .onConflictDoUpdate({ target: devicePairCode.userId, set: { codeHash: sha256(code), expiresAt } });
      return c.json({ code, expiresAt: expiresAt.getTime() });
    } catch (e: any) { if (e?.code !== '23505') throw e }
  }
  return c.json({ error: 'Couldn’t make a code. Try again.' }, 503);
});

devices.delete('/code', signedIn, async (c) => {
  await db.delete(devicePairCode).where(eq(devicePairCode.userId, c.get('userId')));
  return c.json({ ok: true });
});

devices.delete('/:id', signedIn, limit('device-write', 30, 60), async (c) => {
  await db.delete(device).where(and(eq(device.id, c.req.param('id') as string), eq(device.userId, c.get('userId'))));
  return c.json({ ok: true });
});

export default devices;
