import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUT, MAX_TILES, STATS, clean } from '../livelayout';

describe('live ride layout', () => {
  it('falls back to the classic card for missing or broken values', () => {
    expect(clean(null)).toEqual(DEFAULT_LAYOUT);
    expect(clean({ big: 'nope' as never, size: 'huge' as never })).toEqual(DEFAULT_LAYOUT);
  });
  it('keeps a valid layout, drops unknown and repeated tiles, and caps the count', () => {
    const l = clean({ big: 'dist', side: null, tiles: ['speed', 'speed', 'x' as never, 'time', 'avg', 'top', 'brakes', 'pace', 'clock'], size: 'big', status: false });
    expect(l.big).toBe('dist'); expect(l.side).toBeNull(); expect(l.size).toBe('big'); expect(l.status).toBe(false);
    expect(l.tiles).toEqual(['speed', 'time', 'avg', 'top', 'brakes', 'pace'].slice(0, MAX_TILES));
  });
  it('shows a dash for pace until there is some distance', () => {
    const v = { speed: 0, max: 0, avgKmh: 0, dist: 10, elapsed: 5, moving: 5, brakes: 0, now: 0 };
    expect(STATS.pace.read(v).n).toBe('–');
    expect(STATS.pace.read({ ...v, dist: 2000, moving: 300 }).n).toBe('2:30');
  });
});
