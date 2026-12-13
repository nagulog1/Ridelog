/* Test rides for the firmware's native tests: the app's own demo-ride simulator (frontend/src/lib/ride.ts) run
   through the app's Recorder. The C++ port must give the same totals, points and hard brakes on the same input.
   Regenerate after changing ride.ts:  npx tsx firmware/tools/fixtures.ts
   (fixtures.test.ts fails while the committed files are out of date.) */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Recorder, simulate } from '../../frontend/src/lib/ride';

export const SEEDS = [11, 4242, 90210];
export const T0 = 1_765_600_000_000; // 2025-12-13 04:26:40 UTC

/** F = GPS fix, M = motion sample, X = what the app's Recorder made of them (XP points, XB brakes, XG brakes without motion). */
export function fixture(seed: number): string {
  const sm = simulate(seed, T0, { hards: 4 });
  const rec = new Recorder(T0);
  const out: string[] = [];
  let mi = 0;
  for (const f of sm.fixes) {
    while (mi < sm.motion.length && sm.motion[mi].t <= f.t) {
      const m = sm.motion[mi++]; rec.motion(m.t, m.mag); out.push(`M,${m.t},${m.mag}`);
    }
    rec.fix(f); out.push(`F,${f.t},${f.lat},${f.lng},${f.speed ?? ''},${f.acc ?? ''}`);
  }
  const r = rec.finish(sm.end);
  out.push(`X,${sm.end},${r.dist},${r.moving},${r.elapsed},${r.max},${r.avg},${r.pts!.length},${r.brakes.length}`);
  out.push(`XP,${JSON.stringify(r.pts)}`);
  out.push(`XB,${JSON.stringify(r.brakes)}`);
  // The same fixes with no accelerometer: brakes from GPS speed alone (what a cut-off ride is rebuilt with).
  const gps = new Recorder(T0); for (const f of sm.fixes) gps.fix(f);
  out.push(`XG,${JSON.stringify(gps.finish(sm.end).brakes)}`);
  return out.join('\n') + '\n';
}

export const fixturePath = (seed: number) => fileURLToPath(new URL(`../test/fixtures/ride-${seed}.txt`, import.meta.url));

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const s of SEEDS) { writeFileSync(fixturePath(s), fixture(s)); console.log('wrote', fixturePath(s)) }
}
