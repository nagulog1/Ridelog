import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { and, eq } from 'drizzle-orm';
import { db, schema } from './db/client.js';
import { appOAuth } from './app-oauth.js';

/* Sign-in lives on one address. The Android app loads it (capacitor.config.json) and Google/GitHub have its callback
   URLs registered. Don't derive it from VERCEL_PROJECT_PRODUCTION_URL: Vercel moves that to whichever production domain
   it prefers (it switched to rideloghq.vercel.app once that was added), which broke Google sign-in with
   redirect_uri_mismatch and email sign-in with "Invalid origin". BETTER_AUTH_URL still overrides it. */
export const SIGN_IN_URL = 'https://ridelog-lime.vercel.app';
// Every address of the production site, so email sign-in works from any of them.
const PRODUCTION_ORIGINS = [SIGN_IN_URL, 'https://rideloghq.vercel.app'];

const trusted = (process.env.TRUSTED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
if (process.env.VERCEL_ENV === 'production') trusted.push(...PRODUCTION_ORIGINS);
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

/* A new account from Google or GitHub brings that service's name and photo. Keep a usable name and drop the outside
   photo (the app only shows its own avatars), instead of refusing the sign-up the way checkUser would. */
function checkNewUser(u: { name?: unknown; email?: unknown; image?: unknown }) {
  const name = typeof u.name === 'string' ? u.name.trim() : '';
  u.name = (name || String(u.email ?? '').split('@')[0] || 'Rider').slice(0, 50);
  if (u.image != null && !(typeof u.image === 'string' && SAFE_IMAGE.test(u.image))) u.image = null;
  return checkUser(u);
}

/* Google and GitHub sign-in switch on when their keys are set in Vercel, and the sign-in page only shows the
   buttons that work. Redirect URIs to register: <site>/api/auth/callback/google and .../callback/github. */
const socialProviders: Record<string, any> = {};
if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
  socialProviders.google = { clientId: process.env.GOOGLE_CLIENT_ID, clientSecret: process.env.GOOGLE_CLIENT_SECRET, prompt: 'select_account' };
}
if (process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET) {
  socialProviders.github = {
    clientId: process.env.GITHUB_CLIENT_ID, clientSecret: process.env.GITHUB_CLIENT_SECRET,
    mapProfileToUser: (p: { name?: string | null; login?: string }) => ({ name: p.name || p.login }),
  };
}
export const enabledProviders = Object.keys(socialProviders);

/* Google or GitHub joining an existing email account (see accountLinking below). RideLog never verified the email
   on password accounts, so anyone could have signed up with someone else's address first. Google and GitHub do
   prove the address, so when one of them joins an unverified account, that account now belongs to whoever owns the
   email: the old password is removed, every older session is signed out, and the email is marked verified. */
async function claimUnverifiedAccount(a: { userId: string; providerId: string }) {
  if (a.providerId !== 'google' && a.providerId !== 'github') return;
  const [u] = await db.select({ verified: schema.user.emailVerified }).from(schema.user).where(eq(schema.user.id, a.userId));
  if (!u || u.verified) return;
  await db.delete(schema.account).where(and(eq(schema.account.userId, a.userId), eq(schema.account.providerId, 'credential')));
  await db.delete(schema.session).where(eq(schema.session.userId, a.userId));
  await db.update(schema.user).set({ emailVerified: true }).where(eq(schema.user.id, a.userId));
}

export const auth = betterAuth({
  appName: 'RideLog',
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL
    || (process.env.VERCEL_ENV === 'production' ? SIGN_IN_URL : process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined),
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
      '/sign-in/social': { window: 60, max: 10 },
      '/app-oauth/finish': { window: 60, max: 10 },
      '/update-user': { window: 60, max: 20 },
      // Read-only and called on every page load; skip the extra database write.
      '/get-session': false,
    },
  },
  // Vercel sets these from the real client address (a client can't spoof them there).
  advanced: { ipAddress: { ipAddressHeaders: ['x-vercel-forwarded-for', 'x-forwarded-for'] } },
  databaseHooks: {
    account: {
      create: { after: async (a) => claimUnverifiedAccount(a) },
    },
    user: {
      create: { before: async (u) => checkNewUser(u) },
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
  socialProviders,
  // Signing in with Google or GitHub on an email that already has a RideLog account joins them, so rides stay together.
  // requireLocalEmailVerified is off because no RideLog email is verified yet; claimUnverifiedAccount keeps that safe.
  account: { accountLinking: { enabled: true, trustedProviders: ['google', 'github'], requireLocalEmailVerified: false } },
  plugins: [appOAuth()],
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
});

export type Session = typeof auth.$Infer.Session;
