import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, GitCompareArrows, Pencil, Share2, Trash2 } from 'lucide-react';
import { rides, useRides } from '../lib/store';
import { clock, du, dur, headline, km, kmh, per10, su, when, type Ride } from '../lib/ride';
import { RideMap } from '../components/maps';
import { SpeedChart, Stat, Tags } from '../components/bits';
import { Button, buttonVariants } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { cn } from '../lib/utils';
import { Splits, BestEfforts } from '../components/insights';
import { KudosOnMyRide } from '../components/social';
import { ShareSheet } from '../components/ShareSheet';
import { WeatherRow } from '../components/WeatherRow';

export default function RideDetail() {
  const { id = '' } = useParams();
  const { list } = useRides();
  const nav = useNavigate();
  const r = list.find(x => x.id === id);
  const [full, setFull] = useState<Ride | undefined>(r?.pts ? r : undefined);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [ghost, setGhost] = useState<[number, number] | null>(null);
  const [focus, setFocus] = useState<{ lat: number; lng: number; n: number } | null>(null);
  const [name, setName] = useState(r?.name ?? '');
  const [editing, setEditing] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [askedWeather, setAskedWeather] = useState(false);
  useEffect(() => { setName(r?.name ?? ''); setGhost(null); setConfirmDel(false); setEditing(false) }, [id]);
  // rides recorded before weather was saved get it looked up once, the first time they're opened
  useEffect(() => { if (r && !r.weather) { setAskedWeather(true); rides.weather(r.id).finally(() => setAskedWeather(false)) } }, [id]);
  useEffect(() => {
    if (!r) return; if (r.pts) { setFull(r); return }
    setFull(undefined); setLoadErr(null);
    rides.full(id).then(x => setFull(x?.pts ? { ...x } : undefined)).catch(e => setLoadErr(e.message));
  }, [id, r?.pts]);
  if (!r) return <div className="mx-auto max-w-3xl px-4 py-10"><p>That ride isn’t in this logbook.</p><Link to="/app/rides" className={cn(buttonVariants({ variant: 'outline' }), 'mt-4')}>Back to rides</Link></div>;
  const view = full ?? r;
  const i = list.indexOf(r), prev = list[i + 1] ?? list[i - 1];
  const fly = (b: { lat: number; lng: number }) => setFocus({ lat: b.lat, lng: b.lng, n: Date.now() });
  return (
    <div className="md:grid md:h-full md:grid-cols-[minmax(0,1fr)_440px] lg:grid-cols-[minmax(0,1fr)_480px]">
      <div className="relative h-[46dvh] md:sticky md:top-0 md:h-full">
        {full ? <RideMap ride={full} ghost={ghost} focus={focus} padding={48} /> : <div className="map grid place-items-center"><p className="text-sm text-muted-foreground">{loadErr ?? 'Loading the route…'}</p></div>}
        <Link to="/app/rides" aria-label="Back to rides" className={cn(buttonVariants({ variant: 'outline', size: 'icon' }), 'absolute top-3 left-3 rounded-full shadow-float')}><ArrowLeft /></Link>
        <div className="absolute bottom-3 left-3 flex gap-3 rounded-full bg-card px-3 py-1.5 text-xs shadow-float">
          <span className="flex items-center gap-1.5"><i className="h-1.5 w-4 rounded-full bg-r1" />Slow</span>
          <span className="flex items-center gap-1.5"><i className="h-1.5 w-4 rounded-full bg-r2" />Cruising</span>
          <span className="flex items-center gap-1.5"><i className="h-1.5 w-4 rounded-full bg-r3" />Fastest</span>
        </div>
      </div>

      <div className="grid content-start gap-5 px-4 py-5 md:overflow-y-auto md:px-6 md:py-8">
        <div>
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 pt-2 text-sm text-muted-foreground">{when(r.start)}<Tags r={r} /></div>
            <Button className="shrink-0 rounded-full" onClick={() => setSharing(true)}><Share2 />Share</Button>
          </div>
          {editing
            ? <form className="mt-2 flex gap-2" onSubmit={e => { e.preventDefault(); const n = name.trim().slice(0, 60) || 'Ride'; setName(n); rides.rename(r.id, n); setEditing(false) }}>
                <Input aria-label="Ride name" value={name} maxLength={60} autoFocus onChange={e => setName(e.target.value)} />
                <Button type="submit">Save</Button>
              </form>
            : <button className="group mt-1 flex items-center gap-2 text-left" onClick={() => setEditing(true)}><h1 className="text-2xl font-semibold">{r.name}</h1><Pencil className="size-4 text-muted-foreground opacity-60 group-hover:opacity-100" /><span className="sr-only">Rename</span></button>}
          <p className="num mt-2 text-muted-foreground">{headline(r)}</p>
        </div>

        {!!r.kudos && <KudosOnMyRide id={r.id} count={r.kudos} />}

        <Card className="grid grid-cols-2 gap-y-4 p-4 sm:grid-cols-3 [&>*]:px-1">
          <Stat n={km(view.dist)} unit={du()} label="Distance" />
          <Stat n={dur(view.moving)} label="Riding time" />
          <Stat n={clock(view.elapsed)} label="With stops" />
          <Stat n={kmh(view.avg)} unit={su()} label="Average" />
          <Stat n={kmh(view.max)} unit={su()} label="Top speed" />
          <Stat n={per10(view).toFixed(1)} label={`Brakes per 10 ${du()}`} />
        </Card>

        <WeatherRow w={r.weather} loading={askedWeather} />

        {full && <Card className="p-4">
          <div className="mb-2 flex items-baseline justify-between gap-2"><h2 className="font-semibold">Speed</h2><span className="text-xs text-muted-foreground">Drag to follow the ride on the map</span></div>
          <SpeedChart ride={full} onScrub={p => p && setGhost([p[0], p[1]])} />
        </Card>}

        {full && <BestEfforts ride={full} all={list} />}
        {full && <Splits ride={full} />}

        <section>
          <h2 className="mb-2 flex items-center gap-2 font-semibold">Hard brakes <span className="num rounded-full bg-brake/10 px-2 text-sm text-brake">{view.brakes.length}</span></h2>
          {view.brakes.length ? <Card className="divide-y overflow-hidden">{view.brakes.map((b, i) => (
            <button key={i} onClick={() => fly(b)} className="flex w-full items-center gap-3 p-3 text-left transition-colors hover:bg-muted/60">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brake text-xs font-semibold text-primary-foreground">{i + 1}</span>
              <span className="min-w-0 flex-1"><span className="num block font-medium">{kmh(b.from)} to {kmh(b.to)} {su()}</span><span className="block text-xs text-muted-foreground">{clock(b.s)} into the ride{b.jolt ? ', phone felt a jolt' : ''}</span></span>
              <span className="num text-lg font-semibold">{b.g.toFixed(2)}<span className="ml-0.5 text-xs font-normal text-muted-foreground">g</span></span>
            </button>))}</Card>
            : <p className="text-sm text-muted-foreground">None on this ride. Smooth riding.</p>}
          {view.brakes.length > 0 && <p className="mt-2 text-xs text-muted-foreground">Tap one to fly to it on the map.</p>}
        </section>

        <div className="flex flex-wrap gap-2 border-t pt-5">
          {prev && <Link to={`/app/compare?a=${r.id}&b=${prev.id}`} className={buttonVariants({ variant: 'outline' })}><GitCompareArrows />Compare with {i + 1 < list.length ? 'previous' : 'next'} ride</Link>}
          {!confirmDel
            ? <Button variant="ghost" className="text-brake" onClick={() => setConfirmDel(true)}><Trash2 />Delete</Button>
            : <div className="flex w-full flex-wrap items-center gap-2 rounded-2xl bg-brake/10 p-3 text-sm"><span className="flex-1">Delete this ride for good?</span>
                <Button variant="destructive" size="sm" onClick={async () => { await rides.remove(r.id); nav('/app/rides') }}>Delete ride</Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmDel(false)}>Keep it</Button></div>}
        </div>
      </div>
      {sharing && <ShareSheet ride={{ ...view, weather: r.weather }} onClose={() => setSharing(false)} />}
    </div>
  );
}
