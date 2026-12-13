import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SEEDS, fixture, fixturePath } from './fixtures';

// The firmware's native tests check the C++ brake rule against these files, so they must match today's ride.ts.
describe('firmware test rides', () => {
  it.each(SEEDS)('ride-%i.txt matches the app\'s Recorder (regenerate: npx tsx firmware/tools/fixtures.ts)', (seed) => {
    expect(readFileSync(fixturePath(seed), 'utf8') === fixture(seed)).toBe(true);
  });
  it('the test rides include hard brakes, with and without a jolt', () => {
    const brakes = SEEDS.flatMap((s) => JSON.parse(fixture(s).split('\n').find((l) => l.startsWith('XB,'))!.slice(3)));
    expect(brakes.length).toBeGreaterThan(2);
    expect(brakes.some((b: any) => b.jolt)).toBe(true);
  });
});
