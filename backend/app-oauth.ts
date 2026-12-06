/* Google and GitHub sign-in for the Android app.

   Google refuses to sign anyone in inside an embedded WebView, so the app opens sign-in in a Chrome tab instead.
   That tab has its own cookies, so the session it ends with has to be carried back into the app:

   1. The app makes a random verifier, keeps it, and opens /api/app-auth/start?provider=google&challenge=<sha256>.
   2. After Google, Better Auth lands the tab on /api/auth/app-oauth/handoff. That turns the tab's new session into
      a single-use token (good for 3 minutes, tied to the challenge), signs the tab out again, and sends it to
      /app-return, which hands the token to the app through the app.ridelog.android:// link.
   3. The app posts the token and its verifier to /api/auth/app-oauth/finish, which gives the app a session of its own.

   Another app that grabs the link can't use the token, because only RideLog holds the verifier. */
import { createHash } from 'node:crypto';
import { APIError, createAuthEndpoint, getSessionFromCtx } from 'better-auth/api';
import { deleteSessionCookie, setSessionCookie } from 'better-auth/cookies';
import { generateRandomString } from 'better-auth/crypto';
import type { BetterAuthPlugin } from 'better-auth';
import * as z from 'zod';

const CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const b64url = (s: string) => createHash('sha256').update(s).digest('base64url');
const key = (token: string) => `app-oauth:${b64url(token)}`;

export const appOAuth = () => ({
  id: 'app-oauth',
  endpoints: {
    appOAuthHandoff: createAuthEndpoint('/app-oauth/handoff', {
      method: 'GET',
      query: z.object({ c: z.string().optional(), error: z.string().optional() }),
    }, async (ctx) => {
      const code = (ctx.query.error ?? '').replace(/[^a-z_]/g, '').slice(0, 40) || 'failed';
      const fail = () => ctx.redirect(`/app-return?error=${code}`);
      const c = ctx.query.c;
      if (ctx.query.error || !c || !CHALLENGE.test(c)) throw fail();
      const s = await getSessionFromCtx(ctx);
      if (!s) throw fail();
      const token = generateRandomString(32);
      await ctx.context.internalAdapter.createVerificationValue({
        identifier: key(token),
        value: JSON.stringify({ u: s.user.id, c }),
        expiresAt: new Date(Date.now() + 3 * 60_000),
      });
      // The Chrome tab doesn't need to stay signed in; the app gets its own session in step 3.
      await ctx.context.internalAdapter.deleteSession(s.session.token);
      deleteSessionCookie(ctx);
      throw ctx.redirect(`/app-return?t=${token}`);
    }),

    appOAuthFinish: createAuthEndpoint('/app-oauth/finish', {
      method: 'POST',
      body: z.object({ token: z.string().min(16).max(64), verifier: z.string().min(43).max(128) }),
    }, async (ctx) => {
      const bad = () => new APIError('BAD_REQUEST', { message: 'That sign-in link has expired. Try again.' });
      const row = await ctx.context.internalAdapter.consumeVerificationValue(key(ctx.body.token));
      if (!row || row.expiresAt < new Date()) throw bad();
      let v: { u: string; c: string };
      try { v = JSON.parse(row.value) } catch { throw bad() }
      if (b64url(ctx.body.verifier) !== v.c) throw bad();
      const user = await ctx.context.internalAdapter.findUserById(v.u);
      if (!user) throw bad();
      const session = await ctx.context.internalAdapter.createSession(user.id);
      if (!session) throw new APIError('INTERNAL_SERVER_ERROR', { message: 'Couldn’t sign you in. Try again.' });
      await setSessionCookie(ctx, { session, user });
      return ctx.json({ ok: true });
    }),
  },
}) satisfies BetterAuthPlugin;
