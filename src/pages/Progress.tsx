import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useRides } from '../lib/store';
import { clock, distNum, du, dur, km, kmh, su } from '../lib/ride';
import { badges, effortLabel, records, year } from '../lib/insights';
import { HeatMap } from '../components/maps';
import { ActivityCalendar, BadgeGrid, MonthBars, RideLink } from '../components/insights';
import { Card } from '../components/ui/card';

/** Your year on the bike: totals, a calendar of ride days, the heatmap, all-time records and badges. */
export default function Progress() {
  const { list } = useRides();
  const counted = useMemo(() => list.filter(r => !r.demo), [list]);
  const y = useMemo(() => year(list), [list]);
  const rec = useMemo(() => records(list), [list]);
  const bs = useMemo(() => badges(list), [list]);
  if (!counted.length) return <div className="mx-auto max-w-2xl px-4 py-10"><h1 className="text-3xl font-semibold">Progress</h1><p className="mt-4 rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">Your year, records and badges fill in after your first ride. <Link to="/app" className="font-medium text-foreground underline underline-offset-4">Start one</Link></p></div>;
  const diff = y.dist - y.lastDist;
  const got = bs.filter(b => b.got).length;
  return (
    <div className="mx-auto grid max-w-3xl gap-8 px-4 py-6 md:px-6 md:py-10">
      <section>
        <p className="text-sm text-muted-foreground">{y.y} so far</p>
        <h1 className="num mt-1 text-6xl font-semibold leading-none tracking-tight sm:text-7xl">{distNum(y.dist).toFixed(distNum(y.dist) < 100 ? 1 : 0)}<span className="ml-2 text-2xl font-normal text-muted-foreground">{du()}</span></h1>
        <p className="num mt-3 text-muted-foreground">{y.count} {y.count === 1 ? 'ride' : 'rides'}, {dur(y.moving)} in the saddle{y.lastDist > 0 && <>, <span className={diff >= 0 ? 'text-primary' : ''}>{diff >= 0 ? '+' : '−'}{km(Math.abs(diff))} {du()}</span> on this time last year</>}.</p>
        <Card className="mt-5 p-4 pt-7"><MonthBars months={y.months} /></Card>
      </section>

      <section>
        <div className="mb-3 flex items-baseline justify-between gap-2"><h2 className="text-lg font-semibold">Ride days</h2><span className="num text-sm text-muted-foreground">{y.activeDays} in the last year</span></div>
        <Card className="p-4"><ActivityCalendar weeks={y.weeks} /></Card>
      </section>

      <section>
        <div className="mb-3 flex items-baseline justify-between gap-2"><h2 className="text-lg font-semibold">Heatmap</h2><span className="text-sm text-muted-foreground">The streets you ride most glow brightest</span></div>
        <div className="h-80 overflow-hidden rounded-2xl border sm:h-96"><HeatMap rides={counted} /></div>
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">Personal records</h2>
        <Card className="divide-y">
          {rec.efforts.filter(e => e.best).map(e => <Row key={e.D} label={`Fastest ${effortLabel(e.D)}`} value={clock(e.best!.v)} sub={<>{kmh(e.D / e.best!.v * 3.6)} {su()} on <RideLink r={e.best!.ride}>{e.best!.ride.name}</RideLink></>} />)}
          {rec.longest && <Row label="Longest ride" value={`${km(rec.longest.v)} ${du()}`} sub={<RideLink r={rec.longest.ride}>{rec.longest.ride.name}</RideLink>} />}
          {rec.longestTime && <Row label="Most time riding" value={dur(rec.longestTime.v)} sub={<RideLink r={rec.longestTime.ride}>{rec.longestTime.ride.name}</RideLink>} />}
          {rec.fastest && <Row label="Top speed" value={`${kmh(rec.fastest.v)} ${su()}`} sub={<RideLink r={rec.fastest.ride}>{rec.fastest.ride.name}</RideLink>} />}
          {rec.smoothest && <Row label="Smoothest ride" value={rec.smoothest.ride.brakes.length ? `${rec.smoothest.v.toFixed(1)} per 10 ${du()}` : 'No hard brakes'} sub={<><RideLink r={rec.smoothest.ride}>{rec.smoothest.ride.name}</RideLink></>} />}
        </Card>
      </section>

      <section>
        <div className="mb-3 flex items-baseline justify-between gap-2"><h2 className="text-lg font-semibold">Badges</h2><span className="num text-sm text-muted-foreground">{got} of {bs.length}</span></div>
        <BadgeGrid list={bs} />
      </section>
    </div>
  );
}

const Row = ({ label, value, sub }: { label: string; value: string; sub: React.ReactNode }) => (
  <div className="flex items-center justify-between gap-4 p-4">
    <div className="min-w-0"><div className="font-medium">{label}</div><div className="truncate text-xs text-muted-foreground">{sub}</div></div>
    <div className="num shrink-0 text-lg font-semibold">{value}</div>
  </div>
);
