import { Hono } from 'hono';
import { and, count, desc, eq, ilike, inArray, isNotNull, lt, ne, notInArray, or, sql, sum } from 'drizzle-orm';
import { csrf } from 'hono/csrf';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';
import { auth } from './auth.js';
import { db, schema } from './db/client.js';
import { limit } from './limit.js';
import nav from './nav.js';

type Vars = { userId: string };
const app = new Hono<{ Variables: Vars }>().basePath('/api');

app.get('/health', (c) => c.json({ ok: true }));

// Refuse cross-site form posts (text/plain, urlencoded, multipart) to our own routes; Better Auth checks origins itself.
app.use('*', async (c, next) => (c.req.path.startsWith('/api/auth/') ? next() : csrf()(c, next)));

// Sign up, sign in, sign out and session endpoints come from Better Auth.
// Better Auth's own update-user endpoint would let a client set name and image without PATCH /api/me's checks
// (any length of name, any image URL). The app never calls it, so close it.
app.post('/auth/update-user', (c) => c.json({ error: 'Edit your profile from the Profile page.' }, 404));
app.on(['GET', 'POST'], '/auth/*', (c) => auth.handler(c.req.raw));

// Place search and turn-by-turn routes (backend/nav.ts). Works signed out too, rate limited per IP.
app.route('/nav', nav);

/* Weather at ride time, looked up by the app from Open-Meteo. Plain numbers only, so nothing else can ride along. */
const weatherIn = z.object({
  t: z.number().min(-90).max(70), feels: z.number().min(-110).max(90).nullish(), code: z.number().int().min(0).max(99),
  wind: z.number().min(0).max(400), gust: z.number().min(0).max(500).nullish(), dir: z.number().min(0).max(360),
  rain: z.number().min(0).max(500), day: z.boolean(),
}).strict();
const point = z.tuple([z.number(), z.number(), z.number(), z.number()]);
const rideIn = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{4,64}$/),
  name: z.string().trim().min(1).max(60),
  start: z.number().int().positive(),
  end: z.number().int().positive(),
  dist: z.number().min(0).max(5_000_000),
  moving: z.number().min(0),
  elapsed: z.number().min(0),
  max: z.number().min(0).max(400),
  avg: z.number().min(0).max(400),
  pts: z.array(point).min(2).max(100_000),
  brakes: z.array(z.object({ lat: z.number(), lng: z.number(), s: z.number(), from: z.number(), to: z.number(), g: z.number(), jolt: z.boolean() })).max(2000),
  demo: z.boolean().optional(),
  weather: weatherIn.nullish(),
});
type RideIn = z.infer<typeof rideIn>;

/** A light version of the route (at most ~80 points) for list thumbnails. */
export function preview(pts: [number, number, number, number][], n = 80): [number, number][] {
  const step = Math.max(1, Math.ceil(pts.length / n));
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length; i += step) out.push([pts[i][0], pts[i][1]]);
  const last = pts[pts.length - 1];
  if (out[out.length - 1][0] !== last[0] || out[out.length - 1][1] !== last[1]) out.push([last[0], last[1]]);
  return out;
}

const toRow = (r: RideIn, userId: string) => ({
  id: r.id, userId, name: r.name, startedAt: new Date(r.start), endedAt: new Date(r.end),
  distanceM: r.dist, movingS: r.moving, elapsedS: r.elapsed, maxKmh: r.max, avgKmh: r.avg,
  points: r.pts, pointCount: r.pts.length, preview: preview(r.pts), brakes: r.brakes, demo: !!r.demo, weather: r.weather ?? null, updatedAt: new Date(),
});
type Row = typeof schema.ride.$inferSelect;
const toSummary = (r: Omit<Row, 'points' | 'pointCount'>) => ({
  id: r.id, name: r.name, start: r.startedAt.getTime(), end: r.endedAt.getTime(), dist: r.distanceM,
  moving: r.movingS, elapsed: r.elapsedS, max: r.maxKmh, avg: r.avgKmh, preview: r.preview, brakes: r.brakes, demo: r.demo,
  ...(r.weather ? { weather: r.weather } : {}),
});

// Everything below needs a signed-in rider.
app.use('/rides/*', async (c, next) => {
  const s = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!s) return c.json({ error: 'Sign in to sync rides.' }, 401);
  c.set('userId', s.user.id);
  await next();
});
app.use('/rides', async (c, next) => {
  const s = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!s) return c.json({ error: 'Sign in to sync rides.' }, 401);
  c.set('userId', s.user.id);
  await next();
});
// Per rider: reads are cheap, writes are capped harder, bulk import hardest.
app.on(['GET'], ['/rides', '/rides/*'], limit('rides-read', 300, 60));
app.on(['PUT', 'PATCH', 'DELETE'], '/rides/*', limit('rides-write', 60, 60));
app.post('/rides/import', limit('rides-import', 10, 60 * 10));

const { ride } = schema;
const kudosCount = sql<number>`(select count(*)::int from ${schema.kudos} where ${schema.kudos.rideId} = ${ride.id})`;
const summaryCols = {
  id: ride.id, userId: ride.userId, name: ride.name, startedAt: ride.startedAt, endedAt: ride.endedAt, distanceM: ride.distanceM,
  movingS: ride.movingS, elapsedS: ride.elapsedS, maxKmh: ride.maxKmh, avgKmh: ride.avgKmh, preview: ride.preview, brakes: ride.brakes,
  demo: ride.demo, weather: ride.weather, createdAt: ride.createdAt, updatedAt: ride.updatedAt,
};

app.get('/rides', async (c) => {
  const rows = await db.select({ ...summaryCols, kudos: kudosCount }).from(ride).where(eq(ride.userId, c.get('userId'))).orderBy(desc(ride.startedAt)).limit(500);
  return c.json({ rides: rows.map((r) => ({ ...toSummary(r), kudos: r.kudos })) });
});

app.get('/rides/:id', async (c) => {
  const [r] = await db.select().from(ride).where(and(eq(ride.id, c.req.param('id')), eq(ride.userId, c.get('userId'))));
  if (!r) return c.json({ error: 'Ride not found.' }, 404);
  return c.json({ ride: { ...toSummary(r), pts: r.points } });
});

// Storage quota per rider. A long ride is ~10k points, so these leave plenty of room for real use.
export const MAX_RIDES = 2000;
export const MAX_POINTS = 2_000_000;

class QuotaError extends Error {}

async function upsert(rows: RideIn[], userId: string) {
  // Never let one rider overwrite another rider's ride id.
  const ids = rows.map((r) => r.id);
  const taken = ids.length ? await db.select({ id: ride.id, userId: ride.userId }).from(ride).where(inArray(ride.id, ids)) : [];
  const foreign = new Set(taken.filter((t) => t.userId !== userId).map((t) => t.id));
  const ok = rows.filter((r) => !foreign.has(r.id));
  if (ok.length) {
    // What the rider will store once this batch lands: everything else they have, plus this batch.
    const okIds = ok.map((r) => r.id);
    const [rest] = await db.select({ n: count(), pts: sum(ride.pointCount) }).from(ride)
      .where(and(eq(ride.userId, userId), notInArray(ride.id, okIds)));
    const rides = rest.n + ok.length, pts = Number(rest.pts ?? 0) + ok.reduce((a, r) => a + r.pts.length, 0);
    if (rides > MAX_RIDES || pts > MAX_POINTS) throw new QuotaError();
  }
  for (const r of ok) {
    const v = toRow(r, userId);
    // A re-upload without weather (it's looked up after the ride) keeps the weather already saved.
    const set: Partial<typeof v> = { ...v, userId: undefined };
    if (!r.weather) delete set.weather;
    // setWhere: even if a race slips past the check above, a conflicting row owned by someone else is never touched.
    await db.insert(ride).values(v).onConflictDoUpdate({ target: ride.id, set: set as any, setWhere: eq(ride.userId, userId) });
  }
  return { saved: ok.map((r) => r.id), rejected: [...foreign] };
}
const QUOTA_MSG = `Your logbook is full (up to ${MAX_RIDES.toLocaleString("en")} rides). Delete some old rides to sync new ones.`;

app.put('/rides/:id', async (c) => {
  const body = rideIn.safeParse(await c.req.json().catch(() => null));
  if (!body.success || body.data.id !== c.req.param('id')) return c.json({ error: 'That ride data isn’t valid.' }, 400);
  const res = await upsert([body.data], c.get('userId')).catch((e) => { if (e instanceof QuotaError) return null; throw e });
  if (!res) return c.json({ error: QUOTA_MSG }, 413);
  if (res.rejected.length) return c.json({ error: 'Ride id already in use.' }, 409);
  return c.json({ ok: true });
});

app.post('/rides/import', async (c) => {
  const body = z.object({ rides: z.array(rideIn).max(200) }).safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'That ride data isn’t valid.' }, 400);
  const res = await upsert(body.data.rides, c.get('userId')).catch((e) => { if (e instanceof QuotaError) return null; throw e });
  if (!res) return c.json({ error: QUOTA_MSG }, 413);
  return c.json(res);
});

app.patch('/rides/:id', async (c) => {
  const body = z.object({ name: z.string().trim().min(1).max(60).optional(), weather: weatherIn.optional() })
    .refine((b) => b.name !== undefined || b.weather !== undefined).safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'Give the ride a name of 1 to 60 characters.' }, 400);
  const r = await db.update(ride).set({ ...body.data, updatedAt: new Date() })
    .where(and(eq(ride.id, c.req.param('id')), eq(ride.userId, c.get('userId')))).returning({ id: ride.id });
  if (!r.length) return c.json({ error: 'Ride not found.' }, 404);
  return c.json({ ok: true });
});

app.delete('/rides/:id', async (c) => {
  await db.delete(ride).where(and(eq(ride.id, c.req.param('id')), eq(ride.userId, c.get('userId'))));
  return c.json({ ok: true });
});

/* ---------- Profile ---------- */
const signedIn = async (c: any, next: () => Promise<void>) => {
  const s = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!s) return c.json({ error: 'Sign in to edit your profile.' }, 401);
  c.set('userId', s.user.id);
  await next();
};
app.use('/me', signedIn);
app.use('/me/*', signedIn);
app.on(['PATCH', 'PUT', 'DELETE'], ['/me', '/me/*'], limit('me-write', 30, 60));
app.get('/username', limit('username', 60, 60));

const RESERVED = new Set(['admin', 'api', 'app', 'ridelog', 'support', 'help', 'login', 'signup', 'me', 'root', 'null', 'undefined']);
const usernameRule = z.string().trim().toLowerCase()
  .regex(/^[a-z0-9_.]{3,20}$/, 'Use 3 to 20 letters, numbers, dots or underscores.')
  .refine((u) => !u.startsWith('.') && !u.endsWith('.') && !u.includes('..'), 'Dots can’t start, end or repeat in a username.')
  .refine((u) => !RESERVED.has(u), 'That username is reserved.');
export const PRESETS = ['cyclist', 'motorbike', 'scooter', 'ebike', 'car', 'helmet', 'pin', 'compass'] as const;
export const VEHICLES = ['bicycle', 'ebike', 'scooter', 'motorbike', 'car', 'other'] as const;
const profileIn = z.object({
  name: z.string().trim().min(1, 'Add your name.').max(50),
  username: z.union([usernameRule, z.literal('')]),
  bio: z.string().trim().max(160, 'Keep the bio under 160 characters.'),
  vehicle: z.union([z.enum(VEHICLES), z.literal('')]),
  city: z.string().trim().max(60),
  units: z.enum(['km', 'mi']),
  weeklyGoalKm: z.number().int().min(0).max(5000),
  preset: z.enum(PRESETS),
}).partial();

const { user, avatar } = schema;

app.get('/username', async (c) => {
  const s = await auth.api.getSession({ headers: c.req.raw.headers });
  const parsed = usernameRule.safeParse(c.req.query('u') ?? '');
  if (!parsed.success) return c.json({ available: false, reason: parsed.error.issues[0].message });
  const [hit] = await db.select({ id: user.id }).from(user)
    .where(s ? and(eq(user.username, parsed.data), ne(user.id, s.user.id)) : eq(user.username, parsed.data)).limit(1);
  return c.json({ available: !hit, reason: hit ? 'That username is taken.' : undefined });
});

app.patch('/me', async (c) => {
  const body = profileIn.safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: body.error.issues[0]?.message ?? 'Check the highlighted fields.' }, 400);
  const v = body.data, id = c.get('userId');
  const patch: Partial<typeof user.$inferInsert> = { updatedAt: new Date() };
  if (v.name !== undefined) patch.name = v.name;
  if (v.username !== undefined) patch.username = v.username || null;
  if (v.bio !== undefined) patch.bio = v.bio || null;
  if (v.vehicle !== undefined) patch.vehicle = v.vehicle || null;
  if (v.city !== undefined) patch.city = v.city || null;
  if (v.units !== undefined) patch.units = v.units;
  if (v.weeklyGoalKm !== undefined) patch.weeklyGoalKm = v.weeklyGoalKm;
  // A preset avatar is a static file in /public/avatars; it replaces any uploaded photo.
  if (v.preset) { patch.image = `/avatars/${v.preset}.svg`; await db.delete(avatar).where(eq(avatar.userId, id)) }
  if (patch.username) {
    const [hit] = await db.select({ id: user.id }).from(user).where(and(eq(user.username, patch.username), ne(user.id, id))).limit(1);
    if (hit) return c.json({ error: 'That username is taken.' }, 409);
  }
  try { await db.update(user).set(patch).where(eq(user.id, id)) }
  catch (e: any) { if (e?.code === '23505') return c.json({ error: 'That username is taken.' }, 409); throw e }
  return c.json({ ok: true });
});

// Photos arrive already squared and shrunk by the browser, as a data URL.
const MAX_PHOTO = 400_000;

/** The real image type from the file's first bytes, whatever the data URL claims. */
export function sniffImage(b: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length >= 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
app.put('/me/avatar', async (c) => {
  const body = z.object({ data: z.string().max(MAX_PHOTO * 1.4) }).safeParse(await c.req.json().catch(() => null));
  const m = body.success ? /^data:(image\/(?:jpeg|webp|png));base64,([A-Za-z0-9+/=]+)$/.exec(body.data.data) : null;
  if (!m) return c.json({ error: 'Choose a JPEG, PNG or WebP photo.' }, 400);
  if (m[2].length * 0.75 > MAX_PHOTO) return c.json({ error: 'That photo is too large.' }, 413);
  const bytes = Buffer.from(m[2], 'base64');
  const mime = sniffImage(bytes);
  if (!mime || bytes.length > MAX_PHOTO) return c.json({ error: 'Choose a JPEG, PNG or WebP photo.' }, 400);
  const id = c.get('userId'), now = new Date(), data = bytes.toString('base64');
  await db.insert(avatar).values({ userId: id, mime, data, updatedAt: now })
    .onConflictDoUpdate({ target: avatar.userId, set: { mime, data, updatedAt: now } });
  const image = `/api/avatars/${encodeURIComponent(id)}?v=${now.getTime().toString(36)}`;
  await db.update(user).set({ image, updatedAt: now }).where(eq(user.id, id));
  return c.json({ image });
});

app.delete('/me/avatar', async (c) => {
  const id = c.get('userId');
  await db.delete(avatar).where(eq(avatar.userId, id));
  await db.update(user).set({ image: null, updatedAt: new Date() }).where(eq(user.id, id));
  return c.json({ ok: true });
});

// The URL carries a version (?v=), so browsers can keep the photo for a long time.
app.get('/avatars/:id', async (c) => {
  const [a] = await db.select().from(avatar).where(eq(avatar.userId, c.req.param('id')));
  if (!a) return c.json({ error: 'No photo.' }, 404);
  return c.body(Buffer.from(a.data, 'base64'), 200, {
    'content-type': a.mime, 'cache-control': 'public, max-age=31536000, immutable',
    // Even if a stored file isn't what it claims, the browser must never run it as a page.
    'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'content-disposition': 'inline',
  });
});


/* ---------- Social: follow riders, see their rides, give kudos ---------- */
const { follow, kudos } = schema;
const socialAuth = async (c: any, next: () => Promise<void>) => {
  const s = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!s) return c.json({ error: 'Sign in to follow riders.' }, 401);
  c.set('userId', s.user.id);
  await next();
};
app.use('/social/*', socialAuth);
app.get('/social/*', limit('social-read', 300, 60));
app.on(['PUT', 'DELETE'], '/social/*', limit('social-write', 60, 60));
app.on(['PUT', 'DELETE'], '/rides/:id/kudos', limit('kudos', 120, 60));

const riderCols = { username: user.username, name: user.name, image: user.image };
const iFollow = (me: string) => sql<boolean>`exists (select 1 from ${follow} where ${follow.followerId} = ${me} and ${follow.followeeId} = ${user.id})`;

/** Counts plus the riders you follow. */
app.get('/social/me', async (c) => {
  const me = c.get('userId');
  const [[a], [b], list] = await Promise.all([
    db.select({ n: count() }).from(follow).where(eq(follow.followerId, me)),
    db.select({ n: count() }).from(follow).where(eq(follow.followeeId, me)),
    db.select(riderCols).from(follow).innerJoin(user, eq(user.id, follow.followeeId)).where(eq(follow.followerId, me)).orderBy(desc(follow.createdAt)).limit(200),
  ]);
  return c.json({ following: a.n, followers: b.n, list: list.map((r) => ({ ...r, following: true })) });
});

/** Find riders by username or name. Only riders who picked a username can be found. */
app.get('/social/search', async (c) => {
  const q = (c.req.query('q') ?? '').trim().replace(/^@/, '').slice(0, 40);
  if (q.length < 2) return c.json({ riders: [] });
  const like = q.replace(/[\\%_]/g, (m) => '\\' + m);
  const me = c.get('userId');
  const rows = await db.select({ ...riderCols, following: iFollow(me) }).from(user)
    .where(and(isNotNull(user.username), ne(user.id, me), or(ilike(user.username, like + '%'), ilike(user.name, '%' + like + '%'))))
    .orderBy(user.username).limit(10);
  return c.json({ riders: rows });
});

const findRider = async (username: string) => (await db.select({ id: user.id }).from(user).where(eq(user.username, username.toLowerCase())).limit(1))[0];
app.put('/social/follow/:username', async (c) => {
  const me = c.get('userId'), them = await findRider(c.req.param('username'));
  if (!them) return c.json({ error: 'No rider with that username.' }, 404);
  if (them.id === me) return c.json({ error: 'You can’t follow yourself.' }, 400);
  const [n] = await db.select({ n: count() }).from(follow).where(eq(follow.followerId, me));
  if (n.n >= 1000) return c.json({ error: 'You follow the most riders allowed (1,000).' }, 400);
  await db.insert(follow).values({ followerId: me, followeeId: them.id }).onConflictDoNothing();
  return c.json({ ok: true });
});
app.delete('/social/follow/:username', async (c) => {
  const them = await findRider(c.req.param('username'));
  if (them) await db.delete(follow).where(and(eq(follow.followerId, c.get('userId')), eq(follow.followeeId, them.id)));
  return c.json({ ok: true });
});

/** Rides from the riders you follow, newest first. Page back with ?before=<ms>. */
app.get('/social/feed', async (c) => {
  const me = c.get('userId'), before = Number(c.req.query('before')) || Date.now() + 86400000;
  const rows = await db.select({
    ...summaryCols, rider: riderCols, kudos: kudosCount,
    mine: sql<boolean>`exists (select 1 from ${kudos} where ${kudos.rideId} = ${ride.id} and ${kudos.userId} = ${me})`,
  }).from(ride)
    .innerJoin(follow, and(eq(follow.followeeId, ride.userId), eq(follow.followerId, me)))
    .innerJoin(user, eq(user.id, ride.userId))
    .where(and(eq(ride.demo, false), lt(ride.startedAt, new Date(before))))
    .orderBy(desc(ride.startedAt)).limit(30);
  return c.json({ rides: rows.map((r) => ({ ...toSummary(r), rider: r.rider, kudos: r.kudos, kudoed: r.mine })) });
});

/** Kudos: only on rides of riders you follow, never your own. */
app.put('/rides/:id/kudos', async (c) => {
  const me = c.get('userId');
  const [r] = await db.select({ owner: ride.userId }).from(ride)
    .innerJoin(follow, and(eq(follow.followeeId, ride.userId), eq(follow.followerId, me)))
    .where(eq(ride.id, c.req.param('id'))).limit(1);
  if (!r) return c.json({ error: 'Follow this rider to give kudos.' }, 404);
  await db.insert(kudos).values({ rideId: c.req.param('id'), userId: me }).onConflictDoNothing();
  return c.json({ ok: true });
});
app.delete('/rides/:id/kudos', async (c) => {
  await db.delete(kudos).where(and(eq(kudos.rideId, c.req.param('id')), eq(kudos.userId, c.get('userId'))));
  return c.json({ ok: true });
});

/** Who gave kudos on one of your own rides. */
app.get('/rides/:id/kudos', async (c) => {
  const [own] = await db.select({ id: ride.id }).from(ride).where(and(eq(ride.id, c.req.param('id')), eq(ride.userId, c.get('userId'))));
  if (!own) return c.json({ error: 'Ride not found.' }, 404);
  const rows = await db.select(riderCols).from(kudos).innerJoin(user, eq(user.id, kudos.userId)).where(eq(kudos.rideId, own.id)).orderBy(desc(kudos.createdAt)).limit(100);
  return c.json({ riders: rows });
});

app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.status === 403 ? 'Request blocked.' : err.message }, err.status);
  console.error(err); return c.json({ error: 'Something went wrong on the server.' }, 500); });

export default app;
