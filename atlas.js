// The Map page's parts with no page in them: which countries make up each map, the frame each map is drawn in,
// and where the flags go round the land. tools/test.mjs runs these in Node.
import { countries, byCode } from "./core.js";
import world from "./data/map.js";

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

// Where the flags go. `pins` are [{ x, y (where its line ends), w, h (the flag with its name), fw, fh (the flag, at the bottom of that), tw (the name) }], in pixels from the
// middle of a W by H map; `land(x, y)` says whether a point is on the region's land. Gives each a box's middle,
// so that no two boxes meet, lines are short and don't cross, and the land stays in view as far as it can. The
// answer for the same map is always the same.
const GAP = 5;
export function arrange(pins, W, H, land) {
  const STEP = 11, spots = [];
  const shade = new Map();   // how much land is under a cell
  for (let y = -H / 2; y < H / 2; y += STEP) for (let x = -W / 2; x < W / 2; x += STEP) shade.set(`${Math.round((x + W / 2) / STEP)},${Math.round((y + H / 2) / STEP)}`, land(x + STEP / 2, y + STEP / 2) ? 1 : 0);
  const landUnder = (x, y, p) => {
    let n = 0, all = 0;
    for (let b = y - p.h / 2; b < y + p.h / 2; b += STEP) for (let a = x - p.w / 2; a < x + p.w / 2; a += STEP) { all++; n += shade.get(`${Math.floor((a + W / 2) / STEP)},${Math.floor((b + H / 2) / STEP)}`) || 0; }
    return all ? n / all : 0;
  };
  // Every place each flag could go, cheapest first, by what doesn't depend on the other flags.
  for (const p of pins) {
    const list = [], mx = W / 2 - p.w / 2 - 6, my = H / 2 - p.h / 2 - 6;
    for (let y = -my; y <= my; y += STEP) for (let x = -mx; x <= mx; x += STEP) {
      const [ex, ey] = edge({ x, y }, p), far = Math.hypot(ex - p.x, ey - p.y);
      if (x + p.w / 2 > W / 2 - 126 && y + p.h / 2 > H / 2 - 56) continue;   // the button in the corner
      let cost = far * 0.6 + landUnder(x, y, p) * 230;
      for (const q of pins) if (Math.abs(q.x - x) < p.w / 2 + 4 && Math.abs(q.y - y) < p.h / 2 + 4) cost += q === p ? 60 : 600;   // on top of a pin
      list.push({ x, y, ex, ey, cost });
    }
    list.sort((a, b) => a.cost - b.cost);
    spots.push(list);
  }
  const clash = (i, a, j, b) => {
    const p = pins[i], q = pins[j];
    const ox = (p.w + q.w) / 2 + GAP - Math.abs(a.x - b.x), oy = (p.h + q.h) / 2 + GAP - Math.abs(a.y - b.y);
    let cost = ox > 0 && oy > 0 ? 2000 + 40 * Math.min(ox, oy) : 0;
    if (cross(p.x, p.y, a.ex, a.ey, q.x, q.y, b.ex, b.ey)) cost += 200;
    if (through(p.x, p.y, a.ex, a.ey, b, q)) cost += 320;
    if (through(q.x, q.y, b.ex, b.ey, a, p)) cost += 320;
    return cost;
  };
  let best = null, least = Infinity;
  const n = pins.length, orders = [[...pins.keys()], [...pins.keys()].sort((a, b) => pins[a].y - pins[b].y), [...pins.keys()].sort((a, b) => pins[a].x - pins[b].x), [...pins.keys()].sort((a, b) => Math.hypot(pins[a].x, pins[a].y) - Math.hypot(pins[b].x, pins[b].y))];
  for (const order of orders) {
    const at = Array(n).fill(null);
    for (let pass = 0; pass < 10; pass++) {
      let moved = false;
      for (const i of order) {
        let pick = null, low = Infinity;
        for (const s of spots[i]) {
          if (s.cost >= low) break;
          let cost = s.cost;
          for (let j = 0; j < n && cost < low; j++) if (j !== i && at[j]) cost += clash(i, s, j, at[j]);
          if (cost < low) { low = cost; pick = s; }
        }
        if (pick !== at[i]) { at[i] = pick; moved = true; }
      }
      if (!moved) break;
    }
    let total = 0;
    for (let i = 0; i < n; i++) { total += at[i].cost; for (let j = 0; j < i; j++) total += clash(i, at[i], j, at[j]); }
    if (total < least) { least = total; best = at; }
  }
  const meets = best.some((a, i) => best.some((b, j) => j < i && clash(i, a, j, b) >= 2000));
  return { at: best, meets };
}
// Where the line from its pin meets box p standing at o: the nearest point of the flag, or of the name above it for a
// pin higher up.
export function edge(o, p) {
  const near = (v, mid, size) => Math.max(mid - size / 2, Math.min(mid + size / 2, v));
  if (p.y < o.y - p.h / 2) return [near(p.x, o.x, p.tw), o.y - p.h / 2];
  return [near(p.x, o.x, p.fw), near(p.y, o.y + (p.h - p.fh) / 2, p.fh)];
}
const side = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
function cross(ax, ay, bx, by, cx, cy, dx, dy) {
  return side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0 && side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0;
}
function through(ax, ay, bx, by, o, p) {   // does the line go through box p standing at o?
  const l = o.x - p.w / 2, r = o.x + p.w / 2, t = o.y - p.h / 2, b = o.y + p.h / 2;
  return cross(ax, ay, bx, by, l, t, r, b) || cross(ax, ay, bx, by, l, b, r, t);
}
