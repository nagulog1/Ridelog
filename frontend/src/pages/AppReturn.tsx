import { useEffect, useMemo } from 'react';
import { Logo } from '../components/Logo';
import { buttonVariants } from '../components/ui/button';

/* Shown in the Chrome tab the Android app opened for Google or GitHub sign-in. It passes the one-time token back
   to the app (Chrome's intent:// link opens RideLog directly) and keeps a button in case Chrome wants a tap. */
export default function AppReturn() {
  const q = new URLSearchParams(location.search);
  const t = q.get('t'), failed = q.has('error') || !t || !/^[A-Za-z0-9_-]{16,64}$/.test(t);
  const link = useMemo(() => {
    const code = (q.get('error') ?? 'failed').replace(/[^a-z_]/g, '').slice(0, 40) || 'failed';
    const path = failed ? `oauth?error=${code}` : `oauth?t=${t}`;
    return /Android/i.test(navigator.userAgent)
      ? `intent://${path}#Intent;scheme=app.ridelog.android;package=app.ridelog.android;end`
      : `app.ridelog.android://${path}`;
  }, [t, failed]);
  useEffect(() => { location.href = link }, [link]);
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="w-full max-w-xs text-center">
        <div className="flex justify-center"><Logo /></div>
        <h1 className="mt-10 text-2xl font-semibold">{failed ? 'Sign-in didn’t finish' : 'You’re signed in'}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{failed ? 'Tap the button to go back to the app.' : 'Taking you back to the app. If nothing happens, tap the button.'}</p>
        <a href={link} className={buttonVariants({ size: 'xl' }) + ' mt-8 w-full'}>Back to RideLog</a>
      </div>
    </main>
  );
}
