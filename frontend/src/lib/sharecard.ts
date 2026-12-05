/* Share cards: a ride drawn as a poster (route + numbers) on a canvas, saved as a PNG.
   Layout is design A ("Route poster") from the Adobe Express designs.
   Drawn without map tiles on purpose: no CORS, works offline, and the route reads at Instagram size. */
import { du, dur, getUnits, kmh, km, outline, plural, su, type Ride } from './ride';
import { sky, temp, windFrom } from './weather';

export type CardFormat = 'post' | 'story';
export const SIZES: Record<CardFormat, [number, number]> = { post: [1080, 1350], story: [1080, 1920] };

const INK = '#0b0b0a', LIGHT = '#f3f0e8', LIME = '#d4ff3a', DIM = '#8f8d87', FAINT = '#2a2a27';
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

/** Route in a box: one headlight-white line, lime start ring, white finish dot, numbered lime brake pins (design A). */
function route(ctx: CanvasRenderingContext2D, r: Ride, bx: number, by: number, bw: number, bh: number) {
  const pts = r.pts ? r.pts.map(p => [p[0], p[1]] as [number, number]) : outline(r);
  if (pts.length < 2) return;
  const k = Math.cos(pts[0][0] * Math.PI / 180);
  let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
  for (const p of pts) { a = Math.min(a, p[1] * k); b = Math.max(b, p[1] * k); c = Math.min(c, p[0]); d = Math.max(d, p[0]) }
  const pad = 40, sc = Math.min((bw - 2 * pad) / Math.max(b - a, 1e-9), (bh - 2 * pad) / Math.max(d - c, 1e-9));
  const ox = bx + (bw - (b - a) * sc) / 2, oy = by + (bh - (d - c) * sc) / 2;
  const X = (lng: number) => ox + (lng * k - a) * sc, Y = (lat: number) => oy + (d - lat) * sc;
  const step = Math.max(1, Math.floor(pts.length / 1500));
  const line = () => { ctx.beginPath(); for (let i = 0; i < pts.length; i += step) i ? ctx.lineTo(X(pts[i][1]), Y(pts[i][0])) : ctx.moveTo(X(pts[i][1]), Y(pts[i][0])); ctx.lineTo(X(pts[pts.length - 1][1]), Y(pts[pts.length - 1][0])); ctx.stroke() };
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = 26; line();
  ctx.strokeStyle = LIGHT; ctx.lineWidth = 12; line();
  const s0 = pts[0], s1 = pts[pts.length - 1];
  ctx.fillStyle = LIGHT; ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(X(s1[1]), Y(s1[0]), 13, 0, Math.PI * 2); ctx.stroke(); ctx.fill();
  ctx.fillStyle = INK; ctx.strokeStyle = LIME; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(X(s0[1]), Y(s0[0]), 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  r.brakes.forEach((q, n) => {
    const x = X(q.lng), y = Y(q.lat);
    ctx.fillStyle = LIME; ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK; ctx.font = f(600, 22); ctx.fillText(String(n + 1), x, y + 1);
  });
}

/** Text whose top sits at y, like the CSS boxes in the Express design (line-height 1.1). */
function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, weight: number, color: string, align: CanvasTextAlign = 'left', spacing = 0) {
  ctx.font = f(weight, size); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'top';
  (ctx as any).letterSpacing = spacing + 'px';
  ctx.fillText(s, x, y + size * 0.05);
  (ctx as any).letterSpacing = '0px';
  return ctx.measureText(s).width + spacing * s.length;
}

/** A big number with a small grey unit after it. */
function figure(ctx: CanvasRenderingContext2D, x: number, y: number, label: string, value: string, unit: string, color: string) {
  text(ctx, label.toUpperCase(), x, y, 24, 500, DIM, 'left', 2);
  const w = text(ctx, value, x, y + 30, 96, 600, color);
  if (unit) text(ctx, ' ' + unit, x + w, y + 30 + 96 * 0.62, 34, 500, DIM);
}

/** Draw the card (design A, "Route poster", from the Adobe Express file). The canvas is sized to the format. */
export function drawCard(canvas: HTMLCanvasElement, r: Ride, format: CardFormat) {
  const [W, H] = SIZES[format]; canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const P = 72;
  // Stories leave room for Instagram's own top bar and reply box, and give the route more height.
  const L = format === 'story'
    ? { head: 170, routeTop: 280, routeH: 940, name: 1270 }
    : { head: 72, routeTop: 172, routeH: 700, name: 900 };
  ctx.fillStyle = INK; ctx.fillRect(0, 0, W, H);

  logo(ctx, P, L.head, 56);
  text(ctx, 'RideLog', P + 72, L.head + 8, 38, 600, LIGHT);
  const dt = new Date(r.start);
  const date = dt.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/,/g, '') + ' · ' + dt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  text(ctx, date, W - P, L.head + 14, 28, 500, DIM, 'right');

  route(ctx, r, P, L.routeTop, W - 2 * P, L.routeH);

  ctx.font = f(600, 64);
  text(ctx, fit(ctx, r.name, W - 2 * P), P, L.name, 64, 600, LIGHT);

  const y = L.name + 100, col = (W - 2 * P) / 3;
  figure(ctx, P, y, 'Distance', km(r.dist), du(), LIME);
  figure(ctx, P + col, y, 'Time', dur(r.moving).replace(' min', 'm').replace(' h ', 'h '), '', LIGHT);
  figure(ctx, P + col * 2, y, 'Top speed', String(kmh(r.max)), su(), LIGHT);

  ctx.fillStyle = FAINT; ctx.fillRect(P, y + 170, W - 2 * P, 2);
  const small: { t: string; c: string }[] = [{ t: `Avg ${kmh(r.avg)} ${su()}`, c: LIGHT }, { t: plural(r.brakes.length, 'hard brake'), c: r.brakes.length ? LIME : LIGHT }];
  if (r.weather) small.push({ t: `${temp(r.weather.t, getUnits())} ${sky(r.weather.code).label.toLowerCase()}, wind ${kmh(r.weather.wind)} ${su()} ${windFrom(r.weather.dir)}`, c: LIGHT });
  let x = P; const sy = y + 196;
  small.forEach((s, n) => {
    if (n) { ctx.fillStyle = LIME; ctx.beginPath(); ctx.arc(x + 16, sy + 18, 6, 0, Math.PI * 2); ctx.fill(); x += 44 }
    ctx.font = f(500, 30); x += text(ctx, fit(ctx, s.t, W - P - x), x, sy, 30, 500, s.c) + 12;
  });

  text(ctx, 'Recorded with RideLog', P, format === 'story' ? H - 240 : y + 272, 24, 500, DIM);
}

export async function cardBlob(r: Ride, format: CardFormat): Promise<Blob> {
  await fontsReady();
  const c = document.createElement('canvas'); drawCard(c, r, format);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('Couldn’t make the image.')), 'image/png'));
}

export const fileName = (r: Ride, format: CardFormat) => `ridelog-${(r.name || 'ride').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ride'}-${format}.png`;
