/* Real-world maps on MapLibre GL with CARTO's free vector basemaps: the same engine and tiles mapcn uses, no API key.
   Swap the style URLs (VITE_MAP_STYLE_LIGHT / _DARK) for MapTiler, Stadia or your own style to change the look. */
import { useEffect, useRef, useState } from 'react';
import { LocateFixed } from 'lucide-react';
import { isDarkTheme, useTheme } from '../lib/theme';
import * as maplibregl from 'maplibre-gl';
import { riderEl, turns, useRiderIcon, type RiderIcon } from '../lib/riderIcon';
import { Glide, type Pose } from '../lib/glide';
import { bearingOf } from '../lib/nav';
type LngLatLike = maplibregl.LngLatLike; type MLMap = maplibregl.Map; type Marker = maplibregl.Marker;
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre 6 looks for its worker next to its own module file. Vite bundles the library into our chunk and doesn't
// copy the worker, so without this every map 404s the worker and draws no tiles and no route. Point it at a copy Vite emits.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
maplibregl.setWorkerUrl(workerUrl);
import { kmh, outline, su, type Ride } from '../lib/ride';

const LIGHT = import.meta.env.VITE_MAP_STYLE_LIGHT || 'https://basemaps.cartocdn.com/gl/positron-gl-style/style.json';
const DARK = import.meta.env.VITE_MAP_STYLE_DARK || 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
const isDark = isDarkTheme; // follows the app's light/dark switch; maps rebuild when it changes

// Resolve a CSS colour (tokens can be color-mix(), which MapLibre can't parse) to plain rgb() by painting one pixel.
export function cssColor(v: string) {
  const p = document.createElement('i'); p.style.color = v; document.body.appendChild(p); const c = getComputedStyle(p).color; p.remove();
  if (c.startsWith('rgb')) return c;
  const cx = document.createElement('canvas').getContext('2d'); if (!cx) return c;
  cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const [r, g, b] = cx.getImageData(0, 0, 1, 1).data; return `rgb(${r}, ${g}, ${b})`;
}
export function makeMap(el: HTMLElement, center: LngLatLike = [11.5755, 48.1372], zoom = 13) {
  const map = new maplibregl.Map({ container: el, style: isDark() ? DARK : LIGHT, center, zoom, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false });
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  // Keep the map credit folded into its (i) button so it never sits on top of the legend; tap it to read.
  map.once('load', () => el.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
  map.touchZoomRotate.disableRotation();
  // If the basemap can't load (offline, blocked), fall back to a plain background so the route still draws.
  let fellBack = false;
  map.on('error', (e: any) => {
    if (fellBack || map.isStyleLoaded()) return;
    const msg = String(e?.error?.message ?? '');
    if (!/style|Failed to fetch|NetworkError|load/i.test(msg)) return;
    fellBack = true;
    map.setStyle({ version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': cssColor('var(--surface)') } }] });
  });
  return map;
}
export function el(cls: string, text?: string | number) { const d = document.createElement('div'); d.className = cls; if (text != null) d.textContent = String(text); return d }
const pin = (n: number) => el('pin', n);

/** Press and hold on the map (or right-click on a computer) to pick a spot. Moving the finger cancels it. */
export function onLongPress(map: MLMap, cb: (lat: number, lng: number) => void) {
  let timer = 0, x = 0, y = 0, firedAt = 0;
  const box = map.getCanvasContainer();
  const clear = () => { clearTimeout(timer); timer = 0 };
  const fire = (px: number, py: number) => { firedAt = Date.now(); const r = box.getBoundingClientRect(); const ll = map.unproject([px - r.left, py - r.top]); try { navigator.vibrate?.(30) } catch { /* none */ } cb(ll.lat, ll.lng) };
  box.addEventListener('touchstart', e => { if (e.touches.length !== 1) return clear(); x = e.touches[0].clientX; y = e.touches[0].clientY; clear(); timer = window.setTimeout(() => fire(x, y), 550) }, { passive: true });
  box.addEventListener('touchmove', e => { if (Math.hypot(e.touches[0].clientX - x, e.touches[0].clientY - y) > 10) clear() }, { passive: true });
  box.addEventListener('touchend', clear); box.addEventListener('touchcancel', clear);
  map.on('contextmenu', e => { if (Date.now() - firedAt > 800) { firedAt = Date.now(); cb(e.lngLat.lat, e.lngLat.lng) } });
}
export const onLoad = (map: MLMap, f: () => void) => { if (map.isStyleLoaded()) f(); else map.once('style.load', f) };

/** The map shown while riding: the track grows, the rider's icon glides from fix to fix with the camera following it, brake pins drop in.
    Drag the map to look around, then tap Re-centre to follow again. */
export function LiveMap({ pts, brakes, className = 'map', bottom = 0 }: { pts: { lat: number; lng: number }[]; brakes: { lat: number; lng: number }[]; className?: string; bottom?: number }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const icon = useRiderIcon();
  const [follow, setFollow] = useState(true);
  const followRef = useRef(follow); followRef.current = follow;
  const st = useRef<{ map: MLMap; ready: boolean; me?: Marker; meIcon?: string; heading: number; pins: number; centered: boolean; glide: Glide; tail?: [number, number] } | null>(null);
  useEffect(() => {
    const map = makeMap(box.current!);
    const s: NonNullable<typeof st.current> = { map, ready: false, pins: 0, centered: false, heading: 0, glide: new Glide(p => draw(p)) };
    st.current = s;
    // Each animation frame: move the icon, stretch the line's last bit to it, and keep the camera on it.
    const draw = (p: Pose) => {
      const ll: [number, number] = [p.lng, p.lat];
      s.me?.setLngLat(ll).setRotation(s.meIcon && turns(s.meIcon as RiderIcon) ? p.heading : 0);
      if (s.ready && s.tail) (map.getSource('track-head') as maplibregl.GeoJSONSource | undefined)?.setData(lineOf([s.tail, ll]));
      if (!s.centered) { map.jumpTo({ center: ll, zoom: 16 }); s.centered = true }
      // Don't fight the rider while they pinch or tap +/-: catch up once the map stops.
      else if (followRef.current && !map.isMoving()) map.jumpTo({ center: ll });
    };
    map.on('dragstart', () => setFollow(false));
    onLoad(map, () => {
      map.addSource('track', { type: 'geojson', data: lineOf([]) });
      map.addSource('track-head', { type: 'geojson', data: lineOf([]) });
      const casing = { 'line-color': cssColor('var(--casing)'), 'line-width': 10 }, ink = { 'line-color': cssColor('var(--r2)'), 'line-width': 5 };
      const round = { 'line-cap': 'round', 'line-join': 'round' } as const;
      map.addLayer({ id: 'track-casing', type: 'line', source: 'track', paint: casing, layout: round });
      map.addLayer({ id: 'track-head-casing', type: 'line', source: 'track-head', paint: casing, layout: round });
      map.addLayer({ id: 'track', type: 'line', source: 'track', paint: ink, layout: round });
      map.addLayer({ id: 'track-head', type: 'line', source: 'track-head', paint: ink, layout: round });
      s.ready = true; s.glide.redraw();
    });
    return () => { s.glide.cancel(); map.remove(); st.current = null };
  }, [theme]);
  useEffect(() => { st.current?.map.setPadding({ top: 0, left: 0, right: 0, bottom }); st.current?.glide.redraw() }, [bottom, theme]);
  // Back to following: glide the camera over to the rider, then the frames take over.
  useEffect(() => { const s = st.current; if (s && follow && s.glide.cur) s.map.easeTo({ center: [s.glide.cur.lng, s.glide.cur.lat], duration: 500 }) }, [follow]);
  useEffect(() => {
    const s = st.current; if (!s) return;
    const last = pts[pts.length - 1];
    // The drawn track stops one fix back; the short "head" line runs from there to the gliding icon.
    if (s.ready) (s.map.getSource('track') as maplibregl.GeoJSONSource | undefined)?.setData(lineOf(pts.slice(0, -1).map(p => [p.lng, p.lat])));
    if (last) {
      const prev = pts[pts.length - 2];
      s.tail = prev ? [prev.lng, prev.lat] : [last.lng, last.lat];
      if (s.me && s.meIcon !== icon) { s.me.remove(); s.me = undefined }
      if (!s.me) { s.me = new maplibregl.Marker({ element: riderEl(icon), rotationAlignment: 'map' }).setLngLat(s.glide.cur ? [s.glide.cur.lng, s.glide.cur.lat] : [last.lng, last.lat]).addTo(s.map); s.meIcon = icon }
      // Which way they're heading, from the last few metres of track (a stop doesn't spin the icon).
      for (let i = pts.length - 2; i >= 0; i--) {
        const p = pts[i]; if (Math.abs(p.lat - last.lat) + Math.abs(p.lng - last.lng) < 4e-5) continue;
        s.heading = bearingOf([p.lng, p.lat], [last.lng, last.lat]); break;
      }
      s.glide.set({ lng: last.lng, lat: last.lat, heading: s.heading });
    }
    for (; s.pins < brakes.length; s.pins++) new maplibregl.Marker({ element: pin(s.pins + 1) }).setLngLat([brakes[s.pins].lng, brakes[s.pins].lat]).addTo(s.map);
  });
  return (
    <div className={className}>
      <div ref={box} style={{ position: 'absolute', inset: 0 }} />
      {!follow && <RecentreButton bottom={bottom} onClick={() => setFollow(true)} />}
    </div>
  );
}
const lineOf = (c: [number, number][]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: c } });
/** Shown after the rider drags the map away from themselves. */
export function RecentreButton({ bottom, onClick }: { bottom: number; onClick: () => void }) {
  return (
    <button onClick={onClick} style={{ bottom: bottom + 12 }}
      className="absolute right-3 z-10 flex h-11 items-center gap-2 rounded-full bg-card px-4 text-sm font-semibold shadow-float">
      <LocateFixed className="size-4" />Re-centre
    </button>
  );
}

const band = (k: number, max: number) => { if (!max) return 1; const f = k / Math.max(max, 1); return f < .4 ? 0 : f < .75 ? 1 : 2 };

/** The finished ride: route coloured by speed, start and finish flags, numbered brake pins. */
export function RideMap({ ride, ghost, focus, padding = 32, className = 'map', onPick }: { ride: Ride; className?: string; onPick?: (lat: number, lng: number) => void; ghost?: [number, number] | null; focus?: { lat: number; lng: number; n: number } | null; padding?: number | { top: number; bottom: number; left: number; right: number } }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const st = useRef<{ map: MLMap; ghost?: Marker } | null>(null);
  const pickRef = useRef(onPick); pickRef.current = onPick;
  useEffect(() => {
    const pts = ride.pts ?? outline(ride).map(([a, b]) => [a, b, 0, ride.avg] as [number, number, number, number]); if (pts.length < 2) return;
    let w = Infinity, e = -Infinity, s = Infinity, n = -Infinity;
    for (const p of pts) { w = Math.min(w, p[1]); e = Math.max(e, p[1]); s = Math.min(s, p[0]); n = Math.max(n, p[0]) }
    const map = makeMap(box.current!, [(w + e) / 2, (s + n) / 2]);
    map.fitBounds([[w, s], [e, n]], { padding, duration: 0 });
    st.current = { map };
    if (onPick) onLongPress(map, (a, b) => pickRef.current?.(a, b));
    // split the track into runs of the same speed band so each run gets its own colour
    const feats: any[] = []; let run: number[][] = [], cur = -1;
    // colour by a ~10 s rolling average, so GPS jitter doesn't chop the line into dashes
    const sm = pts.map((_, i) => { let t = 0, n = 0; for (let j = Math.max(0, i - 5); j <= Math.min(pts.length - 1, i + 5); j++) { t += pts[j][3]; n++ } return t / n });
    for (let i = 0; i < pts.length; i++) { const p = pts[i], b = band(sm[i], ride.max); if (b !== cur) { if (run.length > 1) feats.push({ type: 'Feature', properties: { b: cur }, geometry: { type: 'LineString', coordinates: run } }); run = run.length ? [run[run.length - 1]] : []; cur = b } run.push([p[1], p[0]]) }
    if (run.length > 1) feats.push({ type: 'Feature', properties: { b: cur }, geometry: { type: 'LineString', coordinates: run } });
    onLoad(map, () => {
      map.addSource('ride', { type: 'geojson', data: { type: 'FeatureCollection', features: feats } });
      map.addLayer({ id: 'ride-casing', type: 'line', source: 'ride', paint: { 'line-color': cssColor('var(--casing)'), 'line-width': 11, 'line-opacity': .95 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
      map.addLayer({ id: 'ride', type: 'line', source: 'ride', paint: { 'line-color': ['match', ['get', 'b'], 0, cssColor('var(--r1)'), 1, cssColor('var(--r2)'), cssColor('var(--r3)')], 'line-width': 6 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
    });
    new maplibregl.Marker({ element: el('flag') }).setLngLat([pts[0][1], pts[0][0]]).addTo(map);
    new maplibregl.Marker({ element: el('flag end') }).setLngLat([pts[pts.length - 1][1], pts[pts.length - 1][0]]).addTo(map);
    ride.brakes.forEach((b, i) => {
      const pop = new maplibregl.Popup({ offset: 16, closeButton: false });
      const body = document.createElement('div'); const strong = document.createElement('b'); strong.textContent = `Hard brake ${i + 1}`;
      body.append(strong, document.createElement('br'), `${kmh(b.from)} to ${kmh(b.to)} ${su()}, ${b.g.toFixed(2)} g`); pop.setDOMContent(body);
      new maplibregl.Marker({ element: pin(i + 1) }).setLngLat([b.lng, b.lat]).setPopup(pop).addTo(map);
    });
    return () => { map.remove(); st.current = null };
  }, [ride, theme]);
  useEffect(() => {
    const s = st.current; if (!s || !ghost) return;
    const ll: LngLatLike = [ghost[1], ghost[0]];
    if (!s.ghost) s.ghost = new maplibregl.Marker({ element: el('ghostdot') }).setLngLat(ll).addTo(s.map); else s.ghost.setLngLat(ll);
    if (!s.map.getBounds().contains(ll)) s.map.jumpTo({ center: ll });
  }, [ghost]);
  useEffect(() => { const s = st.current; if (s && focus) s.map.flyTo({ center: [focus.lng, focus.lat], zoom: 17, duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900 }) }, [focus]);
  return <div className={className} ref={box} />;
}

/** Every ride drawn on one map. Lines are faint, so the streets you ride most glow brightest. */
export function HeatMap({ rides, className = 'map' }: { rides: Ride[]; className?: string }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const lines = rides.map(r => outline(r)).filter(l => l.length > 1);
    if (!lines.length) return;
    let w = Infinity, e = -Infinity, s = Infinity, n = -Infinity;
    for (const l of lines) for (const p of l) { w = Math.min(w, p[1]); e = Math.max(e, p[1]); s = Math.min(s, p[0]); n = Math.max(n, p[0]) }
    const map = makeMap(box.current!, [(w + e) / 2, (s + n) / 2], 12);
    map.fitBounds([[w, s], [e, n]], { padding: 40, duration: 0 });
    const data = { type: 'FeatureCollection', features: lines.map(l => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: l.map(p => [p[1], p[0]]) } })) } as any;
    const lime = cssColor('var(--heat)');
    onLoad(map, () => {
      map.addSource('heat', { type: 'geojson', data });
      map.addLayer({ id: 'heat-glow', type: 'line', source: 'heat', paint: { 'line-color': lime, 'line-opacity': .12, 'line-blur': 6, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 6, 16, 16] }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
      map.addLayer({ id: 'heat', type: 'line', source: 'heat', paint: { 'line-color': lime, 'line-opacity': .45, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.2, 16, 3.5] }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
    });
    return () => map.remove();
  }, [rides, theme]);
  return <div className={className} ref={box} />;
}

/* ---------- pinned places ---------- */
export type MapPlace = { id: string; lat: number; lng: number; caption: string; friend?: string | null };

/** A teardrop pin: lime for yours, white for a friend's. Anchored at its tip. */
function placeEl(p: MapPlace, onTap?: (id: string) => void) {
  // MapLibre positions a marker with its own transform, so the rotated pin sits inside a plain wrapper.
  const d = el('place-wrap'); d.appendChild(el(p.friend ? 'place friend' : 'place'));
  d.setAttribute('role', 'button'); d.setAttribute('aria-label', (p.friend ? `${p.friend}: ` : 'Your place: ') + (p.caption || 'Pinned place'));
  if (onTap) d.addEventListener('click', e => { e.stopPropagation(); onTap(p.id) });
  return d;
}

/**
 * Map of pinned places. Long-press anywhere to drop a new pin; tap a pin to open it.
 * Fits all pins on first load; `focus` flies to one; `me` shows where you are.
 */
export function PlacesMap({ places, focus, me, draft, onPick, onSelect, className = 'map', padding = 48 }: {
  places: MapPlace[]; focus?: { lat: number; lng: number; k: number } | null; me?: { lat: number; lng: number } | null;
  draft?: { lat: number; lng: number } | null; onPick?: (ll: { lat: number; lng: number }) => void; onSelect?: (id: string) => void;
  className?: string; padding?: number | { top: number; bottom: number; left: number; right: number };
}) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const st = useRef<{ map: MLMap; markers: Marker[]; me?: Marker; draft?: Marker; fitted: boolean; touched: boolean } | null>(null);
  const cb = useRef({ onPick, onSelect }); cb.current = { onPick, onSelect };
  useEffect(() => {
    const first = places[0] ?? me;
    const map = makeMap(box.current!, first ? [first.lng, first.lat] : undefined, first ? 14 : 12);
    const s = { map, markers: [], fitted: false, touched: false }; st.current = s;
    // Until the rider pans or zooms, keep every pin in view as friends' pins arrive.
    map.on('movestart', (e: any) => { if (e.originalEvent) s.touched = true });
    onLongPress(map, (lat, lng) => cb.current.onPick?.({ lat, lng }));
    return () => { map.remove(); st.current = null };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the map is built once per theme; pins update below
  }, [theme]);
  useEffect(() => {
    const s = st.current; if (!s) return;
    s.markers.forEach(m => m.remove());
    s.markers = places.map(p => new maplibregl.Marker({ element: placeEl(p, id => cb.current.onSelect?.(id)), anchor: 'bottom' }).setLngLat([p.lng, p.lat]).addTo(s.map));
    if (!s.touched && places.length) {
      s.fitted = true;
      if (places.length === 1) s.map.jumpTo({ center: [places[0].lng, places[0].lat], zoom: 15 });
      else {
        let w = Infinity, e = -Infinity, so = Infinity, n = -Infinity;
        for (const p of places) { w = Math.min(w, p.lng); e = Math.max(e, p.lng); so = Math.min(so, p.lat); n = Math.max(n, p.lat) }
        s.map.fitBounds([[w, so], [e, n]], { padding, duration: 0, maxZoom: 15 });
      }
    }
  }, [places, theme]);
  useEffect(() => {
    const s = st.current; if (!s || !me) return;
    if (!s.me) s.me = new maplibregl.Marker({ element: el('me') }).setLngLat([me.lng, me.lat]).addTo(s.map); else s.me.setLngLat([me.lng, me.lat]);
    if (!s.touched && !places.length) { s.fitted = true; s.map.jumpTo({ center: [me.lng, me.lat], zoom: 15 }) }
  }, [me?.lat, me?.lng, theme]);
  useEffect(() => {
    const s = st.current; if (!s) return;
    s.draft?.remove(); s.draft = undefined;
    if (draft) { const w = el('place-wrap'); w.appendChild(el('place draft')); s.draft = new maplibregl.Marker({ element: w, anchor: 'bottom' })
      .setLngLat([draft.lng, draft.lat]).addTo(s.map) }
  }, [draft?.lat, draft?.lng, theme]);
  useEffect(() => { const s = st.current; if (s && focus) s.map.flyTo({ center: [focus.lng, focus.lat], zoom: Math.max(s.map.getZoom(), 15), duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700 }) }, [focus?.k]);
  return <div className={className} ref={box} />;
}
