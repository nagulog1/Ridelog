/* Lifetime and weekly numbers for the Profile page, worked out from the rides on hand. */
import { per10, type Ride } from './ride';

const DAY = 86400000;
/** Monday 00:00 local time of the week containing t. */
export function weekStart(t: number) { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime() }

export function riderStats(all: Ride[], now = Date.now()) {
  const rides = all.filter(r => !r.demo);
  const dist = rides.reduce((a, r) => a + r.dist, 0);
  const moving = rides.reduce((a, r) => a + r.moving, 0);
  const brakes = rides.reduce((a, r) => a + r.brakes.length, 0);
  const top = rides.reduce<Ride | null>((a, r) => !a || r.max > a.max ? r : a, null);
  const smoothest = rides.filter(r => r.dist >= 2000).reduce<Ride | null>((a, r) => !a || per10(r) < per10(a) ? r : a, null);
  const w0 = weekStart(now);
  // the last 8 weeks, oldest first, in metres
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const s = weekStart(w0 - (7 - i) * 7 * DAY + DAY), e = s + 7 * DAY;
    return { start: s, dist: rides.filter(r => r.start >= s && r.start < e).reduce((a, r) => a + r.dist, 0) };
  });
  // weeks in a row with at least one ride, counting back from this week (or last week if none yet this week)
  let streak = 0;
  const has = (s: number) => rides.some(r => r.start >= s && r.start < s + 7 * DAY);
  let s = has(w0) ? w0 : weekStart(w0 - DAY);
  while (has(s)) { streak++; s = weekStart(s - DAY) }
  return { count: rides.length, dist, moving, brakes, top, smoothest, weeks, thisWeek: weeks[7].dist, streak };
}
