import { afterEach, describe, expect, it } from 'vitest';
import { setUnits, type Point, type Ride } from '../ride';
import { weekStart, riderStats } from '../stats';
import { splits, efforts, effortDists, effortLabel, achievements, records, badges, year, pace, unitM } from '../insights';

const M_PER_DEG = 6371000 * Math.PI / 180;
const DAY = 86400000;
const NOW = new Date(2026, 5, 17, 12, 0).getTime(); // a Wednesday
let seq = 0;

/** A ride north at steady speeds: `legs` is a list of [metres, km/h]. One GPS point a second. */
function ride(start: number, legs: [number, number][], o: Partial<Ride> = {}): Ride {
  const pts: Point[] = [[48, 11, 0, legs[0][1]]]; let lat = 48, s = 0, dist = 0;
  for (const [m, kmh] of legs) {
    const v = kmh / 3.6, n = Math.round(m / v);
    for (let i = 0; i < n; i++) { lat += v / M_PER_DEG; s += 1; dist += v; pts.push([lat, 11, s, kmh]) }
  }
  const max = Math.max(...legs.map(l => l[1]));
  return { id: 'r' + ++seq, name: 'Ride', start, end: start + s * 1000, dist, moving: s, elapsed: s, max, avg: dist / s * 3.6, pts, brakes: [], ...o };
}
/** A ride with no GPS points, as the server lists them. */
const bare = (start: number, dist: number, o: Partial<Ride> = {}): Ride =>
  ({ id: 'b' + ++seq, name: 'Ride', start, end: start + 3600e3, dist, moving: 3600, elapsed: 3600, max: 30, avg: 20, brakes: [], ...o });

afterEach(() => setUnits('km'));

describe('weekStart', () => {
  it('goes back to Monday at midnight', () => {
    const w = new Date(weekStart(NOW));
    expect(w.getDay()).toBe(1);
    expect([w.getHours(), w.getMinutes()]).toEqual([0, 0]);
    expect(w.getDate()).toBe(15);
  });
  it('treats Sunday as the end of the week, not the start', () => {
    const sunday = new Date(2026, 5, 21, 23, 0).getTime();
    expect(weekStart(sunday)).toBe(weekStart(NOW));
  });
});

describe('riderStats', () => {
  it('adds up lifetime numbers and leaves demo rides out', () => {
    const a = bare(NOW - DAY, 10000, { max: 50, brakes: [{} as any] }), b = bare(NOW - 2 * DAY, 30000, { max: 40 });
    const s = riderStats([a, b, bare(NOW, 99999, { demo: true, max: 99 })], NOW);
    expect(s).toMatchObject({ count: 2, dist: 40000, moving: 7200, brakes: 1 });
    expect(s.top).toBe(a);
    expect(s.smoothest).toBe(b);
  });
  it('fills 8 weeks, oldest first, with this week last', () => {
    const s = riderStats([bare(NOW - DAY, 5000), bare(NOW - 7 * DAY, 7000), bare(NOW - 70 * DAY, 1000)], NOW);
    expect(s.weeks).toHaveLength(8);
    expect(s.weeks[7].start).toBe(weekStart(NOW));
    expect(s.thisWeek).toBe(5000);
    expect(s.weeks[6].dist).toBe(7000);
    expect(s.weeks.reduce((a, w) => a + w.dist, 0)).toBe(12000);
  });
  it('counts a streak of weeks in a row, even before riding this week', () => {
    const lastThree = [7, 14, 21].map(d => bare(NOW - d * DAY, 1000));
    expect(riderStats(lastThree, NOW).streak).toBe(3);
    expect(riderStats([...lastThree, bare(NOW, 1000)], NOW).streak).toBe(4);
    expect(riderStats([bare(NOW - 21 * DAY, 1000)], NOW).streak).toBe(0);
    expect(riderStats([], NOW)).toMatchObject({ count: 0, streak: 0, top: null, smoothest: null });
  });
});

describe('splits', () => {
  it('splits a ride per km, keeping a last part-km of at least 200 m', () => {
    const sp = splits(ride(NOW, [[2500, 36]]));
    expect(sp.map(s => s.n)).toEqual([1, 2, 3]);
    expect(sp[0].len).toBeCloseTo(1000, 6);
    expect(sp[0].secs).toBeCloseTo(100, 0);
    expect(sp[0].kmh).toBeCloseTo(36, 0);
    expect(sp[2].partial).toBe(true);
    expect(sp[2].len).toBeCloseTo(500, 0);
  });
  it('drops a tiny last bit', () => {
    expect(splits(ride(NOW, [[2100, 36]]))).toHaveLength(2);
  });
  it('shows a slow km as slow', () => {
    const sp = splits(ride(NOW, [[1000, 36], [1000, 18]]));
    expect(sp[0].kmh).toBeCloseTo(36, 0);
    expect(sp[1].kmh).toBeCloseTo(18, 0);
  });
  it('counts brakes inside each split', () => {
    const r = ride(NOW, [[3000, 36]], { brakes: [{ s: 50 }, { s: 150 }, { s: 160 }] as any });
    expect(splits(r).map(s => s.brakes)).toEqual([1, 2, 0]);
  });
  it('splits per mile in miles', () => {
    setUnits('mi');
    expect(unitM()).toBe(1609.344);
    const sp = splits(ride(NOW, [[3300, 36]]));
    expect(sp).toHaveLength(2);
    expect(sp[0].len).toBeCloseTo(1609.344, 6);
  });
  it('returns nothing for a ride without points', () => {
    expect(splits(bare(NOW, 5000))).toEqual([]);
  });
});

describe('best efforts', () => {
  it('finds the fastest stretch of each distance inside a ride', () => {
    // 2 km slow, 1 km fast, 3 km slow
    const e = efforts(ride(NOW, [[2000, 18], [1000, 36], [3000, 18]]));
    expect(e[1000]).toBeCloseTo(100, 0);
    expect(e[5000]).toBeCloseTo(100 + 4000 / 5, 0);
    expect(e[10000]).toBeUndefined();
  });
  it('lists effort distances in the rider\'s units', () => {
    expect(effortDists()).toEqual([1000, 5000, 10000, 20000, 40000]);
    expect(effortLabel(5000)).toBe('5 km');
    setUnits('mi');
    expect(effortDists().map(d => Math.round(d / 1609.344))).toEqual([1, 5, 10, 25]);
    expect(effortLabel(1609.344)).toBe('1 mi');
  });
  it('recomputes when the units change', () => {
    const r = ride(NOW, [[1700, 36]]);
    expect(efforts(r)[1000]).toBeCloseTo(100, 0);
    setUnits('mi');
    const e = efforts(r);
    expect(e[1000]).toBeUndefined();
    expect(e[1609.344]).toBeCloseTo(161, 0);
  });
});

describe('achievements and records', () => {
  const slow = ride(NOW - 3 * DAY, [[6000, 20]]), mid = ride(NOW - 2 * DAY, [[6000, 25]]);
  it('gives medals against earlier rides only', () => {
    const fast = ride(NOW - DAY, [[6000, 30]]);
    const got = achievements(fast, [slow, mid, fast]);
    expect(got.find(a => a.what === '1 km effort')?.medal).toBe(1);
    expect(got.find(a => a.what === 'Top speed')?.medal).toBe(1);
    expect(got.some(a => a.what === 'Longest ride')).toBe(false); // same length as before
    const silver = achievements(mid, [slow, mid, fast]);
    expect(silver.find(a => a.what === '1 km effort')?.medal).toBe(1); // fast came later, so it doesn't count yet
  });
  it('gives a bronze for the third best', () => {
    const slowest = ride(NOW, [[6000, 15]]);
    const got = achievements(slowest, [slow, mid, ride(NOW - DAY, [[6000, 30]]), slowest]);
    expect(got.every(a => a.medal !== 1)).toBe(true);
    expect(achievements(ride(NOW, [[6000, 22]]), [slow, mid]).find(a => a.what === '5 km effort')?.medal).toBe(2);
  });
  it('gives demo rides nothing', () => {
    expect(achievements(ride(NOW, [[6000, 40]], { demo: true }), [slow])).toEqual([]);
  });
  it('keeps all-time records pointing at the right ride', () => {
    const long = bare(NOW, 50000, { max: 20 }), calm = ride(NOW - DAY, [[3000, 30]]);
    const rec = records([slow, mid, long, calm]);
    expect(rec.longest?.ride).toBe(long);
    expect(rec.fastest?.ride).toBe(calm);
    expect(rec.efforts.find(e => e.D === 1000)?.best?.ride).toBe(calm);
    expect(rec.efforts.find(e => e.D === 40000)?.best).toBeNull();
    expect(rec.longestTime?.ride).toBe(long);
  });
});

describe('badges', () => {
  const byId = (bs: ReturnType<typeof badges>) => Object.fromEntries(bs.map(b => [b.id, b]));
  it('starts with everything locked', () => {
    expect(badges([], NOW).every(b => !b.got && b.progress === 0)).toBe(true);
  });
  it('unlocks milestones and shows progress on the rest', () => {
    const rides = [
      bare(new Date(2026, 5, 16, 6, 0).getTime(), 60000), // early, long, no brakes
      bare(new Date(2026, 5, 9, 22, 0).getTime(), 10000), // night
      bare(NOW - 14 * DAY, 10000), bare(NOW - 21 * DAY, 10000),
    ];
    const b = byId(badges(rides, NOW));
    expect(b.first.got).toBe(true);
    expect(b.ten.progress).toBeCloseTo(0.4);
    expect(b.d100.progress).toBeCloseTo(0.9);
    expect(b.long.got).toBe(true);
    expect(b.smooth.got).toBe(true);
    expect(b.streak.got).toBe(true);
    expect(b.early.got).toBe(true);
    expect(b.night.got).toBe(true);
  });
  it('ignores demo rides', () => {
    expect(byId(badges([bare(NOW, 90000, { demo: true })], NOW)).first.got).toBe(false);
  });
});

describe('year', () => {
  it('sums this year by month and compares with the same stretch last year', () => {
    const y = year([
      bare(new Date(2026, 0, 10).getTime(), 1000), bare(new Date(2026, 5, 1).getTime(), 2000),
      bare(new Date(2025, 2, 1).getTime(), 500), bare(new Date(2025, 8, 1).getTime(), 9999), // after "now" last year
    ], NOW);
    expect(y.y).toBe(2026);
    expect(y.dist).toBe(3000);
    expect(y.count).toBe(2);
    expect(y.lastDist).toBe(500);
    expect(y.months[0].dist).toBe(1000);
    expect(y.months[5].count).toBe(1);
    expect(y.months[6].future).toBe(true);
  });
  it('builds a 53-week grid of days ending this week', () => {
    const y = year([bare(NOW - DAY, 4000), bare(NOW - DAY + 3600e3, 1000)], NOW);
    expect(y.weeks).toHaveLength(53);
    expect(y.weeks.every(w => w.length === 7)).toBe(true);
    const days = y.weeks.flat();
    expect(days.find(d => d.dist > 0)?.dist).toBe(5000);
    expect(y.activeDays).toBe(1);
    expect(days[days.length - 1].future).toBe(true); // Sunday of this week
  });
});

describe('pace', () => {
  it('shows minutes per km or per mile', () => {
    expect(pace(300, 1000)).toBe('5:00');
    expect(pace(150, 1000)).toBe('2:30');
    expect(pace(359.6, 1000)).toBe('6:00'); // rounds up into the next minute
    setUnits('mi');
    expect(pace(300, 1609.344)).toBe('5:00');
  });
});
