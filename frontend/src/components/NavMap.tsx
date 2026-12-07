/* The map for turn-by-turn: the route ahead in lime, the destination flag, the rider as an arrow.
   While guiding, the map turns with the rider and keeps them low on screen so the road ahead shows.
   Drag the map to look around, then tap Re-centre to follow again. */
import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { LocateFixed } from 'lucide-react';
import { useTheme } from '../lib/theme';
import { ahead, type Dest, type Progress, type Route } from '../lib/nav';
import { cssColor, el, makeMap, onLoad, onLongPress } from './maps';
import { isVehicle, riderEl, useRiderIcon } from '../lib/riderIcon';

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
  const st = useRef<{ map: maplibregl.Map; ready: boolean; me?: maplibregl.Marker; meIcon?: string; dest?: maplibregl.Marker } | null>(null);
  const [follow, setFollow] = useState(true);
  const pick = useRef(onPick); pick.current = onPick;
  const [, setReady] = useState(0);

  useEffect(() => {
    const p = progress?.pos ?? (me ? [me.lng, me.lat] : dest ? [dest.lng, dest.lat] : undefined);
    const map = makeMap(box.current!, p as [number, number] | undefined, p ? 15 : 3);
    const s = { map, ready: false } as NonNullable<typeof st.current>; st.current = s;
    onLongPress(map, (a, b) => pick.current?.(a, b));
    map.on('dragstart', () => setFollow(false));
    onLoad(map, () => {
      const ink = cssColor('var(--ink)'), lime = cssColor('var(--amber)');
      map.addSource('nav-track', { type: 'geojson', data: line([]) });
      map.addSource('nav-route', { type: 'geojson', data: line([]) });
      map.addLayer({ id: 'nav-track', type: 'line', source: 'nav-track', paint: { 'line-color': cssColor('var(--r2)'), 'line-width': 4, 'line-opacity': .7 }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
      map.addLayer({ id: 'nav-route-casing', type: 'line', source: 'nav-route', paint: { 'line-color': ink, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 7, 17, 16] }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
      map.addLayer({ id: 'nav-route', type: 'line', source: 'nav-route', paint: { 'line-color': lime, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 4, 17, 10] }, layout: { 'line-cap': 'round', 'line-join': 'round' } });
      s.ready = true; setReady(n => n + 1);
    });
    return () => { map.remove(); st.current = null };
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

  // The rider: an arrow that points where they're going, and the camera that follows it.
  useEffect(() => {
    const s = st.current; if (!s) return;
    const onRoute = progress && progress.off < 25;
    const pos: [number, number] | null = onRoute ? progress!.pos : me ? [me.lng, me.lat] : progress?.pos ?? null;
    if (!pos) return;
    const heading = progress?.bearing ?? 0;
    // While guiding, the dot would hide which way you face, so it shows as the arrow; vehicles stay as chosen.
    const ic = icon === 'dot' ? 'arrow' : icon;
    if (s.me && s.meIcon !== ic) { s.me.remove(); s.me = undefined }
    if (!s.me) { s.me = new maplibregl.Marker({ element: riderEl(ic), ...(isVehicle(ic) ? {} : { rotationAlignment: 'map' as const, pitchAlignment: 'map' as const }) }).setLngLat(pos).addTo(s.map); s.meIcon = ic }
    // Vehicles stay upright (their notch turns); the arrow turns with the map.
    if (isVehicle(ic)) { s.me.setLngLat(pos).setRotation(0); (s.me.getElement() as ReturnType<typeof riderEl>).setHeading?.(heading - (active && follow ? heading : s.map.getBearing())) }
    else s.me.setLngLat(pos).setRotation(heading);
    if (active && follow) {
      const h = s.map.getContainer().clientHeight;
      // Keep the arrow about a third of the way up the visible map, so more of the road ahead shows.
      s.map.easeTo({ center: pos, bearing: heading, pitch: 45, zoom: 16.5, padding: { top: top + Math.max(0, (h - top - bottom) * .35), bottom, left: 0, right: 0 }, duration: 900, easing: t => t });
    }
  });
  useEffect(() => { if (active) setFollow(true) }, [active]);

  return (
    <div className="map">
      <div ref={box} style={{ position: 'absolute', inset: 0 }} />
      {active && !follow && (
        <button onClick={() => setFollow(true)} style={{ bottom: bottom + 12 }}
          className="absolute right-3 z-10 flex h-11 items-center gap-2 rounded-full bg-card px-4 text-sm font-semibold shadow-float">
          <LocateFixed className="size-4" />Re-centre
        </button>
      )}
    </div>
  );
}
