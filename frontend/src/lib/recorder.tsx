/* Live recording: GPS + motion sensor while riding, or a simulated demo ride. Lives above the routes
   so a ride keeps recording while you look at the logbook. */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Recorder, simulate, type Ride } from './ride';
import { rides } from './store';
import { SpeedLimits, alertPrefs, unlockSound, warn, type Limit } from './speedlimit';
import { isNativeApp, watchFixes } from './native';
import { onFix as navFix, rideEnded, simulateAlong, type Route } from './nav';

export type LiveState = {
  demo: boolean; rec: Recorder; now: number; status: string; motion: string; warn: string | null; gotFix: boolean; tick: number;
  /** the limit where the rider is now, and whether they've been over it for a moment */
  limit: Limit; over: boolean;
};
type Ctx = {
  live: LiveState | null;
  startReal: () => void;
  /** a demo ride; with a route it drives along it at 4× speed so turn-by-turn can be tried anywhere */
  startDemo: (along?: Route) => void;
  stop: () => Promise<Ride | null>;
  skip: () => void;
};
const RecorderCtx = createContext<Ctx | null>(null);
export const useRecorder = () => useContext(RecorderCtx)!;

export const inFrame = (() => { try { return window.self !== window.top } catch { return true } })();

export function RecorderProvider({ children, onFinished }: { children: ReactNode; onFinished: (r: Ride | null, why?: string) => void }) {
  const [live, setLive] = useState<LiveState | null>(null);
  const ref = useRef<{ st: LiveState; limits: SpeedLimits; quiet?: boolean; overSince?: number; warnedAt?: number; stopGps?: () => void; timer?: number; wake?: WakeLockSentinel | null; skip?: () => void; motion?: (e: DeviceMotionEvent) => void } | null>(null);
  const bump = () => { const a = ref.current; if (a) { a.st = { ...a.st, tick: a.st.tick + 1 }; setLive(a.st) } };
  const patch = (p: Partial<LiveState>) => { const a = ref.current; if (a) { Object.assign(a.st, p); bump() } };

  /** Speed limit check after each fix. Warns after 2 s over the limit (plus the rider's margin), then at most every 15 s. */
  const checkLimit = (a: NonNullable<typeof ref.current>, t: number) => {
    const p = a.st.rec.pts[a.st.rec.pts.length - 1], pr = alertPrefs();
    if (!p || !pr.on) { a.st.limit = null; a.st.over = false; return }
    const lim = a.limits.at(p);
    a.st.limit = lim;
    if (lim && p.v * 3.6 > lim.kmh + pr.margin) {
      a.overSince ??= t;
      a.st.over = t - a.overSince >= 2000;
      if (a.st.over && !a.quiet && (a.warnedAt == null || t - a.warnedAt > 15000)) { warn(); a.warnedAt = t }
    } else { a.overSince = undefined; a.st.over = false }
  };

  const keepAwake = useCallback(async () => {
    const a = ref.current; if (!a || a.st.demo) return;
    try { if ('wakeLock' in navigator && document.visibilityState === 'visible') a.wake = await navigator.wakeLock.request('screen') } catch { /* not supported */ }
  }, []);
  useEffect(() => { const f = () => { if (document.visibilityState === 'visible') keepAwake() }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [keepAwake]);

  const begin = (demo: boolean) => {
    const st: LiveState = { demo, rec: new Recorder(Date.now()), now: Date.now(), status: demo ? 'Demo ride, playing at 30 times speed' : 'Waiting for GPS', motion: demo ? 'Simulated' : 'Off', warn: null, gotFix: false, tick: 0, limit: null, over: false };
    unlockSound(); // still inside the Start tap
    ref.current = { st, limits: new SpeedLimits(() => bump()) }; setLive(st);
    return ref.current;
  };

  const startReal = useCallback(() => {
    if (ref.current) return;
    if (!('geolocation' in navigator)) { onFinished(null, 'This browser has no GPS access. Try the demo ride instead.'); return }
    // iOS asks for motion permission only from inside a tap, so this runs before anything async.
    const DME = (window as any).DeviceMotionEvent;
    let ask: Promise<string> | null = null;
    if (DME && typeof DME.requestPermission === 'function') { try { ask = DME.requestPermission() } catch { ask = Promise.resolve('denied') } }
    const a = begin(false);
    a.motion = (e: DeviceMotionEvent) => {
      const acc = e.acceleration; let mag: number;
      if (acc && acc.x != null) mag = Math.hypot(acc.x, acc.y ?? 0, acc.z ?? 0);
      else { const g = e.accelerationIncludingGravity; if (!g || g.x == null) return; mag = Math.abs(Math.hypot(g.x, g.y ?? 0, g.z ?? 0) - 9.81) }
      a.st.rec.motion(Date.now(), mag); if (a.st.motion !== 'On') a.st.motion = 'On';
    };
    if (ask) ask.then(r => { if (r === 'granted') { window.addEventListener('devicemotion', a.motion!); patch({ motion: 'On' }) } else patch({ motion: 'Off', warn: 'Motion access is off, so hard brakes are detected from GPS speed only.' }) }).catch(() => patch({ motion: 'Off' }));
    else if (DME) window.addEventListener('devicemotion', a.motion);
    keepAwake();
    a.stopGps = watchFixes(f => {
      if (ref.current !== a) return;
      if (!a.st.gotFix) { a.st.gotFix = true; a.st.rec.t0 = Math.min(a.st.rec.t0, f.t) }
      if (a.st.rec.fix(f)) { checkLimit(a, f.t); navFix(f) }
      patch({ status: `Recording, GPS accurate to ${Math.round(f.acc)} m`, now: Date.now(), warn: a.st.warn?.startsWith('Location is') ? null : a.st.warn });
    }, err => {
      if (ref.current !== a) return;
      const m = err === 'denied'
        ? (isNativeApp ? 'Location is off for RideLog. Turn it on in Settings, Apps, RideLog, Permissions, then start again.' : 'Location is blocked for this site. Allow location in your browser settings, then start again.')
        : err === 'timeout' ? 'Still looking for a GPS signal. Open sky helps.' : 'GPS isn’t available right now.';
      patch({ warn: m + (inFrame ? ' If you opened RideLog inside a preview, use the standalone link instead.' : '') });
    });
    a.timer = window.setInterval(() => patch({ now: Date.now() }), 1000);
    setTimeout(() => { if (ref.current === a && !a.st.gotFix) patch({ warn: 'No GPS fix yet. Check that location is on and you can see the sky.' }) }, 15000);
  }, [keepAwake, onFinished]);

  const finish = useCallback(async (): Promise<Ride | null> => {
    const a = ref.current; if (!a) return null; ref.current = null;
    clearInterval(a.timer); a.stopGps?.();
    if (a.motion) window.removeEventListener('devicemotion', a.motion);
    try { a.wake?.release() } catch { /* ignore */ }
    setLive(null); rideEnded();
    const st = a.st;
    if (st.rec.pts.length < 2) { onFinished(null, 'That ride had no GPS points, so nothing was saved.'); return null }
    const r = st.rec.finish(st.demo ? st.now : Date.now(), { name: st.demo ? 'Demo ride' : 'Ride', demo: st.demo });
    await rides.add(r); onFinished(r); return r;
  }, [onFinished]);

  const startDemo = useCallback((along?: Route) => {
    if (ref.current) return;
    const t0 = Date.now(), a = begin(true);
    const sm = along ? { fixes: simulateAlong(along, t0), motion: [] as { t: number; mag: number }[] } : simulate((t0 % 100000) + 11, t0);
    a.st.rec = new Recorder(t0); a.st.now = t0;
    if (along) a.st.status = 'Demo ride along your route, at 4 times speed';
    let fi = 0, mi = 0;
    const tick = (n: number) => {
      if (ref.current !== a) return;
      a.quiet = n > 100; // skipping to the end: no burst of beeps
      for (let k = 0; k < n && fi < sm.fixes.length; k++) {
        const f = sm.fixes[fi++];
        while (mi < sm.motion.length && sm.motion[mi].t <= f.t) { a.st.rec.motion(sm.motion[mi].t, sm.motion[mi].mag); mi++ }
        if (a.st.rec.fix(f)) { checkLimit(a, f.t); if (along && n < 100) navFix(f) }
        a.st.now = f.t;
      }
      bump(); if (fi >= sm.fixes.length) finish();
    };
    a.timer = along ? window.setInterval(() => tick(1), 250) : window.setInterval(() => tick(3), 100);
    a.skip = () => tick(1e9);
  }, [finish]);

  const skip = useCallback(() => ref.current?.skip?.(), []);
  return <RecorderCtx.Provider value={{ live, startReal, startDemo, stop: finish, skip }}>{children}</RecorderCtx.Provider>;
}
