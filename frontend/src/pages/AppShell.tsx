import { isNativeApp } from '../lib/native';
import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bike, ChartColumnBig, GitCompareArrows, House, MapPin, NotebookTabs, LogOut, UserRound, Users } from 'lucide-react';
import { social, usePendingRequests } from '../lib/social';
import { useUnits } from '../lib/prefs';
import { Avatar } from '../components/Avatar';
import { RecorderProvider, useRecorder } from '../lib/recorder';
import { signOut, useSession } from '../lib/auth';
import type { Ride } from '../lib/ride';
import { cn } from '../lib/utils';
import { Button, buttonVariants } from '../components/ui/button';
import { Logo } from '../components/Logo';
import { ThemeToggle } from '../components/ThemeSwitch';

export type ShellCtx = { notice: string | null; setNotice: (s: string | null) => void };

export default function AppShell() {
  const nav = useNavigate();
  const [notice, setNotice] = useState<string | null>(null);
  const onFinished = useCallback((r: Ride | null, why?: string) => {
    if (r) nav(`/app/rides/${r.id}`); else { setNotice(why ?? null); nav('/app') }
  }, [nav]);
  const loc = useLocation();
  useUnits(); // re-render every screen when km/miles changes
  const onRide = loc.pathname === '/app' || loc.pathname === '/app/';
  // The app opens at /app (its start URL). Show its home first, once per launch, unless a ride is being recorded.
  useEffect(() => {
    if (!isNativeApp || !onRide || sessionStorage.getItem('ridelog.launched')) return;
    sessionStorage.setItem('ridelog.launched', '1');
    if (!loc.search) nav('/app/home', { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <RecorderProvider onFinished={onFinished}>
      <div className="relative flex h-dvh flex-col">
        <Header floating={onRide} />
        <main className={cn('relative flex-1', onRide ? 'overflow-hidden' : 'overflow-y-auto')}>
          <Outlet context={{ notice, setNotice } satisfies ShellCtx} />
        </main>
        <TabBar />
      </div>
    </RecorderProvider>
  );
}

const tabs = [
  ...(isNativeApp ? [{ to: '/app/home', label: 'Home', Icon: House, end: true }] : []),
  { to: '/app', label: 'Ride', Icon: Bike, end: true },
  { to: '/app/rides', label: 'Rides', Icon: NotebookTabs, end: false },
  { to: '/app/places', label: 'Places', Icon: MapPin, end: true },
  { to: '/app/friends', label: 'Friends', Icon: Users, end: true },
  // Five tabs fit under the thumb. In the app, Home takes a slot, so Progress moves to the Rides page's week card.
  { to: '/app/progress', label: 'Progress', Icon: ChartColumnBig, end: true, wide: isNativeApp },
  // Compare stays in the top bar on wide screens; on phones it's the button on the Rides page.
  { to: '/app/compare', label: 'Compare', Icon: GitCompareArrows, end: true, wide: true },
];
const phoneTabs = tabs.filter(t => !t.wide);

/** Keeps the Friends badge fresh: on load, when the app comes back to the front, and once a minute. */
function usePendingPoll() {
  const { data } = useSession();
  useEffect(() => {
    if (!data) { social.setPending(0); return }
    const f = () => { if (document.visibilityState === 'visible') social.pending().catch(() => {}) };
    f(); const t = setInterval(f, 60000); document.addEventListener('visibilitychange', f);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f) };
  }, [data?.user.id]);
  return usePendingRequests();
}
const Badge = ({ n, className }: { n: number; className?: string }) => n > 0
  ? <span aria-label={`${n} friend ${n === 1 ? 'request' : 'requests'}`} className={cn('num grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground ring-2 ring-card', className)}>{n > 9 ? '9+' : n}</span> : null;

function Header({ floating }: { floating: boolean }) {
  const { live } = useRecorder();
  const pending = usePendingRequests();
  return (
    <header className={cn('z-20 flex items-center gap-3 px-4 py-3 md:px-6', floating ? 'pointer-events-none absolute inset-x-0 top-0' : 'border-b bg-background')}>
      <Link to={live ? '/app' : isNativeApp ? '/app/home' : '/'} aria-label="RideLog home" className={cn('pointer-events-auto rounded-xl', floating && 'bg-card px-3 py-2 shadow-float')}><Logo /></Link>
      <nav aria-label="Main" className="pointer-events-auto ml-4 hidden gap-1 rounded-xl md:flex">
        {tabs.map(t => <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => cn(buttonVariants({ variant: 'ghost', size: 'sm' }), floating && 'bg-card shadow-float', isActive && 'bg-muted font-semibold')}><t.Icon />{t.label}{t.to === '/app' && live && <span className="rec-dot size-2 rounded-full bg-rec" />}{t.to === '/app/friends' && <Badge n={pending} />}</NavLink>)}
      </nav>
      <div className="pointer-events-auto ml-auto flex items-center gap-2"><ThemeToggle className={floating ? 'shadow-float' : 'bg-transparent'} /><Account floating={floating} /></div>
    </header>
  );
}

function Account({ floating }: { floating: boolean }) {
  const { data } = useSession();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  if (!data) return <Link to="/login" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), floating && 'shadow-float')}>Sign in</Link>;
  const u = data.user;
  return (
    <div className="relative">
      <button aria-label="Account" aria-expanded={open} onClick={() => setOpen(o => !o)} className={cn('rounded-full', floating && 'shadow-float')}><Avatar src={u.image} name={u.name || u.email} className="size-10 text-sm" /></button>
      {open && <>
        <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
        <div className="absolute right-0 z-40 mt-2 w-64 rounded-2xl border bg-card p-2 shadow-float">
          <div className="flex items-center gap-3 px-2 py-2"><Avatar src={u.image} name={u.name || u.email} className="size-9 text-sm" /><div className="min-w-0"><div className="truncate text-sm font-medium">{u.name || 'Rider'}</div><div className="truncate text-xs text-muted-foreground">{u.username ? '@' + u.username : u.email}</div></div></div>
          <Link to="/app/profile" onClick={() => setOpen(false)} className={cn(buttonVariants({ variant: 'ghost' }), 'w-full justify-start')}><UserRound />Profile and settings</Link>
          <Button variant="ghost" className="w-full justify-start" onClick={async () => { setOpen(false); await signOut(); nav('/app') }}><LogOut />Sign out</Button>
        </div>
      </>}
    </div>
  );
}

/** Thumb-reach tabs on phones. Start and Stop live on the Ride screen's card, right above this bar. */
function TabBar() {
  const { live } = useRecorder();
  const pending = usePendingPoll();
  return (
    <nav aria-label="Main" className={cn('pb-safe z-20 grid border-t bg-card md:hidden', phoneTabs.length > 4 ? 'grid-cols-5' : 'grid-cols-4')}>
      {phoneTabs.map(t => (
        <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => cn('relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground', isActive && 'text-foreground')}>
          {({ isActive }) => <>
            <span className={cn('relative grid h-7 w-12 place-items-center rounded-full transition-colors', isActive && 'bg-muted')}><t.Icon className="size-5" />{t.to === '/app/friends' && <Badge n={pending} className="absolute -top-0.5 right-1.5" />}</span>
            {t.to === '/app' && live ? <span className="flex items-center gap-1 text-rec"><span className="rec-dot size-1.5 rounded-full bg-rec" />{live.demo ? 'Demo' : 'Recording'}</span> : t.label}
          </>}
        </NavLink>
      ))}
    </nav>
  );
}
