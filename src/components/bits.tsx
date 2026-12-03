import { useEffect, useRef, useState, type ReactNode } from 'react';
import { clock, kmh, outline, type Ride } from '../lib/ride';
import { Badge } from './ui/badge';
import { cn } from '../lib/utils';

export const Stat = ({ n, unit, label, tone, className }: { n: ReactNode; unit?: string; label: string; tone?: 'brake'; className?: string }) => (
  <div className={className}>
    <div className="text-xs text-muted-foreground">{label}</div>
    <div className={cn('num text-xl font-semibold leading-tight', tone === 'brake' && 'text-brake')}>{n}{unit && <span className="ml-0.5 text-sm font-normal text-muted-foreground">{unit}</span>}</div>
  </div>
);

export const Tags = ({ r }: { r: Ride }) => <>
  {r.sample && <Badge>Sample</Badge>}
  {r.demo && <Badge>Demo</Badge>}
  {r.synced === false && r.owner && <Badge variant="outline">Not uploaded yet</Badge>}
</>;

function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null); const [s, setS] = useState({ w: 0, h: 0 });
  useEffect(() => { const el = ref.current!; const ro = new ResizeObserver(() => setS({ w: el.clientWidth, h: el.clientHeight })); ro.observe(el); return () => ro.disconnect() }, []);
  return [ref, s] as const;
}

/** A tile-free drawing of the route, for list rows and cards. */
export function RouteSketch({ ride, className }: { ride: Ride; className?: string }) {
  const [ref, { w: W, h: H }] = useSize<HTMLDivElement>();
  const pts = outline(ride);
  let body = null;
  if (W && H && pts.length > 1) {
    const big = W > 200, pad = big ? 22 : 9, k = Math.cos(pts[0][0] * Math.PI / 180);
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (const p of pts) { a = Math.min(a, p[1] * k); b = Math.max(b, p[1] * k); c = Math.min(c, p[0]); d = Math.max(d, p[0]) }
    const sc = Math.min((W - 2 * pad) / Math.max(b - a, 1e-9), (H - 2 * pad) / Math.max(d - c, 1e-9));
    const ox = (W - (b - a) * sc) / 2, oy = (H - (d - c) * sc) / 2;
    const X = (p: number[]) => ox + (p[1] * k - a) * sc, Y = (p: number[]) => H - oy - (p[0] - c) * sc;
    const step = Math.max(1, Math.floor(pts.length / 400));
    let path = ''; for (let i = 0; i < pts.length; i += step) path += (i ? 'L' : 'M') + X(pts[i]).toFixed(1) + ' ' + Y(pts[i]).toFixed(1);
    const f = pts[0], l = pts[pts.length - 1];
    body = <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <path d={path} fill="none" stroke="var(--r2)" strokeWidth={big ? 4 : 2.4} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={X(f)} cy={Y(f)} r={big ? 6 : 3.5} fill="var(--card)" stroke="var(--rec)" strokeWidth={big ? 3 : 2} />
      <circle cx={X(l)} cy={Y(l)} r={big ? 5 : 3} fill="var(--foreground)" />
      {ride.brakes.map((q, i) => <circle key={i} cx={X([q.lat, q.lng])} cy={Y([q.lat, q.lng])} r={big ? 6 : 3.5} fill="var(--brake)" stroke="var(--card)" strokeWidth={1.5} />)}
    </svg>;
  }
  return <div className={cn('bg-muted', className)} ref={ref}>{body}</div>;
}

/** Speed over time. Drag across it and onScrub reports the point under your finger. */
export function SpeedChart({ ride, onScrub }: { ride: Ride; onScrub: (p: [number, number, number, number] | null) => void }) {
  const [ref, { w: W, h: H }] = useSize<HTMLDivElement>();
  const [cur, setCur] = useState<{ x: number; p: [number, number, number, number] } | null>(null);
  const pts = ride.pts ?? [];
  const ml = 30, mr = 8, mt = 22, mb = 24, T = pts.length ? pts[pts.length - 1][2] || 1 : 1;
  const top = Math.max(20, Math.ceil(ride.max / 20) * 20);
  const X = (t: number) => ml + (W - ml - mr) * t / T, Y = (k: number) => mt + (H - mt - mb) * (1 - k / top);
  const scrub = (e: React.PointerEvent) => {
    if (!pts.length) return;
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const t = Math.max(0, Math.min(T, (e.clientX - b.left - ml) / (b.width - ml - mr) * T));
    let lo = 0, hi = pts.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (pts[m][2] < t) lo = m; else hi = m }
    setCur({ x: e.clientX - b.left, p: pts[hi] }); onScrub(pts[hi]);
  };
  let svg = null;
  if (W && H && pts.length > 1) {
    const step = Math.max(1, Math.floor(pts.length / (W / 2)));
    let line = ''; for (let i = 0; i < pts.length; i += step) line += `${i ? 'L' : 'M'}${X(pts[i][2]).toFixed(1)} ${Y(pts[i][3]).toFixed(1)}`;
    const area = `${line}L${X(T)} ${Y(0)}L${X(0)} ${Y(0)}Z`;
    const ticks: number[] = []; for (let k = 0; k <= top; k += top > 80 ? 40 : 20) ticks.push(k);
    const raw = T / 60 / (W < 520 ? 3 : 5), mins = [1, 2, 5, 10, 15, 20, 30, 60].find(n => n >= raw) || 60;
    const xt: number[] = []; for (let m = 0; m * 60 <= T; m += mins) xt.push(m);
    const im = pts.reduce((a, p, i) => p[3] > pts[a][3] ? i : a, 0);
    svg = <svg viewBox={`0 0 ${W} ${H}`} className="block text-[11px]" style={{ fill: 'var(--muted-foreground)' }}>
      <defs><linearGradient id="spdfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--r2)" stopOpacity=".28" /><stop offset="1" stopColor="var(--r2)" stopOpacity="0" /></linearGradient></defs>
      {ticks.map(k => <g key={k}><line x1={ml} x2={W - mr} y1={Y(k)} y2={Y(k)} stroke="var(--border)" strokeDasharray={k ? '2 4' : undefined} /><text x={ml - 6} y={Y(k) + 4} textAnchor="end">{k}</text></g>)}
      <path d={area} fill="url(#spdfill)" />
      <path d={line} fill="none" stroke="var(--r2)" strokeWidth={2} strokeLinejoin="round" />
      {ride.brakes.map((b, i) => <g key={i}><line x1={X(b.s)} x2={X(b.s)} y1={mt} y2={H - mb} stroke="var(--brake)" strokeOpacity={.5} strokeDasharray="3 3" /><circle cx={X(b.s)} cy={Y(b.to)} r={5} fill="var(--brake)" stroke="var(--card)" strokeWidth={2} /></g>)}
      <text x={Math.max(ml + 40, Math.min(X(pts[im][2]), W - 50))} y={Y(pts[im][3]) - 8} textAnchor="middle" style={{ fill: 'var(--foreground)', fontWeight: 600 }}>Top {kmh(ride.max)}</text>
      {xt.map(m => <text key={m} x={X(m * 60)} y={H - 6} textAnchor="middle">{m} min</text>)}
    </svg>;
  }
  return <div className="relative h-44 touch-none cursor-crosshair sm:h-52" ref={ref} role="img" aria-label="Speed over the ride, with hard brakes marked. Drag across it to follow the ride on the map." onPointerMove={scrub} onPointerDown={scrub} onPointerLeave={() => setCur(null)}>
    {svg}
    {cur && <>
      <div className="pointer-events-none absolute top-5 bottom-6 w-px bg-foreground/60" style={{ left: cur.x }} />
      <div className="num pointer-events-none absolute -top-1 -translate-x-1/2 rounded-md bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground" style={{ left: Math.max(50, Math.min(W - 50, cur.x)) }}>{Math.round(cur.p[3])} km/h at {clock(cur.p[2])}</div>
    </>}
  </div>;
}
