import { useSearchParams, Link } from 'react-router-dom';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { useRides } from '../lib/store';
import { distNum, du, dur, per10, speedNum, su, when, type Ride } from '../lib/ride';
import { RouteSketch } from '../components/bits';
import { Card } from '../components/ui/card';
import { buttonVariants } from '../components/ui/button';
import { cn } from '../lib/utils';

const rows: { label: string; f: (r: Ride) => number; fmt: (v: number) => string; better: 1 | -1 | 0 }[] = [
  { label: 'Distance', f: r => distNum(r.dist), fmt: v => v.toFixed(1) + ' ' + du(), better: 0 },
  { label: 'Riding time', f: r => r.moving, fmt: v => dur(v), better: 0 },
  { label: 'Average speed', f: r => speedNum(r.avg), fmt: v => Math.round(v) + ' ' + su(), better: 1 },
  { label: 'Top speed', f: r => speedNum(r.max), fmt: v => Math.round(v) + ' ' + su(), better: 0 },
  { label: 'Hard brakes', f: r => r.brakes.length, fmt: v => String(v), better: -1 },
  { get label() { return 'Hard brakes per 10 ' + du() }, f: per10, fmt: v => v.toFixed(1), better: -1 },
];

/** Two rides side by side. Defaults to your last two; either side can be switched. */
export default function Compare() {
  const { list } = useRides();
  const [params, setParams] = useSearchParams();
  const pick = (k: 'a' | 'b', i: number) => { const id = params.get(k); return list.find(r => r.id === id) ?? list[i] };
  const a = pick('a', 0), b = pick('b', 1);
  const set = (k: 'a' | 'b', id: string) => { const p = new URLSearchParams(params); p.set(k, id); setParams(p, { replace: true }) };
  if (list.length < 2) return (
    <div className="mx-auto max-w-3xl px-4 py-10 md:px-6"><h1 className="text-3xl font-semibold">Compare</h1>
      <p className="mt-3 text-muted-foreground">You need two rides to compare. Record another one, or try the demo ride.</p>
      <Link to="/app" className={cn(buttonVariants(), 'mt-5')}>Go to Ride</Link></div>
  );
  return (
    <div className="mx-auto grid max-w-3xl gap-5 px-4 py-6 md:px-6 md:py-10">
      <h1 className="text-3xl font-semibold">Compare</h1>
      <div className="grid grid-cols-2 gap-3">
        {([['a', a, 'bg-r2'], ['b', b, 'bg-r1']] as const).map(([k, r, dot]) => (
          <Card key={k} className="grid gap-2 p-3">
            <RouteSketch ride={r} className="aspect-[4/3] w-full rounded-xl" />
            <label className="grid gap-1 text-xs text-muted-foreground"><span className="flex items-center gap-1.5"><i className={cn('size-2.5 rounded-full', dot)} />{k === 'a' ? 'First ride' : 'Second ride'}</span>
              <select value={r.id} onChange={e => set(k, e.target.value)} className="h-10 w-full rounded-xl border border-input bg-card px-2 text-sm font-medium text-foreground">
                {list.map(x => <option key={x.id} value={x.id}>{x.name}, {when(x.start)}</option>)}
              </select>
            </label>
          </Card>
        ))}
      </div>
      <Card className="divide-y">
        {rows.map(({ label, f, fmt, better }) => {
          const va = f(a), vb = f(b), mx = Math.max(va, vb, 1e-9), same = Math.abs(va - vb) < 1e-9 || a.id === b.id;
          const aWins = !same && better !== 0 && (better > 0 ? va > vb : va < vb);
          const bWins = !same && better !== 0 && !aWins;
          return (
            <div key={label} className="grid gap-2 p-4 sm:grid-cols-[180px_1fr] sm:items-center">
              <div className="text-sm font-medium">{label}</div>
              <div className="grid gap-1.5">
                {([[va, 'bg-r2', aWins], [vb, 'bg-r1', bWins]] as const).map(([v, c, win], i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="h-2.5 flex-1 rounded-full bg-muted"><div className={cn('h-full rounded-full', c)} style={{ width: `${Math.max(2, v / mx * 100)}%` }} /></div>
                    <span className={cn('num w-24 text-right text-sm', win && 'font-semibold')}>{fmt(v)}{win && (better > 0 ? <ArrowUp className="ml-1 inline size-3.5 text-primary" /> : <ArrowDown className="ml-1 inline size-3.5 text-primary" />)}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </Card>
      <p className="text-xs text-muted-foreground">Arrows mark the better ride on that line. Distance, time and top speed have no better side.</p>
    </div>
  );
}
