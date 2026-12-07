import { useEffect, useRef, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { Bell, BellOff, Check, ChevronRight, ExternalLink, MapPinPlus, FastForward, Navigation, Play, SlidersHorizontal, Square, TriangleAlert, Volume2, VolumeX, X } from 'lucide-react';
import { cancelNav, googleMapsUrl, planTo, reverse, showDist, startGuidance, useNav, type Dest } from '../lib/nav';
import { canSpeak, setVoice, unlockVoice, useVoice } from '../lib/speak';
import { NavMap } from '../components/NavMap';
import { DestSearch, NavBanner, RoutePreview, arriveAt } from '../components/nav';
import { places } from '../lib/places';
import { setAlertPrefs, useAlertPrefs } from '../lib/speedlimit';
import { SpeedAlertSettings } from '../components/SpeedAlertSettings';
import { inFrame, useRecorder } from '../lib/recorder';
import { useRides } from '../lib/store';
import { clock, du, dur, km, kmh, plural, su, when } from '../lib/ride';
import { LiveMap, RideMap } from '../components/maps';
import { RouteSketch } from '../components/bits';
import { LayoutEditor, LiveStats } from '../components/LiveStats';
import { PRESETS, same, useLiveLayout, type LiveVals } from '../lib/livelayout';
import { Button } from '../components/ui/button';
import { cn } from '../lib/utils';
import type { ShellCtx } from './AppShell';
import SyncNote from './SyncNote';
import { useSession } from '../lib/auth';
import { weekStart } from '../lib/stats';

/** The Ride screen: a full-bleed map with one card under your thumb. Turn-by-turn adds a banner on top. */
export default function RideHome() {
  const { live, startReal, startDemo } = useRecorder();
  const nav = useNav();
  const [searching, setSearching] = useState(false);
  const card = useRef<HTMLDivElement>(null), banner = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0), [top, setTop] = useState(0);
  const guiding = !!nav && nav.phase !== 'preview';
  useEffect(() => {
    const el = card.current; if (!el) return;
    const ro = new ResizeObserver(() => setH(window.innerWidth >= 768 ? 0 : el.offsetHeight + 12)); ro.observe(el); return () => ro.disconnect();
  }, [!!live, !!nav, searching]);
  useEffect(() => {
    const el = banner.current; if (!el) { setTop(nav ? 72 : 0); return }
    const ro = new ResizeObserver(() => setTop(el.offsetHeight + 12)); ro.observe(el); return () => ro.disconnect();
  }, [guiding, !!nav]);
  /** Long-press on the map: name the spot if we can, and plan a route to it. */
  const pick = async (lat: number, lng: number) => {
    if (guiding) return;
    setSearching(false);
    const fallback: Dest = { name: 'Dropped pin', lat, lng };
    planTo(fallback);
    const p = await reverse(lat, lng);
    if (p) planTo({ ...p, name: p.name && p.name !== 'Pinned spot' ? p.name : 'Dropped pin', lat, lng });
  };
  const choose = (d: Dest) => { setSearching(false); planTo(d) };
  const start = () => { unlockVoice(); if (!live) startReal(); startGuidance(false) };
  const demo = () => { if (!nav?.route) return; unlockVoice(); startDemo(nav.route); startGuidance(true) };
  const last = live?.rec.pts[live.rec.pts.length - 1];
  return (
    <div className={cn('ride-screen absolute inset-0', guiding && 'guiding')}>
      {nav
        ? <NavMap route={nav.route} progress={nav.progress} dest={nav.dest} active={guiding} pts={live?.rec.pts} me={last ?? null} top={top} bottom={h} onPick={pick} />
        : live ? <LiveMap pts={live.rec.pts} brakes={live.rec.brakes} bottom={h} /> : <IdleMap bottom={h} onPick={pick} />}
      {guiding && <div ref={banner} className="absolute inset-x-0 top-0 z-30 p-3 md:left-6 md:top-6 md:right-auto md:w-[400px] md:p-0"><NavBanner /></div>}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3 md:inset-x-auto md:left-6 md:bottom-6 md:w-[400px] md:p-0">
        <div ref={card} className={cn('pointer-events-auto max-h-[calc(100dvh-16rem)] md:max-h-[calc(100dvh-3rem)] overflow-y-auto overscroll-contain rounded-3xl border bg-card p-4 shadow-float transition-colors [scrollbar-width:none]', live?.over && 'border-primary')}>
          {nav?.phase === 'preview' ? <RoutePreview live={!!live} onStart={start} onDemo={demo} />
            : searching ? <DestSearch onPick={choose} onClose={() => setSearching(false)} />
            : live ? (guiding ? <NavLiveCard /> : <LiveCard onWhereTo={() => setSearching(true)} />)
            : <IdleCard onWhereTo={() => setSearching(true)} />}
        </div>
      </div>
    </div>
  );
}

function IdleMap({ bottom, onPick }: { bottom: number; onPick: (lat: number, lng: number) => void }) {
  const { list } = useRides();
  const r = list[0];
  if (!r) return <NavMap route={null} progress={null} dest={null} active={false} onPick={onPick} />;
  return <RideMap key={r.id + ':' + (bottom > 0)} ride={r} onPick={onPick} padding={{ top: 72, left: 32, right: 32, bottom: bottom ? bottom + 24 : 32 }} />;
}

/** Opens the destination search: sits right above Start, so it's one thumb away. */
function WhereTo({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex h-12 w-full items-center gap-3 rounded-2xl bg-muted px-4 text-left text-muted-foreground hover:text-foreground">
      <Navigation className="size-4 shrink-0 text-primary" /><span className="flex-1 font-medium">Where to?</span><span className="text-xs">Turn-by-turn</span>
    </button>
  );
}

function IdleCard({ onWhereTo }: { onWhereTo: () => void }) {
  const { startReal, startDemo } = useRecorder();
  const { list } = useRides();
  const { notice } = useOutletContext<ShellCtx>();
  const [params, setParams] = useSearchParams();
  // The landing page's "Start a demo ride" links here with ?demo=1, so the demo actually starts.
  useEffect(() => { if (params.get('demo') === '1') { setParams({}, { replace: true }); startDemo() } }, [params, setParams, startDemo]);
  const [customising, setCustomising] = useState(false);
  const r = list[0];
  if (customising) return <div className="grid gap-3">
    <div className="flex items-baseline justify-between gap-3"><span className="font-medium">Your ride screen</span><span className="text-xs text-muted-foreground">Sample numbers</span></div>
    <LayoutEditor vals={SAMPLE} onDone={() => setCustomising(false)} />
  </div>;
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
      <WhereTo onClick={onWhereTo} />
      <Button size="xl" className="w-full" onClick={() => { if (Date.now() - stoppedAt > 800) startReal() }}><Play className="fill-current" />Start ride</Button>
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => startDemo()}>Try a demo ride</Button>
        <SyncNote compact />
      </div>
      <SpeedAlertSettings compact />
      <LayoutRow onOpen={() => setCustomising(true)} />
    </div>
  );
}

/** Numbers for customising the screen before a ride, so every slot shows something. */
const SAMPLE: LiveVals = { speed: 34 / 3.6, max: 58 / 3.6, avgKmh: 27, dist: 12400, elapsed: 1665, moving: 1520, brakes: 2, now: Date.now() };

/** One row under the speed alerts: what the ride screen shows, and a way in to change it. */
function LayoutRow({ onOpen }: { onOpen: () => void }) {
  const l = useLiveLayout();
  const preset = PRESETS.find(p => same(p.l, l));
  return (
    <button onClick={onOpen} className="-mt-1 flex w-full items-center gap-2 rounded-xl px-1 py-1 text-left text-sm text-muted-foreground hover:text-foreground">
      <SlidersHorizontal className="size-4 shrink-0" /><span className="flex-1">Ride screen</span><span className="text-xs">{preset ? preset.name : 'Your layout'}</span><ChevronRight className="size-4" />
    </button>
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

function LiveCard({ onWhereTo }: { onWhereTo: () => void }) {
  const { live, skip, stop } = useRecorder();
  const prefs = useAlertPrefs();
  const layout = useLiveLayout();
  const [editing, setEditing] = useState(false);
  const st = live!, rec = st.rec, last = rec.pts[rec.pts.length - 1], lim = st.limit;
  const vals: LiveVals = { speed: last?.v ?? 0, max: rec.max, avgKmh: rec.avg, dist: rec.dist, elapsed: (st.now - rec.t0) / 1000, moving: rec.moving, brakes: rec.brakes.length, now: st.now };
  return (
    <div className={cn('grid', layout.size === 'compact' && !editing ? 'gap-2' : 'gap-3')}>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="flex min-w-0 items-center gap-2 font-medium text-rec"><span className="rec-dot size-2 shrink-0 rounded-full bg-rec" /><span className="truncate">{st.demo ? 'Demo ride at 30× speed' : st.gotFix ? 'Recording' : 'Waiting for GPS'}</span></span>
        <span className="flex items-center gap-1">
          {last && <PinSpot at={last} />}
          {prefs.on && <button className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" aria-pressed={!prefs.sound}
            aria-label={prefs.sound ? 'Mute speed limit beeps' : 'Turn speed limit beeps back on'} onClick={() => setAlertPrefs({ sound: !prefs.sound })}>
            {prefs.sound ? <Bell className="size-4" /> : <BellOff className="size-4" />}</button>}
          <button className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Navigate somewhere" onClick={onWhereTo}><Navigation className="size-4" /></button>
          <button className={cn('grid size-8 place-items-center rounded-full hover:bg-muted', editing ? 'bg-primary text-primary-foreground hover:bg-primary' : 'text-muted-foreground hover:text-foreground')} aria-pressed={editing} aria-label="Customise this screen" onClick={() => setEditing(!editing)}><SlidersHorizontal className="size-4" /></button>
          <span className="num font-medium">{clock((st.now - rec.t0) / 1000)}</span>
        </span>
      </div>
      {editing
        ? <LayoutEditor vals={vals} over={st.over} aside={lim && <LimitSign kmhLimit={lim.kmh} over={st.over} />} onDone={() => setEditing(false)} />
        : <>
          <LiveStats vals={vals} layout={layout} over={st.over} aside={lim && <LimitSign kmhLimit={lim.kmh} over={st.over} small={layout.size === 'compact'} />} />
          {st.over && lim
            ? <p role="alert" className="-mt-1 text-sm font-medium text-primary">Over the {kmh(lim.kmh)} {su()} limit{lim.source === 'yours' ? ' you set' : lim.road ? ` on ${lim.road}` : ''}. Ease off.</p>
            : lim && layout.status && <p className="-mt-1 truncate text-xs text-muted-foreground">{lim.source === 'road' ? `Limit ${kmh(lim.kmh)} ${su()}${lim.road ? ` on ${lim.road}` : ''}, from OpenStreetMap` : `No posted limit found, using your ${kmh(lim.kmh)} ${su()}`}</p>}
        </>}
      {!editing && layout.status && !st.demo && !st.warn && <p className="text-xs text-muted-foreground">{st.status}. Motion sensor {st.motion.toLowerCase()}.</p>}
      {st.warn && <p className="flex gap-2 rounded-xl bg-muted p-3 text-sm"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-brake" />{st.warn}</p>}
      {/* While editing, the card scrolls: Stop stays pinned to its bottom edge, under the thumb. */}
      <div className={cn(editing && 'sticky -bottom-4 -mx-4 -mb-4 bg-card px-4 pt-2 pb-4')}>
        {st.demo
          ? <div className="grid grid-cols-2 gap-2"><Button variant="outline" size="lg" onClick={skip}><FastForward />Skip to end</Button><Button size="lg" onClick={() => stop()}><Square className="fill-current" />Stop demo</Button></div>
          : <HoldToStop onStop={() => stop()} />}
      </div>
    </div>
  );
}

/** The card while guiding: what's left and when you'll get there, your speed, and the two ways to finish. */
function NavLiveCard() {
  const { live, skip, stop } = useRecorder();
  const nav = useNav()!;
  const voice = useVoice();
  const st = live!, rec = st.rec, last = rec.pts[rec.pts.length - 1], lim = st.limit, pr = nav.progress;
  const arrived = nav.phase === 'arrived';
  const iconBtn = 'grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground';
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex min-w-0 items-center gap-2 font-medium text-rec"><span className="rec-dot size-2 shrink-0 rounded-full bg-rec" /><span className="truncate">{st.demo ? 'Demo, 4× speed' : st.gotFix ? 'Recording' : 'Waiting for GPS'}</span><span className="num text-muted-foreground">{clock((st.now - rec.t0) / 1000)}</span></span>
        <span className="-mr-2 flex items-center">
          {last && <PinSpot at={last} />}
          {canSpeak && <button className={iconBtn} aria-pressed={!voice} aria-label={voice ? 'Mute voice directions' : 'Turn voice directions on'} onClick={() => setVoice(!voice)}>{voice ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}</button>}
          <a className={iconBtn} href={googleMapsUrl(nav.dest)} target="_blank" rel="noopener" aria-label="Open this route in Google Maps"><ExternalLink className="size-5" /></a>
        </span>
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          {arrived
            ? <div className="text-4xl leading-none font-semibold tracking-tighter text-primary">Arrived</div>
            : <div className="num text-4xl leading-none font-semibold tracking-tighter">{pr ? dur(pr.eta) : '…'}</div>}
          <div className="num mt-1.5 truncate text-sm text-muted-foreground">{arrived ? nav.dest.name : pr ? `${showDist(pr.remain)} · arrive ${arriveAt(pr.eta)}` : nav.dest.name}</div>
        </div>
        <div className="flex items-end gap-3">
          <div className={cn('num text-4xl leading-none font-semibold tracking-tighter', st.over && 'text-primary')}>{last ? kmh(last.v * 3.6) : 0}<span className="ml-1 text-sm font-normal tracking-normal text-muted-foreground">{su()}</span></div>
          {lim && <LimitSign kmhLimit={lim.kmh} over={st.over} small />}
        </div>
      </div>
      {st.over && lim && <p role="alert" className="-mt-1 text-sm font-medium text-primary">Over the {kmh(lim.kmh)} {su()} limit. Ease off.</p>}
      {st.warn && <p className="flex gap-2 rounded-xl bg-muted p-3 text-sm"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-brake" />{st.warn}</p>}
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <Button variant="outline" size="lg" className="h-14 rounded-2xl" onClick={cancelNav}><X />{arrived ? 'Close' : 'End route'}</Button>
        {st.demo
          ? <div className="grid grid-cols-[auto_1fr] gap-2"><Button variant="outline" size="lg" className="h-14 rounded-2xl" aria-label="Skip to end" onClick={skip}><FastForward /></Button><Button size="lg" className="h-14 rounded-2xl" onClick={() => stop()}><Square className="fill-current" />Stop</Button></div>
          : <HoldToStop onStop={() => stop()} />}
      </div>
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
function LimitSign({ kmhLimit, over, small }: { kmhLimit: number; over: boolean; small?: boolean }) {
  return (
    <div className={cn('limit-sign num grid shrink-0 place-items-center rounded-full font-semibold tracking-tighter transition-colors', small ? 'size-12 border-4 text-lg' : 'size-16 border-[5px] text-2xl',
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
