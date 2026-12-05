/* Share cards: a ride drawn as a poster (route + numbers) on a canvas, saved as a PNG.
   Drawn without map tiles on purpose: no CORS, works offline, and the route reads at Instagram size. */
import { du, dur, getUnits, hav, kmh, km, outline, plural, su, type Ride } from './ride';
import { sky, temp, windFrom } from './weather';

export type CardFormat = 'post' | 'story';
export const SIZES: Record<CardFormat, [number, number]> = { post: [1080, 1350], story: [1080, 1920] };

const INK = '#0b0b0a', LIGHT = '#f3f0e8', LIME = '#d4ff3a', DIM = '#8f8d87', FAINT = '#3a3936', R1 = '#62605c', R2 = '#b2afa8';
const FONT = '"Instrument Sans Variable", "Instrument Sans", ui-sans-serif, system-ui, sans-serif';
const f = (w: number, px: number) => `${w} ${px}px ${FONT}`;

export async function fontsReady() {
  try { await Promise.all([document.fonts.load(f(400, 40)), document.fonts.load(f(600, 40))]) } catch { /* falls back to system sans */ }
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number) {
  if (ctx.measureText(text).width <= max) return text;
  let t = text; while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t.trimEnd() + '…';
}

function logo(ctx: CanvasRenderingContext2D, x: number, y: number, s: number) {
  // the RideLog compass: white ring, tick at north, lime heading arrow (same geometry as Logo.tsx, viewBox 56..456)
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 400, s / 400); ctx.translate(-56, -56);
  ctx.strokeStyle = LIGHT; ctx.lineWidth = 32; ctx.beginPath(); ctx.arc(256, 256, 150, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 26; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(256, 70); ctx.lineTo(256, 104); ctx.stroke();
  ctx.fillStyle = LIME; ctx.beginPath(); ctx.moveTo(333.9, 178.1); ctx.lineTo(160.8, 242.6); ctx.lineTo(242.2, 269.8); ctx.lineTo(269.4, 351.2); ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** Route in a box, coloured by speed like the in-app map, with start, finish and numbered brake pins. */
function route(ctx: CanvasRenderingContext2D, r: Ride, bx: number, by: number, bw: number, bh: number) {
  const pts: [number, number, number][] = r.pts ? r.pts.map(p => [p[0], p[1], p[3]]) : outline(r).map(p => [p[0], p[1], r.avg]);
  // faint graticule, so the line sits on "paper"
  ctx.save(); ctx.strokeStyle = FAINT; ctx.globalAlpha = .5; ctx.lineWidth = 1.5; ctx.setLineDash([2, 10]);
  for (let gx = bx; gx <= bx + bw + 1; gx += bw / 6) { ctx.beginPath(); ctx.moveTo(gx, by); ctx.lineTo(gx, by + bh); ctx.stroke() }
  for (let gy = by; gy <= by + bh + 1; gy += bw / 6) { ctx.beginPath(); ctx.moveTo(bx, gy); ctx.lineTo(bx + bw, gy); ctx.stroke() }
  ctx.restore();
  if (pts.length < 2) return;
  const k = Math.cos(pts[0][0] * Math.PI / 180);
  let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
  for (const p of pts) { a = Math.min(a, p[1] * k); b = Math.max(b, p[1] * k); c = Math.min(c, p[0]); d = Math.max(d, p[0]) }
  const pad = 48, sc = Math.min((bw - 2 * pad) / Math.max(b - a, 1e-9), (bh - 2 * pad) / Math.max(d - c, 1e-9));
  const ox = bx + (bw - (b - a) * sc) / 2, oy = by + (bh - (d - c) * sc) / 2;
  const X = (lng: number) => ox + (lng * k - a) * sc, Y = (lat: number) => oy + (d - lat) * sc;
  const step = Math.max(1, Math.floor(pts.length / 1500));
  const sm = pts.map((_, i) => { let t = 0, n = 0; for (let j = Math.max(0, i - 5); j <= Math.min(pts.length - 1, i + 5); j++) { t += pts[j][2]; n++ } return t / n });
  const band = (v: number) => { const q = v / Math.max(r.max, 1); return q < .4 ? R1 : q < .75 ? R2 : LIGHT };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  // casing
  ctx.strokeStyle = INK; ctx.lineWidth = 26; ctx.beginPath();
  for (let i = 0; i < pts.length; i += step) i ? ctx.lineTo(X(pts[i][1]), Y(pts[i][0])) : ctx.moveTo(X(pts[i][1]), Y(pts[i][0]));
  ctx.lineTo(X(pts[pts.length - 1][1]), Y(pts[pts.length - 1][0])); ctx.stroke();
  // speed runs
  ctx.lineWidth = 12;
  let i = 0;
  while (i < pts.length - 1) {
    const col = r.pts ? band(sm[i]) : R2; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(X(pts[i][1]), Y(pts[i][0]));
    let j = i + 1; while (j < pts.length - 1 && (r.pts ? band(sm[j]) : R2) === col) { if ((j - i) % step === 0) ctx.lineTo(X(pts[j][1]), Y(pts[j][0])); j++ }
    ctx.lineTo(X(pts[j][1]), Y(pts[j][0])); ctx.stroke(); i = j;
  }
  const s0 = pts[0], s1 = pts[pts.length - 1];
  ctx.fillStyle = LIGHT; ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(X(s1[1]), Y(s1[0]), 13, 0, Math.PI * 2); ctx.stroke(); ctx.fill();
  ctx.fillStyle = INK; ctx.strokeStyle = LIME; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(X(s0[1]), Y(s0[0]), 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  r.brakes.forEach((q, n) => {
    const x = X(q.lng), y = Y(q.lat);
    ctx.fillStyle = LIME; ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.font = f(700, 22); ctx.fillText(String(n + 1), x, y + 1);
  });
  // scale bar: a round distance that's about a fifth of the box wide
  const mPerPx = hav({ lat: c, lng: a / k }, { lat: c, lng: (a + 1 / sc) / k });
  const unitM = getUnits() === 'mi' ? 1609.344 : 1000, want = bw / 5 * mPerPx / unitM;
  const nice = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 50].reduce((p, n) => Math.abs(n - want) < Math.abs(p - want) ? n : p);
  const len = nice * unitM / mPerPx;
  if (isFinite(len) && len > 20) {
    const sx = bx + bw - len, sy = by + bh - 6;
    ctx.strokeStyle = DIM; ctx.lineWidth = 3; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(sx, sy - 10); ctx.lineTo(sx, sy); ctx.lineTo(sx + len, sy); ctx.lineTo(sx + len, sy - 10); ctx.stroke();
    ctx.fillStyle = DIM; ctx.font = f(500, 22); ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillText(`${nice} ${du()}`, bx + bw, sy - 14);
  }
}

function stat(ctx: CanvasRenderingContext2D, x: number, y: number, label: string, value: string, unit: string, size: number, color = LIGHT) {
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = DIM; ctx.font = f(500, 26); ctx.fillText(label.toUpperCase(), x, y);
  ctx.fillStyle = color; ctx.font = f(600, size); ctx.fillText(value, x, y + size * 1.02);
  if (unit) { const w = ctx.measureText(value).width; ctx.fillStyle = DIM; ctx.font = f(400, size * .36); ctx.fillText(unit, x + w + 8, y + size * 1.02) }
}

/** Draw the card. The canvas is sized to the format (1080 wide). */
export function drawCard(canvas: HTMLCanvasElement, r: Ride, format: CardFormat) {
  const [W, H] = SIZES[format]; canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const story = format === 'story', P = 72;
  ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H);

  // header: logo + wordmark, date on the right. Stories leave room for Instagram's own top bar.
  const hy = story ? 150 : 72;
  logo(ctx, P, hy, 56);
  ctx.fillStyle = LIGHT; ctx.font = f(600, 38); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText('RideLog', P + 72, hy + 29);
  const dt = new Date(r.start);
  const date = dt.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) + '  ·  ' + dt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  ctx.fillStyle = DIM; ctx.font = f(500, 28); ctx.textAlign = 'right'; ctx.fillText(date, W - P, hy + 29);

  // route
  const ry = hy + 100, rh = story ? 860 : 700;
  route(ctx, r, P, ry, W - 2 * P, rh);

  // name
  let y = ry + rh + (story ? 110 : 84);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = LIGHT; ctx.font = f(600, 64);
  ctx.fillText(fit(ctx, r.name, W - 2 * P), P, y);

  // the three big numbers; distance in lime
  y += 64;
  const col = (W - 2 * P) / 3, big = story ? 104 : 92;
  stat(ctx, P, y, 'Distance', km(r.dist), du(), big, LIME);
  stat(ctx, P + col, y, 'Time', dur(r.moving).replace(' min', 'm').replace(' h ', 'h '), '', big);
  stat(ctx, P + col * 2, y, 'Top speed', String(kmh(r.max)), su(), big);

  // hairline, then the small row
  y += big + (story ? 80 : 62);
  ctx.strokeStyle = FAINT; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(P, y - 40); ctx.lineTo(W - P, y - 40); ctx.stroke();
  const small: string[] = [`Avg ${kmh(r.avg)} ${su()}`, plural(r.brakes.length, 'hard brake')];
  if (r.weather) small.push(`${temp(r.weather.t, getUnits())} ${sky(r.weather.code).label.toLowerCase()}, wind ${kmh(r.weather.wind)} ${su()} ${windFrom(r.weather.dir)}`);
  ctx.font = f(500, 30); ctx.textBaseline = 'alphabetic';
  let x = P;
  small.forEach((t, n) => {
    if (n) { ctx.fillStyle = LIME; ctx.beginPath(); ctx.arc(x + 14, y - 10, 5, 0, Math.PI * 2); ctx.fill(); x += 40 }
    ctx.fillStyle = n === 1 && r.brakes.length ? LIME : LIGHT; const s = fit(ctx, t, W - P - x); ctx.fillText(s, x, y); x += ctx.measureText(s).width + 12;
  });

  // footer
  ctx.fillStyle = DIM; ctx.font = f(500, 24); ctx.textAlign = 'left';
  ctx.fillText('Recorded with RideLog', P, H - (story ? 200 : 64));
}

export async function cardBlob(r: Ride, format: CardFormat): Promise<Blob> {
  await fontsReady();
  const c = document.createElement('canvas'); drawCard(c, r, format);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('Couldn’t make the image.')), 'image/png'));
}

export const fileName = (r: Ride, format: CardFormat) => `ridelog-${(r.name || 'ride').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ride'}-${format}.png`;
