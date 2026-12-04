import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { GitCompareArrows, ThumbsUp, Trophy } from 'lucide-react';
import { FollowingFeed } from '../components/social';
import { useRides } from '../lib/store';
import { useSession } from '../lib/auth';
import { du, dur, km, kmh, plural, su, when, type Ride } from '../lib/ride';
import { achievements, type Achievement } from '../lib/insights';
import { riderStats } from '../lib/stats';
import { RouteSketch, Tags } from '../components/bits';
import { Avatar } from '../components/Avatar';
import { buttonVariants } from '../components/ui/button';
import { cn } from '../lib/utils';
import SyncNote from './SyncNote';

/** The ride feed: newest first, one card per ride with its route, numbers and any personal bests. */
export default function Logbook() {
  const { list } = useRides();
  const { data } = useSession();
  const me = data?.user;
  const s = useMemo(() => riderStats(list), [list]);
  const wins = useMemo(() => new Map(list.map(r => [r.id, achievements(r, list)])), [list]);
  const weekRides = list.filter(r => !r.demo && r.start >= s.weeks[7].start).length;
  const [tab, setTab] = useState<'you' | 'following'>('you');
  return (
    <div className="mx-auto grid max-w-2xl gap-5 px-4 py-6 md:px-6 md:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-semibold">Rides</h1>
        {list.length > 1 && <Link to="/app/compare" className={buttonVariants({ variant: 'outline', size: 'sm' })}><GitCompareArrows />Compare</Link>}
      </div>

      {me && <div role="tablist" aria-label="Whose rides" className="grid grid-cols-2 rounded-full border bg-card p-1 text-sm font-medium">
        {(['you', 'following'] as const).map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn('rounded-full py-2 transition-colors', tab === t ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground')}>{t === 'you' ? 'You' : 'Following'}</button>)}
      </div>}

      {tab === 'following' && me ? <FollowingFeed /> : <>
      {list.length > 0 && <Link to="/app/progress" className="group grid grid-cols-3 rounded-2xl border bg-card p-4 transition-colors hover:bg-muted/60">
        <WeekStat n={km(s.thisWeek)} unit={du()} label="This week" lime />
        <WeekStat n={weekRides} label={weekRides === 1 ? 'ride' : 'rides'} />
        <WeekStat n={s.streak} label={s.streak === 1 ? 'week streak' : 'week streak'} />
        <span className="col-span-3 mt-3 flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">Your year, records and heatmap<span className="transition-transform group-hover:translate-x-0.5">→</span></span>
      </Link>}

      <SyncNote />
      {!list.length ? <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">No rides yet. Go to Ride and tap Start, or try the demo ride to see how it works.</div> :
        <ul className="grid gap-4">{list.map(r => (
          <li key={r.id}><FeedCard r={r} wins={wins.get(r.id) ?? []} who={me ? { name: me.name || 'You', image: me.image } : null} /></li>))}
        </ul>}
      </>}
    </div>
  );
}

const WeekStat = ({ n, unit, label, lime }: { n: React.ReactNode; unit?: string; label: string; lime?: boolean }) => (
  <div className="grid gap-0.5">
    <span className={cn('num text-2xl font-semibold leading-none', lime && 'text-primary')}>{n}{unit && <span className="ml-1 text-sm font-normal text-muted-foreground">{unit}</span>}</span>
    <span className="text-xs text-muted-foreground">{label}</span>
  </div>
);

function FeedCard({ r, wins, who }: { r: Ride; wins: Achievement[]; who: { name: string; image?: string | null } | null }) {
  const golds = wins.filter(w => w.medal === 1);
  return (
    <Link to={`/app/rides/${r.id}`} className="group block overflow-hidden rounded-2xl border bg-card transition-[transform,background-color] hover:bg-muted/40 active:scale-[.995]">
      <div className="flex items-center gap-3 px-4 pt-4">
        <Avatar src={who?.image} name={who?.name ?? 'Rider'} className="size-9 text-xs" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{who?.name ?? 'You'}</div>
          <div className="truncate text-xs text-muted-foreground">{when(r.start)}</div>
        </div>
        <Tags r={r} />
      </div>
      <h2 className="px-4 pt-3 text-xl font-semibold group-hover:underline group-hover:decoration-primary group-hover:underline-offset-4">{r.name}</h2>
      <div className="num grid grid-cols-3 gap-2 px-4 pt-3 pb-4">
        <Cell label="Distance" n={km(r.dist)} unit={du()} />
        <Cell label="Time" n={dur(r.moving)} />
        <Cell label="Avg speed" n={kmh(r.avg)} unit={su()} />
      </div>
      <RouteSketch ride={r} className="feed-map h-52 w-full sm:h-60" />
      <div className="flex items-center gap-3 border-t px-4 py-3 text-sm">
        <span className={cn('num flex shrink-0 items-center gap-1.5', r.brakes.length ? 'font-medium' : 'text-muted-foreground')}><i className={cn('size-2 rounded-full', r.brakes.length ? 'bg-primary' : 'bg-muted-foreground/50')} />{plural(r.brakes.length, 'hard brake')}</span>
        {!!r.kudos && <span className="num flex items-center gap-1 text-primary"><ThumbsUp className="size-3.5" />{r.kudos}</span>}
        {wins.length > 0 && <span className="ml-auto flex min-w-0 items-center gap-1.5">
          <Trophy className="size-4 shrink-0 text-primary" />
          <span className="truncate">{golds.length ? <><b className="font-semibold">{plural(golds.length, 'PR')}</b><span className="text-muted-foreground"> · {golds.map(w => w.what.toLowerCase()).join(', ')}</span></> : <span className="text-muted-foreground">{wins.map(w => `${w.medal === 2 ? '2nd' : '3rd'} best ${w.what.toLowerCase()}`).join(', ')}</span>}</span>
        </span>}
      </div>
    </Link>
  );
}

const Cell = ({ label, n, unit }: { label: string; n: React.ReactNode; unit?: string }) => (
  <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-lg font-semibold leading-tight">{n}{unit && <span className="ml-0.5 text-xs font-normal text-muted-foreground">{unit}</span>}</div></div>
);
