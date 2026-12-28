// Works out where the flags go on each map of the Map page, and writes data/atlas.js. Run it after changing which
// countries are on a map, a name, or how the maps are framed:  node tools/atlas.mjs [region]   (a few minutes)
// The flags stand round the land in rows over and under it and columns beside it, as the labels do in a printed atlas,
// never on it. A line runs from the middle of a flag's edge to a dot well inside its country, and the name is on the
// flag's other side, so a line never meets a word. An outer row stands over the gaps of the inner one: its lines come
// straight through a gap and only then turn to their dots. Which flag has which place is settled by swapping them at
// random, less and less freely (annealing), with a crossing costing far more than a long line. (Seb, 28 Dec 2026, on
// flags scattered wherever they fitted: Cuba's dot was in the sea and Haiti's line ran into its name.)
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { regions, frame, spot, LINE } from "../atlas.js";
import { byCode } from "../core.js";
import world from "../data/map.js";

const SHAPES = [[365, 500], [365, 560], [365, 620], [560, 420], [560, 520], [560, 620]];   // phones, then a computer
export const FOOT = 58;   // kept clear at the bottom for the "Hide names" button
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

const M = 8, GAP = 10;
// The places for one arrangement: { top: [inner, outer], under: [inner, outer], left, right }, and the room left for the land.
function places(t, W, H, names) {
  const B = H - FOOT, rows = [], most = Math.max(t.top[0], t.under[0], 1), cell = Math.min((W - 2 * M) / most, 112);
  const cols = t.left || t.right, high = Math.min(W > 400 ? 54 : 46, (cell - 12) / 1.5, cols ? 46 : 99), wide = Math.min(cell - 10, high * 1.75);
  const words = names.map((n) => wrap(n, Math.max(wide, cell - 8)).length);
  // Rows are spaced for names of two lines; the few longer ones go where there is room, at the outside.
  const deep = Math.min(2, Math.max(...words)), spare = (Math.max(...words) - deep) * LINE;
  const row = high + deep * LINE + 4, slots = [];
  let y0 = 6 + (t.top[0] ? spare : 0), y1 = B - 6 - (t.under[0] ? spare : 0);
  const put = (n, outer, over) => {
    const inner = over ? t.top[0] : t.under[0], step = (W - 2 * M) / inner, x = (i) => M + step * (outer ? i + 1 : i + 0.5) - W / 2;
    for (let i = 0; i < (outer ? inner - 1 : inner); i++) slots.push({ x: x(i), side: over ? "t" : "b", outer, y: 0 });
  };
  const stand = (over, outer, at) => { for (const s of slots) if (s.side === (over ? "t" : "b") && s.outer === outer) { s.y = at - H / 2; s.turn = 0; } };
  for (const over of [true, false]) {
    const [a, b] = over ? t.top : t.under; if (!a) continue;
    put(a, false, over); if (b) put(b, true, over);
    if (over) { if (b) { stand(true, true, y0 + row - high / 2); y0 += row + GAP; } stand(true, false, y0 + row - high / 2); y0 += row + 14; }
    else { if (b) { stand(false, true, y1 - row + high / 2); y1 -= row + GAP; } stand(false, false, y1 - row + high / 2); y1 -= row + 14; }
  }
  let x0 = M, x1 = W - M;
  const col = Math.max(wide, 70);
  for (const [n, s] of [[t.left, "l"], [t.right, "r"]]) {
    if (!n) continue;
    const step = (y1 - y0) / n; if (step < high + 2 * LINE + 8) return null;
    for (let i = 0; i < n; i++) slots.push({ x: (s === "l" ? M + col / 2 : W - M - col / 2) - W / 2, y: y0 + step * (i + 0.5) + LINE * 0.7 - H / 2, side: s });
    if (s === "l") x0 += col + 14; else x1 -= col + 14;
  }
  for (const s of slots) if (s.outer) s.turn = s.side === "t" ? y0 - 10 - H / 2 : y1 + 10 - H / 2;
  if (x1 - x0 < W * 0.3 || y1 - y0 < 80) return null;
  return { slots, high, wide, cell, deep, col, land: [x0 - W / 2, y0 - H / 2, x1 - W / 2, y1 - H / 2] };
}
// What is wrong between two flags and their lines. a, b: { box, path (dot first), dot }.
export function between(a, b, count) {
  let cost = 0;
  for (let i = 1; i < a.path.length; i++) for (let j = 1; j < b.path.length; j++) if (cross(a.path[i - 1], a.path[i], b.path[j - 1], b.path[j])) { cost += 1500; if (count) count.cross++; }
  for (const [p, q] of [[a, b], [b, a]]) for (let i = 1; i < p.path.length; i++) {
    if (through(p.path[i - 1], p.path[i], q.box)) { cost += 1500; if (count) count.behind++; }
    const apart = Math.hypot(p.dot[0] - q.dot[0], p.dot[1] - q.dot[1]), room = Math.min(8, apart * 0.75), g = gap(q.dot, p.path[i - 1], p.path[i]);
    if (g < room) { cost += 500 * (1 - g / room) + 60; if (count && g < Math.min(4, apart * 0.4)) count.dots++; }
  }
  if (a.box[0] < b.box[2] && b.box[0] < a.box[2] && a.box[1] < b.box[3] && b.box[1] < a.box[3]) { cost += 3000; if (count) count.touch++; }
  return cost;
}
// One flag in one place.
function stand(c, s, g) {
  const w = Math.min(g.wide, g.high * c.ar), h = w / c.ar, text = wrap(c.n, s.side === "l" || s.side === "r" ? Math.max(g.col, 70) : Math.max(g.wide, g.cell - 8)), tw = Math.max(...text.map(width)), th = text.length * LINE + 3;
  // Rows line up along the edge the lines leave from.
  const y = s.side === "t" ? s.y + (g.high - h) / 2 : s.side === "b" ? s.y - (g.high - h) / 2 : s.y, half = Math.max(w, tw) / 2 + 1;
  const from = s.side === "t" ? [s.x, y + h / 2] : s.side === "b" ? [s.x, y - h / 2] : s.side === "l" ? [s.x + w / 2, y] : [s.x - w / 2, y];
  const box = s.side === "b" ? [s.x - half, y - h / 2, s.x + half, y + h / 2 + th] : [s.x - half, y - h / 2 - th, s.x + half, y + h / 2];
  return { x: s.x, y, w, h, text, below: s.side === "b", box, from, turn: s.outer ? [s.x, s.turn] : null, out: box[0] < -g.W / 2 + 1 || box[2] > g.W / 2 - 1 };
}
function solve(region, W, H, f, dots, t, steps, seed) {
  const g = places(t, W, H, region.codes.map((c) => byCode.get(c).n)); if (!g) return null;
  g.W = W;
  let s = seed; const rnd = () => { s = (s + 0x6d2b79f5) | 0; let q = Math.imul(s ^ (s >>> 15), 1 | s); q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
  const [x0, y0, x1, y1] = g.land, unit = Math.max(f.w / (x1 - x0), f.h / (y1 - y0)), X = (x0 + x1) / 2, Y = (y0 + y1) / 2;
  const n = region.codes.length, m = g.slots.length;
  const dot = dots.map(([lon, lat]) => { const d = lon - f.lon; return [((d - Math.round(d / 360) * 360) * f.k) / unit + X, (f.lat - lat) / unit + Y]; });
  const memo = new Map();
  const make = (i, j) => {
    const key = i * 64 + j; let r = memo.get(key); if (r) return r;
    r = stand(byCode.get(region.codes[i]), g.slots[j], g); r.dot = dot[i]; r.path = [dot[i], ...(r.turn ? [r.turn] : []), r.from];
    let len = 0; for (let k = 1; k < r.path.length; k++) len += Math.hypot(r.path[k][0] - r.path[k - 1][0], r.path[k][1] - r.path[k - 1][1]);
    // A line lying nearly along the row it leaves is hard to follow.
    const [a, b] = r.path, slant = g.slots[j].side === "l" || g.slots[j].side === "r" ? Math.abs(a[1] - b[1]) / (Math.abs(a[0] - b[0]) + 8) : Math.abs(a[0] - b[0]) / (Math.abs(a[1] - b[1]) + 8);
    r.cost = len * 1.1 + (len * len) / 300 + Math.max(0, slant - 1.2) * 45 + (r.out ? 800 : 0);
    memo.set(key, r); return r;
  };
  const pair = new Map(), two = (i, a, k, b) => { if (i > k) return two(k, b, i, a); const key = ((i * 32 + a) * 32 + k) * 32 + b; let c = pair.get(key); if (c === undefined) pair.set(key, c = between(make(i, a), make(k, b))); return c; };
  let who = Array.from({ length: m }, (_, i) => (i < n ? i : -1)); for (let i = m - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [who[i], who[j]] = [who[j], who[i]]; }
  const one = (j, i) => { if (i < 0) return 0; let c = make(i, j).cost; for (let b = 0; b < m; b++) if (b !== j && who[b] >= 0) c += two(i, j, who[b], b); return c; };
  const total = () => { let c = 0; for (let j = 0; j < m; j++) if (who[j] >= 0) { c += make(who[j], j).cost; for (let b = 0; b < j; b++) if (who[b] >= 0) c += two(who[j], j, who[b], b); } return c; };
  let now = total(), best = now, keep = [...who];
  for (let k = 0; k < steps; k++) {
    const T = 600 * Math.pow(0.005, k / steps), a = Math.floor(rnd() * m), b = Math.floor(rnd() * m); if (a === b || (who[a] < 0 && who[b] < 0)) continue;
    const both = () => one(a, who[a]) + one(b, who[b]) - (who[a] >= 0 && who[b] >= 0 ? two(who[a], a, who[b], b) : 0), was = both();
    [who[a], who[b]] = [who[b], who[a]];
    const d = both() - was;
    if (d < 0 || rnd() < Math.exp(-d / T)) { now += d; if (now < best - 1e-6) { best = now; keep = [...who]; } } else [who[a], who[b]] = [who[b], who[a]];
  }
  const count = { touch: 0, cross: 0, behind: 0, dots: 0 }, set = [];
  for (let j = 0; j < m; j++) if (keep[j] >= 0) set.push([keep[j], make(keep[j], j)]);
  for (let i = 0; i < set.length; i++) for (let j = 0; j < i; j++) between(set[i][1], set[j][1], count);
  // Small land and small flags are a price too, by the head.
  const land = Math.sqrt((f.w / unit) * (f.h / unit)), r1 = (v) => +v.toFixed(1);
  const score = best / n + (1 - Math.min(1, land / Math.sqrt(W * (H - FOOT)))) * 320 + (W > 400 ? 54 : 46) * 2.2 - g.high * 2.2;
  set.sort((a, b) => a[0] - b[0]);
  return { score, count, t, plan: { W, H, unit: +unit.toPrecision(6), x: r1(X), y: r1(Y), pins: set.map(([i, p]) => [region.codes[i], r1(p.x), r1(p.y), r1(p.w), p.below ? 1 : 0, p.text, p.path.map((q) => q.map(r1))]) } };
}

function job({ name, W, H }) {
  const region = regions.find((r) => r.name === name), f = frame(region), n = region.codes.length, tiny = region.codes.filter((c) => (world.shapes[c] || []).every(([ring]) => Math.max(...ring.filter((_, i) => i % 2)) - Math.min(...ring.filter((_, i) => i % 2)) < 0.5)),
    dots = region.codes.map((c) => inland(c, tiny.filter((t) => t !== c).map(spot))), tries = [], big = W > 400 ? 7 : 5;
  for (let a = 0; a <= Math.min(big, n); a++) for (let b = 0; b <= Math.max(0, a - 1); b++) for (let c = 0; c <= Math.min(big, n); c++) for (let d = 0; d <= Math.max(0, c - 1); d++) {
    if ((a && a < 2 && n > 3) || (b && a < 3) || (d && c < 3)) continue;
    const rest = n - a - b - c - d; if (rest < 0 || rest > 14) continue;
    for (const l of rest ? [Math.floor(rest / 2), Math.ceil(rest / 2), rest, 0] : [0]) if (l <= 7 && rest - l <= 7) tries.push({ top: [a, b], under: [c, d], left: l, right: rest - l });
  }
  const seen = new Set(), all = tries.filter((t) => { const k = JSON.stringify(t); return !seen.has(k) && seen.add(k); });
  const rank = (steps, seed) => (t) => solve(region, W, H, f, dots, t, steps, seed);
  let list = all.map(rank(60 * n, 5)).filter(Boolean).sort((a, b) => a.score - b.score).slice(0, 24);
  list = list.map((r) => rank(1200 * n, 7)(r.t)).sort((a, b) => a.score - b.score).slice(0, 4);
  const bad = (r) => r.count.touch + r.count.cross + r.count.behind + r.count.dots, order = (a, b) => bad(a) - bad(b) || a.score - b.score;
  let best = list.flatMap((r) => [r, rank(5000 * n, 11)(r.t), rank(5000 * n, 12)(r.t)]).sort(order)[0];
  // Still something wrong: look at every arrangement properly.
  if (bad(best)) best = [best, ...all.map(rank(1500 * n, 21)).filter(Boolean)].sort(order)[0];
  return best;
}

if (!isMainThread) parentPort.on("message", (j) => parentPort.postMessage({ j, best: job(j) }));
else if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const only = process.argv[2]?.split(","), file = path.resolve(import.meta.dirname, "../data/atlas.js");
  const jobs = regions.filter((r) => !only || only.includes(r.name)).sort((a, b) => b.codes.length - a.codes.length).flatMap((r) => SHAPES.map(([W, H]) => ({ name: r.name, W, H }))), found = new Map();
  await Promise.all(Array.from({ length: Math.max(1, Math.min(6, os.cpus().length - 2)) }, () => new Promise((done, fail) => {
    const w = new Worker(import.meta.filename), next = () => { const j = jobs.shift(); if (j) w.postMessage(j); else { w.terminate(); done(); } };
    w.on("error", fail);
    w.on("message", ({ j, best }) => { found.set(`${j.name}|${j.W}|${j.H}`, best); next(); });
    next();
  })));
  for (const [k, b] of found) if (!b) throw new Error(`nothing fits: ${k}`);
  const old = only ? (await import("../data/atlas.js")).default : {}, out = {};
  for (const r of regions) {
    const mine = !only || only.includes(r.name);
    out[r.name] = !mine ? old[r.name] : SHAPES.map(([W, H]) => found.get(`${r.name}|${W}|${H}`).plan);
    if (mine) for (const [W, H] of SHAPES) { const b = found.get(`${r.name}|${W}|${H}`), c = b.count; console.log(r.name.padEnd(24), `${W}x${H}`, `over ${b.t.top} under ${b.t.under} sides ${b.t.left},${b.t.right}`.padEnd(36), `touch${c.touch} cross${c.cross} behind${c.behind} dots${c.dots}`); }
  }
  fs.writeFileSync(file, "// Written by tools/atlas.mjs: don't edit by hand. Where the flags go on each map of the Map page.\nexport default " + JSON.stringify(out).replace(/\{"W"/g, '\n{"W"') + ";\n");
}
