import { createAuthClient } from 'better-auth/react';
import { inferAdditionalFields } from 'better-auth/client/plugins';

// Same origin as the app: Vite proxies /api in dev, Vercel serves it in production.
export const authClient = createAuthClient({
  baseURL: typeof window !== 'undefined' ? window.location.origin : undefined,
  basePath: '/api/auth',
  plugins: [inferAdditionalFields({
    user: {
      username: { type: 'string', required: false, input: false },
      bio: { type: 'string', required: false, input: false },
      vehicle: { type: 'string', required: false, input: false },
      city: { type: 'string', required: false, input: false },
      units: { type: 'string', required: false, input: false },
      weeklyGoalKm: { type: 'number', required: false, input: false },
    },
  })],
});
export const { useSession, signIn, signUp, signOut } = authClient;
export type SessionUser = NonNullable<ReturnType<typeof useSession>['data']>['user'];
