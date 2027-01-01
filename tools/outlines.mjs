// Fetches finer outlines for the countries Natural Earth's 1:10m set is too coarse for (it keeps points on a grid of a
// few hundred metres: the Vatican is two points in it, Nauru nine) and keeps a small copy of each in raw/outlines/,
// which tools/build.mjs reads. Run it again only to refresh them:  node tools/outlines.mjs [code ...]
// Land only: a country's legal boundary at sea is its waters, not its shore.
//   geoBoundaries (gbOpen, ADM0), each with its own source and licence, which go in the file and in Settings
//   OpenStreetMap (ODbL), by way of the Overpass API, where geoBoundaries has little more than Natural Earth
// A copy holds { source, licence, from, polys: [ring of [lon, lat], ...] }: outer rings only, thinned to KEEP degrees
// (a couple of metres) and rounded to five places, which is a hundred times finer than the page can show.
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const KEEP = 0.00002;
const GB = (iso, by) => ({ kind: "geoboundaries", iso, by });   // by: whose outline it is, for the credit
const WANT = {
  va: GB("VAT", "Wikimedia Commons"), sm: GB("SMR", "Istat"), tv: GB("TUV", "World Bank"), mh: GB("MHL", "World Bank"), ki: GB("KIR", "U.S. Department of State"), mv: GB("MDV", "OCHA"),
  mc: { kind: "osm-relation", id: 36990 },                                  // boundary=land_area: Monaco without its waters
  nr: { kind: "osm-coast", box: [-0.58, 166.88, -0.48, 166.98] },           // south, west, north, east
};
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
const get = async (url) => { const r = await fetch(url, { headers: { "User-Agent": "map-outline-build/1.0" } }); if (!r.ok) throw new Error(`${r.status} from ${url}`); return r; };
async function overpass(query) {
  let last;
  for (const host of OVERPASS) { try { return await (await get(host + "?data=" + encodeURIComponent(query))).json(); } catch (e) { last = e; } }
  throw last;
}
// Ways end to end into closed rings.
function join(ways) {
  const left = ways.map((w) => w.map((p) => [p.lon, p.lat])), rings = [];
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  while (left.length) {
    const r = left.pop();
    while (!same(r[0], r[r.length - 1])) {
      const at = left.findIndex((w) => same(w[0], r[r.length - 1]) || same(w[w.length - 1], r[r.length - 1]));
      if (at < 0) throw new Error("the ways don't join into a ring");
      const w = left.splice(at, 1)[0];
      r.push(...(same(w[0], r[r.length - 1]) ? w : w.reverse()).slice(1));
    }
    rings.push(r);
  }
  return rings;
}
function thin(pts, tol) {
  if (pts.length < 8) return pts;
  const keep = new Uint8Array(pts.length), mid = pts.length >> 1, stack = [[0, mid], [mid, pts.length - 1]];
  keep[0] = keep[mid] = keep[pts.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    let far = -1, most = tol;
    for (let i = a + 1; i < b; i++) { const d = len ? Math.abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / len : Math.hypot(pts[i][0] - ax, pts[i][1] - ay); if (d > most) { most = d; far = i; } }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
async function fetchOne(code, want) {
  if (want.kind === "geoboundaries") {
    const meta = await (await get(`https://www.geoboundaries.org/api/current/gbOpen/${want.iso}/ADM0/`)).json();
    const geo = await (await get(meta.gjDownloadURL)).json(), rings = [];
    for (const f of geo.features) for (const poly of f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) rings.push(poly[0].map(([x, y]) => [x, y]));
    return { source: `${want.by}, by way of geoBoundaries`, licence: meta.boundaryLicense, from: meta.gjDownloadURL, rings };
  }
  if (want.kind === "osm-relation") {
    const d = await overpass(`[out:json][timeout:60];relation(${want.id});out geom;`);
    const ways = d.elements[0].members.filter((m) => m.type === "way" && m.role !== "inner").map((m) => m.geometry);
    return { source: "OpenStreetMap contributors", licence: "ODbL", from: `https://www.openstreetmap.org/relation/${want.id}`, rings: join(ways) };
  }
  const d = await overpass(`[out:json][timeout:60];way["natural"="coastline"](${want.box.join(",")});out geom;`);
  return { source: "OpenStreetMap contributors", licence: "ODbL", from: `https://www.openstreetmap.org/#map=13/${(want.box[0] + want.box[2]) / 2}/${(want.box[1] + want.box[3]) / 2}`, rings: join(d.elements.map((w) => w.geometry)) };
}
fs.mkdirSync(path.join(root, "raw/outlines"), { recursive: true });
for (const code of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(WANT)) {
  const got = await fetchOne(code, WANT[code]);
  const polys = got.rings.map((r) => thin(r, KEEP).map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)])).filter((r) => new Set(r.map((p) => p.join())).size >= 3)
    .sort((a, b) => b.length - a.length);
  const before = got.rings.reduce((n, r) => n + r.length, 0), after = polys.reduce((n, r) => n + r.length, 0);
  fs.writeFileSync(path.join(root, `raw/outlines/${code}.json`), JSON.stringify({ source: got.source, licence: got.licence, from: got.from, polys }) + "\n");
  console.log(`${code}: ${got.source}, ${got.licence}; ${got.rings.length} rings, ${before} points kept as ${polys.length} rings, ${after} points`);
}
