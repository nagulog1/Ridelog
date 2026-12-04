import { Link } from 'react-router-dom';
import { Award, Bird, Flame, Moon, Mountain, Route, Sparkles, Target, Trophy, Waves } from 'lucide-react';
import { clock, distNum, du, kmh, su, type Ride } from '../lib/ride';
import { achievements, efforts, effortDists, effortLabel, pace, splits, type Badge, type Medal as M } from '../lib/insights';
import { Card } from './ui/card';
import { cn } from '../lib/utils';

/** 1 = personal best (lime), 2 = second (white), 3 = third (outline). */
export const Medal = ({ m, className }: { m: M; className?: string }) => (
  <span title={m === 1 ? 'Personal best' : m === 2 ? '2nd best' : '3rd best'} className={cn('num grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold',
    m === 1 ? 'bg-primary text-primary-foreground' : m === 2 ? 'bg-foreground text-background' : 'border border-foreground/60 text-foreground', className)}>
    {m === 1 ? <Trophy className="size-3.5" /> : m}
  </span>
);

/** Fastest stretch of each distance inside this ride, with medals against your earlier rides. */
export function BestEfforts({ ride, all }: { ride: Ride; all: Ride[] }) {
  const e = efforts(ride), wins = achievements(ride, all);
  const rows = effortDists().filter(D => e[D]);
  if (!rows.length) return null;
  const medal = (D: number) => wins.find(w => w.what === `${effortLabel(D)} effort`)?.medal;
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2"><h2 className="font-semibold">Best efforts</h2><span className="text-xs text-muted-foreground">Fastest stretch in this ride</span></div>
      <ul className="divide-y">{rows.map(D => {
        const m = medal(D);
        return <li key={D} className="num flex items-center gap-3 py-2.5">
          <span className="w-16 font-medium">{effortLabel(D)}</span>
          <span className="flex-1 text-lg font-semibold">{clock(e[D])}</span>
          <span className="text-sm text-muted-foreground">{kmh(D / e[D] * 3.6)} {su()}</span>
          {m ? <Medal m={m} /> : <span className="size-6" />}
        </li>;
      })}</ul>
      {wins.some(w => w.medal === 1) && <p className="mt-2 text-xs text-muted-foreground">The lime trophy marks a new personal best at the time of this ride.</p>}
    </Card>
  );
}

/** Per-km (or per-mile) splits, with a bar for speed so the fast and slow stretches jump out. */
export function Splits({ ride }: { ride: Ride }) {
  const sp = splits(ride);
  if (sp.length < 2) return null;
  const fast = Math.max(...sp.map(s => s.kmh)), slow = Math.min(...sp.map(s => s.kmh));
  return (
    <Card className="p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2"><h2 className="font-semibold">Splits</h2><span className="text-xs text-muted-foreground">Every {du()}</span></div>
      <div className="num grid grid-cols-[2.5rem_3.5rem_1fr_2.5rem] items-center gap-x-3 gap-y-1.5 text-sm">
        <span className="text-xs text-muted-foreground">{du()}</span><span className="text-xs text-muted-foreground">Pace</span><span className="text-xs text-muted-foreground">Speed</span><span className="text-right text-xs text-muted-foreground">Brakes</span>
        {sp.map(s => {
          const top = s.kmh === fast;
          return [
            <span key={s.n + 'n'} className="font-medium">{s.partial ? distNum(s.len).toFixed(1) : s.n}</span>,
            <span key={s.n + 'p'}>{pace(s.secs, s.len)}</span>,
            <span key={s.n + 'b'} className="flex items-center gap-2">
              <span className="h-5 flex-1 overflow-hidden rounded-md bg-muted"><span className={cn('block h-full rounded-md', top ? 'bg-primary' : 'bg-foreground/35')} style={{ width: `${18 + 82 * (s.kmh - slow) / ((fast - slow) || 1)}%` }} /></span>
              <span className={cn('w-8 text-right', top && 'font-semibold text-primary')}>{kmh(s.kmh)}</span>
            </span>,
            <span key={s.n + 'k'} className={cn('text-right', s.brakes ? 'font-semibold text-primary' : 'text-muted-foreground')}>{s.brakes || '–'}</span>,
          ];
        })}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Pace is minutes per {du()}. Speed in {su()}; the fastest split is lime.</p>
    </Card>
  );
}

const icons: Record<string, typeof Award> = { first: Sparkles, ten: Route, fifty: Route, d100: Target, d1000: Award, long: Mountain, smooth: Waves, streak: Flame, early: Bird, night: Moon };
export function BadgeGrid({ list }: { list: Badge[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">{list.map(b => {
      const I = icons[b.id] ?? Award;
      return <li key={b.id} className={cn('flex items-center gap-3 rounded-2xl border p-3', b.got ? 'bg-card' : 'border-dashed')}>
        <span className="relative grid size-11 shrink-0 place-items-center">
          <svg viewBox="0 0 44 44" className="absolute inset-0 -rotate-90" aria-hidden="true">
            <circle cx="22" cy="22" r="19" fill="none" stroke="var(--muted)" strokeWidth="3" />
            <circle cx="22" cy="22" r="19" fill="none" stroke={b.got ? 'var(--primary)' : 'var(--muted-foreground)'} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${b.progress * 119.4} 200`} />
          </svg>
          <I className={cn('size-5', b.got ? 'text-primary' : 'text-muted-foreground')} />
        </span>
        <span className="min-w-0">
          <span className={cn('block truncate text-sm font-medium', !b.got && 'text-muted-foreground')}>{b.name}</span>
          <span className="block text-xs leading-snug text-muted-foreground">{b.got ? 'Earned' : b.how}</span>
        </span>
      </li>;
    })}</ul>
  );
}

const MONTHS = Array.from({ length: 12 }, (_, m) => new Date(2000, m, 1).toLocaleDateString(undefined, { month: 'narrow' }));
export function MonthBars({ months }: { months: { m: number; dist: number; future: boolean }[] }) {
  const max = Math.max(1, ...months.map(m => m.dist)), now = new Date().getMonth();
  return (
    <div>
      <div className="flex h-32 items-end gap-1.5" role="img" aria-label={`Distance per month this year, in ${du()}`}>
        {months.map(m => <div key={m.m} className="group relative flex h-full flex-1 items-end">
          <div className={cn('w-full rounded-t-md transition-colors', m.m === now ? 'bg-primary' : m.future ? 'bg-muted/60' : 'bg-foreground/30 group-hover:bg-foreground/60')} style={{ height: m.dist ? `${Math.max(4, m.dist / max * 100)}%` : '3px' }} />
          {m.dist > 0 && <span className="num pointer-events-none absolute -top-5 left-1/2 hidden -translate-x-1/2 text-[11px] font-medium group-hover:block">{distNum(m.dist).toFixed(0)}</span>}
        </div>)}
      </div>
      <div className="mt-1.5 flex gap-1.5 text-center text-[11px] text-muted-foreground">{MONTHS.map((l, i) => <span key={i} className={cn('flex-1', i === now && 'font-semibold text-foreground')}>{l}</span>)}</div>
    </div>
  );
}

/** A year of days: brighter lime for longer days on the bike. */
export function ActivityCalendar({ weeks }: { weeks: { t: number; dist: number; future: boolean }[][] }) {
  const max = Math.max(1, ...weeks.flat().map(d => d.dist));
  return (
    <div className="overflow-x-auto pb-1">
      <div className="grid min-w-[560px] grid-flow-col grid-rows-7 gap-[3px]" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
        {weeks.flatMap((w, i) => w.map((d, j) => <span key={`${i}-${j}`} className="cal-cell" title={d.dist ? `${new Date(d.t).toLocaleDateString()}: ${distNum(d.dist).toFixed(1)} ${du()}` : undefined}
          style={d.future ? { opacity: 0 } : d.dist ? { background: `color-mix(in srgb, var(--primary) ${30 + 70 * Math.sqrt(d.dist / max)}%, var(--muted))` } : undefined} />))}
      </div>
    </div>
  );
}

export const RideLink = ({ r, children }: { r: Ride; children: React.ReactNode }) => <Link to={`/app/rides/${r.id}`} className="underline decoration-border underline-offset-4 hover:decoration-primary">{children}</Link>;
