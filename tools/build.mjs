// Builds what the site loads, from the raw inputs. Run from the project folder:  node tools/build.mjs
//   raw/countries.json   mledoze/countries (ODbL): names, alternative spellings, regions
//   tools/content.json   look-alike groups and the original one-line flag descriptions
//   tools/why/*.json     why each flag looks the way it does, shown from the (i) button
//   tools/hints.json     what to remember each flag by, a line each
//   flags/<cc>.svg       the flag images (flagcdn.com), at their true proportions
//   flags/back/<cc>.svg  the other side of a flag whose two sides differ (Paraguay's, from Wikimedia Commons)
//   raw/world-50m.json   the world's outlines (world-atlas 2.0.2 countries-50m.json, from Natural Earth), for the locator map
//   raw/world-10m.json   the same in full detail (countries-10m.json), for the countries up to ten degrees across
//   raw/outlines/<cc>.json  finer outlines still for the very smallest, fetched by tools/outlines.mjs
// Writes data/data.js (the countries in the order they are taught, and the groups), data/map.js (the outlines)
// and sw-assets.js (the list
// of files the service worker keeps for offline use, with a version that changes whenever any of them does).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const root = path.resolve(import.meta.dirname, "..");
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));

const EXTRA = ["VA", "PS", "XK", "TW"];           // with the 193 UN members: 197
const raw = read("raw/countries.json").filter((c) => c.unMember || EXTRA.includes(c.cca2));
const content = fs.existsSync(path.join(root, "tools/content.json")) ? read("tools/content.json") : { tells: {}, groups: [] };

// The name shown, where the dataset's common name isn't the one to teach.
const NAME = { CG: "Republic of the Congo", TR: "Turkey", FM: "Micronesia" };
// The capital shown, where the dataset's first isn't the one a good quiz expects: it has Lobamba (where parliament sits)
// and Colombo (the biggest city) for the first two (Seb, 1 Jan 2027). The rest are the usual spellings. Equatorial
// Guinea's stays the dataset's Ciudad de la Paz, the capital by decree since January 2026.
const CAPITAL = { SZ: "Mbabane", LK: "Sri Jayawardenepura Kotte", MN: "Ulaanbaatar", US: "Washington, D.C.", AG: "St. John's" };
// Spellings accepted on top of the dataset's own. Lower case, plain letters.
const ALIASES = {
  US: ["usa", "us", "u s a", "america", "united states of america", "the states"], GB: ["uk", "great britain", "britain"],
  AE: ["uae", "emirates", "arab emirates"], TR: ["turkey", "turkiye"], CZ: ["czech republic", "czech"], CV: ["cabo verde"],
  VA: ["vatican", "holy see"], CI: ["cote d ivoire", "cote divoire"],
  CD: ["drc", "dr congo", "democratic republic of congo", "congo kinshasa", "dem rep congo"],
  CG: ["congo brazzaville", "republic of congo", "congo republic", "r congo", "rep congo", "rep of congo"],   // "r congo" is one letter from "dr congo", and was marked as that
  ZA: ["s africa"], SS: ["s sudan"], NZ: ["nz"],
  KR: ["south korea", "republic of korea", "s korea"], KP: ["north korea", "dprk", "n korea"], MK: ["macedonia"], SZ: ["swaziland"],
  MM: ["burma"], TL: ["east timor", "timor", "e timor"], FM: ["federated states of micronesia"], ST: ["sao tome"],
  KN: ["saint kitts", "st kitts"], VC: ["saint vincent", "st vincent"], AG: ["antigua"], TT: ["trinidad"],
  BA: ["bosnia"], PG: ["png"], CF: ["car"], RU: ["russian federation"], NL: ["holland"], SA: ["saudi"],
  SB: ["solomons"], VN: ["viet nam"], KG: ["kirghizia", "kyrgyz republic", "kyrgyz"], PS: ["state of palestine"],
  BN: ["brunei darussalam"], DO: ["dominican", "dominican rep"], CH: ["swiss"], BF: ["burkina"], MH: ["marshall is"], GM: ["the gambia"], BS: ["the bahamas"], MV: ["maldive islands"], WS: ["western samoa"],
};
// Spellings in the dataset that are wrong for English: "island" is Iceland in Icelandic, and one slip from Ireland.
const NOT = { IS: ["island"] };
// Typed alone these could mean two countries, so the page asks for more instead of marking them.
const AMBIGUOUS = { congo: "Which Congo? Add Republic or Democratic Republic.", korea: "North or South?" };

// Same rule as the page's (app.js norm): keep the two in step.
const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ")
  .replace(/\b([a-z])\.\s*(?=[a-z]\b)/g, "$1")   // "u.s.a." is "usa", as in core.js
  .replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w && w !== "the").map((w) => (w === "st" ? "saint" : w)).join(" ");

// Teaching order: one region at a time, the nearest first, and inside it by neighbourhood.
const ORDER = [
  "Western Europe", "Northern Europe", "Southern Europe", "Central Europe", "Southeast Europe", "Eastern Europe",
  "North America", "Central America", "Caribbean", "South America",
  "Eastern Asia", "South-Eastern Asia", "Southern Asia", "Western Asia", "Central Asia",
  "Northern Africa", "Western Africa", "Middle Africa", "Eastern Africa", "Southern Africa",
  "Australia and New Zealand", "Melanesia", "Micronesia", "Polynesia",
];
for (const c of raw) if (!ORDER.includes(c.subregion)) throw new Error(`No place in the order for ${c.subregion} (${c.cca2})`);

// Why each flag looks the way it does: tools/why/<region>.json, each a map of code -> a few sentences.
// The best-known footballer of each country, for the setting that shows one after an answer.
const footballers = read("tools/footballers.json");
// Who made each photo and under which licence (written by tools/players.mjs); a player without a photo isn't shown.
const credits = fs.existsSync(path.join(root, "tools/player-credits.json")) ? read("tools/player-credits.json") : {};
const photo = (key) => (credits[key] && fs.existsSync(path.join(root, "players", key + ".jpg")) ? 1 : 0);
// A country's cards: { now, legend }, each { n: name, pos, ovr: rating, img: 1 when there is a photo }.
function card(code) {
  const both = footballers[code], out = {};
  for (const [kind, key] of [["now", code], ["legend", code + "-l"]]) if (both?.[kind]) out[kind] = { n: both[kind].n, pos: both[kind].pos, ovr: both[kind].ovr, img: photo(key) };
  return Object.keys(out).length ? out : null;
}
const hints = read("tools/hints.json");   // what to remember each flag by: code -> one line
const why = {};
const whyDir = path.join(root, "tools/why");
for (const f of fs.existsSync(whyDir) ? fs.readdirSync(whyDir).filter((f) => f.endsWith(".json")) : []) Object.assign(why, read("tools/why/" + f));

const inScope = new Set(raw.map((c) => c.cca2.toLowerCase()));
const groups = content.groups.map((g) => ({ id: g.id, codes: g.codes, note: g.note, twins: !!g.twins }));
for (const g of groups) for (const c of g.codes) if (!inScope.has(c)) throw new Error(`Group ${g.id} names ${c}, which isn't one of the 197`);

// A country's look-alikes: the members of its groups, closest first (twins before the looser sets, then by how
// near they sit in the group's own order).
function lookalikes(code) {
  const best = new Map();
  groups.forEach((g) => {
    const i = g.codes.indexOf(code);
    if (i < 0) return;
    g.codes.forEach((o, j) => {
      if (o === code) return;
      const score = (g.twins ? 0 : 100) + Math.abs(i - j);
      if (!best.has(o) || best.get(o) > score) best.set(o, score);
    });
  });
  return [...best].sort((a, b) => a[1] - b[1]).map(([o]) => o).slice(0, 10);
}

const byCode = new Map(raw.map((c) => [c.cca2.toLowerCase(), c]));
const sorted = [...raw].sort((a, b) => ORDER.indexOf(a.subregion) - ORDER.indexOf(b.subregion) || a.name.common.localeCompare(b.name.common));
// Twins are taught in the same lesson: when a country comes up, its twins come straight after it.
const order = [], seen = new Set();
const add = (code) => {
  if (seen.has(code)) return;
  seen.add(code); order.push(code);
  for (const g of groups) if (g.twins && g.codes.includes(code)) g.codes.forEach(add);
};
sorted.forEach((c) => add(c.cca2.toLowerCase()));

// A flag's width over its height, from its own file: the page sizes each image by it, so every flag keeps its
// true shape (Switzerland square, Monaco squarer than Indonesia). Qatar's file stretches its drawing to its
// width and height, so those come before the viewBox.
function ratio(code) {
  const tag = /<svg[^>]*>/.exec(fs.readFileSync(path.join(root, "flags", code + ".svg"), "utf8"))[0];
  const w = /\swidth="([\d.]+)"/.exec(tag), h = /\sheight="([\d.]+)"/.exec(tag), vb = /viewBox="([^"]+)"/.exec(tag);
  if (w && h) return +(w[1] / h[1]).toFixed(3);
  const p = vb[1].trim().split(/[\s,]+/).map(Number);
  return +(p[2] / p[3]).toFixed(3);
}

// ---- The locator map ----
// The outlines come as TopoJSON: shared border lines ("arcs") stored once as steps from point to point. Each
// country is rebuilt as polygons of [lon, lat] rings. This is the 1:50m set (the 1:110m one had no outline for
// 30 of the 197, and coarse ones for the rest). Each arc is thinned first (points that sit within a tolerance
// of the line between their neighbours are dropped), which keeps borders matching because two countries share
// the one arc. The tolerance goes by size: FINE of the width of the smallest piece the arc belongs to, and never
// more than TOL degrees. (A piece counts as at least a quarter as wide as its country's widest: an islet of a
// big country is only ever looked at from as far off as the country is, so it needn't be finer than that shows.)
// So a big country is as light as before, and an island keeps its coast: at one TOL for
// all, and every point rounded to a hundredth of a degree (a kilometre), Malta and Barbados came out as six
// points each and Nauru as four (Seb, 1 Jan 2027: "make island outlines accurate").
const topo = read("raw/world-50m.json");
const TOL = 0.03, FINE = 0.003, PART = 4;
const LENS = 0.5;   // the least a lens shows, in degrees, for a country in more than two pieces: room for the islands round the main one
// A country's pieces, each a list of rings of points, thinned for the map: each to suit its own width, but no
// finer than suits the country (its widest piece, or what its lens shows if that is more), and a speck too
// small to show at that is left out, though never the widest.
const pieces = (polys) => {
  const wides = polys.map((p) => width([p[0]], [0])), widest = Math.max(...wides), shown = polys.length > 2 ? LENS / 2.4 : 0;   // a lens of LENS shows everything as it would a piece this wide
  return polys.map((p, n) => { const wide = Math.max(wides[n], widest / PART, shown); return wides[n] < widest && wides[n] < Math.min(TOL, wide * FINE) * 1.5 ? [] : p.map((r) => uncrossed([{ pts: r, tol: Math.min(TOL, wide * FINE) }]).out[0]).filter(sound); }).filter((p) => p.length);
};
const thin = (pts, tol) => thinned(pts, tol).map((i) => pts[i]);
const thinned = (pts, tol) => {   // which points are kept
  if (pts.length < 8) return pts.map((_, i) => i);
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const closed = pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1];
  const stack = closed ? [[0, pts.length >> 1], [pts.length >> 1, pts.length - 1]] : [[0, pts.length - 1]];
  if (closed) keep[pts.length >> 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let far = -1, most = tol;
    for (let i = a + 1; i < b; i++) {
      const d = len ? Math.abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / len : Math.hypot(pts[i][0] - ax, pts[i][1] - ay);
      if (d > most) { most = d; far = i; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return [...keep.keys()].filter((i) => keep[i]);
};
// A file's arcs as points, and how wide a ring of them is in degrees (east-west counted on from point to point,
// so a ring across the date line isn't taken for one that goes round the world).
const unpack = (t) => { const [sx, sy] = t.transform.scale, [tx, ty] = t.transform.translate; return t.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([dx, dy]) => [(x += dx) * sx + tx, (y += dy) * sy + ty]); }); };
const width = (from, list) => {
  let x = 0, lo = 0, hi = 0, s = Infinity, n = -Infinity, was = null;
  for (const i of list) for (const [px, py] of i < 0 ? [...from[~i]].reverse() : from[i]) {
    if (was !== null) x += px - was - Math.round((px - was) / 360) * 360;
    was = px; lo = Math.min(lo, x); hi = Math.max(hi, x); s = Math.min(s, py); n = Math.max(n, py);
  }
  return Math.max(hi - lo, n - s);
};
// Thinned to suit a piece that wide, and rounded no more finely than that needs (which is what keeps the file small).
// The two ends are always rounded the finest way: an arc meets others there, each rounded to suit itself, and a
// ring of them has to close.
const fine = (pts, wide, tol = Math.min(TOL, wide * FINE)) => {
  const places = tol >= 0.02 ? 2 : tol >= 0.002 ? 3 : 4, kept = thin(pts, tol);
  return kept.map(([x, y], i) => { const to = i && i < kept.length - 1 ? places : 4; return [+x.toFixed(to), +y.toFixed(to)]; });
};
// Thinning can make lines cross that didn't: a coarse shore cuts straight over an inlet, and the finer shore of
// the country next door, or its own other bank, is in the way (Saudi Arabia's over Qatar's; the mouths of the Ems
// and the Senegal). So: where two thinned lines cross, or one crosses itself, the coarser is thinned again at half
// the tolerance between the two points where it crosses, and only there (doing the whole line made the file a
// third bigger), for up to ROUNDS rounds. `lines` is [{ pts, tol }], and the thinned lines come back in the same
// order; what still crosses is counted (for the arcs, that is two places in South Korea that cross in the file itself).
const ROUNDS = 12;
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const crossings = (out) => {   // pairs [line, line] whose segments cross, found through a grid so that only near ones are tried
  const G = 0.5, grid = new Map(), found = new Map();
  out.forEach((pts, n) => { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; if (Math.abs(a[0] - b[0]) > 180) continue;
    for (let gx = Math.floor(Math.min(a[0], b[0]) / G); gx <= Math.floor(Math.max(a[0], b[0]) / G); gx++) for (let gy = Math.floor(Math.min(a[1], b[1]) / G); gy <= Math.floor(Math.max(a[1], b[1]) / G); gy++) { const k = gx * 4096 + gy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push([n, i]); } } });
  for (const cell of grid.values()) for (let p = 0; p < cell.length; p++) for (let q = p + 1; q < cell.length; q++) {
    const [m, i] = cell[p], [n, j] = cell[q];
    if (m === n && Math.abs(i - j) < 2) continue;
    const a = out[m][i - 1], b = out[m][i], c = out[n][j - 1], d = out[n][j];
    if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) found.set(m + " " + i + " " + n + " " + j, [m, i, n, j]);
  }
  return [...found.values()];
};
const uncrossed = (lines) => {
  const placesOf = (tol) => (tol >= 0.02 ? 2 : tol >= 0.002 ? 3 : 4);
  // For each line: the points kept, and for each of those the tolerance of the stretch that starts at it.
  const kept = lines.map((l) => thinned(l.pts, l.tol)), tols = lines.map((l, n) => new Map(kept[n].map((i) => [i, l.tol])));
  const draw = (n) => kept[n].map((i, at) => { const [x, y] = lines[n].pts[i], to = at && at < kept[n].length - 1 ? placesOf(Math.min(tols[n].get(i), tols[n].get(kept[n][at - 1]))) : 4; return [+x.toFixed(to), +y.toFixed(to)]; });
  const out = lines.map((_, n) => draw(n)), redone = new Set();
  let bad = crossings(out);
  for (let round = 0; bad.length && round < ROUNDS; round++) {
    const again = new Map();   // line -> the starts of the stretches to thin again
    const can = (n, j) => kept[n][j] - kept[n][j - 1] > 1 || placesOf(tols[n].get(kept[n][j - 1])) < 4,   // more points to bring back, or only finer rounding
     tol = (n, j) => tols[n].get(kept[n][j - 1]);
    const mark = (n, j) => { if (!again.has(n)) again.set(n, new Set()); again.get(n).add(kept[n][j - 1]); };
    for (const [m, i, n, j] of bad) {
      const first = can(m, i) && (!can(n, j) || tol(m, i) >= tol(n, j)), second = can(n, j) && (!can(m, i) || tol(n, j) >= tol(m, i));
      if (first) mark(m, i); if (second) mark(n, j);
    }
    if (!again.size) break;
    for (const [n, starts] of again) {
      for (const a of starts) {
        const at = kept[n].indexOf(a), b = kept[n][at + 1], half = tols[n].get(a) / 2;
        const more = thinned(lines[n].pts.slice(a, b + 1), half).map((i) => i + a);
        kept[n].splice(at, 2, ...more);
        for (const i of more.slice(0, -1)) tols[n].set(i, half);
      }
      out[n] = draw(n); redone.add(n);
    }
    bad = crossings(out);
  }
  return { out, redone: redone.size, left: bad.length };
};
// A ring worth drawing: it closes, and has three corners or more (the 1:10m file has a few that are a line).
const closes = (r) => r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1];
const sound = (r) => r.length >= 4 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] && new Set(r.map((p) => p.join())).size >= 3;
const polysOf = (g) => (g.type === "Polygon" ? [g.arcs] : g.arcs);
const byNumber = new Map(raw.map((c) => [c.ccn3, c.cca2.toLowerCase()]));
const full = unpack(topo), least = new Map();   // for each arc, the width of the smallest piece it is part of
// The 1:10m set (raw/world-10m.json, world-atlas 2.0.2 countries-10m.json): the same world in full detail. It is
// used for the countries the 1:50m one is too coarse for, the small ones, in two ways (this and the islands below).
const topo10 = read("raw/world-10m.json"), full10 = unpack(topo10);
// Finer outlines still, for the very smallest: { code: { source, licence, from, polys: [ring, ...] } } (tools/outlines.mjs).
const outlines = Object.fromEntries(fs.readdirSync(path.join(root, "raw/outlines")).filter((f) => f.endsWith(".json")).sort().map((f) => [f.slice(0, -5), read("raw/outlines/" + f)]));
// A country with a land border can't simply be drawn from the other file: its neighbours would still have the
// coarse border, and the two wouldn't meet. So the border itself is changed, for every country up to SMALL
// degrees across (a wider one is thinned to TOL whichever file it comes from, so there is nothing to gain). A country's outline is a round of stretches, each shared with one neighbour or with the sea, and
// the two files agree on which; each stretch here takes the points of the same stretch there. Whatever else ends
// at a corner where stretches meet (the border between the two neighbours, their coasts) has that end moved to
// the corner's new place, a few hundred metres, so every line still meets. Only the pieces of a country that
// have a border are done (its islands stay as they are). Where the files cut a border up differently the
// stretches are paired as described further down; a country they still can't be paired for is left as it was,
// and the build says which (none today; the cases for Spain, Morocco and Indonesia only run if SMALL is raised).
const SMALL = 10;
{
  const ownersOf = (t) => { const m = new Map(); for (const g of t.objects.countries.geometries) for (const p of polysOf(g)) for (const r of p) for (const i of r) { const k = i < 0 ? ~i : i; if (!m.has(k)) m.set(k, []); m.get(k).push(g.properties.name); } return m; };
  const own50 = ownersOf(topo), own10 = ownersOf(topo10);
  const points = (from, list) => list.flatMap((i, at) => { const a = i < 0 ? [...from[~i]].reverse() : from[i]; return at ? a.slice(1) : a; });
  const area = (pts) => pts.reduce((n, p, i) => { const q = pts[(i + 1) % pts.length]; return n + p[0] * q[1] - q[0] * p[1]; }, 0);
  const middle = (pts) => [pts.reduce((n, p) => n + p[0], 0) / pts.length, pts.reduce((n, p) => n + p[1], 0) / pts.length];
  // A ring as its stretches, in order round it, starting where one begins: [{ key: the neighbour's name or "" for the sea, arcs }].
  const stretches = (own, name, ring) => {
    const keys = ring.map((i) => own.get(i < 0 ? ~i : i).find((n) => n !== name) || "");
    const start = Math.max(0, keys.findIndex((k, j) => k !== keys[(j + keys.length - 1) % keys.length])), out = [];
    for (let j = 0; j < ring.length; j++) { const at = (start + j) % ring.length, last = out[out.length - 1]; if (last && last.key === keys[at]) last.arcs.push(ring[at]); else out.push({ key: keys[at], arcs: [ring[at]] }); }
    return out;
  };
  const moves = [], puts = [], done = [], left = [], same10 = [];
  for (const g of topo.objects.countries.geometries) {
    const name = g.properties.name, code = g.properties.name === "Kosovo" ? "xk" : byNumber.get(g.id), g10 = topo10.objects.countries.geometries.find((h) => h.properties.name === name);
    if (!code || !inScope.has(code) || !g10) continue;
    const bordered = (own, list) => list.filter((p) => p[0].some((i) => own.get(i < 0 ? ~i : i).length > 1));
    const polys = bordered(own50, polysOf(g)), polys10 = bordered(own10, polysOf(g10));
    if (!polys.length || Math.max(...polysOf(g).map((p) => width(full, p[0]))) > SMALL) continue;
    const plan = [];
    // The detailed file can have more pieces with borders (an enclave the coarse one leaves out): each coarse piece
    // takes the nearest, and no two the same.
    let why = code === "cy" ? "done on its own, below" : polys.length > polys10.length ? "fewer pieces with borders in the detailed file" : "";
    const taken = new Set();
    for (const p of why ? [] : polys) {
      const at = middle(points(full, p[0])), theirs = polys10.map((q) => q[0]).sort((a, b) => { const d = (r) => { const m = middle(points(full10, r)); return Math.hypot(m[0] - at[0], m[1] - at[1]); }; return d(a) - d(b); })[0];
      if (taken.has(theirs)) { why = "two of its pieces are nearest the same detailed one"; break; }
      taken.add(theirs);
      if (points(full10, theirs).length <= points(full, p[0]).length) { if (polys.length === 1) { why = "no more detail there"; break; } same10.push(code); continue; }   // the Vatican is two points in it; a piece of several is just left
      if (area(points(full, p[0])) * area(points(full10, theirs)) < 0) { why = "drawn the other way round"; break; }
      let a = stretches(own50, name, p[0]), b = stretches(own10, name, theirs);
      const turnsOf = () => a.map((_, r) => r).filter((r) => a.length === b.length && a.every((s, j) => s.key === b[(j + r) % b.length].key));
      // The detailed file has neighbours the coarse one leaves out (Gibraltar on Spain's shore, Ceuta and Melilla
      // on Morocco's): that border is taken as part of the stretch it interrupts.
      for (let j = 0; b.length > 2 && j < b.length; j++) {
        const before = b[(j + b.length - 1) % b.length], after = b[(j + 1) % b.length];
        if (a.some((s) => s.key === b[j].key) || before.key !== after.key || before === after) continue;
        before.arcs.push(...b[j].arcs, ...after.arcs);
        b = b.filter((s) => s !== b[j] && s !== after); j = -1;
      }
      if (turnsOf().length !== 1 && !(a.length === 1 && b.length === 1)) {
        // One border in the coarse file can be two in the detailed one with a little water between (the Scheldt
        // on Belgium's with the Netherlands, the bay between Brunei's halves on Malaysia's). That water is left
        // out here and the coarse border taken line by line; the gap it leaves is filled in settle().
        const b2 = b.filter((s, j) => !(b.length > 2 && !s.key && b[(j + b.length - 1) % b.length].key && b[(j + b.length - 1) % b.length].key === b[(j + 1) % b.length].key));
        const count = (list, key) => list.filter((s) => s.key === key).length;
        const a2 = a.flatMap((s) => (s.arcs.length > 1 && count(b2, s.key) === count(a, s.key) - 1 + s.arcs.length ? s.arcs.map((i) => ({ key: s.key, arcs: [i] })) : [s]));
        if (b2.length < b.length) { const keep = [a, b]; a = a2; b = b2; if (turnsOf().length !== 1) [a, b] = keep; }
      }
      // Borders that come round twice in the same order (Indonesia's two with Timor-Leste): the turn that puts the corners nearest.
      const far = (r) => a.reduce((n, s, j) => { const p = points(full, s.arcs)[0], q = points(full10, b[(j + r) % b.length].arcs)[0]; return n + Math.hypot(p[0] - q[0], p[1] - q[1]); }, 0);
      const turns = turnsOf().sort((r, t) => far(r) - far(t)).slice(0, 1);
      if (turns.length !== 1 && !(a.length === 1 && b.length === 1)) { why = `its borders don't pair off (${a.map((s) => s.key || "sea").join(", ")} / ${b.map((s) => s.key || "sea").join(", ")})`; break; }
      a.forEach((s, j) => plan.push({ s, to: points(full10, b[(j + turns[0]) % b.length].arcs), corner: a.length > 1 }));
    }
    if (why) { left.push(`${code}: ${why}`); continue; }
    for (const { s, to, corner } of plan) {
      if (corner) moves.push([points(full, s.arcs)[0], to[0]]);
      s.arcs.forEach((i, at) => puts.push([i, at ? [to[to.length - 1], to[to.length - 1]] : to]));   // a stretch in several arcs: the first takes it all
    }
    done.push(code);
  }
  const same = (p, q) => Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9;
  const settle = (moves, puts) => {
  for (const arc of full) for (const end of [0, arc.length - 1]) { const m = moves.find(([from]) => same(arc[end], from)); if (m) arc[end] = m[1]; }
  for (const [i, pts] of puts) full[i < 0 ? ~i : i] = i < 0 ? [...pts].reverse() : pts;
  // Two pieces that touch at a corner in the coarse file can stand apart in the detailed one, with a neighbour's
  // coast between them (Brunei's two halves, and Malaysia's shore on the bay). The neighbour's outline then jumps
  // from one corner to the other. Every outline is walked, and a jump is filled with the detailed file's own
  // line between those two points; one that it has no line for stops the build.
  const made = [];
  for (const g of topo.objects.countries.geometries) for (const p of polysOf(g)) for (const r of p) for (let j = 0; j < r.length; j++) {
    const end = (i, last) => { const a = full[i < 0 ? ~i : i]; return a[(i < 0) === last ? 0 : a.length - 1]; };
    const from = end(r[j], true), to = end(r[(j + 1) % r.length], false);
    if (same(from, to)) continue;
    let fill = made.find((m) => (same(m.a, from) && same(m.b, to)) || (same(m.a, to) && same(m.b, from)));
    if (!fill) {
      const line = full10.find((a) => (same(a[0], from) && same(a[a.length - 1], to)) || (same(a[0], to) && same(a[a.length - 1], from)));
      if (!line) throw new Error(`map: ${g.properties.name}'s outline jumps from ${from} to ${to}, and the detailed file has no line between them`);
      fill = { a: line[0], b: line[line.length - 1], i: full.push([...line]) - 1 }; made.push(fill);
    }
    r.splice(j + 1, 0, same(fill.a, from) ? fill.i : ~fill.i); j++;
  }
  if (made.length) console.log(`map: ${made.length} line${made.length > 1 ? "s" : ""} added between pieces that no longer touch`);
  };
  settle(moves, puts);
  console.log(`map: borders from the 1:10m outlines for ${done.length} countries: ${done.join(", ")}`);
  if (left.length) console.log(`map: not for ${left.length}: ${left.join("; ")}`);
  if (same10.length) console.log(`map: a piece left as it was, the detailed file having no more points for it: ${same10.join(", ")}`);
  // The very smallest again, from the finer outlines (raw/outlines), the same way: the outline there is one round
  // with no stretches marked, so it is cut at the points nearest the corners the country has now. One that is
  // wholly inside another (San Marino, the Vatican) has no corners: the round is its border.
  const moves2 = [], puts2 = [], done2 = [];
  for (const [code, fine] of Object.entries(outlines)) {
    const g = topo.objects.countries.geometries.find((h) => byNumber.get(h.id) === code), polys = g ? polysOf(g).filter((p) => p[0].some((i) => own50.get(i < 0 ? ~i : i).length > 1)) : [];
    if (!polys.length) continue;   // an island country: see below
    if (polys.length > 1) throw new Error(`map: ${code} has more than one piece with a border, and one finer outline`);
    const ring = polys[0][0], a = stretches(own50, g.properties.name, ring), round = fine.polys[0].slice(0, -1);
    if (area(round) * area(points(full, ring)) < 0) round.reverse();
    if (a.length === 1) { a[0].arcs.forEach((i, n) => puts2.push([i, n ? [round[0], round[0]] : [...round, round[0]]])); done2.push(code); continue; }
    const k = Math.cos((round[0][1] * Math.PI) / 180), corners = a.map((s) => points(full, s.arcs)[0]);
    const at = corners.map((c) => round.reduce((best, p, i) => (Math.hypot((p[0] - c[0]) * k, p[1] - c[1]) < Math.hypot((round[best][0] - c[0]) * k, round[best][1] - c[1]) ? i : best), 0));
    let used = 0;
    a.forEach((s, j) => {
      const to = [];
      for (let i = at[j]; ; i = (i + 1) % round.length) { to.push(round[i]); if (i === at[(j + 1) % a.length] && to.length > 1) break; if (to.length > round.length + 1) throw new Error(`map: ${code}: its corners fall on one point of the finer outline`); }
      used += to.length - 1;
      moves2.push([corners[j], to[0]]);
      s.arcs.forEach((i, n) => puts2.push([i, n ? [to[to.length - 1], to[to.length - 1]] : to]));
    });
    if (used !== round.length) throw new Error(`map: ${code}: the finer outline's stretches don't go round in the same order`);
    done2.push(code);
  }
  settle(moves2, puts2);
  console.log(`map: borders from the finer outlines for ${done2.join(", ")}`);
}
for (const g of topo.objects.countries.geometries) {
  const wides = polysOf(g).map((p) => width(full, p[0])), widest = Math.max(...wides);
  polysOf(g).forEach((p, at) => { const wide = Math.max(wides[at], widest / PART); for (const r of p) for (const i of r) { const k = i < 0 ? ~i : i; least.set(k, Math.min(least.get(k) ?? Infinity, wide)); } });
}
const redrawn = uncrossed(full.map((pts, i) => ({ pts, tol: Math.min(TOL, (least.get(i) ?? Infinity) * FINE) })));
const arcs = redrawn.out;
console.log(`map: ${redrawn.redone} lines thinned again where they crossed another or themselves; ${redrawn.left} crossings left`);
const shared = new Map();
for (const g of topo.objects.countries.geometries) for (const p of polysOf(g)) for (const r of p) for (const i of r) { const k = i < 0 ? ~i : i; shared.set(k, (shared.get(k) || 0) + 1); }
const ownersCount = (i) => shared.get(i < 0 ? ~i : i) || 0;
const ring = (list) => {
  const pts = [];
  for (const i of list) { const a = i < 0 ? [...arcs[~i]].reverse() : arcs[i]; pts.push(...(pts.length ? a.slice(1) : a)); }
  return pts;
};
const shapes = {}, otherLand = [];
// The file follows who holds the ground; the map here follows the borders the UN recognises, since those are
// the 197 countries being learnt (Seb spotted Cyprus without its north, 21 Dec 2026). So: Northern Cyprus is
// part of Cyprus, Somaliland of Somalia, and Crimea (which the file gives to Russia) of Ukraine. Each piece is
// joined on along the border the two share, so no line is left across the country.
// Not put right: Morocco, which the file draws with most of Western Sahara and no line where the border runs.
const geos = topo.objects.countries.geometries.map((g) => ({ name: g.properties.name, id: g.id, polys: (g.type === "Polygon" ? [g.arcs] : g.arcs).map((p) => p.map((r) => [...r])) }));
const named = (name) => geos.find((g) => g.name === name);
const arcBox = (list) => { const pts = list.flatMap((i) => arcs[i < 0 ? ~i : i]); return [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))]; };
// Join polygon `piece` (one ring) onto whichever of `into`'s polygons it borders: drop the arcs they share and
// run the rest of one ring into the rest of the other. False if they share no border, or it is in several stretches.
function join(into, piece) {
  const B = piece[0];
  for (const poly of into.polys) {
    const A = poly[0], shared = (list, other) => list.map((a) => other.includes(~a));
    const sa = shared(A, B), sb = shared(B, A);
    if (!sa.includes(true)) continue;
    const rest = (list, flags) => {   // the arcs not shared, in order, starting just after the shared stretch
      const n = list.length, start = flags.findIndex((f, i) => f && !flags[(i + 1) % n]);
      const out = []; let gap = false;
      for (let i = 1; i <= n; i++) { const at = (start + i) % n; if (flags[at]) gap = true; else if (gap) return null; else out.push(list[at]); }
      return out;
    };
    const ra = rest(A, sa), rb = rest(B, sb);
    if (!ra || !rb) return false;
    poly[0] = [...ra, ...rb];
    return true;
  }
  return false;
}
function give(fromName, toName, pick = () => true) {
  const from = named(fromName), to = named(toName);
  const moving = from.polys.filter((p) => pick(arcBox(p[0])));
  from.polys = from.polys.filter((p) => !moving.includes(p));
  for (const p of moving) { const joined = join(to, p); if (!joined) to.polys.push(p); console.log(`map: ${fromName}${pick.length ? " (part)" : ""} -> ${toName}, ${joined ? "joined along the border" : "added as a separate piece"}`); }
  if (!moving.length) throw new Error(`nothing to move from ${fromName}`);
}
give("N. Cyprus", "Cyprus");
give("Somaliland", "Somalia");
give("Russia", "Ukraine", ([x0, x1, y0, y1]) => x0 > 32 && x1 < 37 && y0 > 44 && y1 < 46.5);   // Crimea
for (const g of geos) {
  if (g.name === "Antarctica" || !g.polys.length) continue;
  const polys = g.polys.map((p) => p.map(ring)).filter((p) => !closes(p[0]) || sound(p[0]));   // an islet thinned and rounded down to a line is left out
  const code = g.name === "Kosovo" ? "xk" : byNumber.get(g.id);   // Kosovo has no number in the file
  if (code) (shapes[code] ||= []).push(...polys); else otherLand.push(...polys);   // some countries come as more than one entry (Australia and its Ashmore reef)
}
// The island countries are too small for that file: it has Barbados as nine points, the Maldives as two of their
// atolls, the Seychelles as one island and no Tuvalu at all. Theirs come from the 1:10m set, every island of
// it. Only a country that is all islands and shares no
// border, so nothing has to meet a neighbour drawn from the other file, and only up to ISLAND degrees across
// (as for borders). An islet too small to show at its country's closest view is left out, but never the last.
const ISLAND = 10;
{
  const uses = new Map(), took = [];
  const geos10 = topo10.objects.countries.geometries.map((g) => ({ code: byNumber.get(g.id), polys: polysOf(g) }));
  for (const g of geos10) for (const p of g.polys) for (const r of p) for (const i of r) { const k = i < 0 ? ~i : i; uses.set(k, (uses.get(k) || 0) + 1); }
  for (const code of new Set(geos10.map((g) => g.code))) {
    const mine = geos10.filter((g) => g.code === code);
    if (!code || !inScope.has(code) || mine.length !== 1) continue;   // Australia comes as two entries, and isn't one of these
    const polys = mine[0].polys, alone = polys.every((p) => p.every((r) => r.every((i) => uses.get(i < 0 ? ~i : i) === 1)));
    if (!alone || Math.max(...polys.map((p) => width(full10, p[0]))) > ISLAND) continue;
    const was = (shapes[code] || []).reduce((n, p) => n + p[0].length, 0);
    shapes[code] = pieces(polys.map((p) => p.map((r) => r.flatMap((i, at) => { const a = i < 0 ? [...full10[~i]].reverse() : full10[i]; return at ? a.slice(1) : a; }))));
    took.push(`${code} ${was}>${shapes[code].reduce((n, p) => n + p[0].length, 0)}`);
  }
  console.log(`map: ${took.length} island countries from the 1:10m outlines (points before>after): ${took.join(", ")}`);
  // And the island countries that have a finer outline, every island of it.
  const finer = [];
  for (const [code, o] of Object.entries(outlines)) {
    if (topo.objects.countries.geometries.some((g) => byNumber.get(g.id) === code && polysOf(g).some((p) => p[0].some((i) => (least.has(i < 0 ? ~i : i) && ownersCount(i) > 1))))) continue;   // has a border: done above
    const was = (shapes[code] || []).reduce((n, p) => n + p[0].length, 0);
    shapes[code] = pieces(o.polys.map((r) => [r]));
    finer.push(`${code} ${was}>${shapes[code].reduce((n, p) => n + p[0].length, 0)} in ${shapes[code].length}`);
  }
  console.log(`map: island countries from the finer outlines (points before>after, pieces): ${finer.join(", ")}`);
}
// Cyprus is one island in five parts in the detailed file (the republic, the north, the UN's buffer zone between
// them and the two British bases) and in two in the coarse one, so its borders don't pair off. It has no
// neighbour to meet, though: its outline is the shore of the five together, every line that only one of them has.
// (Holes count as well: a bit of the republic lies inside the Dhekelia base, and its border is the base's hole.)
{
  const parts = ["Cyprus", "N. Cyprus", "Cyprus U.N. Buffer Zone", "Dhekelia", "Akrotiri"].map((name) => topo10.objects.countries.geometries.find((g) => g.properties.name === name));
  const uses = new Map(), shore = [], rings = [];
  for (const g of parts) for (const p of polysOf(g)) for (const r of p) for (const i of r) { const k = i < 0 ? ~i : i; uses.set(k, (uses.get(k) || 0) + 1); }
  for (const g of parts) for (const p of polysOf(g)) for (const i of p[0]) if (uses.get(i < 0 ? ~i : i) === 1) shore.push(i < 0 ? [...full10[~i]].reverse() : full10[i]);
  while (shore.length) {   // end to end, until each round closes
    const r = [...shore.pop()];
    while (r[0][0] !== r[r.length - 1][0] || r[0][1] !== r[r.length - 1][1]) {
      const at = shore.findIndex((a) => a[0][0] === r[r.length - 1][0] && a[0][1] === r[r.length - 1][1]);
      if (at < 0) throw new Error("map: the shore of Cyprus doesn't join up");
      r.push(...shore.splice(at, 1)[0].slice(1));
    }
    rings.push(r);
  }
  const was = shapes.cy.reduce((n, p) => n + p[0].length, 0);
  shapes.cy = pieces(rings.map((r) => [r]));
  console.log(`map: Cyprus from the shore of its five parts in the 1:10m outlines, ${was}>${shapes.cy.reduce((n, p) => n + p[0].length, 0)} points in ${shapes.cy.length} piece${shapes.cy.length > 1 ? "s" : ""}`);
}
// What the map shows for a country: [centre lon, centre lat, degrees of latitude from top to bottom, lens].
// Centred on the country's usual centre point, and tall enough to show the country with its surroundings,
// counting only the pieces near that centre (so France isn't sized by French Guiana, nor the United States by
// Alaska). A country whose biggest piece would be a speck at that height (Malta, Singapore, the island states)
// gets a lens: [lon, lat, degrees of latitude] of a magnified view of that piece, shown in a corner of the map,
// and the map is centred on that piece. (It used to get a ring round it; Seb, 21 Dec 2026: no circles, zoom
// in or show a lens.)
// The lens shows the widest piece, which for a few countries isn't the island that matters: the Seychelles' widest
// is Aldabra, a ring of reef a thousand kilometres from Mahé, and Kiribati's, the Maldives' and Tuvalu's are atolls
// a long way from the capital's. For those, the piece nearest this point [lon, lat].
const MAIN = { sc: [55.46, -4.67], ki: [173.0, 1.42], mv: [73.51, 4.17], tv: [179.2, -8.52] };   // Mahé, Tarawa, Malé, Funafuti
function mapView(c) {
  let [lat, lon] = c.latlng;
  const code = c.cca2.toLowerCase(), k = Math.cos((lat * Math.PI) / 180);
  const near = (x) => x + Math.round((lon - x) / 360) * 360;   // the same longitude, counted on the centre's side of the world
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, big = null;
  const near0 = [];
  for (const [outer] of shapes[code] || []) {
    const xs = outer.map((p) => near(p[0])), ys = outer.map((p) => p[1]);
    const a = Math.min(...xs), b = Math.max(...xs), lo = Math.min(...ys), hi = Math.max(...ys);
    if (Math.abs((a + b) / 2 - lon) > 28 || Math.abs((lo + hi) / 2 - lat) > 20) continue;
    near0.push({ a, b, lo, hi, dim: Math.max(hi - lo, (b - a) * k), lon: (a + b) / 2, lat: (lo + hi) / 2 });
  }
  // A speck a long way off doesn't count for how much the map shows: with every islet drawn, New Zealand's was
  // sized by one of the Kermadecs, a thousand kilometres north, and the country came out a third smaller.
  const widest = Math.max(0, ...near0.map((p) => p.dim));
  for (const at of near0) {
    if (at.dim >= widest * 0.03) { x0 = Math.min(x0, at.a); x1 = Math.max(x1, at.b); y0 = Math.min(y0, at.lo); y1 = Math.max(y1, at.hi); }
    const off = (p) => Math.hypot((near(MAIN[code][0]) - p.lon) * k, MAIN[code][1] - p.lat);
    if (!big || (MAIN[code] ? off(at) < off(big) : at.dim > big.dim)) big = at;
  }
  const size = x1 > x0 ? Math.max(y1 - y0, ((x1 - x0) * k) / 1.5) : 0;
  let h = Math.min(160, Math.max(16, size * 3.6));   // the country takes about a quarter of the height: enough round it to see where it is
  let lens = 0;
  // The lens shows the piece with room round it. For a country in more than two pieces it shows at least LENS
  // degrees, so the islands round the main one are in it; for one in a piece or two it closes right in, or the
  // Vatican would be a dot in its own lens (it is a hundredth of a degree across, hence the four places).
  if (big && big.dim / h < 0.05) {
    // A country of many islands that fits in the lens whole is shown whole: the Maldives' chain, all of Cape
    // Verde. A half-degree window on the capital's atoll was a few specks that said nothing (Seb, 1 Jan 2027:
    // "kinda random"). One spread too wide for that (Kiribati, Micronesia) keeps the window on its main island.
    // Whole means its islands of any size: the ones a sixth as wide as the widest, or more. Palau's lens would
    // otherwise be stretched to take in a few reefs 500 km from everything else.
    const many = (shapes[code] || []).length > 2, main = near0.filter((p) => p.dim >= widest * 0.15);
    const a = Math.min(...main.map((p) => p.a)), b = Math.max(...main.map((p) => p.b)), lo = Math.min(...main.map((p) => p.lo)), hi = Math.max(...main.map((p) => p.hi));
    const all = Math.hypot((b - a) * k, hi - lo) * 1.15;
    // And only if there is enough land to see at that size: the islands' widths, end to end, come to half the
    // lens or more. Tonga, Tuvalu and Palau whole are a few specks in an empty ring, so they keep the main island.
    const land = near0.reduce((n, p) => n + p.dim, 0);
    const at = many && all <= Math.max(h, 44) / 4 && land >= all / 2 ? { lon: (a + b) / 2, lat: (lo + hi) / 2, h: Math.max(LENS, all) } : { lon: big.lon, lat: big.lat, h: Math.max(many ? LENS : 0.02, big.dim * 2.4) };
    lens = [+at.lon.toFixed(4), +at.lat.toFixed(4), +at.h.toFixed(3)]; lon = at.lon; lat = at.lat;
  }
  if (lens || !big) h = Math.max(h, 44);   // a speck, or nothing to draw: show enough of the region round it to say where it is
  return [+lon.toFixed(lens ? 4 : 2), +lat.toFixed(lens ? 4 : 2), +h.toFixed(1), lens];
}
for (const [code, polys] of [...Object.entries(shapes), ["other land", otherLand]]) for (const p of polys) for (const r of p) if (!sound(r)) throw new Error(`map: a ring of ${code} doesn't close, or is a line`);
const flat = (polys) => polys.map((p) => p.map((r) => r.flat()));   // rounded already, arc by arc
fs.mkdirSync(path.join(root, "data"), { recursive: true });
fs.writeFileSync(path.join(root, "data/map.js"),
  "// Written by tools/build.mjs: don't edit by hand. Outlines as polygons of rings of lon, lat, lon, lat, ...\nexport default " +
  JSON.stringify({ shapes: Object.fromEntries(Object.entries(shapes).map(([k, v]) => [k, flat(v)])), other: flat(otherLand) }).replace(/"([a-z]{2})":\[\[\[/g, "\n\"$1\":[[[") + ";\n");

const countries = order.map((code) => {
  const c = byCode.get(code), CC = c.cca2;
  const name = NAME[CC] || c.name.common;
  const names = [name, c.name.common, c.name.official, ...(c.altSpellings || []).filter((a) => a.length > 3), ...(ALIASES[CC] || [])];
  return {
    c: code, n: name, r: c.region, s: c.subregion, ar: ratio(code), cap: CAPITAL[CC] || (c.capital || [])[0] || "", mv: mapView(c),
    a: [...new Set(names.map(norm).filter((a) => a && !(NOT[CC] || []).includes(a)))],
    w: why[code] || "", h: hints[code] || "",
    ...(card(code) ? { fb: card(code) } : {}),
    sim: lookalikes(code),
    g: groups.map((g, i) => (g.codes.includes(code) ? i : -1)).filter((i) => i >= 0).sort((a, b) => groups[b].twins - groups[a].twins),
  };
});

// A spelling that two countries share can't pick either: it goes, unless it is one of them's own name.
const owners = new Map();
for (const c of countries) for (const a of c.a) owners.set(a, [...(owners.get(a) || []), c]);
for (const [a, list] of owners) {
  if (list.length < 2 && !AMBIGUOUS[a]) continue;
  const own = list.filter((c) => norm(c.n) === a && !AMBIGUOUS[a]);
  for (const c of list) if (!own.includes(c) || own.length > 1) c.a = c.a.filter((x) => x !== a);
  console.log(`shared spelling "${a}": ${list.map((c) => c.c).join(", ")} -> ${own.length === 1 ? "kept for " + own[0].c : "dropped"}`);
}

for (const code of Object.keys(footballers)) if (code[0] !== "_" && !order.includes(code)) throw new Error(`tools/footballers.json names a country that isn't in the list: ${code}`);
for (const c of countries) if (!c.fb) console.warn(`no footballer for ${c.c} ${c.n}`);
// The photo credits, read by Settings when its list is opened: key -> [player, maker, licence, the photo's page].
fs.writeFileSync(path.join(root, "data/credits.js"), "// Written by tools/build.mjs: don't edit by hand.\nexport default " +
  JSON.stringify(Object.fromEntries(Object.entries(credits).filter(([k]) => photo(k)).sort().map(([k, c]) => [k, [c.n, c.by, c.licence, c.page]]))).replace(/\],"/g, '],\n"') + ";\n");
// Christmas Day: "Merry Christmas" in each country's language, and for some a line on Christmas there
// (tools/xmas.json). country -> [language, the greeting, the same in Latin letters or "", the line or ""].
// A language with no greeting that could be confirmed falls back to English.
const xmas = read("tools/xmas.json");
fs.writeFileSync(path.join(root, "data/xmas.js"), "// Written by tools/build.mjs: don't edit by hand.\nexport default " +
  JSON.stringify(Object.fromEntries(countries.map((c) => {
    const key = xmas.countries[c.c];
    if (!xmas.langs[key]) throw new Error(`tools/xmas.json has no language for ${c.c}`);
    const [lang, phrase, latin] = xmas.langs[key][1] ? xmas.langs[key] : xmas.langs.en;
    return [c.c, [lang, phrase, latin || "", xmas.facts[c.c] || ""]];
  }))).replace(/\],"/g, '],\n"') + ";\n");
for (const code of [...Object.keys(xmas.countries), ...Object.keys(xmas.facts)]) if (!order.includes(code)) throw new Error(`tools/xmas.json names a country that isn't in the list: ${code}`);
for (const c of countries) {
  if (!fs.existsSync(path.join(root, "flags", c.c + ".svg"))) throw new Error(`No flag image for ${c.c}`);
  if (!c.w) console.warn(`no "why" for ${c.c}`);
  if (!c.h) throw new Error(`No hint for ${c.c}`);
}

fs.mkdirSync(path.join(root, "data"), { recursive: true });
fs.writeFileSync(path.join(root, "data/data.js"),
  "// Written by tools/build.mjs: don't edit by hand.\nexport default " +
  JSON.stringify({ countries, groups, ambiguous: AMBIGUOUS }).replace(/\{"c":/g, "\n{\"c\":").replace(/\{"id":/g, "\n{\"id\":") + ";\n");

// Everything the page needs offline, and a version made from all of it.
const files = [
  "index.html", "style.css", "app.js", "core.js", "atlas.js", "map-draw.js", "map-worker.js", "config.js", "data/atlas.js", "data/garble.js", "data/data.js", "data/map.js", "data/credits.js", "data/xmas.js", "vendor/ts-fsrs.js", "manifest.webmanifest",
  ...fs.readdirSync(path.join(root, "fonts")).map((f) => "fonts/" + f),
  ...fs.readdirSync(path.join(root, "icons")).map((f) => "icons/" + f),
  ...countries.map((c) => `flags/${c.c}.svg`),
  ...fs.readdirSync(path.join(root, "flags/plain")).map((f) => "flags/plain/" + f),
  ...fs.readdirSync(path.join(root, "flags/back")).map((f) => "flags/back/" + f),
];
const hash = crypto.createHash("sha256");
// Each file's own fingerprint, so that an update fetches only what has changed (sw.js works it out the same way).
const print = (f) => crypto.createHash("sha256").update(fs.readFileSync(path.join(root, f), "latin1").replace(/\r\n/g, "\n"), "latin1").digest("hex").slice(0, 12);
const STAMP = /^const BUILT = ".*";$/m;
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
// Made from the fingerprints, which don't mind Windows line endings, so every computer gets the same version.
for (const f of files) hash.update(f).update(print(f));
hash.update(sw.replace(/\r\n/g, "\n").replace(STAMP, ""));
const version = hash.digest("hex").slice(0, 12);
// The version also goes into sw.js itself: some Safari versions only look at that file when checking for an update, and
// sw.js won't install with a list from another release.
if (!STAMP.test(sw)) throw new Error("sw.js has lost its version line");
fs.writeFileSync(path.join(root, "sw.js"), sw.replace(STAMP, `const BUILT = "${version}";`));
fs.writeFileSync(path.join(root, "sw-assets.js"),
  `// Written by tools/build.mjs: don't edit by hand.\nself.VERSION = ${JSON.stringify(version)};\nself.ASSETS = ${JSON.stringify([["./", print("index.html")], ...files.map((f) => [f, print(f)])])};\n`);

console.log(`${countries.length} countries, ${groups.length} groups, ${files.length} files, version ${version}`);
