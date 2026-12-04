import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { db, schema } from './db/client.js';

const trusted = (process.env.TRUSTED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
// On Vercel, also trust the deployment's own URLs so previews and production work without extra setup.
for (const v of [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL]) if (v) trusted.push(`https://${v}`);

export const auth = betterAuth({
  appName: 'RideLog',
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined),
  basePath: '/api/auth',
  trustedOrigins: trusted,
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
  }),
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
