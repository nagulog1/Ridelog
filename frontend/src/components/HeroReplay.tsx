import { useEffect, useMemo, useRef, useState } from 'react';
import { simRide, km, kmh, clock, du, su, type Ride } from '../lib/ride';
import { useUnits } from '../lib/prefs';
import { Logo } from './Logo';

/** The landing page's product shot, live: a ride draws itself across a night map, speed ticks, brake pins drop. */
export function HeroReplay() {
  useUnits(); // km()/kmh() follow the rider's unit choice, so the labels must too
  const ride = useMemo<Ride>(() => simRide(424242, Date.UTC(2026, 5, 6, 7, 30)), []);
  const pts = ride.pts!;
  const reduce = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [i, setI] = useState(reduce ? pts.length - 1 : 0);
  const raf = useRef(0);
  useEffect(() => {
    if (reduce) return;
    const LOOP = 14000, HOLD = 3000; let t0 = performance.now();
    const f = (now: number) => {
      let e = Math.max(0, now - t0); if (e > LOOP + HOLD) { t0 = now; e = 0 }
      setI(Math.min(pts.length - 1, Math.floor(pts.length * Math.min(1, e / LOOP))));
      raf.current = requestAnimationFrame(f);
    };
    raf.current = requestAnimationFrame(f); return () => cancelAnimationFrame(raf.current);
  }, [pts.length, reduce]);

  // phones get a squarer map with the route centred above the stats; wide screens leave room for the card on the left
  const [narrow, setNarrow] = useState(() => typeof matchMedia !== 'undefined' && !matchMedia('(min-width: 768px)').matches);
  useEffect(() => { const m = matchMedia('(min-width: 768px)'); const f = () => setNarrow(!m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, []);
  const W = narrow ? 600 : 960, H = narrow ? 440 : 560, k = Math.cos(pts[0][0] * Math.PI / 180);
  const geo = useMemo(() => {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (const p of pts) { a = Math.min(a, p[1] * k); b = Math.max(b, p[1] * k); c = Math.min(c, p[0]); d = Math.max(d, p[0]) }
    // route sits in the right two thirds, leaving room for the stats card on the left
    const L = narrow ? 40 : 380, R = W - (narrow ? 40 : 50), T = 40, B = H - 40;
    const sc = Math.min((R - L) / (b - a), (B - T) / (d - c)), ox = L + (R - L - (b - a) * sc) / 2, oy = T + (B - T - (d - c) * sc) / 2;
    const X = (lng: number) => ox + (lng * k - a) * sc, Y = (lat: number) => H - oy - (lat - c) * sc + T - 40;
    return { X, Y, xy: pts.map(p => [X(p[1]), Y(p[0])] as const) };
  }, [pts, W, H, narrow]);
  const path = (n: number) => { let s = ''; for (let j = 0; j <= n; j += 2) s += (j ? 'L' : 'M') + geo.xy[j][0].toFixed(1) + ' ' + geo.xy[j][1].toFixed(1); return s };
  const streets = useMemo(() => {
    let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647; const out: string[] = [];
    for (let n = 0; n < 16; n++) { const y = r() * H, y2 = y + (r() - .5) * 160; out.push(`M-20 ${y.toFixed(0)} L${W + 20} ${y2.toFixed(0)}`) }
    for (let n = 0; n < 20; n++) { const x = r() * W, x2 = x + (r() - .5) * 160; out.push(`M${x.toFixed(0)} -20 L${x2.toFixed(0)} ${H + 20}`) }
    return out;
  }, [W, H]);
  const p = pts[i], seen = ride.brakes.filter(b => b.s <= p[2]);
  const distSoFar = ride.dist * (p[2] / pts[pts.length - 1][2]);
  const top = useMemo(() => { const m: number[] = []; let x = 0; for (const q of pts) { x = Math.max(x, q[3]); m.push(x) } return m }, [pts]);
  return (
    <div className="relative overflow-hidden rounded-[22px] border bg-surface shadow-float md:rounded-[28px]">
      <div className="flex items-center gap-3 border-b px-4 py-3 text-sm"><Logo className="text-[15px]" /><span className="ml-auto flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs"><span className="rec-dot size-1.5 rounded-full bg-primary" />Recording</span></div>
      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
          <g stroke="var(--light)" strokeOpacity=".06" fill="none">{streets.map((d, j) => <path key={j} d={d} strokeWidth={j % 5 ? 3 : 9} />)}</g>
          <path d={path(pts.length - 1)} fill="none" stroke="var(--light)" strokeOpacity=".14" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <path d={path(i)} fill="none" stroke="var(--light)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx={geo.xy[0][0]} cy={geo.xy[0][1]} r="7" fill="var(--ink)" stroke="var(--light)" strokeWidth="3.5" />
          {seen.map((b, j) => <g key={j}><circle cx={geo.X(b.lng)} cy={geo.Y(b.lat)} r="13" fill="var(--amber)" stroke="var(--ink)" strokeWidth="3" /><text x={geo.X(b.lng)} y={geo.Y(b.lat) + 4.5} textAnchor="middle" fill="var(--ink)" fontSize="13" fontWeight="700">{j + 1}</text></g>)}
          <circle cx={geo.xy[i][0]} cy={geo.xy[i][1]} r="26" fill="var(--amber)" opacity=".18" />
          <circle cx={geo.xy[i][0]} cy={geo.xy[i][1]} r="9" fill="var(--amber)" stroke="var(--ink)" strokeWidth="3.5" />
        </svg>
        <div className="border-t bg-card p-4 md:absolute md:top-5 md:left-5 md:w-[300px] md:rounded-2xl md:border">
          <div className="flex items-center justify-between text-xs text-muted-foreground"><span>Speed</span><span className="num">{clock(p[2])}</span></div>
          <div className="num mt-1 text-6xl leading-none font-semibold tracking-tighter">{kmh(p[3])}<span className="ml-1.5 text-base font-normal tracking-normal text-muted-foreground">{su()}</span></div>
          <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
            <div><div className="text-xs text-muted-foreground">Distance</div><div className="num font-semibold">{km(distSoFar)} {du()}</div></div>
            <div><div className="text-xs text-muted-foreground">Top</div><div className="num font-semibold">{kmh(top[i])} {su()}</div></div>
            <div><div className="text-xs text-muted-foreground">Brakes</div><div className="num font-semibold text-primary">{seen.length}</div></div>
          </div>
          <div className="mt-4 hidden h-11 place-items-center rounded-xl bg-primary text-sm font-semibold text-primary-foreground md:grid">Hold to stop</div>
        </div>
      </div>
    </div>
  );
}
