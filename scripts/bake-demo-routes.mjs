// Bakes the demo and sample rides' routes along real Munich streets, so they follow roads on the map.
// Uses the free OSRM bike router run by FOSSGIS (routing.openstreetmap.de, OpenStreetMap data, ODbL).
// Run: node scripts/bake-demo-routes.mjs   (writes frontend/src/lib/demo-routes.json)
import { writeFileSync } from 'node:fs';

// Each loop starts and ends at the same place. Waypoints are [lng, lat].
const loops = [
  { name: 'Isar and Haidhausen', via: [[11.5755, 48.1372], [11.5898, 48.1452], [11.6046, 48.1350], [11.6025, 48.1183], [11.5798, 48.1158], [11.5612, 48.1255], [11.5755, 48.1372]] },
  { name: 'Englischer Garten', via: [[11.5803, 48.1446], [11.5921, 48.1530], [11.6005, 48.1655], [11.5866, 48.1745], [11.5726, 48.1631], [11.5677, 48.1517], [11.5803, 48.1446]] },
  { name: 'Westend and Nymphenburg', via: [[11.5582, 48.1405], [11.5385, 48.1428], [11.5040, 48.1575], [11.5220, 48.1640], [11.5465, 48.1555], [11.5650, 48.1500], [11.5582, 48.1405]] },
  { name: 'Sendling and Thalkirchen', via: [[11.5612, 48.1255], [11.5435, 48.1160], [11.5490, 48.0985], [11.5660, 48.0950], [11.5765, 48.1085], [11.5725, 48.1210], [11.5612, 48.1255]] },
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
