// Puts together the maps of the Map page: reads where each flag was placed by hand (tools/atlas/<region>.json), checks
// it and writes data/atlas.js. Run it after moving a flag:  node tools/atlas.mjs
// Placed by hand, a region at a time, because rows of flags worked out by a program ignored the geography: Nicaragua's
// line crossed Honduras with open sea beside it (Seb, 28 Dec 2026).
// A file has one entry for each size of map, in pixels from its top left corner:
//   { "365x620": { "land": [left, top, right, bottom], "flag": 46, "pins": { "ni": { "at": [300, 250], "name": "below" } } } }
// land: the box the region's land is fitted into. flag: how tall the flags are. For each country, at: the middle of its
// flag; name: "above" (the usual) or "below" it; and if wanted, from: the side its line leaves by ("left", "right",
// "top", "bottom"; the best is chosen otherwise), via: [[x, y]] where the line bends, lines: ["Saint Kitts", "and Nevis"],
// dot: [x, y] another place in the country for the line to end, on: true for a flag that stands on its own land, no line.
import fs from "node:fs";
import path from "node:path";
import { regions, frame, spot, LINE } from "../atlas.js";
import { byCode } from "../core.js";
import world from "../data/map.js";

export const SHAPES = [[365, 500], [365, 620], [560, 520]];   // a small phone, a phone, a computer
export const FOOT = 58, BUTTON = 125;   // the bottom right corner is kept clear for the "Hide names" button
// How wide each letter of the names is at 11px (Instrument Sans, semi-bold), measured in a browser.
const WIDE = {"B":7.1,"e":6.3,"l":2.9,"g":6.8,"i":2.9,"u":6.6,"m":10.4,"F":6.5,"r":4.3,"a":6.1,"n":6.7,"c":6.1,"G":8.4,"y":5.9,"L":6.5,"h":6.7,"t":4.5,"s":5.4,"H":8,"x":6.5,"b":6.8,"o":6.6,"N":8,"d":6.8,"M":9.9,"I":2.8,"P":7.3,"S":7,"w":8.8,"z":5.6,"D":8.3,"k":6.1,"E":6.9,"v":5.9," ":2.1,"C":8.2,"U":7.7,"K":7.8,"A":8.1,"R":7.3,"p":6.8,"V":8.1,"T":7.3,"j":2.9,"J":4.7,"-":5.4,"f":4.1,"Q":8.9,"q":6.8,"Y":7.7,"O":8.7,"Z":6.9};
export const width = (text) => [...text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")].reduce((n, ch) => n + (WIDE[ch] ?? 7), 0);
function wrap(name, most) {
  const out = [];
  for (const word of name.split(" ")) { const last = out[out.length - 1]; if (last && width(last + " " + word) <= most) out[out.length - 1] += " " + word; else out.push(word); }
  return out;
}

const side = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
export const cross = (a, b, c, d) => side(...a, ...b, ...c) * side(...a, ...b, ...d) < 0 && side(...c, ...d, ...a) * side(...c, ...d, ...b) < 0;
export function gap(p, a, b) {   // from a point to a line
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
export function through(a, b, [l, t, r, d]) {   // does a line go into a box?
  const inside = ([x, y]) => x > l && x < r && y > t && y < d;
  return inside(a) || inside(b) || cross(a, b, [l, t], [r, d]) || cross(a, b, [l, d], [r, t]);
}

// The dot: the point of the country's biggest piece that is furthest from its edges. (The middle of a curved country,
// Cuba or Croatia, is outside it.) A country too small to have a shape keeps its given place.
const SET = new Set(["ru", "ki"]);
// `others`: the places of tiny countries in or beside it, which it keeps its distance from (San Marino, the Vatican).
export function inland(code, others = []) {
  const at = spot(code);
  if (SET.has(code)) return at;
  let best = null, size = 0;
  for (const [round] of world.shapes[code] || []) {
    const ring = round.map((v, i) => (i % 2 ? v : v + Math.round((at[0] - v) / 360) * 360));   // Fiji is on both sides of the date line
    let a = 0; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) a += ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
    a = Math.abs(a) * Math.cos((ring[1] * Math.PI) / 180); if (a > size) { size = a; best = ring; }
  }
  if (!best || size < 0.02) return at;
  const xs = best.filter((_, i) => !(i % 2)), ys = best.filter((_, i) => i % 2), k = Math.cos(((Math.min(...ys) + Math.max(...ys)) / 2 * Math.PI) / 180);
  const depth = (x, y) => {
    let c = false, d = Infinity;
    for (let i = 0, j = best.length - 2; i < best.length; j = i, i += 2) {
      if (best[i + 1] > y !== best[j + 1] > y && x < ((best[j] - best[i]) * (y - best[i + 1])) / (best[j + 1] - best[i + 1]) + best[i]) c = !c;
      d = Math.min(d, gap([x * k, y], [best[i] * k, best[i + 1]], [best[j] * k, best[j + 1]]));
    }
    for (const [a, b] of others) d = Math.min(d, 0.5 * Math.hypot((x - a) * k, y - b));
    return c ? d : -d;
  };
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), top = [-Infinity, ...at];
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, far = Math.hypot((x1 - x0) * k, y1 - y0);
  for (let pass = 0; pass < 5; pass++) {
    const N = 24, w = (x1 - x0) / N, h = (y1 - y0) / N;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const x = x0 + i * w, y = y0 + j * h, d = depth(x, y); if (d <= 0) continue;
      const s = d - (0.12 * Math.hypot((x - mx) * k, y - my) * Math.min(1, d / (far * 0.05)));   // near the middle, if it is as good
      if (s > top[0]) top = [s, x, y];
    }
    x0 = top[1] - 2 * w; x1 = top[1] + 2 * w; y0 = top[2] - 2 * h; y1 = top[2] + 2 * h;
  }
  return [top[1], top[2]];
}


export const slug = (name) => name.toLowerCase().replace(/[^a-z]+/g, "-");
const tinyIn = (region) => region.codes.filter((c) => (world.shapes[c] || []).every(([ring]) => Math.max(...ring.filter((_, i) => i % 2)) - Math.min(...ring.filter((_, i) => i % 2)) < 0.5));

// A country's outlines in a map's pixels, from the middle of the map.
export function outline(code, f, plan) {
  const [lon] = spot(code), turn = Math.round((f.lon - lon) / 360) * 360;
  return (world.shapes[code] || []).map(([ring]) => ring.map((v, i) => (i % 2 ? (f.lat - v) / plan.unit + plan.y : ((v + Math.round((lon - v) / 360) * 360 + turn - f.lon) * f.k) / plan.unit + plan.x)));
}
const holds = (ring, x, y) => { let c = false; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) if (ring[i + 1] > y !== ring[j + 1] > y && x < ((ring[j] - ring[i]) * (y - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) c = !c; return c; };
// Which of the region's countries a point is in: the smallest, for one inside another.
export function finder(region, f, plan) {
  const all = region.codes.map((code) => { const rings = outline(code, f, plan); return { code, rings, size: Math.max(0, ...rings.map((r) => { const xs = r.filter((_, i) => !(i % 2)), ys = r.filter((_, i) => i % 2); return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)); })) }; }).sort((a, b) => a.size - b.size);
  return (x, y) => all.find((c) => c.rings.some((r) => holds(r, x, y)))?.code;
}

// One size of one region's map, as the page wants it (see atlas.js).
export function plan(region, W, H, hand) {
  const f = frame(region), [x0, y0, x1, y1] = hand.land, r1 = (v) => +v.toFixed(1), tiny = tinyIn(region);
  const unit = +Math.max(f.w / (x1 - x0), f.h / (y1 - y0)).toPrecision(6), X = r1((x0 + x1 - W) / 2), Y = r1((y0 + y1 - H) / 2);
  return { W, H, unit, x: X, y: Y, pins: region.codes.map((code) => {
    const p = hand.pins[code], c = byCode.get(code); if (!p) throw new Error(`${region.name} ${W}x${H}: no place for ${code}`);
    const w = Math.min(hand.flag * 1.75, hand.flag * c.ar), h = w / c.ar, x = p.at[0] - W / 2, y = p.at[1] - H / 2, below = p.name === "below";
    const [lon, lat] = inland(code, tiny.filter((t) => t !== code).map(spot)), d = lon - f.lon;
    const dot = p.dot ? [p.dot[0] - W / 2, p.dot[1] - H / 2] : [((d - Math.round(d / 360) * 360) * f.k) / unit + X, (f.lat - lat) / unit + Y];
    const via = (p.via || []).map(([a, b]) => [a - W / 2, b - H / 2]), last = via.length ? via[0] : dot;   // via is from the flag to the dot
    const sides = { left: [x - w / 2, y], right: [x + w / 2, y], top: [x, y - h / 2], bottom: [x, y + h / 2] };
    const free = Object.keys(sides).filter((s) => s !== (below ? "bottom" : "top"));
    const from = p.from || free.sort((a, b) => Math.hypot(sides[a][0] - last[0], sides[a][1] - last[1]) - Math.hypot(sides[b][0] - last[0], sides[b][1] - last[1]))[0];
    const line = p.on ? [dot] : [dot, ...via.reverse(), sides[from]];
    return [code, r1(x), r1(y), r1(w), below ? 1 : 0, p.lines || wrap(c.n, Math.max(w, 78)), line.map((q) => q.map(r1))];
  }) };
}

// What is wrong with a map: `bad` must be put right, `poor` is worth a look.
export function check(region, P) {
  const bad = [], poor = [], f = frame(region), inside = finder(region, f, P), n = (c) => byCode.get(c).n;
  const pins = P.pins.map(([code, x, y, w, below, lines, line]) => {
    const h = w / byCode.get(code).ar, tw = Math.max(...lines.map(width)) / 2, name = lines.length * LINE + 2;
    const flag = [x - w / 2, y - h / 2, x + w / 2, y + h / 2], label = below ? [x - tw, flag[3], x + tw, flag[3] + name] : [x - tw, flag[1] - name, x + tw, flag[1]];
    return { code, x, y, w, h, below, lines, line, dot: line[0], flag, label, on: line.length === 1 };
  });
  const over = (a, b, m) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m, has = (b, [x, y], m = 0) => x > b[0] - m && x < b[2] + m && y > b[1] - m && y < b[3] + m;
  const edge = [-P.W / 2 + 3, -P.H / 2 + 3, P.W / 2 - 3, P.H / 2 - 3], button = [P.W / 2 - BUTTON, P.H / 2 - FOOT, P.W / 2, P.H / 2];
  for (const p of pins) {
    const boxes = [["flag", p.flag], ["name", p.label]];
    if (p.lines.join(" ") !== n(p.code)) bad.push(`${p.code}: its lines don't spell ${n(p.code)}`);
    for (const [what, b] of boxes) {
      if (b[0] < edge[0] || b[1] < edge[1] || b[2] > edge[2] || b[3] > edge[3]) bad.push(`${p.code}: its ${what} goes off the map`);
      if (over(b, button, 0)) bad.push(`${p.code}: its ${what} is under the Hide names button`);
      let own = 0, all = 0; const others = {};
      for (let i = 0.5; i < 16; i++) for (let j = 0.5; j < 12; j++) { all++; const c = inside(b[0] + ((b[2] - b[0]) * i) / 16, b[1] + ((b[3] - b[1]) * j) / 12); if (c === p.code) own++; else if (c) others[c] = (others[c] || 0) + 1; }
      for (const c in others) if (others[c] / all > 0.02) bad.push(`${p.code}: its ${what} covers ${n(c)}`);
      if (p.on ? own / all < 0.98 && what === "flag" : own / all > 0.02) (p.on ? bad : poor).push(`${p.code}: its ${what} ${p.on ? "doesn't fit on" : "covers part of"} its own land`);
    }
    if (inside(...p.dot) !== p.code && (world.shapes[p.code] || []).length && !tinyIn(region).includes(p.code) && p.code !== "ki") bad.push(`${p.code}: its dot is outside it`);
    if (!has(edge, p.dot)) bad.push(`${p.code}: its dot is off the map`);
    if (p.on) { if (!has(p.flag, p.dot, -4)) bad.push(`${p.code}: stands on its land, so its dot must be under the flag`); continue; }
    const end = p.line[p.line.length - 1], before = p.line[p.line.length - 2];
    if (end[0] === +p.x.toFixed(1) && end[1] > p.y === !!p.below) bad.push(`${p.code}: its line leaves from the side its name is on`);
    if (has(p.flag, before) || through(before, [end[0] + (before[0] - end[0]) * 0.02, end[1] + (before[1] - end[1]) * 0.02], p.flag)) bad.push(`${p.code}: its line goes behind its own flag`);
    const long = {}; let len = 0;
    for (let i = 1; i < p.line.length; i++) {
      const [a, b] = [p.line[i - 1], p.line[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); len += l;
      if (through(a, b, p.label)) bad.push(`${p.code}: its line goes through its own name`);
      for (let t = 0.5; t < l; t++) { const c = inside(a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l); if (c && c !== p.code) long[c] = (long[c] || 0) + 1; }
    }
    if (len < 10) bad.push(`${p.code}: its line is too short to see`);
    if (len > 110) poor.push(`${p.code}: a long line (${Math.round(len)}px)`);
    for (const c in long) if (long[c] > 3) poor.push(`${p.code}: its line crosses ${long[c]}px of ${n(c)}`);
  }
  for (const a of pins) for (const b of pins) {
    if (a === b) continue;
    for (const [what, box] of [["flag", b.flag], ["name", b.label]]) {
      if (has(box, a.dot, 2)) bad.push(`${b.code}: its ${what} covers ${a.code}'s dot`);
      for (let i = 1; i < a.line.length; i++) if (through(a.line[i - 1], a.line[i], box)) bad.push(`${a.code}: its line goes behind ${b.code}'s ${what}`);
    }
    if (!b.on) for (let i = 1; i < a.line.length; i++) if (gap(b.dot, a.line[i - 1], a.line[i]) < Math.min(5, Math.hypot(a.dot[0] - b.dot[0], a.dot[1] - b.dot[1]) * 0.4)) bad.push(`${a.code}: its line runs into ${b.code}'s dot`);
    if (a.code > b.code) continue;
    if ([a.flag, a.label].some((p) => [b.flag, b.label].some((q) => over(p, q, 3)))) bad.push(`${a.code} and ${b.code} touch`);
    for (let i = 1; i < a.line.length; i++) for (let j = 1; j < b.line.length; j++) if (cross(a.line[i - 1], a.line[i], b.line[j - 1], b.line[j])) bad.push(`the lines of ${a.code} and ${b.code} cross`);
  }
  return { bad: [...new Set(bad)], poor, pins };
}

export const file = (region) => path.join(import.meta.dirname, "atlas", slug(region.name) + ".json");
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const out = {}; let wrong = 0;
  for (const r of regions) {
    const hand = JSON.parse(fs.readFileSync(file(r), "utf8"));
    out[r.name] = SHAPES.map(([W, H]) => { const P = plan(r, W, H, hand[`${W}x${H}`]); for (const b of check(r, P).bad) { wrong++; console.log(`${r.name} ${W}x${H}: ${b}`); } return P; });
  }
  if (wrong) process.exit(1);
  fs.writeFileSync(path.resolve(import.meta.dirname, "../data/atlas.js"), "// Written by tools/atlas.mjs: don't edit by hand. Where the flags go on each map of the Map page.\nexport default " + JSON.stringify(out).replace(/\{"W"/g, '\n{"W"') + ";\n");
  console.log(`${regions.length} maps written`);
}
