import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../speak', () => ({ speak: vi.fn(), hush: vi.fn() }));
import { speak } from '../speak';
import * as nav from '../nav';
import { setUnits } from '../ride';

// An L-shaped route: 500 m east along a street, turn left, 500 m north, arrive.
const O: [number, number] = [11.5, 48.1];
const dLng = 500 / (111_320 * Math.cos(48.1 * Math.PI / 180)), dLat = 500 / 111_320;
const coords: [number, number][] = [];
for (let i = 0; i <= 10; i++) coords.push([O[0] + dLng * i / 10, O[1]]);
for (let i = 1; i <= 10; i++) coords.push([O[0] + dLng, O[1] + dLat * i / 10]);
const route = nav.withCum({
  coords, dist: 1000, dur: 120,
  steps: [
    { kind: 'depart', text: '', road: 'Isar Street', dist: 500, dur: 60, at: 0 },
    { kind: 'left', text: '', road: 'Park Road', dist: 500, dur: 60, at: 10 },
    { kind: 'arrive', text: '', road: '', dist: 0, dur: 0, at: 20 },
  ],
});
const dest = { name: 'Cafe', lat: O[1] + dLat, lng: O[0] + dLng };

afterEach(() => { nav.cancelNav(); vi.restoreAllMocks(); vi.mocked(speak).mockClear(); setUnits('km') });

describe('route geometry', () => {
  it('measures the route', () => { expect(route.cum[route.cum.length - 1]).toBeCloseTo(1000, -1) });
  it('finds the next turn and the distance to it', () => {
    const p = nav.progressAt(route, [O[0] + dLng * 0.3, O[1] + 0.00005]);
    expect(p.next?.kind).toBe('left');
    expect(p.toNext).toBeCloseTo(350, -1);
    expect(p.off).toBeCloseTo(5.6, 0);
    expect(p.remain).toBeCloseTo(850, -1);
    expect(Math.round(p.bearing)).toBe(90);
  });
  it('moves on to the arrival after the turn', () => {
    const p = nav.progressAt(route, [O[0] + dLng, O[1] + dLat * 0.5], 10);
    expect(p.next?.kind).toBe('arrive');
    expect(Math.round(p.bearing)).toBe(0);
  });
});

describe('words', () => {
  it('speaks distances in rounded steps', () => {
    expect(nav.sayDist(230)).toBe('250 metres');
    expect(nav.sayDist(1430)).toBe('1.4 kilometres');
    setUnits('mi');
    expect(nav.sayDist(150)).toBe('500 feet');
    expect(nav.sayDist(1609)).toBe('1 mile');
  });
  it('builds instructions', () => {
    expect(nav.phrase(route.steps[1])).toBe('Turn left onto Park Road');
    expect(nav.phrase({ kind: 'roundabout', text: '', road: 'NH 44', dist: 0, dur: 0, at: 0, exit: 2 })).toBe('At the roundabout, take the 2nd exit onto NH 44');
    expect(nav.phrase(route.steps[2], 'Cafe')).toBe('Arrive at Cafe');
  });
});

describe('guidance', () => {
  const plan = async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ coords: route.coords, steps: route.steps, dist: 1000, dur: 120 }), { status: 200 })));
    nav.onFix({ lat: O[1], lng: O[0], t: Date.now(), speed: 0, acc: 5 }); // gives herePosition a recent fix
    await nav.planTo(dest);
  };
  it('plans, then speaks each turn and arrives along a simulated ride', async () => {
    await plan();
    expect(nav.navState()?.route?.steps.length).toBe(3);
    nav.startGuidance(true);
    for (const f of nav.simulateAlong(nav.navState()!.route!, 1000)) nav.onFix(f);
    const said = vi.mocked(speak).mock.calls.map(c => c[0]);
    expect(said[0]).toMatch(/^Starting route to Cafe/);
    expect(said.some(s => /^In \d+ metres, turn left onto Park Road/.test(s))).toBe(true);
    expect(said).toContain('Turn left onto Park Road.');
    expect(said[said.length - 1]).toBe('You have arrived at Cafe.');
    expect(nav.navState()?.phase).toBe('arrived');
  });
  it('reroutes after a few seconds off the route', async () => {
    await plan();
    nav.startGuidance();
    const off = { lat: O[1] - 0.003, lng: O[0] + dLng * 0.5, speed: 8, acc: 5 }; // ~330 m south of the street
    nav.onFix({ ...off, t: 10_000 });
    nav.onFix({ ...off, t: 15_000 });
    expect(vi.mocked(speak).mock.calls.map(c => c[0])).toContain('Rerouting.');
    const body = JSON.parse((vi.mocked(fetch).mock.calls.at(-1)![1] as RequestInit).body as string);
    expect(body.from[1]).toBeCloseTo(off.lat, 5);
  });
});
