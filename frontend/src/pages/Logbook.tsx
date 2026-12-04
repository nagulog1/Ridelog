import { Link } from 'react-router-dom';
import { ChevronRight, GitCompareArrows } from 'lucide-react';
import { useRides } from '../lib/store';
import { du, dur, km, kmh, plural, su, when } from '../lib/ride';
import { RouteSketch, Tags } from '../components/bits';
import { Badge } from '../components/ui/badge';
import { buttonVariants } from '../components/ui/button';
import SyncNote from './SyncNote';

export default function Logbook() {
  const { list } = useRides();
  const tot = list.reduce((a, r) => a + r.dist, 0), brakes = list.reduce((a, r) => a + r.brakes.length, 0);
  return (
    <div className="mx-auto grid max-w-3xl gap-5 px-4 py-6 md:px-6 md:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold">Rides</h1>
          {list.length > 0 && <p className="num mt-1 text-sm text-muted-foreground">{plural(list.length, 'ride')}, {km(tot)} {du()}, {plural(brakes, 'hard brake')} in total</p>}
        </div>
        {list.length > 1 && <Link to="/app/compare" className={buttonVariants({ variant: 'outline' })}><GitCompareArrows />Compare last two</Link>}
      </div>
      <SyncNote />
      {!list.length ? <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">No rides yet. Go to Ride and tap Start, or try the demo ride to see how it works.</div> :
        <ul className="overflow-hidden rounded-2xl border bg-card">{list.map(r => (
          <li key={r.id} className="border-b last:border-b-0">
            <Link to={`/app/rides/${r.id}`} className="flex items-center gap-4 p-3 transition-colors hover:bg-muted/60 sm:p-4">
              <RouteSketch ride={r} className="size-16 shrink-0 rounded-xl sm:size-20" />
              <div className="grid min-w-0 flex-1 gap-1">
                <div className="flex flex-wrap items-center gap-2"><span className="truncate font-medium">{r.name}</span><Tags r={r} /></div>
                <div className="truncate text-xs text-muted-foreground">{when(r.start)}</div>
                <div className="num flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span><b className="font-semibold">{km(r.dist)}</b> {du()}</span>
                  <span>{dur(r.moving)}</span>
                  <span>top {kmh(r.max)} {su()}</span>
                  <Badge variant={r.brakes.length ? 'brake' : 'calm'}>{plural(r.brakes.length, 'hard brake')}</Badge>
                </div>
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </Link>
          </li>))}
        </ul>}
    </div>
  );
}
