// Drawing the map's land: the shapes, and painting them on a canvas. The page uses it (app.js, miniMap), and so does
// the worker that draws ahead of the page while the map is being dragged (map-worker.js), so it touches nothing
// of the page itself.
import world from "./data/map.js";

export const ASPECT = 2.2;               // a map is drawn as if this many times wider than tall, whatever its box
export const NORTH = 85, SOUTH = -60;    // the edges of the world that is drawn (no Antarctica)
export const SEEN = 10;                  // a country smaller than this many pixels is drawn fatter: see draw()
// The outlines at a coarser grain, for when the map is zoomed out: points within `tol` degrees of the line
// between their neighbours are dropped, and pieces smaller than that are left out. Made once for each grain.
// Drawing every point of the whole world when a pixel is half a degree across is what made redraws slow.
export const GRAINS = [[14, 0], [35, 0.06], [80, 0.12], [Infinity, 0.22]];   // [views up to this many degrees tall, grain]: about half a pixel at each
const grains = new Map();
export function grain(tol) {
  if (!tol) return world;
  if (grains.has(tol)) return grains.get(tol);
  const thin = (r) => {
    const n = r.length / 2, xs = new Float64Array(n), ys = new Float64Array(n);
    let x = r[0], lo = x, hi = x, s = r[1], t = r[1];
    for (let i = 0; i < n; i++) {   // east-west counted on from the first point, so a ring across the date line is in one piece
      if (i) x += r[2 * i] - r[2 * i - 2] - Math.round((r[2 * i] - r[2 * i - 2]) / 360) * 360;
      xs[i] = x; ys[i] = r[2 * i + 1];
      if (x < lo) lo = x; if (x > hi) hi = x; if (ys[i] < s) s = ys[i]; if (ys[i] > t) t = ys[i];
    }
    if (hi - lo < tol * 1.5 && t - s < tol * 1.5) return null;
    const keep = new Uint8Array(n), mid = n >> 1, stack = [[0, mid], [mid, n - 1]];
    keep[0] = keep[mid] = keep[n - 1] = 1;
    while (stack.length) {
      const [a, b] = stack.pop(), dx = xs[b] - xs[a], dy = ys[b] - ys[a], len = Math.hypot(dx, dy);
      let far = -1, most = tol;
      for (let i = a + 1; i < b; i++) {
        const d = len ? Math.abs(dy * (xs[i] - xs[a]) - dx * (ys[i] - ys[a])) / len : Math.hypot(xs[i] - xs[a], ys[i] - ys[a]);
        if (d > most) { most = d; far = i; }
      }
      if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
    }
    const out = [];
    for (let i = 0; i < n; i++) if (keep[i]) out.push(xs[i], ys[i]);
    return out.length >= 8 ? out : null;
  };
  const each = (polys) => polys.map((p) => p.map(thin).filter(Boolean)).filter((p) => p.length);
  const made = { shapes: Object.fromEntries(Object.entries(world.shapes).map(([code, polys]) => [code, each(polys)])), other: each(world.other) };
  grains.set(tol, made);
  return made;
}

// One map's shapes: where its middle is, whether it is flat or Mercator's, the country it is of (`own`, "" for
// none) and the countries lit up with it (`here`, a list of codes, for a region's map).
export function scene({ lon0, lat0, flat, own: code, here }) {
  const k = Math.cos((lat0 * Math.PI) / 180), HALF = 180 * k;   // how much east-west is squeezed, and half the world's width in drawn units
  // Drawn units: x is degrees east of the country's centre, squeezed by k; y is degrees south of it.
  const M = (lat) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI, M0 = M(lat0);
  const Y = flat ? (lat) => lat0 - lat : (lat) => (M0 - M(lat)) * k;
  // The country's own pieces, and how big the biggest is in drawn units (east-west counted on from point to
  // point, for a piece across the date line): what decides whether it can be seen.
  const own = world.shapes[code] || [], lit = here && new Set(here);
  let ownSize = Infinity;
  if (own.length) {
    ownSize = 0;
    for (const [r] of own) {
      let x = 0, x0 = 0, x1 = 0, y0 = r[1], y1 = r[1];
      for (let i = 2; i < r.length; i += 2) { x += r[i] - r[i - 2] - Math.round((r[i] - r[i - 2]) / 360) * 360; if (x < x0) x0 = x; if (x > x1) x1 = x; if (r[i + 1] < y0) y0 = r[i + 1]; if (r[i + 1] > y1) y1 = r[i + 1]; }
      ownSize = Math.max(ownSize, (x1 - x0) * k, Y(y0) - Y(y1));
    }
  }
  // Each country's outline as a shape ready to paint, with the box it fills, made once for each grain.
  const built = new Map();
  const build = (tol) => {
    if (built.has(tol)) return built.get(tol);
    const set = grain(tol), list = [];
    // Every point of some outlines in drawn units: to(x, y, first of its ring), then shut() as each ring ends.
    const walk = (polys, to, shut) => {
      for (const poly of polys) for (const r of poly) {
        // East-west is counted from the centre, and each point from the one before it, so a ring that reaches
        // the far side of the world (Russia's far east, Fiji) is in one piece and not a line across the map.
        let x = r[0] + Math.round((lon0 - r[0]) / 360) * 360;
        for (let i = 0; i < r.length; i += 2) {
          if (i) x += r[i] - r[i - 2] - Math.round((r[i] - r[i - 2]) / 360) * 360;
          to((x - lon0) * k, Y(r[i + 1]), !i);
        }
        shut?.();
      }
    };
    // Only the box is worked out here. The shape to paint is made the first time it is asked for, which is when
    // the country first comes into view: making all the world's for every map took most of the time a card with
    // a lens needed to appear, and all but a few were never seen.
    const add = (polys, here, code) => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      walk(polys, (px, py) => { if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; });
      if (x1 < x0) return;
      list.push({ x0, x1, y0, y1, here, code, own: polys === own, get path() {
        const path = new Path2D();
        walk(polys, (px, py, first) => (first ? path.moveTo(px, py) : path.lineTo(px, py)), () => path.closePath());
        Object.defineProperty(this, "path", { value: path });
        return path;
      } });
    };
    for (const poly of set.other) add([poly], false);
    for (const other in set.shapes) if (other !== code) add(set.shapes[other], !!lit?.has(other), other);
    add(own, true);   // the country itself is always at full detail
    built.set(tol, list);
    return list;
  };
  return { k, HALF, Y, ownSize, build };
}

// Paints the land for the window `v` ({ x, y } its middle in drawn units) on a canvas W by H, at s pixels to a
// unit; px is one screen pixel in drawn units. Leaves the canvas set up to draw in drawn units.
export function draw(ctx, sc, { v, s, W, H, px, tone, seenPx = SEEN, tall = H / s }) {   // tall: how many units high the window on the page is, which picks the grain
  const hw = W / 2 / s, hh = H / 2 / s;
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
  ctx.setTransform(s, 0, 0, s, W / 2 - v.x * s, H / 2 - v.y * s);
  // The world goes round: east of the date line is the same world again, and west of it, as many times as the
  // window is wide (Seb, 1 Jan 2027: "the infinite scroll map like google maps"). Each copy is the same shapes
  // moved one world's width along; `copies` is [how far along, what of it is in view].
  const all = sc.build(GRAINS.find(([upTo]) => tall <= upTo)[1]), ROUND = 2 * sc.HALF, copies = [];
  for (let n = Math.floor((v.x - hw + sc.HALF) / ROUND) - 1; n <= Math.floor((v.x + hw + sc.HALF) / ROUND) + 1; n++) {
    const by = n * ROUND, seen = all.filter((o) => o.x1 + by > v.x - hw && o.x0 + by < v.x + hw && o.y1 > v.y - hh && o.y0 < v.y + hh);
    if (seen.length) copies.push([by, seen]);
  }
  const each = (draw) => { for (const [by, seen] of copies) { ctx.setTransform(s, 0, 0, s, W / 2 - (v.x - by) * s, H / 2 - v.y * s); for (const o of seen) draw(o); } ctx.setTransform(s, 0, 0, s, W / 2 - v.x * s, H / 2 - v.y * s); };
  ctx.lineJoin = "round";
  ctx.fillStyle = tone.land; ctx.strokeStyle = tone.well; ctx.lineWidth = 0.75 * px;
  each((o) => { if (!o.here) ctx.fill(o.path, "evenodd"); });
  each((o) => { if (!o.here) ctx.stroke(o.path); });
  // A country too small to see is drawn fatter, by however much brings its biggest piece up to SEEN pixels
  // across: the Vatican comes out as a dot, the Maldives as a string of beads in the shape of the country, and
  // zooming in thins it back to the true outline. There used to be a dot on the map for these, one size for
  // all, and it sat oddly on a country that could half be seen round it, like the Bahamas (Seb, 1 Jan 2027).
  const fat = seenPx * px - sc.ownSize;   // the lens asks for less: it is there to show the true shape
  each((o) => {
    if (!o.here) return;
    if (o.own && fat > px) { ctx.strokeStyle = tone.mark; ctx.lineWidth = fat; ctx.stroke(o.path); ctx.fillStyle = tone.here; ctx.fill(o.path, "evenodd"); }
    else { ctx.fillStyle = tone.here; ctx.strokeStyle = tone.ink; ctx.lineWidth = px; ctx.fill(o.path, "evenodd"); ctx.stroke(o.path); }
  });
}
