import { describe, expect, it, vi } from 'vitest';
import { between, Glide, turnBy, type Pose } from '../glide';

describe('glide', () => {
  it('turns the short way round', () => {
    expect(turnBy(350, 10)).toBe(20);
    expect(turnBy(10, 350)).toBe(-20);
    expect(turnBy(0, 180)).toBe(180);
    expect(between({ lng: 0, lat: 0, heading: 350 }, { lng: 0, lat: 0, heading: 10 }, .5).heading).toBe(0);
  });
  it('moves part way between fixes, and ignores repeats of the same fix', () => {
    const frames: ((t: number) => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => frames.push(f));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const drawn: Pose[] = [];
    const g = new Glide(p => drawn.push(p));
    g.set({ lng: 0, lat: 0, heading: 0 }, 0);
    expect(drawn).toHaveLength(1); // first fix snaps
    g.set({ lng: 0.0001, lat: 0, heading: 90 }, 1000);
    g.set({ lng: 0.0001, lat: 0, heading: 90 }, 1010); // a re-render, not a new fix
    frames.shift()!(1500);
    expect(g.cur!.lng).toBeCloseTo(0.00005, 7);
    expect(g.cur!.heading).toBeCloseTo(45);
    frames.shift()!(2000);
    expect(g.cur).toEqual({ lng: 0.0001, lat: 0, heading: 90 });
    g.set({ lng: 1, lat: 1, heading: 0 }, 3000); // a jump of many km snaps
    expect(g.cur).toEqual({ lng: 1, lat: 1, heading: 0 });
    vi.unstubAllGlobals();
  });
});
