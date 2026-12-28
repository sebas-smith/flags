// Works out where the flags go on each map of the Map page, and writes data/atlas.js. Run it after changing which
// countries are on a map, a name, or how the maps are framed:  node tools/atlas.mjs [region]   (a few minutes)
// The page used to do this itself in a tenth of a second, and the crowded maps came out as a tangle: lines crossing,
// running through other countries' dots and behind other flags (Seb on the Caribbean, 28 Dec 2026). Here each map is
// tried with the land at several sizes and places, and the flags are moved about at random many thousands of times,
// settling slowly (annealing), with a tangle costing far more than a long line.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { regions, frame, pin, edge, LINE } from "../atlas.js";
import { byCode } from "../core.js";
import world from "../data/map.js";

const SHAPES = [[365, 470], [365, 550], [365, 630], [560, 420], [560, 520], [560, 620]];   // phones, then a computer
// How wide each letter of the names is at 11px (Instrument Sans, semi-bold), measured in a browser.
const WIDE = {"B":7.1,"e":6.3,"l":2.9,"g":6.8,"i":2.9,"u":6.6,"m":10.4,"F":6.5,"r":4.3,"a":6.1,"n":6.7,"c":6.1,"G":8.4,"y":5.9,"L":6.5,"h":6.7,"t":4.5,"s":5.4,"H":8,"x":6.5,"b":6.8,"o":6.6,"N":8,"d":6.8,"M":9.9,"I":2.8,"P":7.3,"S":7,"w":8.8,"z":5.6,"D":8.3,"k":6.1,"E":6.9,"v":5.9," ":2.1,"C":8.2,"U":7.7,"K":7.8,"A":8.1,"R":7.3,"p":6.8,"V":8.1,"T":7.3,"j":2.9,"J":4.7,"-":5.4,"f":4.1,"Q":8.9,"q":6.8,"Y":7.7,"O":8.7,"Z":6.9};
export const width = (text) => [...text.normalize("NFD").replace(/[\u0300-\u036f]/g, "")].reduce((n, ch) => n + (WIDE[ch] ?? 7), 0);
function lines(name, most) {
  const out = [];
  for (const word of name.split(" ")) { const last = out[out.length - 1]; if (last && width(last + " " + word) <= most) out[out.length - 1] += " " + word; else out.push(word); }
  return out;
}

const side = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
const cross = (ax, ay, bx, by, cx, cy, dx, dy) => side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0 && side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0;
function gap(px, py, ax, ay, bx, by) {   // from a point to a line
  const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function meetsBox(ax, ay, bx, by, o, p, m) {   // does a line go through (or within m of) box p standing at o?
  const l = o.x - p.w / 2 - m, r = o.x + p.w / 2 + m, t = o.y - p.h / 2 - m, b = o.y + p.h / 2 + m;
  if ((ax > l && ax < r && ay > t && ay < b) || (bx > l && bx < r && by > t && by < b)) return true;
  return cross(ax, ay, bx, by, l, t, r, b) || cross(ax, ay, bx, by, l, b, r, t);
}
const BAD = 900;
// What is wrong between two flags and their lines.
export function between(p, a, q, b, count) {
  let cost = 0;
  const ox = (p.w + q.w) / 2 + 6 - Math.abs(a.x - b.x), oy = (p.h + q.h) / 2 + 6 - Math.abs(a.y - b.y);
  if (ox > 0 && oy > 0) { cost += 2 * BAD + 60 * Math.min(ox, oy); if (count) count.touch++; }
  if (cross(p.x, p.y, a.ex, a.ey, q.x, q.y, b.ex, b.ey)) { cost += BAD; if (count) count.cross++; }
  if (meetsBox(p.x, p.y, a.ex, a.ey, b, q, 2)) { cost += BAD; if (count) count.behind++; }
  if (meetsBox(q.x, q.y, b.ex, b.ey, a, p, 2)) { cost += BAD; if (count) count.behind++; }
  // A line must also keep clear of other countries' dots, and two lines mustn't run along each other.
  const apart = Math.hypot(p.x - q.x, p.y - q.y), room = Math.min(6, apart * 0.7);
  for (const g of [gap(q.x, q.y, p.x, p.y, a.ex, a.ey), gap(p.x, p.y, q.x, q.y, b.ex, b.ey)]) if (g < room) { cost += BAD * 0.5 * (1 - g / room) + 60; if (count && g < room / 2) count.dots++; }
  for (const g of [gap(b.ex, b.ey, p.x, p.y, a.ex, a.ey), gap(a.ex, a.ey, q.x, q.y, b.ex, b.ey)]) if (g < 7) cost += (7 - g) * 25;
  // Flags beside or above each other look tidier in line.
  const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
  if (dy < p.h * 1.5 && dx < p.w * 0.5) cost += Math.min(dx, 14) * 1.2; else if (dx < p.w * 1.5 && dy < p.h * 0.5) cost += Math.min(dy, 14) * 1.2;
  return cost;
}

function solve(region, W, H, f, rings, opt, steps, seed) {
  let s = seed >>> 0; const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const unit = Math.max(f.h / opt.f / H, f.w / opt.f / W);
  const X = opt.x * Math.max(0, W - f.w / unit - 16) / 2, Y = opt.y * Math.max(0, H - f.h / unit - 16) / 2;   // the land moved over, to make room on one side
  const size = opt.size, pins = region.codes.map((code) => {
    const c = byCode.get(code), fw = size * Math.sqrt(c.ar / 1.5), ls = lines(c.n, Math.max(fw, 62)), p = pin(code, size, ls, f, unit);
    p.tw = Math.max(...ls.map(width)); p.w = Math.max(p.fw, p.tw); p.x += X; p.y += Y;
    return p;
  }), n = pins.length;
  // The land, as a grid of cells 6 across.
  const C = 6, cols = Math.ceil(W / C), rows = Math.ceil(H / C), sum = new Float64Array((cols + 1) * (rows + 1));
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const x = ((i + 0.5) * C - W / 2 - X) * unit, y = ((j + 0.5) * C - H / 2 - Y) * unit;
    let on = 0;
    for (const r of rings) if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) { let c = false; const q = r.pts; for (let a = 0, b = q.length - 2; a < q.length; b = a, a += 2) if (q[a + 1] > y !== q[b + 1] > y && x < ((q[b] - q[a]) * (y - q[a + 1])) / (q[b + 1] - q[a + 1]) + q[a]) c = !c; if (c) { on = 1; break; } }
    sum[(j + 1) * (cols + 1) + i + 1] = on + sum[j * (cols + 1) + i + 1] + sum[(j + 1) * (cols + 1) + i] - sum[j * (cols + 1) + i];
  }
  const under = (x, y, p) => {   // cells of land hidden
    const i0 = Math.max(0, Math.floor((x - p.w / 2 + W / 2) / C)), i1 = Math.min(cols, Math.ceil((x + p.w / 2 + W / 2) / C)), j0 = Math.max(0, Math.floor((y - p.h / 2 + H / 2) / C)), j1 = Math.min(rows, Math.ceil((y + p.h / 2 + H / 2) / C)), w = cols + 1;
    return sum[j1 * w + i1] - sum[j0 * w + i1] - sum[j1 * w + i0] + sum[j0 * w + i0];
  };
  const put = (i, x, y) => {
    const p = pins[i], mx = W / 2 - p.w / 2 - 7, my = H / 2 - p.h / 2 - 7;
    x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
    if (x + p.w / 2 > W / 2 - 134 && y + p.h / 2 > H / 2 - 58) y = H / 2 - 58 - p.h / 2;   // the button in the corner
    const a = { x, y }; [a.ex, a.ey] = edge(a, p);
    const far = Math.hypot(a.ex - p.x, a.ey - p.y);
    a.cost = far * 1.1 + (far * far) / 260 + under(x, y, p) * 1.6 + (far < 5 ? 40 : 0);
    for (let j = 0; j < n; j++) { const q = pins[j]; if (Math.abs(q.x - x) < p.w / 2 + 4 && Math.abs(q.y - y) < p.h / 2 + 4) a.cost += j === i ? 60 : BAD; }
    return a;
  };
  const around = (i, a, at, skip = -1) => { let c = a.cost; for (let j = 0; j < n; j++) if (j !== i && j !== skip) c += between(pins[i], a, pins[j], at[j]); return c; };
  let at = pins.map((p, i) => put(i, p.x + (rnd() - 0.5) * 200, p.y + (rnd() - 0.5) * 200));
  const total = (at) => { let t = 0; for (let i = 0; i < n; i++) { t += at[i].cost; for (let j = 0; j < i; j++) t += between(pins[i], at[i], pins[j], at[j]); } return t; };
  let now = total(at), best = now, keep = [...at];
  for (let k = 0; k < steps; k++) {
    const T = 500 * Math.pow(0.004, k / steps), i = Math.floor(rnd() * n), r = rnd();
    if (r < 0.25 && n > 1) {   // two flags change places
      let j = Math.floor(rnd() * (n - 1)); if (j >= i) j++;
      const a = put(i, at[j].x, at[j].y), b = put(j, at[i].x, at[i].y);
      const d = around(i, a, at, j) + around(j, b, at, i) + between(pins[i], a, pins[j], b) - around(i, at[i], at, j) - around(j, at[j], at, i) - between(pins[i], at[i], pins[j], at[j]);
      if (d < 0 || rnd() < Math.exp(-d / T)) { at[i] = a; at[j] = b; now += d; }
    } else {
      const reach = r < 0.45 ? 400 : 6 + 90 * (1 - k / steps), a = put(i, at[i].x + (rnd() - 0.5) * reach, at[i].y + (rnd() - 0.5) * reach);
      const d = around(i, a, at) - around(i, at[i], at);
      if (d < 0 || rnd() < Math.exp(-d / T)) { at[i] = a; now += d; }
    }
    if (now < best - 1e-6) { best = now; keep = [...at]; }
  }
  const count = { touch: 0, cross: 0, behind: 0, dots: 0 };
  for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) between(pins[i], keep[i], pins[j], keep[j], count);
  // Small land and small flags are a price too.
  return { score: best + (0.84 - opt.f) * 500 * (1 + n / 10) + (opt.full - size) * 9 * n, count, plan: { W, H, unit: +unit.toPrecision(5), x: +X.toFixed(1), y: +Y.toFixed(1), size: +size.toFixed(1), pins: pins.map((p, i) => [p.code, +keep[i].x.toFixed(1), +keep[i].y.toFixed(1), p.lines]) } };
}

function job({ name, W, H }) {
  const region = regions.find((r) => r.name === name), f = frame(region), n = region.codes.length, rings = [];
  for (const code of region.codes) for (const [r] of world.shapes[code] || []) {
    const pts = []; let x = r[0] + Math.round((f.lon - r[0]) / 360) * 360, o = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (let i = 0; i < r.length; i += 2) { if (i) x += r[i] - r[i - 2] - Math.round((r[i] - r[i - 2]) / 360) * 360; const a = (x - f.lon) * f.k, b = f.lat - r[i + 1]; pts.push(a, b); o.x0 = Math.min(o.x0, a); o.x1 = Math.max(o.x1, a); o.y0 = Math.min(o.y0, b); o.y1 = Math.max(o.y1, b); }
    rings.push({ ...o, pts });
  }
  const full = Math.min(W > 400 ? 116 : 96, Math.max(44, Math.sqrt((W * H * 0.36) / n) * 0.92)), tries = [];
  for (const size of [full, full * 0.86]) for (const fr of [0.84, 0.7, 0.58]) for (const x of fr > 0.8 ? [0] : [-1, 0, 1]) for (const y of [0]) tries.push({ size: Math.max(size, 42), full, f: fr, x, y });
  const ranked = tries.map((opt, i) => ({ opt, ...solve(region, W, H, f, rings, opt, 1500 * n, i + 1) })).sort((a, b) => a.score - b.score).slice(0, 4);
  let best = null;
  for (const { opt } of ranked) for (const seed of [11, 12]) { const r = solve(region, W, H, f, rings, opt, 9000 * n, seed); if (!best || r.score < best.score) best = { ...r, opt }; }
  return best;
}

if (!isMainThread) parentPort.on("message", (j) => parentPort.postMessage({ j, best: job(j) }));
else if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const only = process.argv[2], file = path.resolve(import.meta.dirname, "../data/atlas.js");
  const jobs = regions.filter((r) => !only || r.name === only).sort((a, b) => b.codes.length - a.codes.length).flatMap((r) => SHAPES.map(([W, H]) => ({ name: r.name, W, H }))), found = new Map();
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, os.cpus().length - 2)) }, () => new Promise((done, fail) => {
    const w = new Worker(import.meta.filename), next = () => { const j = jobs.shift(); if (j) w.postMessage(j); else { w.terminate(); done(); } };
    w.on("error", fail);
    w.on("message", ({ j, best }) => { found.set(`${j.name}|${j.W}|${j.H}`, best); next(); });
    next();
  })));
  const old = only ? (await import("../data/atlas.js")).default : {}, out = {};
  for (const r of regions) {
    out[r.name] = only && r.name !== only ? old[r.name] : SHAPES.map(([W, H]) => found.get(`${r.name}|${W}|${H}`).plan);
    if (!only || r.name === only) console.log(r.name.padEnd(24), SHAPES.map(([W, H]) => { const b = found.get(`${r.name}|${W}|${H}`), c = b.count; return `${W}x${H} f${b.opt.f} touch${c.touch} cross${c.cross} behind${c.behind} dots${c.dots}`; }).join(" | "));
  }
  fs.writeFileSync(file, "// Written by tools/atlas.mjs: don't edit by hand. Where the flags go on each map of the Map page.\nexport default " + JSON.stringify(out).replace(/\{"W"/g, '\n{"W"') + ";\n");
}
