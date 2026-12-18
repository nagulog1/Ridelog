// Bakes the demo and sample rides' routes along real Chennai streets, so they follow roads on the map.
// Uses the free OSRM bike router run by FOSSGIS (routing.openstreetmap.de, OpenStreetMap data, ODbL).
// Run: node scripts/bake-demo-routes.mjs   (writes frontend/src/lib/demo-routes.json)
import { writeFileSync } from 'node:fs';

// Each loop starts and ends at the same place. Waypoints are [lng, lat].
const loops = [
  { name: 'Marina and Mylapore', via: [[80.2827, 13.0500], [80.2797, 13.0360], [80.2697, 13.0339], [80.2610, 13.0430], [80.2690, 13.0560], [80.2827, 13.0500]] },
  { name: 'Adyar and Besant Nagar', via: [[80.2570, 13.0067], [80.2660, 13.0002], [80.2717, 12.9990], [80.2595, 12.9830], [80.2440, 12.9950], [80.2410, 13.0170], [80.2570, 13.0067]] },
  { name: 'T Nagar and Nungambakkam', via: [[80.2340, 13.0410], [80.2420, 13.0600], [80.2510, 13.0590], [80.2480, 13.0410], [80.2240, 13.0300], [80.2340, 13.0410]] },
  { name: 'Anna Nagar and Kilpauk', via: [[80.2101, 13.0870], [80.2200, 13.0920], [80.2400, 13.0830], [80.2250, 13.0760], [80.2050, 13.0750], [80.2101, 13.0870]] },
];

const R = 6371000, rad = x => x * Math.PI / 180;
const hav = (a, b) => { const dLa = rad(b[1] - a[1]), dLo = rad(b[0] - a[0]); const h = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLo / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)) };

const out = [];
for (const l of loops) {
  const url = `https://routing.openstreetmap.de/routed-bike/route/v1/driving/${l.via.map(p => p.join(',')).join(';')}?overview=full&geometries=geojson&steps=true&continue_straight=true`;
  const res = await fetch(url, { headers: { 'user-agent': 'ridelog-demo-route-baker' } });
  const j = await res.json();
  if (j.code !== 'Ok') throw new Error(`${l.name}: ${j.code} ${j.message ?? ''}`);
  const r = j.routes[0];
  const line = r.geometry.coordinates.map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)]);
  // distance along the line of every turn, so the simulator can slow down, stop or brake there
  const cum = [0]; for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + hav(line[i - 1], line[i]));
  const turns = [];
  for (const leg of r.legs) for (const s of leg.steps) {
    const m = s.maneuver; if (!['turn', 'end of road', 'fork', 'roundabout', 'rotary'].includes(m.type)) continue;
    let best = 0, bd = Infinity;
    for (let i = 0; i < line.length; i++) { const d = hav(line[i], m.location); if (d < bd) { bd = d; best = i } }
    turns.push(Math.round(cum[best]));
  }
  out.push({ name: l.name, line, turns: [...new Set(turns)].sort((a, b) => a - b) });
  console.log(`${l.name}: ${(r.distance / 1000).toFixed(1)} km, ${line.length} points, ${turns.length} turns`);
  await new Promise(r => setTimeout(r, 1200)); // be gentle with the free server
}
writeFileSync(new URL('../frontend/src/lib/demo-routes.json', import.meta.url), JSON.stringify({ source: 'OpenStreetMap contributors (ODbL), routed with OSRM at routing.openstreetmap.de', routes: out }));
