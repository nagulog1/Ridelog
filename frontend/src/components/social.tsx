import { useEffect, useState } from 'react';
import { ThumbsUp } from 'lucide-react';
import { social, type FeedRide, type Rider } from '../lib/social';
import { du, dur, km, kmh, plural, su, when } from '../lib/ride';
import { RouteSketch } from './bits';
import { Avatar } from './Avatar';
import { cn } from '../lib/utils';

/** Kudos button: lime when you've given it. Optimistic, rolls back if the server says no. */
export function KudosButton({ ride, onChange }: { ride: FeedRide; onChange: (r: FeedRide) => void }) {
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    if (busy) return; setBusy(true);
    const on = !ride.kudoed, next = { ...ride, kudoed: on, kudos: ride.kudos + (on ? 1 : -1) };
    onChange(next);
    try { await social.kudos(ride.id, on) } catch { onChange(ride) } finally { setBusy(false) }
  };
  return (
    <button onClick={toggle} aria-pressed={ride.kudoed} aria-label={ride.kudoed ? 'Take back kudos' : 'Give kudos'}
      className={cn('kudos-btn num flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors', ride.kudoed ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}>
      <ThumbsUp className={cn('size-4', ride.kudoed && 'kudos-pop')} />{ride.kudos > 0 ? ride.kudos : 'Kudos'}
    </button>
  );
}

export function FriendCard({ r, onChange }: { r: FeedRide; onChange: (r: FeedRide) => void }) {
  return (
    <article className="overflow-hidden rounded-2xl border bg-card">
      <div className="flex items-center gap-3 px-4 pt-4">
        <Avatar src={r.rider.image} name={r.rider.name} className="size-9 text-xs" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{r.rider.name}{r.rider.username && <span className="ml-1.5 font-normal text-muted-foreground">@{r.rider.username}</span>}</div>
          <div className="truncate text-xs text-muted-foreground">{when(r.start)}</div>
        </div>
      </div>
      <h2 className="px-4 pt-3 text-xl font-semibold">{r.name}</h2>
      <div className="num grid grid-cols-3 gap-2 px-4 pt-3 pb-4">
        <Cell label="Distance" n={km(r.dist)} unit={du()} />
        <Cell label="Time" n={dur(r.moving)} />
        <Cell label="Avg speed" n={kmh(r.avg)} unit={su()} />
      </div>
      <RouteSketch ride={r} className="feed-map h-52 w-full sm:h-60" />
      <div className="flex items-center gap-3 border-t px-4 py-3 text-sm">
        <span className={cn('num flex items-center gap-1.5', r.brakes.length ? 'font-medium' : 'text-muted-foreground')}><i className={cn('size-2 rounded-full', r.brakes.length ? 'bg-primary' : 'bg-muted-foreground/50')} />{plural(r.brakes.length, 'hard brake')}</span>
        <span className="ml-auto"><KudosButton ride={r} onChange={onChange} /></span>
      </div>
    </article>
  );
}
const Cell = ({ label, n, unit }: { label: string; n: React.ReactNode; unit?: string }) => (
  <div><div className="text-xs text-muted-foreground">{label}</div><div className="text-lg font-semibold leading-tight">{n}{unit && <span className="ml-0.5 text-xs font-normal text-muted-foreground">{unit}</span>}</div></div>
);

/** On your own ride: who gave kudos. */
export function KudosOnMyRide({ id, count }: { id: string; count: number }) {
  const [who, setWho] = useState<Rider[] | null>(null);
  useEffect(() => { if (count) social.whoKudoed(id).then(setWho).catch(() => {}) }, [id, count]);
  if (!count) return null;
  return (
    <div className="flex items-center gap-3 rounded-2xl border bg-card p-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><ThumbsUp className="size-4" /></span>
      <div className="flex -space-x-2">{(who ?? []).slice(0, 5).map((r, i) => <Avatar key={i} src={r.image} name={r.name} className="size-7 text-[10px] ring-2 ring-card" />)}</div>
      <p className="min-w-0 flex-1 truncate text-sm"><b className="font-semibold">{count} kudos</b>{who?.length ? <span className="text-muted-foreground"> from {who.slice(0, 2).map(r => r.name).join(', ')}{who.length > 2 ? ` and ${who.length - 2} more` : ''}</span> : null}</p>
    </div>
  );
}
