/* The map for turn-by-turn: the route ahead in lime, the destination flag, the rider as an arrow.
   While guiding, the map turns with the rider and keeps them low on screen so the road ahead shows.
   Drag the map to look around, then tap Re-centre to follow again. */
import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { useTheme } from '../lib/theme';
import { ahead, type Dest, type Progress, type Route } from '../lib/nav';
import { cssColor, el, makeMap, onLoad, onLongPress, RecentreButton } from './maps';
import { Glide, type Pose } from '../lib/glide';
import { riderEl, useRiderIcon } from '../lib/riderIcon';

type Props = {
  route: Route | null; progress: Progress | null; dest: Dest | null; active: boolean;
  /** the live track while recording */
  pts?: { lat: number; lng: number }[];
  /** the rider's raw position, used when there's no route progress yet */
  me?: { lat: number; lng: number } | null;
  top?: number; bottom?: number;
  onPick?: (lat: number, lng: number) => void;
};
const line = (c: [number, number][]) => ({ type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: c } });

export function NavMap({ route, progress, dest, active, pts = [], me, top = 0, bottom = 0, onPick }: Props) {
  const icon = useRiderIcon();
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const st = useRef<{ map: maplibregl.Map; ready: boolean; me?: maplibregl.Marker; meIcon?: string; dest?: maplibregl.Marker; glide: Glide; head?: [number, number] } | null>(null);
  const [follow, setFollow] = useState(true);
  const pick = useRef(onPick); pick.current = onPick;
  const [, setReady] = useState(0);

  useEffect(() => {
    const p = progress?.pos ?? (me ? [me.lng, me.lat] : dest ? [dest.lng, dest.lat] : undefined);
    const map = makeMap(box.current!, p as [number, number] | undefined, p ? 15 : 3);
    const s = { map, ready: false, glide: new Glide(p => draw(p)) } as NonNullable<typeof st.current>; st.current = s;
    // Each animation frame: move and turn the icon, join it to the route ahead, and carry the camera with it.
    const draw = (p: Pose) => {
      const ll: [number, number] = [p.lng, p.lat];
      s.me?.setLngLat(ll).setRotation(p.heading);
      if (s.ready) (map.getSource('nav-head') as maplibregl.GeoJSONSource | undefined)?.setData(line(s.head ? [ll, s.head] : []));
      // Pinching or tapping +/- (or the easing into follow mode) wins; the camera catches up once the map stops.
      if (followRef.current && !map.isMoving()) map.jumpTo({ center: ll, bearing: p.heading, padding: pad.current });
    };
    onLongPress(map, (a, b) => pick.current?.(a, b));
    map.on('dragstart', () => setFollow(false));
    onLoad(map, () => {
      const ink = cssColor('var(--ink)'), lime = cssColor('var(--amber)');
      map.addSource('nav-track', { type: 'geojson', data: line([]) });
      map.addSource('nav-route', { type: 'geojson', data: line([]) });
      map.addSource('nav-head', { type: 'geojson', data: line([]) });
      map.addLayer({ id: 'nav-track', type: 'line', source: 'nav-track', paint: { 'line-color': cssColor('var(--r2)'), 'line-width': 4, 'line-opacity': .7 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
      // The route ahead starts at the newest fix; "nav-head" bridges the gap back to the gliding icon.
      for (const src of ['nav-head', 'nav-route']) map.addLayer({ id: `${src}-casing`, type: 'line', source: src, paint: { 'line-color': ink, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 7, 17, 16] }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
      for (const src of ['nav-head', 'nav-route']) map.addLayer({ id: src, type: 'line', source: src, paint: { 'line-color': lime, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 4, 17, 10] }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
      s.ready = true; setReady(n => n + 1);
    });
    return () => { s.glide.cancel(); map.remove(); st.current = null };
  }, [theme]);

  // Route and track lines.
  useEffect(() => {
    const s = st.current; if (!s?.ready) return;
    (s.map.getSource('nav-route') as maplibregl.GeoJSONSource)?.setData(line(route ? (active ? ahead(route, progress) : route.coords) : []));
    (s.map.getSource('nav-track') as maplibregl.GeoJSONSource)?.setData(line(pts.map(p => [p.lng, p.lat])));
  });

  // Destination flag.
  useEffect(() => {
    const s = st.current; if (!s) return;
    s.dest?.remove(); s.dest = undefined;
    if (dest) s.dest = new maplibregl.Marker({ element: el('dest'), anchor: 'bottom' }).setLngLat([dest.lng, dest.lat]).addTo(s.map);
  }, [dest?.lat, dest?.lng, theme]);

  // Preview: show the whole route above the card.
  useEffect(() => {
    const s = st.current; if (!s || active || !route) return;
    let w = Infinity, e = -Infinity, so = Infinity, n = -Infinity;
    for (const [x, y] of route.coords) { w = Math.min(w, x); e = Math.max(e, x); so = Math.min(so, y); n = Math.max(n, y) }
    s.map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    s.map.fitBounds([[w, so], [e, n]], { padding: { top: top + 40, bottom: bottom + 40, left: 40, right: 40 }, duration: 0, bearing: 0, pitch: 0 });
  }, [route, active, top, bottom, theme]);
  // Nothing planned yet but a destination picked: look at it.
  useEffect(() => { const s = st.current; if (s && dest && !route) s.map.easeTo({ center: [dest.lng, dest.lat], zoom: Math.max(s.map.getZoom(), 14), duration: 500 }) }, [dest, route]);

  // The rider: an icon that glides from fix to fix and points where they're going, and the camera that rides along with it.
  const followRef = useRef(follow); followRef.current = follow && active;
  const pad = useRef({ top: 0, bottom: 0, left: 0, right: 0 });
  useEffect(() => {
    const s = st.current; if (!s) return;
    const h = s.map.getContainer().clientHeight;
    // Keep the icon about a third of the way up the visible map, so more of the road ahead shows.
    pad.current = { top: top + Math.max(0, (h - top - bottom) * .35), bottom, left: 0, right: 0 };
  });
  useEffect(() => {
    const s = st.current; if (!s) return;
    const onRoute = progress && progress.off < 25;
    const pos: [number, number] | null = onRoute ? progress!.pos : me ? [me.lng, me.lat] : progress?.pos ?? null;
    if (!pos) return;
    s.head = onRoute ? pos : undefined;
    // While guiding, the dot would hide which way you face, so it shows as the arrow; vehicles stay as chosen.
    const ic = icon === 'dot' ? 'arrow' : icon;
    if (s.me && s.meIcon !== ic) { s.me.remove(); s.me = undefined }
    if (!s.me) { const c = s.glide.cur; s.me = new maplibregl.Marker({ element: riderEl(ic), rotationAlignment: 'map', pitchAlignment: 'map' }).setLngLat(c ? [c.lng, c.lat] : pos).addTo(s.map); s.meIcon = ic }
    s.glide.set({ lng: pos[0], lat: pos[1], heading: progress?.bearing ?? s.glide.cur?.heading ?? 0 });
  });
  // Start following (or come back to it): tilt and turn the map into place, then each frame keeps it on the rider.
  useEffect(() => {
    const s = st.current, c = s?.glide.cur; if (!s || !c || !active || !follow) return;
    s.map.easeTo({ center: [c.lng, c.lat], bearing: c.heading, pitch: 45, zoom: 16.5, padding: pad.current, duration: 700 });
  }, [active, follow, !!st.current?.glide.cur]);
  useEffect(() => { if (active) setFollow(true) }, [active]);

  return (
    <div className="map">
      <div ref={box} style={{ position: 'absolute', inset: 0 }} />
      {active && !follow && <RecentreButton bottom={bottom} onClick={() => setFollow(true)} />}
    </div>
  );
}
