import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, ChevronRight, MapPin, Play } from 'lucide-react';
import { useSession } from '../lib/auth';
import { useRides } from '../lib/store';
import { useRecorder } from '../lib/recorder';
import { riderStats, weekStart } from '../lib/stats';
import { askLocation, openLocationSettings } from '../lib/native';
import { distNum, du, dur, km, kmh, plural, su, when } from '../lib/ride';
import { Odometer } from '../components/landing';
import { RouteSketch } from '../components/bits';
import { Button } from '../components/ui/button';
import { cn } from '../lib/utils';

/* The app's own front page. The website's landing sells the app; once it is installed, this is what opens:
   a short first-run welcome, then a home with this week's riding and one big Start. Nothing here mentions
   downloading or installing. */

const WELCOMED = 'ridelog.welcomed';
const welcomed = () => { try { return localStorage.getItem(WELCOMED) === '1' } catch { return true } };
const markWelcomed = () => { try { localStorage.setItem(WELCOMED, '1') } catch { /* private mode */ } };

export default function AppHome() {
  const { list } = useRides();
  const { data } = useSession();
  const [first, setFirst] = useState(() => !welcomed() && !data && !list.some(r => !r.demo && !r.sample));
  return first ? <Welcome done={() => { markWelcomed(); setFirst(false) }} /> : <Home />;
}

/** Odometer digits: three before the point, so 30.2 reads 030.2, like the dial on a bike. */
const dial = (m: number) => { const v = distNum(m); return v >= 1000 ? Math.round(v).toString() : v.toFixed(1).padStart(5, '0') };

function Welcome({ done }: { done: () => void }) {
  const nav = useNavigate();
  const [loc, setLoc] = useState<'idle' | 'asking' | 'on' | 'denied'>('idle');
  const allow = async () => { setLoc('asking'); setLoc(await askLocation() ? 'on' : 'denied') };
  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col px-5 pb-6 pt-6">
      <Odometer value="000.0" unit={du()} className="odo-sm" />
      <h1 className="mt-8 text-[2.4rem] font-semibold leading-[1.03] tracking-tight">Your first ride starts at zero.</h1>
      <ol className="mt-6">
        <Step n={1} title="Allow location all the time" body="So RideLog keeps recording when you lock the screen.">
          {loc === 'on' ? <span className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium text-primary"><Check className="size-4" />Location is on</span>
            : loc === 'denied' ? <Button variant="secondary" size="sm" className="mt-2 rounded-full" onClick={openLocationSettings}>Open settings</Button>
            : <Button variant="secondary" size="sm" className="mt-2 rounded-full" disabled={loc === 'asking'} onClick={allow}><MapPin />Allow location</Button>}
        </Step>
        <Step n={2} title="Tap Start, then pocket the phone" body="Route, speed and hard brakes are logged as you ride." />
        <Step n={3} title="Hold Stop when you arrive" body="Your write-up is ready the moment you stop." />
      </ol>
      <div className="mt-auto grid gap-3 pt-6">
        <Button size="xl" className="w-full rounded-full" onClick={() => { done(); nav('/app') }}>Start riding</Button>
        <p className="text-center text-sm text-muted-foreground">Have an account? <Link to="/login" onClick={markWelcomed} className="font-medium text-foreground underline-offset-4 hover:underline">Sign in</Link> to sync</p>
      </div>
    </div>
  );
}

function Step({ n, title, body, children }: { n: number; title: string; body: string; children?: React.ReactNode }) {
  return (
    <li className="flex gap-3.5 border-t py-3.5">
      <span className="num grid size-8 shrink-0 place-items-center rounded-full border-[1.5px] text-sm font-semibold">{n}</span>
      <div className="min-w-0"><div className="font-semibold">{title}</div><p className="mt-0.5 text-sm leading-snug text-muted-foreground">{body}</p>{children}</div>
    </li>
  );
}

const greeting = (h = new Date().getHours()) => h < 5 ? 'Late one' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';

function Home() {
  const nav = useNavigate();
  const { data } = useSession();
  const { list } = useRides();
  const { live, startReal } = useRecorder();
  const s = riderStats(list);
  const w0 = weekStart(Date.now());
  const week = list.filter(r => !r.demo && r.start >= w0);
  const weekTime = week.reduce((a, r) => a + r.moving, 0);
  const goalKm = data?.user.weeklyGoalKm ?? 0;
  const pct = goalKm ? Math.min(100, s.thisWeek / (goalKm * 1000) * 100) : 0;
  const last = list.find(r => !r.demo) ?? list[0];
  const first = data?.user.name?.split(' ')[0];
  return (
    <div className="mx-auto flex min-h-full max-w-md flex-col px-5 pb-6 pt-5">
      <p className="text-muted-foreground">{greeting()}{first ? `, ${first}` : ''}. This week so far</p>
      <Odometer value={dial(s.thisWeek)} unit={du()} className="odo-sm mt-3" />
      <div className="mt-6 grid grid-cols-3 gap-3">
        <Fig v={String(week.length)} k={week.length === 1 ? 'ride' : 'rides'} />
        <Fig v={weekTime ? dur(weekTime) : '0 min'} k="riding" />
        <Fig v={String(s.streak)} k={s.streak === 1 ? 'week streak' : 'weeks streak'} lime={s.streak > 0} />
      </div>
      {goalKm > 0 && <Link to="/app/profile" className="mt-5 flex items-center gap-3 text-sm text-muted-foreground" aria-label={`This week ${km(s.thisWeek)} of ${goalKm} ${du()}`}>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: pct + '%' }} /></span>
        <span className="num">{km(s.thisWeek)} of {km(goalKm * 1000)} {du()} goal</span>
      </Link>}
      {last ? <Link to={`/app/rides/${last.id}`} className="mt-6 block overflow-hidden rounded-3xl border bg-card transition-transform active:scale-[.99]">
        <RouteSketch ride={last} className="h-40 w-full" />
        <div className="flex items-center gap-3 border-t px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <div className="text-xs text-muted-foreground">Last ride, {when(last.start)}</div>
            <div className="mt-0.5 truncate text-lg font-semibold">{last.name}</div>
            <div className="num mt-0.5 truncate text-sm text-muted-foreground">{km(last.dist)} {du()} in {dur(last.moving)}, top {kmh(last.max)} {su()}, <span className={last.brakes.length ? 'text-primary' : ''}>{plural(last.brakes.length, 'hard brake')}</span></div>
          </div>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
        </div>
      </Link> : <p className="mt-6 rounded-3xl border border-dashed p-6 text-center text-sm text-muted-foreground">Your last ride shows up here with its route, top speed and hard brakes.</p>}
      <div className="mt-auto grid gap-3 pt-6">
        <Button size="xl" className="w-full rounded-full" onClick={() => { if (!live) startReal(); nav('/app') }}>
          {live ? <><span className="rec-dot size-2.5 rounded-full bg-current" />Back to your ride</> : <><Play className="fill-current" />Start a ride</>}
        </Button>
      </div>
    </div>
  );
}

function Fig({ v, k, lime }: { v: string; k: string; lime?: boolean }) {
  return <div><div className={cn('num text-2xl font-semibold', lime && 'text-primary')}>{v}</div><div className="text-xs text-muted-foreground">{k}</div></div>;
}
