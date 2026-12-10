import { afterEach, describe, expect, it } from 'vitest';
import {
  Recorder, hav, timeName, newId, simRide, setUnits, getUnits, du, su, distNum, speedNum, km, kmh, dur, clock,
  plural, headline, per10, outline, type Fix, type Ride,
} from '../ride';

/* One degree of latitude on the app's 6,371 km Earth. */
const M_PER_DEG = 6371000 * Math.PI / 180;
const T0 = new Date(2026, 5, 1, 8, 0, 0).getTime();

/** Rides north from Munich at the given speeds (km/h), one GPS fix a second. */
function ride(speeds: number[], o: { acc?: number } = {}): Fix[] {
  let lat = 48.137, t = T0; const out: Fix[] = [];
  speeds.forEach((kmh, i) => {
    if (i) lat += (kmh / 3.6) / M_PER_DEG;
    out.push({ lat, lng: 11.575, t, speed: kmh / 3.6, acc: o.acc ?? 5 });
    t += 1000;
  });
  return out;
}
const record = (fixes: Fix[], motion: { t: number; mag: number }[] = []) => {
  const r = new Recorder(T0); let mi = 0;
  for (const f of fixes) { while (mi < motion.length && motion[mi].t <= f.t) { r.motion(motion[mi].t, motion[mi].mag); mi++ } r.fix(f) }
  return r;
};
const fake = (o: Partial<Ride> = {}): Ride => ({ id: 'r1', name: 'Test', start: T0, end: T0 + 3600e3, dist: 20000, moving: 3000, elapsed: 3600, max: 42.4, avg: 24, brakes: [], ...o });

afterEach(() => setUnits('km'));

describe('hav (distance between two points)', () => {
  it('is zero for the same point and symmetric', () => {
    const a = { lat: 48.137, lng: 11.575 }, b = { lat: 48.2, lng: 11.6 };
    expect(hav(a, a)).toBe(0);
    expect(hav(a, b)).toBeCloseTo(hav(b, a), 6);
  });
  it('measures a degree of latitude and a degree of longitude at the equator', () => {
    expect(hav({ lat: 0, lng: 0 }, { lat: 1, lng: 0 })).toBeCloseTo(111195, 0);
    expect(hav({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(111195, 0);
  });
  it('shrinks longitude towards the poles', () => {
    const atMunich = hav({ lat: 48, lng: 11 }, { lat: 48, lng: 12 });
    expect(atMunich).toBeCloseTo(111195 * Math.cos(48 * Math.PI / 180), -2);
  });
});

describe('Recorder: distance and speed', () => {
  it('adds up distance, moving time, top and average speed for a steady ride', () => {
    const r = record(ride(Array(61).fill(36))); // 60 s at 10 m/s
    expect(r.dist).toBeCloseTo(600, 0);
    expect(r.moving).toBe(60);
    expect(r.max * 3.6).toBeCloseTo(36, 5);
    expect(r.avg).toBeCloseTo(36, 1);
  });
  it('throws away fixes with poor accuracy', () => {
    const r = new Recorder(T0);
    expect(r.fix({ lat: 48, lng: 11, t: T0, speed: 5, acc: 41 })).toBeNull();
    expect(r.fix({ lat: 48, lng: 11, t: T0, speed: 5, acc: 40 })).not.toBeNull();
    expect(r.pts).toHaveLength(1);
  });
  it('throws away fixes that go back in time or jump at impossible speed', () => {
    const r = new Recorder(T0);
    r.fix({ lat: 48, lng: 11, t: T0 + 1000, speed: 5, acc: 5 });
    expect(r.fix({ lat: 48.0001, lng: 11, t: T0 + 1000, speed: 5, acc: 5 })).toBeNull(); // same time
    expect(r.fix({ lat: 48.0001, lng: 11, t: T0, speed: 5, acc: 5 })).toBeNull(); // earlier
    expect(r.fix({ lat: 48.01, lng: 11, t: T0 + 2000, speed: null, acc: 5 })).toBeNull(); // 1.1 km in a second
    expect(r.pts).toHaveLength(1);
  });
  it('works out speed from position when the phone gives none', () => {
    const fixes = ride([18, 18, 18]).map(f => ({ ...f, speed: null }));
    const r = record(fixes);
    expect(r.pts[2].v).toBeCloseTo(5, 1);
  });
  it('ignores GPS creep while standing still', () => {
    const r = new Recorder(T0);
    for (let i = 0; i < 30; i++) r.fix({ lat: 48.137 + (i % 2) * 2e-5, lng: 11.575, t: T0 + i * 1000, speed: 0, acc: 10 }); // ~2 m wobble
    expect(r.dist).toBe(0);
    expect(r.moving).toBe(0);
    expect(r.avg).toBe(0);
  });
});

describe('Recorder: hard-brake detection', () => {
  it('flags a hard stop from speed', () => {
    // 40 km/h, then shed 20 km/h a second (5.6 m/s²) down to a stop
    const r = record(ride([40, 40, 40, 40, 40, 20, 0, 0, 0]));
    expect(r.brakes).toHaveLength(1);
    const b = r.brakes[0];
    expect(b.from).toBeCloseTo(40, 0);
    expect(b.to).toBe(0);
    expect(b.g).toBeGreaterThan(BRAKE_G);
    expect(b.jolt).toBe(false);
  });
  it('does not flag normal, gentle braking', () => {
    // about 1.4 m/s²: a normal stop at a light
    const r = record(ride([40, 40, 35, 30, 25, 20, 15, 10, 5, 0, 0]));
    expect(r.brakes).toHaveLength(0);
  });
  it('does not flag braking that starts below 15 km/h', () => {
    const r = record(ride([14, 14, 14, 0, 0, 0]));
    expect(r.brakes).toHaveLength(0);
  });
  it('flags medium braking only when the phone also felt a jolt', () => {
    const speeds = [40, 40, 40, 32, 24, 16, 16, 16]; // 2.2 m/s²
    expect(record(ride(speeds)).brakes).toHaveLength(0);
    const jolted = record(ride(speeds), [{ t: T0 + 3500, mag: 6 }]);
    expect(jolted.brakes).toHaveLength(1);
    expect(jolted.brakes[0].jolt).toBe(true);
    expect(jolted.brakes[0].g).toBeCloseTo(6 / 9.81, 2);
  });
  it('merges brakes less than 6 s apart and keeps them apart after that', () => {
    // speed is compared with the fix up to 3 s earlier, so a stop from 40 km/h inside 3 s counts
    const merged = record(ride([40, 40, 40, 40, 0, 0, 0, 40, 40, 40, 0, 0]));
    expect(merged.brakes).toHaveLength(1);
    const apart = record(ride([40, 40, 40, 40, 0, 0, 0, ...Array(8).fill(40), 0]));
    expect(apart.brakes).toHaveLength(2);
  });
});

const BRAKE_G = 3.4 / 9.81;

describe('Recorder.finish', () => {
  it('packs points and brakes into a ride, rounded for storage', () => {
    const r = record(ride([40, 40, 40, 40, 20, 0, 0]));
    const out = r.finish(T0 + 10_000, { name: 'Commute' });
    expect(out.name).toBe('Commute');
    expect(out.start).toBe(T0);
    expect(out.elapsed).toBe(10);
    expect(out.pts).toHaveLength(7);
    expect(out.pts![1][2]).toBe(1); // seconds since start
    expect(out.pts![1][3]).toBe(40); // km/h
    expect(out.brakes[0]).toMatchObject({ s: 6, from: 40, to: 0 }) // a brake's time moves to its last fix;
    expect(String(out.pts![3][0]).split('.')[1].length).toBeLessThanOrEqual(6);
  });
  it('turns a simulated demo ride into sensible numbers', () => {
    const r = simRide(42, T0);
    expect(r.dist).toBeGreaterThan(1000);
    expect(r.max).toBeGreaterThanOrEqual(r.avg);
    expect(r.moving).toBeLessThanOrEqual(r.elapsed);
    expect(r.max).toBeLessThan(80);
  });
});

describe('ride names and ids', () => {
  it('names rides after the time of day', () => {
    const at = (h: number) => timeName(new Date(2026, 0, 1, h, 30).getTime());
    expect(at(2)).toBe('Night ride');
    expect(at(7)).toBe('Morning ride');
    expect(at(12)).toBe('Lunch ride');
    expect(at(15)).toBe('Afternoon ride');
    expect(at(19)).toBe('Evening ride');
    expect(at(22)).toBe('Night ride');
  });
  it('makes ids the server accepts, and never the same one twice', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newId(T0)));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(/^[A-Za-z0-9_-]{4,64}$/);
  });
});

describe('units and formatting', () => {
  it('shows kilometres by default', () => {
    expect(getUnits()).toBe('km');
    expect([du(), su()]).toEqual(['km', 'km/h']);
    expect(km(12345)).toBe('12.3');
    expect(kmh(42.4)).toBe(42);
  });
  it('switches to miles', () => {
    setUnits('mi');
    expect([du(), su()]).toEqual(['mi', 'mph']);
    expect(distNum(1609.344)).toBeCloseTo(1, 9);
    expect(speedNum(100)).toBeCloseTo(62.14, 2);
    expect(km(16093.44)).toBe('10.0');
    expect(kmh(100)).toBe(62);
  });
  it('falls back to km for anything unknown', () => {
    setUnits('mi'); setUnits('furlongs' as any);
    expect(getUnits()).toBe('km');
  });
  it('formats durations and clocks', () => {
    expect(dur(10)).toBe('1 min');
    expect(dur(25 * 60)).toBe('25 min');
    expect(dur(3600 + 5 * 60)).toBe('1 h 05 min');
    expect(clock(65)).toBe('1:05');
    expect(clock(3600 + 2 * 60 + 3)).toBe('1:02:03');
    expect(clock(59.9)).toBe('0:59');
  });
  it('writes the ride headline', () => {
    expect(plural(1, 'brake')).toBe('1 brake');
    expect(plural(2, 'brake')).toBe('2 brakes');
    const r = fake({ brakes: [{ lat: 0, lng: 0, s: 1, from: 40, to: 0, g: .5, jolt: false }] });
    expect(headline(r)).toBe('20.0 km in 50 min, top speed 42 km/h, 1 hard-braking spot.');
  });
  it('counts hard brakes per 10 km or per 10 miles', () => {
    const brakes = Array(4).fill({ lat: 0, lng: 0, s: 1, from: 40, to: 0, g: .5, jolt: false });
    expect(per10(fake({ brakes }))).toBe(2);
    expect(per10(fake({ dist: 0, brakes }))).toBe(0);
    setUnits('mi');
    expect(per10(fake({ dist: 16093.44, brakes }))).toBeCloseTo(4, 9);
  });
  it('outlines a ride from its points, or from the server preview', () => {
    expect(outline(fake({ pts: [[1, 2, 0, 0], [3, 4, 1, 10]] }))).toEqual([[1, 2], [3, 4]]);
    expect(outline(fake({ preview: [[5, 6]] }))).toEqual([[5, 6]]);
    expect(outline(fake())).toEqual([]);
  });
});
