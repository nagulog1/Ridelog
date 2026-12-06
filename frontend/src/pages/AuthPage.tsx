import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signIn, signUp } from '../lib/auth';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input, Label } from '../components/ui/input';
import { Logo } from '../components/Logo';
import { OAuthButtons } from '../components/OAuthButtons';

export default function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const nav = useNavigate();
  const [name, setName] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(() => new URLSearchParams(location.search).has('oauth') ? 'That sign-in didn’t go through. Try again.' : null);
  const [busy, setBusy] = useState(false);
  const onOAuthError = useCallback((m: string | null) => setErr(m), []);
  const isUp = mode === 'signup';
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(null);
    if (!email.includes('@')) return setErr('Enter your email address.');
    if (password.length < 8) return setErr('Use at least 8 characters for the password.');
    setBusy(true);
    const res = isUp ? await signUp.email({ name: name.trim() || email.split('@')[0], email: email.trim(), password })
      : await signIn.email({ email: email.trim(), password });
    setBusy(false);
    if (res.error) { setErr(res.error.message || (isUp ? 'Couldn’t create the account.' : 'Email or password is wrong.')); return }
    nav('/app');
  }
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr]">
      <header className="mx-auto flex w-full max-w-6xl px-4 py-4 md:px-6"><Link to="/" aria-label="RideLog home"><Logo /></Link></header>
      <main className="grid place-items-center px-4 pb-16">
        <div className="w-full max-w-sm">
          <h1 className="text-2xl font-semibold">{isUp ? 'Create your account' : 'Welcome back'}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{isUp ? 'Back up every ride and open your logbook on any device. Rides already on this phone come with you.' : 'Sign in to sync your rides.'}</p>
          <Card className="mt-6 grid gap-4 p-5">
            <OAuthButtons onError={onOAuthError} />
            <form className="grid gap-4" onSubmit={submit} noValidate>
              {err && <div role="alert" className="rounded-xl bg-brake/10 p-3 text-sm text-brake">{err}</div>}
              {isUp && <div className="grid gap-1.5"><Label htmlFor="name">Name</Label><Input id="name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></div>}
              <div className="grid gap-1.5"><Label htmlFor="email">Email</Label><Input id="email" type="email" inputMode="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></div>
              <div className="grid gap-1.5"><Label htmlFor="password">Password</Label><Input id="password" type="password" autoComplete={isUp ? 'new-password' : 'current-password'} required minLength={8} value={password} onChange={e => setPassword(e.target.value)} />{isUp && <span className="text-xs text-muted-foreground">At least 8 characters.</span>}</div>
              <Button type="submit" size="lg" disabled={busy}>{busy ? 'One moment…' : isUp ? 'Create account' : 'Sign in'}</Button>
            </form>
          </Card>
          <p className="mt-5 text-center text-sm text-muted-foreground">{isUp ? <>Already have an account? <Link className="font-medium text-foreground underline underline-offset-4" to="/login">Sign in</Link></> : <>New to RideLog? <Link className="font-medium text-foreground underline underline-offset-4" to="/signup">Create an account</Link></>}</p>
          <p className="mt-2 text-center text-sm text-muted-foreground"><Link className="underline underline-offset-4" to="/app">Use RideLog without an account</Link></p>
          <p className="mt-6 text-center text-xs text-muted-foreground">By continuing you agree to the <Link className="underline underline-offset-4" to="/terms">terms</Link> and <Link className="underline underline-offset-4" to="/privacy">privacy policy</Link>.</p>
        </div>
      </main>
    </div>
  );
}
