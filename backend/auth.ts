import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { db, schema } from './db/client.js';

const trusted = (process.env.TRUSTED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
// On Vercel, also trust the deployment's own URLs so previews and production work without extra setup.
for (const v of [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]) if (v) trusted.push(`https://${v}`);

// Only our own avatar URLs may be stored as a profile image (Better Auth's /update-user would accept any string).
const SAFE_IMAGE = /^\/(?:avatars\/[a-z]+\.svg|api\/avatars\/[A-Za-z0-9_-]+(?:\?v=[a-z0-9]+)?)$/;
function checkUser(u: { name?: unknown; image?: unknown }) {
  if (typeof u.name === 'string') {
    const name = u.name.trim();
    if (!name || name.length > 50) throw new APIError('BAD_REQUEST', { message: 'Use a name of 1 to 50 characters.' });
    u.name = name;
  }
  if (u.image != null && !(typeof u.image === 'string' && SAFE_IMAGE.test(u.image))) {
    throw new APIError('BAD_REQUEST', { message: 'Change your photo from the Profile page.' });
  }
  return { data: u as any };
}

export const auth = betterAuth({
  appName: 'RideLog',
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined),
  basePath: '/api/auth',
  trustedOrigins: trusted,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification, rateLimit: schema.rateLimit },
  }),
  // Counters live in Postgres so the limits hold across every serverless instance.
  rateLimit: {
    enabled: process.env.NODE_ENV !== 'test',
    storage: 'database',
    window: 60,
    max: 100,
    customRules: {
      '/sign-in/email': { window: 60, max: 5 },
      '/sign-up/email': { window: 60 * 60, max: 5 },
      '/change-password': { window: 60, max: 5 },
      '/delete-user': { window: 60, max: 5 },
      '/update-user': { window: 60, max: 20 },
      // Read-only and called on every page load; skip the extra database write.
      '/get-session': false,
    },
  },
  // Vercel sets these from the real client address (a client can't spoof them there).
  advanced: { ipAddress: { ipAddressHeaders: ['x-vercel-forwarded-for', 'x-forwarded-for'] } },
  databaseHooks: {
    user: {
      create: { before: async (u) => checkUser(u) },
      update: { before: async (u) => checkUser(u) },
    },
  },
  user: {
    // Profile fields ride along in the session, but only PATCH /api/me can change them (it validates usernames).
    additionalFields: {
      username: { type: 'string', required: false, input: false },
      bio: { type: 'string', required: false, input: false },
      vehicle: { type: 'string', required: false, input: false },
      city: { type: 'string', required: false, input: false },
      units: { type: 'string', required: false, defaultValue: 'km', input: false },
      weeklyGoalKm: { type: 'number', required: false, defaultValue: 0, input: false },
    },
    deleteUser: { enabled: true },
  },
  emailAndPassword: { enabled: true, minPasswordLength: 8, autoSignIn: true },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
});

export type Session = typeof auth.$Infer.Session;
