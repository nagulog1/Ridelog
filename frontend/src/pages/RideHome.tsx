import { useEffect, useRef, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { Bell, BellOff, Check, ChevronRight, FastForward, MapPinPlus, Play, Square, TriangleAlert } from 'lucide-react';
import { places } from '../lib/places';
import { setAlertPrefs, useAlertPrefs } from '../lib/speedlimit';
import { SpeedAlertSettings } from '../components/SpeedAlertSettings';
import { inFrame, useRecorder } from '../lib/recorder';
import { useRides } from '../lib/store';
import { clock, du, dur, km, kmh, plural, su, when } from '../lib/ride';
import { LiveMap, RideMap } from '../components/maps';
import { RouteSketch, Stat } from '../components/bits';
import { Button } from '../components/ui/button';
import { cn } from '../lib/utils';
import type { ShellCtx } from './AppShell';
import SyncNote from './SyncNote';
import { useSession } from '../lib/auth';
import { weekStart } from '../lib/stats';

/** The Ride screen: a full-bleed map with one card under your thumb. */
export default function RideHome() {
  const { live } = useRecorder();
  const card = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = card.current; if (!el) return;
    const ro = new ResizeObserver(() => setH(window.innerWidth >= 768 ? 0 : el.offsetHeight + 12)); ro.observe(el); return () => ro.disconnect();
  }, [!!live]);
  return (
    <div className="ride-screen absolute inset-0">
      {live ? <LiveMap pts={live.rec.pts} brakes={live.rec.brakes} bottom={h} /> : <IdleMap bottom={h} />}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3 md:inset-x-auto md:left-6 md:bottom-6 md:w-[400px] md:p-0">
        <div ref={card} className={cn('pointer-events-auto rounded-3xl border bg-card p-4 shadow-float transition-colors', live?.over && 'border-primary')}>
          {live ? <LiveCard /> : <IdleCard />}
        </div>
      </div>
    </div>
  );
}

function IdleMap({ bottom }: { bottom: number }) {
  const { list } = useRides();
  const r = list[0];
  if (!r) return <div className="map" />;
  return <RideMap key={r.id + ':' + (bottom > 0)} ride={r} padding={{ top: 72, left: 32, right: 32, bottom: bottom ? bottom + 24 : 32 }} />;
}

function IdleCard() {
  const { startReal, startDemo } = useRecorder();
  const { list } = useRides();
  const { notice } = useOutletContext<ShellCtx>();
  const [params, setParams] = useSearchParams();
  // The landing page's "Start a demo ride" links here with ?demo=1, so the demo actually starts.
  useEffect(() => { if (params.get('demo') === '1') { setParams({}, { replace: true }); startDemo() } }, [params, setParams, startDemo]);
  const r = list[0];
  const env = !('geolocation' in navigator) ? 'This browser has no GPS access, so only the demo ride works here.'
    : !window.isSecureContext ? 'GPS needs a secure (https) page. Open RideLog from its https link.'
    : inFrame ? 'If GPS doesn’t start in this preview, open RideLog in its own tab. The demo ride works everywhere.' : null;
  return (
    <div className="grid gap-3">
      {r && <Link to={`/app/rides/${r.id}`} className="-mx-1 flex items-center gap-3 rounded-2xl p-1 hover:bg-muted">
        <RouteSketch ride={r} className="size-12 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs text-muted-foreground">Last ride, {when(r.start)}</div>
          <div className="num truncate text-sm font-medium">{km(r.dist)} {du()} in {dur(r.moving)}, top {kmh(r.max)} {su()}, <span className={r.brakes.length ? 'text-brake' : ''}>{plural(r.brakes.length, 'hard brake')}</span></div>
        </div>
        <ChevronRight className="size-4 text-muted-foreground" />
      </Link>}
      <WeekGoal />
      {(notice || env) && <p className="flex gap-2 rounded-xl bg-muted p-3 text-sm"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-brake" />{notice || env}</p>}
      <Button size="xl" className="w-full" onClick={() => { if (Date.now() - stoppedAt > 800) startReal() }}><Play className="fill-current" />Start ride</Button>
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={startDemo}>Try a demo ride</Button>
        <SyncNote compact />
      </div>
      <SpeedAlertSettings compact />
    </div>
  );
}

/** This week's distance against the rider's goal, set on the Profile page. */
function WeekGoal() {
  const { data } = useSession();
  const { list } = useRides();
  const goalKm = data?.user.weeklyGoalKm ?? 0;
  if (!goalKm) return null;
  const w0 = weekStart(Date.now());
  const done = list.filter(r => !r.demo && r.start >= w0).reduce((a, r) => a + r.dist, 0);
  const pct = Math.min(100, done / (goalKm * 1000) * 100);
  return (
    <Link to="/app/profile" className="grid gap-1.5 rounded-xl px-1 py-1 hover:bg-muted" aria-label={`This week ${km(done)} of ${km(goalKm * 1000)} ${du()}`}>
      <div className="num flex justify-between text-xs"><span className="text-muted-foreground">This week</span><span><b className="font-semibold">{km(done)}</b> <span className="text-muted-foreground">of {km(goalKm * 1000)} {du()}</span></span></div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: pct + '%' }} /></div>
    </Link>
  );
}

function LiveCard() {
  const { live, skip, stop } = useRecorder();
  const prefs = useAlertPrefs();
  const st = live!, rec = st.rec, last = rec.pts[rec.pts.length - 1], lim = st.limit;
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="flex min-w-0 items-center gap-2 font-medium text-rec"><span className="rec-dot size-2 shrink-0 rounded-full bg-rec" /><span className="truncate">{st.demo ? 'Demo ride at 30× speed' : st.gotFix ? 'Recording' : 'Waiting for GPS'}</span></span>
        <span className="flex items-center gap-1">
          {last && <PinSpot at={last} />}
          {prefs.on && <button className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" aria-pressed={!prefs.sound}
            aria-label={prefs.sound ? 'Mute speed limit beeps' : 'Turn speed limit beeps back on'} onClick={() => setAlertPrefs({ sound: !prefs.sound })}>
            {prefs.sound ? <Bell className="size-4" /> : <BellOff className="size-4" />}</button>}
          <span className="num font-medium">{clock((st.now - rec.t0) / 1000)}</span>
        </span>
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className={cn('num text-7xl leading-none font-semibold tracking-tighter transition-colors', st.over && 'text-primary')} aria-live="off">{last ? kmh(last.v * 3.6) : 0}<span className="ml-1.5 text-base font-normal tracking-normal text-muted-foreground">{su()}</span></div>
        <div className="flex items-end gap-4">
          <div className="pb-1 text-right text-xs text-muted-foreground">Top<div className="num text-base font-semibold text-foreground">{kmh(rec.max * 3.6)} {su()}</div></div>
          {lim && <LimitSign kmhLimit={lim.kmh} over={st.over} />}
        </div>
      </div>
      {st.over && lim
        ? <p role="alert" className="-mt-1 text-sm font-medium text-primary">Over the {kmh(lim.kmh)} {su()} limit{lim.source === 'yours' ? ' you set' : lim.road ? ` on ${lim.road}` : ''}. Ease off.</p>
        : lim && <p className="-mt-1 truncate text-xs text-muted-foreground">{lim.source === 'road' ? `Limit ${kmh(lim.kmh)} ${su()}${lim.road ? ` on ${lim.road}` : ''}, from OpenStreetMap` : `No posted limit found, using your ${kmh(lim.kmh)} ${su()}`}</p>}
      <div className="grid grid-cols-3 divide-x rounded-2xl bg-muted py-3 [&>*]:px-3">
        <Stat n={km(rec.dist)} unit={du()} label="Distance" />
        <Stat n={kmh(rec.avg)} unit={su()} label="Average" />
        <Stat n={rec.brakes.length} label="Hard brakes" tone={rec.brakes.length ? 'brake' : undefined} />
      </div>
      {!st.demo && !st.warn && <p className="text-xs text-muted-foreground">{st.status}. Motion sensor {st.motion.toLowerCase()}.</p>}
      {st.warn && <p className="flex gap-2 rounded-xl bg-muted p-3 text-sm"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-brake" />{st.warn}</p>}
      {st.demo
        ? <div className="grid grid-cols-2 gap-2"><Button variant="outline" size="lg" onClick={skip}><FastForward />Skip to end</Button><Button size="lg" onClick={() => stop()}><Square className="fill-current" />Stop demo</Button></div>
        : <HoldToStop onStop={() => stop()} />}
    </div>
  );
}

/** One tap drops a pin where you are now, mid-ride. The caption can wait until you've stopped (Places tab). */
function PinSpot({ at }: { at: { lat: number; lng: number } }) {
  const [done, setDone] = useState(false);
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(false), 2500); return () => clearTimeout(t) }, [done]);
  return (
    <button className={cn('flex h-8 items-center gap-1 rounded-full px-2 text-xs font-medium transition-colors', done ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}
      aria-label={done ? 'Pinned. Add a caption later in Places.' : 'Pin this spot'} onClick={() => { places.add({ lat: at.lat, lng: at.lng }); setDone(true); try { navigator.vibrate?.(30) } catch { /* none */ } }}>
      {done ? <><Check className="size-4" />Pinned</> : <MapPinPlus className="size-4" />}
    </button>
  );
}

/** A round limit sign in RideLog's colours: white ring normally, solid lime with a pulse when you're over. */
function LimitSign({ kmhLimit, over }: { kmhLimit: number; over: boolean }) {
  return (
    <div className={cn('limit-sign num grid size-16 shrink-0 place-items-center rounded-full border-[5px] text-2xl font-semibold tracking-tighter transition-colors',
      over ? 'over border-primary bg-primary text-primary-foreground' : 'border-foreground bg-background text-foreground')}
      role="img" aria-label={`Speed limit ${kmh(kmhLimit)} ${su()}`}>{kmh(kmhLimit)}</div>
  );
}

/** Set when a hold finishes, so the finger's release can't land on Start underneath. */
let stoppedAt = 0;

/** A real ride only stops on a ~1 s press-and-hold, so a bump in a pocket can't end it. Keyboard presses stop at once. */
function HoldToStop({ onStop }: { onStop: () => void }) {
  const [holding, setHolding] = useState(false);
  const t = useRef<number | null>(null);
  const cancel = () => { if (t.current) clearTimeout(t.current); t.current = null; setHolding(false) };
  useEffect(() => cancel, []);
  return (
    <button
      className={cn('relative h-14 w-full touch-none overflow-hidden rounded-2xl bg-primary font-semibold text-primary-foreground outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50', holding && 'holding')}
      aria-label="Stop ride. Press and hold."
      onPointerDown={e => {
        e.preventDefault(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setHolding(true);
        t.current = window.setTimeout(() => { cancel(); stoppedAt = Date.now(); try { navigator.vibrate?.(60) } catch { /* no vibration */ } onStop() }, 900);
      }}
      onPointerUp={cancel} onPointerCancel={cancel} onPointerLeave={cancel}
      onClick={e => { if (e.detail === 0) onStop() }}
      onContextMenu={e => e.preventDefault()}>
      <span className="holdfill absolute inset-0 bg-brake" />
      <span className="relative flex items-center justify-center gap-2"><Square className="size-4 fill-current" />{holding ? 'Keep holding…' : 'Hold to stop'}</span>
    </button>
  );
}
