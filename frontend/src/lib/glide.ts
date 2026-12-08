/* Smooth motion for the rider on the map. GPS gives a fix about once a second, so moving the icon straight to each fix
   makes it hop. Glide animates from where the icon is drawn now to the new fix over about the time between fixes,
   at a steady speed so one fix flows into the next, and turns it the short way round (350° to 10° is 20°, not 340°).
   The icon trails the newest fix by up to one fix, which is what keeps the motion continuous. */

export type Pose = { lng: number; lat: number; heading: number };

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** The signed turn from a to b in degrees, in (-180, 180]. */
export const turnBy = (a: number, b: number) => { const d = ((b - a) % 360 + 540) % 360 - 180; return d === -180 ? 180 : d };
const metres = (a: Pose, b: Pose) => {
  const k = Math.PI / 180, x = (b.lng - a.lng) * k * Math.cos((a.lat + b.lat) / 2 * k), y = (b.lat - a.lat) * k;
  return Math.hypot(x, y) * 6371000;
};
/** Where the glide is at fraction k (0..1) between two poses. */
export function between(a: Pose, b: Pose, k: number): Pose {
  const h = a.heading + turnBy(a.heading, b.heading) * k;
  return { lng: a.lng + (b.lng - a.lng) * k, lat: a.lat + (b.lat - a.lat) * k, heading: ((h % 360) + 360) % 360 };
}

export class Glide {
  /** The pose drawn right now. */
  cur: Pose | null = null;
  private from: Pose | null = null;
  private to: Pose | null = null;
  private t0 = 0; private dur = 0; private raf = 0; private lastAt = 0;
  constructor(private draw: (p: Pose) => void) {}

  /** A new fix arrived: head for it. Big jumps (first fix, GPS coming back after a tunnel) snap instead. */
  set(target: Pose, now = performance.now()) {
    // React re-renders for many reasons; only a new fix restarts the glide.
    const last = this.to ?? this.cur;
    if (last && last.lng === target.lng && last.lat === target.lat && last.heading === target.heading) { this.redraw(); return }
    const gap = this.lastAt ? now - this.lastAt : 1000; this.lastAt = now;
    if (!this.cur || reduced() || metres(this.cur, target) > 250 || gap > 5000) { this.cancel(); this.cur = this.to = target; this.from = null; this.draw(target); return }
    this.from = this.cur; this.to = target; this.t0 = now;
    // Last as long as the gap between fixes, so the icon arrives just as the next one comes in.
    this.dur = Math.max(250, Math.min(1500, gap));
    if (!this.raf) this.raf = requestAnimationFrame(this.frame);
  }
  /** Draw the current pose again (for example after the camera mode changed). */
  redraw() { if (this.cur) this.draw(this.cur) }
  cancel() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0 }

  private frame = (now: number) => {
    this.raf = 0;
    if (!this.from || !this.to) return;
    const k = Math.min(1, Math.max(0, (now - this.t0) / this.dur));
    this.cur = between(this.from, this.to, k);
    this.draw(this.cur);
    if (k < 1) this.raf = requestAnimationFrame(this.frame);
  };
}
