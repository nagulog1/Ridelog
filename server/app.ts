import { Hono } from 'hono';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { auth } from './auth.js';
import { db, schema } from './db/client.js';

type Vars = { userId: string };
const app = new Hono<{ Variables: Vars }>().basePath('/api');

app.get('/health', (c) => c.json({ ok: true }));

// Sign up, sign in, sign out and session endpoints come from Better Auth.
app.on(['GET', 'POST'], '/auth/*', (c) => auth.handler(c.req.raw));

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
  points: r.pts, preview: preview(r.pts), brakes: r.brakes, demo: !!r.demo, updatedAt: new Date(),
});
type Row = typeof schema.ride.$inferSelect;
const toSummary = (r: Omit<Row, 'points'>) => ({
  id: r.id, name: r.name, start: r.startedAt.getTime(), end: r.endedAt.getTime(), dist: r.distanceM,
  moving: r.movingS, elapsed: r.elapsedS, max: r.maxKmh, avg: r.avgKmh, preview: r.preview, brakes: r.brakes, demo: r.demo,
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

const { ride } = schema;
const summaryCols = {
  id: ride.id, userId: ride.userId, name: ride.name, startedAt: ride.startedAt, endedAt: ride.endedAt, distanceM: ride.distanceM,
  movingS: ride.movingS, elapsedS: ride.elapsedS, maxKmh: ride.maxKmh, avgKmh: ride.avgKmh, preview: ride.preview, brakes: ride.brakes,
  demo: ride.demo, createdAt: ride.createdAt, updatedAt: ride.updatedAt,
};

app.get('/rides', async (c) => {
  const rows = await db.select(summaryCols).from(ride).where(eq(ride.userId, c.get('userId'))).orderBy(desc(ride.startedAt)).limit(500);
  return c.json({ rides: rows.map(toSummary) });
});

app.get('/rides/:id', async (c) => {
  const [r] = await db.select().from(ride).where(and(eq(ride.id, c.req.param('id')), eq(ride.userId, c.get('userId'))));
  if (!r) return c.json({ error: 'Ride not found.' }, 404);
  return c.json({ ride: { ...toSummary(r), pts: r.points } });
});

async function upsert(rows: RideIn[], userId: string) {
  // Never let one rider overwrite another rider's ride id.
  const ids = rows.map((r) => r.id);
  const taken = ids.length ? await db.select({ id: ride.id, userId: ride.userId }).from(ride).where(inArray(ride.id, ids)) : [];
  const foreign = new Set(taken.filter((t) => t.userId !== userId).map((t) => t.id));
  const ok = rows.filter((r) => !foreign.has(r.id));
  for (const r of ok) {
    const v = toRow(r, userId);
    await db.insert(ride).values(v).onConflictDoUpdate({ target: ride.id, set: { ...v, userId: undefined } as any });
  }
  return { saved: ok.map((r) => r.id), rejected: [...foreign] };
}

app.put('/rides/:id', async (c) => {
  const body = rideIn.safeParse(await c.req.json().catch(() => null));
  if (!body.success || body.data.id !== c.req.param('id')) return c.json({ error: 'That ride data isn’t valid.' }, 400);
  const res = await upsert([body.data], c.get('userId'));
  if (res.rejected.length) return c.json({ error: 'Ride id already in use.' }, 409);
  return c.json({ ok: true });
});

app.post('/rides/import', async (c) => {
  const body = z.object({ rides: z.array(rideIn).max(200) }).safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'That ride data isn’t valid.' }, 400);
  return c.json(await upsert(body.data.rides, c.get('userId')));
});

app.patch('/rides/:id', async (c) => {
  const body = z.object({ name: z.string().trim().min(1).max(60) }).safeParse(await c.req.json().catch(() => null));
  if (!body.success) return c.json({ error: 'Give the ride a name of 1 to 60 characters.' }, 400);
  const r = await db.update(ride).set({ name: body.data.name, updatedAt: new Date() })
    .where(and(eq(ride.id, c.req.param('id')), eq(ride.userId, c.get('userId')))).returning({ id: ride.id });
  if (!r.length) return c.json({ error: 'Ride not found.' }, 404);
  return c.json({ ok: true });
});

app.delete('/rides/:id', async (c) => {
  await db.delete(ride).where(and(eq(ride.id, c.req.param('id')), eq(ride.userId, c.get('userId'))));
  return c.json({ ok: true });
});

app.onError((err, c) => { console.error(err); return c.json({ error: 'Something went wrong on the server.' }, 500); });

export default app;
