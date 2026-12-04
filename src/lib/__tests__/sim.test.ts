import { describe, expect, it } from 'vitest';
import { simRide } from '../ride';
import demoRoutes from '../demo-routes.json';

/** Metres from a point to the nearest segment of any baked route (flat-earth maths is fine at city scale). */
function offRoad(lat: number, lng: number) {
  const ky = 111320, kx = 111320 * Math.cos(lat * Math.PI / 180);
  let best = Infinity;
  for (const { line } of demoRoutes.routes) for (let i = 1; i < line.length; i++) {
    const ax = line[i - 1][0] * kx, ay = line[i - 1][1] * ky, bx = line[i][0] * kx, by = line[i][1] * ky, px = lng * kx, py = lat * ky;
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    const f = L ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0;
    best = Math.min(best, Math.hypot(px - ax - f * dx, py - ay - f * dy));
  }
  return best;
}

describe('demo rides', () => {
  it('stay on the baked streets and look like real rides', () => {
    for (const seed of [7, 31, 424242, 11, 12345, 99999]) {
      const r = simRide(seed, Date.UTC(2026, 0, 1));
      const worst = Math.max(...r.pts!.map(p => offRoad(p[0], p[1])));
      expect(worst).toBeLessThan(5); // GPS jitter is ±1.5 m
      expect(r.dist / 1000).toBeGreaterThan(10);
      expect(r.dist / 1000).toBeLessThan(26);
      expect(r.max).toBeLessThan(60);
      expect(r.brakes.length).toBeLessThanOrEqual(4);
      expect(r.moving / 60).toBeGreaterThan(15);
      console.log(seed, (r.dist / 1000).toFixed(1), 'km', Math.round(r.moving / 60), 'min, top', Math.round(r.max), 'avg', Math.round(r.avg), 'brakes', r.brakes.length, 'worst', worst.toFixed(1));
    }
  });
});
