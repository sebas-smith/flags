// The Map page's parts with no page in them: which countries make up each map, the frame each map is drawn in,
// and where the flags go round the land. tools/atlas.mjs and tools/test.mjs run these in Node.
import { countries, byCode } from "./core.js";
import world from "./data/map.js";
import plans from "./data/atlas.js";

// The maps, in teaching order. The Pacific's sub-regions are joined up: two or three flags don't fill a map.
const JOINED = { "Australia and New Zealand": "Australia and Melanesia", Melanesia: "Australia and Melanesia", Micronesia: "Pacific islands", Polynesia: "Pacific islands" };
const PARTS = ["Europe", "Americas", "Asia", "Africa", "Oceania"];
export const regions = [];
for (const c of countries) {
  const name = JOINED[c.s] || c.s;
  let r = regions.find((x) => x.name === name);
  if (!r) regions.push(r = { name, part: c.r, codes: [] });
  r.codes.push(c.c);
}
const first = ["Western Europe", "Northern Europe", "Southern Europe", "Central Europe", "Southeast Europe", "Eastern Europe", "North America", "Central America", "Caribbean", "South America"];
const rank = (r) => { const i = first.indexOf(r.name); return PARTS.indexOf(r.part) * 100 + (i < 0 ? 50 : i); };
regions.sort((a, b) => rank(a) - rank(b));

// Where a flag's line ends, and the land that counts for the frame, where the plain answer won't do: the far
// parts of a country (Siberia, the Azores, the Canaries, islands near Antarctica) would make the map tiny.
const SPOT = { ru: [40, 56], ki: [173, 1.4] };
const LAND = { ru: [29, 56, 44, 67], pt: [-9.5, -6.2, 37, 42.1], es: [-9.3, 4.3, 36, 43.8], za: [16.5, 32.9, -34.9, -22.1], ki: [172.9, 173.1, 1.3, 1.5], ec: [-81, -75.2, -5, 1.4] };
export const spot = (code) => SPOT[code] || byCode.get(code).mv;
const TOP = 71.5;   // nothing further north counts: the Arctic islands are a third of a map with nobody on them

// The frame: { lon, lat } its centre, k how much longitude is squeezed there, w and h its size in drawn units
// (degrees of latitude), as miniMap has them.
export function frame(region) {
  const ref = spot(region.codes[0])[0];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const take = (a, b, lo, hi) => { x0 = Math.min(x0, a); x1 = Math.max(x1, b); y0 = Math.min(y0, lo); y1 = Math.max(y1, Math.min(TOP, hi)); };
  for (const code of region.codes) {
    const [lon, lat] = spot(code), turn = Math.round((ref - lon) / 360) * 360;
    take(lon + turn, lon + turn, lat, lat);
    if (LAND[code]) { const [a, b, lo, hi] = LAND[code]; take(a + turn, b + turn, lo, hi); continue; }
    for (const [ring] of world.shapes[code] || []) {
      let a = Infinity, b = -Infinity, lo = Infinity, hi = -Infinity;
      for (let i = 0; i < ring.length; i += 2) {
        const x = ring[i] + Math.round((lon - ring[i]) / 360) * 360;
        a = Math.min(a, x); b = Math.max(b, x); lo = Math.min(lo, ring[i + 1]); hi = Math.max(hi, ring[i + 1]);
      }
      if (Math.abs((a + b) / 2 - lon) <= 28 && Math.abs((lo + hi) / 2 - lat) <= 20) take(a + turn, b + turn, lo, hi);
    }
  }
  const lat = (y0 + y1) / 2, k = Math.cos((lat * Math.PI) / 180);
  return { lon: (x0 + x1) / 2, lat, k, w: (x1 - x0) * k, h: y1 - y0 };
}

// Where the flags go was worked out ahead for several shapes of map (tools/atlas.mjs, into data/atlas.js), each
// { W, H, unit, x, y, size, pins: [[code, box middle x, y, lines of its name]] } in pixels of a map that size. The page
// takes the tallest that fits what it has and scales it to its width; spare height just shows more of the map.
export function layout(region, W, H) {
  const all = plans[region.name];
  const near = Math.min(...all.map((p) => Math.abs(Math.log(p.W / W)))), wide = all.filter((p) => Math.abs(Math.log(p.W / W)) === near);
  const fits = wide.filter((p) => (p.H * W) / p.W <= H + 1).sort((a, b) => b.H - a.H)[0] || wide.sort((a, b) => a.H - b.H)[0];
  return { ...fits, scale: Math.min(W / fits.W, H / fits.H) };
}
export const LINE = 13, FONT = 11;   // a line of a name, and its letters, in those pixels
// A country's flag and name as a box: its size, and where its line starts.
export function pin(code, size, lines, f, unit) {
  const c = byCode.get(code), [lon, lat] = spot(code), d = lon - f.lon, fw = size * Math.sqrt(c.ar / 1.5), fh = fw / c.ar;
  return { code, fw, fh, lines, h: fh + lines.length * LINE + 2, x: ((d - Math.round(d / 360) * 360) * f.k) / unit, y: (f.lat - lat) / unit };
}
// Where the line from its pin meets box p standing at o: the nearest point of the flag, or of the name above it for a
// pin higher up.
export function edge(o, p) {
  const near = (v, mid, size) => Math.max(mid - size / 2, Math.min(mid + size / 2, v));
  if (p.y < o.y - p.h / 2) return [near(p.x, o.x, p.tw), o.y - p.h / 2];
  return [near(p.x, o.x, p.fw), near(p.y, o.y + (p.h - p.fh) / 2, p.fh)];
}
