/* "Continue with Google / GitHub".

   On the web this is Better Auth's normal redirect. In the Android app, Google won't sign anyone in inside the
   app's WebView, so sign-in opens in a Chrome tab and the session comes back through an app.ridelog.android://
   link (backend/app-oauth.ts has the whole round trip). */
import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { signIn } from './auth';
import { isNativeApp } from './native';

export type Provider = 'google' | 'github';
export const PROVIDER_NAME: Record<Provider, string> = { google: 'Google', github: 'GitHub' };

// An app installed before this release has no Browser/App plugins: it keeps email sign-in only.
const nativeReady = isNativeApp && Capacitor.isPluginAvailable('Browser') && Capacitor.isPluginAvailable('App');
const VERIFIER = 'ridelog:oauth-verifier';

let providersP: Promise<Provider[]> | null = null;
/** The providers the server has keys for, so the page only shows buttons that work. */
export function useProviders(): Provider[] {
  const [list, setList] = useState<Provider[]>([]);
  useEffect(() => {
    if (isNativeApp && !nativeReady) return;
    providersP ??= fetch('/api/auth-providers').then(r => r.ok ? r.json() : { providers: [] })
      .then((j: { providers?: string[] }) => (j.providers ?? []).filter((p): p is Provider => p === 'google' || p === 'github'))
      .catch(() => { providersP = null; return [] });
    let live = true;
    providersP.then(l => { if (live) setList(l) });
    return () => { live = false };
  }, []);
  return list;
}

const b64url = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Starts sign-in. Resolves with an error message, or never (the page navigates away). */
export async function continueWith(p: Provider): Promise<string | null> {
  if (!isNativeApp) {
    // Google and GitHub only know ridelog-lime's callback, and the sign-in cookie must be set on that same address.
    if (location.hostname === 'rideloghq.vercel.app') {
      location.assign(`https://ridelog-lime.vercel.app${location.pathname}${location.search}`);
      return null;
    }
    const r = await signIn.social({ provider: p, callbackURL: '/app', errorCallbackURL: '/login?oauth=failed' });
    return r.error ? r.error.message || `Couldn’t reach ${PROVIDER_NAME[p]}. Try again.` : null;
  }
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  localStorage.setItem(VERIFIER, verifier);
  await Browser.open({ url: `${location.origin}/api/app-auth/start?provider=${p}&challenge=${challenge}`, toolbarColor: '#0b0b0a' });
  return null;
}

/* The app side of the return trip: the Chrome tab sends app.ridelog.android://oauth?t=<token>. */
type Listener = (msg: string | null) => void;
const listeners = new Set<Listener>();
/** Lets the sign-in page show "Signing you in…" and any error from the return trip. */
export function onOAuthReturn(l: Listener) { listeners.add(l); return () => { listeners.delete(l) } }

async function finish(url: string) {
  let u: URL;
  try { u = new URL(url) } catch { return }
  if (u.protocol !== 'app.ridelog.android:' || u.host !== 'oauth') return;
  Browser.close().catch(() => { /* the tab may already be gone */ });
  const token = u.searchParams.get('t'), verifier = localStorage.getItem(VERIFIER);
  // The launch URL is reported again after the page reloads; each token is only tried once.
  if (token && sessionStorage.getItem('ridelog:oauth-used') === token) return;
  if (token) sessionStorage.setItem('ridelog:oauth-used', token);
  const fail = (m: string) => listeners.forEach(l => l(m));
  const err = u.searchParams.get('error');
  if (err === 'account_not_linked') return fail('This email already has a RideLog account. Sign in with your email and password.');
  if (err || !token) return fail('That sign-in didn’t go through. Try again.');
  if (!verifier) return fail('Sign-in timed out. Try again.');
  listeners.forEach(l => l(null));
  const r = await fetch('/api/auth/app-oauth/finish', {
    method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include',
    body: JSON.stringify({ token, verifier }),
  }).catch(() => null);
  if (!r?.ok) return fail('That sign-in didn’t go through. Try again.');
  localStorage.removeItem(VERIFIER);
  location.replace('/app');
}

if (nativeReady) {
  App.addListener('appUrlOpen', e => { void finish(e.url) });
  // If Android started the app from the link (it had been closed), the URL arrives as the launch URL.
  App.getLaunchUrl().then(r => { if (r?.url) void finish(r.url) }).catch(() => {});
}
