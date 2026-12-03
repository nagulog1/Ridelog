import { createAuthClient } from 'better-auth/react';

// Same origin as the app: Vite proxies /api in dev, Vercel serves it in production.
export const authClient = createAuthClient({ baseURL: typeof window !== 'undefined' ? window.location.origin : undefined, basePath: '/api/auth' });
export const { useSession, signIn, signUp, signOut } = authClient;
