/* Turn-by-turn pieces for the Ride screen: the destination search, the route preview card, and the
   next-turn banner that sits at the top while guiding. */
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Clock, ExternalLink, LoaderCircle, MapPin, Pin, Search, TriangleAlert, X } from 'lucide-react';
import { cancelNav, googleMapsUrl, lastPosition, phrase, recentDests, searchPlaces, setAvoidHighways, showDist, useNav, type Dest, type StepKind } from '../lib/nav';
import { dur, km, du } from '../lib/ride';
import { Button, buttonVariants } from './ui/button';
import { cn } from '../lib/utils';

/* ---------- turn arrows, drawn to match the app's line icons ---------- */
const PATHS: Record<StepKind, string> = {
  straight: 'M12 21V4M5.5 10.5 12 4l6.5 6.5',
  depart: 'M12 21V4M5.5 10.5 12 4l6.5 6.5',
  left: 'M17 21v-8a4 4 0 0 0-4-4H5M10 4 5 9l5 5',
  right: 'M7 21v-8a4 4 0 0 1 4-4h8M14 4l5 5-5 5',
  'slight-left': 'M15 21v-7L7 6M7 13V6h7',
  'slight-right': 'M9 21v-7l8-8M17 13V6h-7',
  'keep-left': 'M15 21v-7L7 6M7 13V6h7',
  'keep-right': 'M9 21v-7l8-8M17 13V6h-7',
  'sharp-left': 'M17 3v10L7 19M7 12v7h7',
  'sharp-right': 'M7 3v10l10 6M17 12v7h-7',
  uturn: 'M16 21V9a4 4 0 0 0-8 0v7M4 12.5 8 16.5l4-4',
  roundabout: 'M12 21v-6M12 15a5 5 0 1 0-5-5M14.5 2.5 18 6l-3.5 3.5M18 6h-6',
  'exit-roundabout': 'M12 21v-6M12 15a5 5 0 1 0-5-5M14.5 2.5 18 6l-3.5 3.5M18 6h-6',
  arrive: 'M6 21V3.5M6 4h11l-2.5 4.5L17 13H6',
};
export function TurnIcon({ kind, className }: { kind: StepKind; className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden><path d={PATHS[kind] ?? PATHS.straight} /></svg>;
}
export const arriveAt = (s: number) => new Date(Date.now() + s * 1000).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

/* ---------- the banner at the top while guiding ---------- */
export function NavBanner() {
  const nav = useNav();
  if (!nav || nav.phase === 'preview') return null;
  const pr = nav.progress;
  if (nav.phase === 'arrived') return (
    <div className="flex items-center gap-4 rounded-3xl bg-primary p-4 text-primary-foreground shadow-float" role="status">
      <TurnIcon kind="arrive" className="size-12 shrink-0" />
      <div className="min-w-0 flex-1"><div className="text-sm font-medium opacity-75">You’ve arrived</div><div className="truncate text-2xl font-semibold tracking-tight">{nav.dest.name}</div></div>
      <button onClick={cancelNav} className="h-11 rounded-full bg-primary-foreground px-5 text-sm font-semibold text-primary">Done</button>
    </div>
  );
  const next = pr?.next, then = pr?.then;
  const offRoute = nav.rerouting || nav.offSince != null;
  return (
    <div className="overflow-hidden rounded-3xl shadow-float" aria-live="polite">
      <div className={cn('flex items-center gap-3 p-4 transition-colors', offRoute ? 'bg-card text-card-foreground' : 'bg-primary text-primary-foreground')}>
        {offRoute
          ? <LoaderCircle className="size-12 shrink-0 animate-spin" />
          : next && <TurnIcon kind={next.kind} className="size-14 shrink-0" />}
        <div className="min-w-0 flex-1">
          {offRoute
            ? <><div className="text-3xl font-semibold tracking-tight">Rerouting</div><div className="truncate text-sm font-medium opacity-70">{nav.error ?? 'Finding a way back from here'}</div></>
            : next ? <>
                <div className="num text-4xl leading-none font-semibold tracking-tighter">{showDist(pr!.toNext)}</div>
                <div className="mt-1 line-clamp-2 text-base leading-snug font-semibold">{next.kind === 'arrive' ? nav.dest.name : next.road || phrase(next)}</div>
                {next.kind !== 'arrive' && next.road && <div className="truncate text-xs font-medium opacity-70">{phrase({ ...next, road: '' })}</div>}
              </> : <div className="text-xl font-semibold">Waiting for GPS</div>}
        </div>
      </div>
      {!offRoute && then && pr && pr.toNext < 1500 && next?.kind !== 'arrive' && (
        <div className="flex items-center gap-2 bg-card px-4 py-2 text-sm text-card-foreground">
          <span className="text-muted-foreground">Then</span><TurnIcon kind={then.kind} className="size-5" /><span className="truncate font-medium">{then.kind === 'arrive' ? nav.dest.name : then.road || phrase(then)}</span>
        </div>
      )}
    </div>
  );
}

/* ---------- route preview, in the card under the thumb ---------- */
export function RoutePreview({ live, onStart, onDemo }: { live: boolean; onStart: () => void; onDemo: () => void }) {
  const nav = useNav();
  if (!nav) return null;
  const r = nav.route, gmaps = googleMapsUrl(nav.dest);
  const blocked = nav.code === 'no_key' || nav.code === 'quota';
  return (
    <div className="grid gap-3">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-muted"><MapPin className="size-5 text-primary" /></span>
        <div className="min-w-0 flex-1">
          <div className="truncate font-semibold">{nav.dest.name}</div>
          <div className="truncate text-xs text-muted-foreground">{nav.dest.label || `${nav.dest.lat.toFixed(5)}, ${nav.dest.lng.toFixed(5)}`}</div>
        </div>
        <button onClick={cancelNav} aria-label="Close route" className="-mt-1 -mr-1 grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-muted"><X className="size-5" /></button>
      </div>
      {nav.loading && <div className="flex items-center gap-2 rounded-2xl bg-muted p-4 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Finding the best route…</div>}
      {nav.error && !nav.loading && <p className="flex gap-2 rounded-xl bg-muted p-3 text-sm"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-brake" />{nav.error}</p>}
      {r && !nav.loading && (
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="num text-4xl leading-none font-semibold tracking-tighter">{dur(r.dur)}</div>
            <div className="num mt-1.5 text-sm text-muted-foreground">{km(r.dist)} {du()} · arrive {arriveAt(r.dur)}</div>
          </div>
          <button onClick={() => setAvoidHighways(!nav.avoidHighways)} aria-pressed={nav.avoidHighways}
            className={cn('h-9 rounded-full border px-3 text-xs font-medium transition-colors', nav.avoidHighways ? 'border-primary bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted')}>
            Avoid motorways
          </button>
        </div>
      )}
      {blocked
        ? <a href={gmaps} target="_blank" rel="noopener" className={cn(buttonVariants({ size: 'xl' }), 'w-full')}><ExternalLink />Open in Google Maps</a>
        : <Button size="xl" className="w-full" disabled={!r || nav.loading} onClick={onStart}><TurnIcon kind="straight" className="size-5" />{live ? 'Guide me' : 'Start'}</Button>}
      <div className="flex items-center justify-between gap-2">
        {!blocked && <a href={gmaps} target="_blank" rel="noopener" className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), '-ml-2')}><ExternalLink />Google Maps</a>}
        {!live && r && !nav.loading && <Button variant="ghost" size="sm" className="-mr-2 ml-auto" onClick={onDemo}>Try it as a demo</Button>}
      </div>
    </div>
  );
}

/* ---------- where to? ---------- */
type Pinned = { lat: number; lng: number; caption?: string };
/** Pins from the Places tab, read straight from this phone's storage (empty until that tab exists). */
function pinnedPlaces(): Dest[] {
  try {
    const list: Pinned[] = JSON.parse(localStorage.getItem('ridelog.places.v1') || '[]');
    return list.filter(p => typeof p.lat === 'number' && typeof p.lng === 'number').slice(0, 8).map(p => ({ name: p.caption?.trim() || 'Pinned place', label: 'Your pin', lat: p.lat, lng: p.lng }));
  } catch { return [] }
}

export function DestSearch({ onPick, onClose }: { onPick: (d: Dest) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<Dest[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus() }, []);
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) { setRes(null); setErr(null); setBusy(false); return }
    const ac = new AbortController(); setBusy(true);
    const t = setTimeout(() => {
      searchPlaces(text, lastPosition(), ac.signal).then(p => { setRes(p); setErr(null) }).catch(e => { if (!ac.signal.aborted) setErr(e.message) }).finally(() => { if (!ac.signal.aborted) setBusy(false) });
    }, 300);
    return () => { clearTimeout(t); ac.abort() };
  }, [q]);
  const recent = recentDests(), pins = pinnedPlaces();
  const Row = ({ d, icon }: { d: Dest; icon: React.ReactNode }) => (
    <li><button onClick={() => onPick(d)} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left hover:bg-muted">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">{icon}</span>
      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{d.name}</span>{d.label && <span className="block truncate text-xs text-muted-foreground">{d.label}</span>}</span>
    </button></li>
  );
  return (
    <div className="grid max-h-[min(70dvh,560px)] grid-rows-[auto_1fr] gap-2">
      <form className="flex items-center gap-2" onSubmit={e => { e.preventDefault(); if (res?.[0]) onPick(res[0]) }}>
        <button type="button" onClick={onClose} aria-label="Back" className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-muted"><ArrowLeft className="size-5" /></button>
        <label className="flex h-12 flex-1 items-center gap-2 rounded-2xl bg-muted px-3 focus-within:ring-2 focus-within:ring-ring/60">
          {busy ? <LoaderCircle className="size-4 shrink-0 animate-spin text-muted-foreground" /> : <Search className="size-4 shrink-0 text-muted-foreground" />}
          <input ref={input} value={q} onChange={e => setQ(e.target.value)} placeholder="Search a place or address" enterKeyHint="search" autoComplete="off"
            className="h-full w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted-foreground" aria-label="Where to?" />
          {q && <button type="button" onClick={() => setQ('')} aria-label="Clear" className="text-muted-foreground"><X className="size-4" /></button>}
        </label>
      </form>
      <div className="-mx-1 min-h-0 overflow-y-auto px-1">
        {err && <p className="flex gap-2 rounded-xl bg-muted p-3 text-sm"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-brake" />{err}</p>}
        {res && !res.length && !busy && <p className="p-3 text-sm text-muted-foreground">Nothing found for “{q.trim()}”. Try a town or street name, or long-press the map.</p>}
        {res ? <ul>{res.map((d, i) => <Row key={i} d={d} icon={<MapPin className="size-4" />} />)}</ul> : <>
          {pins.length > 0 && <><h3 className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">Pinned places</h3><ul>{pins.map((d, i) => <Row key={'p' + i} d={d} icon={<Pin className="size-4" />} />)}</ul></>}
          {recent.length > 0 && <><h3 className="px-2 pt-2 pb-1 text-xs font-medium text-muted-foreground">Recent</h3><ul>{recent.map((d, i) => <Row key={'r' + i} d={d} icon={<Clock className="size-4" />} />)}</ul></>}
          <p className="px-2 py-3 text-xs text-muted-foreground">Or press and hold anywhere on the map to drop a pin and route there.</p>
        </>}
      </div>
    </div>
  );
}
