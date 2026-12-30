// Some flags have the country's name written on them, which answers the question (Seb, 28 Dec 2026). For each, this
// makes a copy with the writing taken out (flags/plain/<cc>.svg) and notes where every letter stood, how big and at
// what angle (data/garble.js); in a question the page puts random letters in those places, new ones every time.
// Mottoes that don't name the country (Brazil's, Spain's) are left alone.
// Needs playwright with its Chromium. Run after replacing one of these flags' files:  node tools/garble.mjs
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
const root = path.resolve(import.meta.dirname, "..");
// The shapes that are writing: their places among the file's path, use, circle and g tags. ring: the letters go
// round a circle past its sides, with their feet to the middle. bold: 1 for thick letters. arabic: joined-up script.
// also: a shadow of the letters, taken out with them. within: the letters are only the pieces of that shape inside
// this box (left, top, right, bottom); the rest of it is drawing, and stays.
const TEXT = {
  sv: { at: [2], ring: 1, bold: 1 }, ni: { at: [3] }, cr: { at: [206], bold: 1 }, do: { at: [72], bold: 1 }, bo: { at: [696], also: [695], bold: 1, ring: 1, outlines: 1 },
  py: { at: [5], ring: 1, bold: 1 }, eg: { at: [22], arabic: 1, bold: 1 }, bn: { at: [25, 26, 27, 28, 29, 30], arabic: 1, bold: 1 },
  af: { at: [4], within: [390, 462, 508, 500], arabic: 1, bold: 1 },
};
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
const out = {};
fs.mkdirSync(path.join(root, "flags/plain"), { recursive: true });
for (const [code, how] of Object.entries(TEXT)) {
  const svg = fs.readFileSync(path.join(root, `flags/${code}.svg`), "utf8").replace(/<\?xml.*?\?>/, "");
  await page.setContent(`<body style="margin:0">${svg}`);
  const found = await page.evaluate((how) => {
    const s = document.querySelector("svg"), w = +s.getAttribute("width"), h = +s.getAttribute("height"), vb = s.getAttribute("viewBox")?.split(/[\s,]+/).map(Number) || [0, 0, w, h];
    const all = [...s.querySelectorAll("path,use,circle,g")], toRoot = s.getScreenCTM().inverse();
    let blobs = [], fill = "", rest = null, shapes = how.at.map((i) => all[i]);
    if (how.within) {
      const [l, t, r, b] = how.within, e = shapes[0]; let x = 0, y = 0; rest = ""; shapes = [];
      for (const piece of e.getAttribute("d").match(/m[^m]*/gi)) {
        // Where the piece starts, said outright, so that it can stand without the one before.
        const [, a, c, after] = piece.match(/^m[\s,]*(-?(?:\d+\.?\d*|\.\d+))[\s,]*(-?(?:\d+\.?\d*|\.\d+))([^]*)$/i);
        const near = piece[0] === "m"; x = +a + (near ? x : 0); y = +c + (near ? y : 0);
        const d = `M${+x.toFixed(4)} ${+y.toFixed(4)}${/^[\s,]*[-.\d]/.test(after) ? (near ? "l" : "L") : ""}${after.trim()}`;
        const one = document.createElementNS("http://www.w3.org/2000/svg", "path"); one.setAttribute("d", d); e.after(one);
        const o = one.getBBox();
        if (!/z\s*$/i.test(piece)) { const end = one.getPointAtLength(one.getTotalLength()); x = end.x; y = end.y; }
        if (o.x > l && o.y > t && o.x + o.width < r && o.y + o.height < b) shapes.push(one); else { rest += d; one.remove(); }
      }
    }
    for (const e of shapes) {
      const m = toRoot.multiply(e.getScreenCTM()), far = Math.hypot(m.a, m.b);
      if (!fill) fill = getComputedStyle(e).fill;
      // Each piece of the shape on its own, so a jump between two of them can't be taken for a line.
      const probe = document.createElementNS("http://www.w3.org/2000/svg", "path");
      const total = e.getTotalLength(), n = Math.min(12000, Math.ceil(total * far / (vb[2] / 6000)));
      let cur = null, last = null; const step = total / n;
      for (let k = 0; k <= n; k++) {
        const p = e.getPointAtLength(k * step), q = new DOMPoint(p.x, p.y).matrixTransform(m);
        if (!last || Math.hypot(p.x - last.x, p.y - last.y) > step * 1.5) { cur = []; blobs.push(cur); }
        cur.push([q.x, q.y]); last = p;
      }
    }
    // Bolivia's serif letters are outlines. Each capital M starts one whole glyph,
    // including its counters (lowercase m). Keep the original shadow as well.
    let glyphs;
    if (how.outlines) {
      const e = shapes[0], m = toRoot.multiply(e.getScreenCTM());
      const paths = (p) => p.getAttribute("d").match(/M[^M]+/g);
      const shade = paths(all[how.also[0]]);
      glyphs = paths(e).map((d, i) =>
        `<g transform="matrix(${[m.a, m.b, m.c, m.d, m.e, m.f].join(" ")})"><path fill="black" d="${shade[i]}"/><path d="${d}"/></g>`);
    }
    return { vb, fill, w, h, blobs, rest, glyphs };
  }, how);
  const unit = found.vb[2] / 1000;
  const box = (b) => { const x = b.map((p) => p[0]), y = b.map((p) => p[1]); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
  let marks = found.blobs.map((pts) => ({ pts, b: box(pts) })).filter((m) => m.pts.length > 3);
  // The hole in an O is not a letter; neither are accents, hyphens and dots.
  marks = marks.filter((m) => !marks.some((o) => o !== m && o.b[0] <= m.b[0] && o.b[1] <= m.b[1] && o.b[2] >= m.b[2] && o.b[3] >= m.b[3]));
  const size = (m) => Math.hypot(m.b[2] - m.b[0], m.b[3] - m.b[1]), typical = marks.map(size).sort((a, b) => a - b)[marks.length >> 1];
  marks = marks.filter((m) => size(m) > typical * (how.arabic ? 0.7 : 0.6));
  for (const m of marks) { m.x = (m.b[0] + m.b[2]) / 2; m.y = (m.b[1] + m.b[3]) / 2; }
  // Into lines of writing: Nicaragua's is above and below the middle; Costa Rica's and Brunei's one over the other.
  const groups = code === "ni" ? [marks.filter((m) => m.y < found.vb[3] * 0.54), marks.filter((m) => m.y >= found.vb[3] * 0.54)]
    : code === "cr" || code === "bn" ? split(marks) : [marks];
  const letters = [];
  for (const g of groups) {
    const c = circle(g);
    for (const m of g) {
      let turn = (Math.atan2(m.y - c.y, m.x - c.x) * 180) / Math.PI + 90;
      if (!how.ring) { turn = ((turn + 540) % 360) - 180; if (Math.abs(turn) > 90) turn += turn > 0 ? -180 : 180; }
      const a = (turn * Math.PI) / 180, u = m.pts.map(([x, y]) => x * Math.cos(a) + y * Math.sin(a)), v = m.pts.map(([x, y]) => -x * Math.sin(a) + y * Math.cos(a));
      m.turn = turn; m.wide = Math.max(...u) - Math.min(...u); m.high = Math.max(...v) - Math.min(...v);
      const mu = (Math.max(...u) + Math.min(...u)) / 2, mv = (Math.max(...v) + Math.min(...v)) / 2;
      m.x = mu * Math.cos(a) - mv * Math.sin(a); m.y = mu * Math.sin(a) + mv * Math.cos(a);
    }
    const high = g.map((m) => m.high).sort((a, b) => a - b)[g.length >> 1];
    for (const m of g) letters.push([m.x, m.y, m.turn, high, m.wide].map((n) => +n.toPrecision(5)));
  }
  // A line's circle, by least squares. Nearly straight writing gives a very big one, which is right too.
  function circle(g) {
    const n = g.length, mx = g.reduce((s, m) => s + m.x, 0) / n, my = g.reduce((s, m) => s + m.y, 0) / n;
    let uu = 0, uv = 0, vv = 0, a = 0, b = 0;
    for (const m of g) { const u = m.x - mx, v = m.y - my, z = u * u + v * v; uu += u * u; uv += u * v; vv += v * v; a += u * z; b += v * z; }
    const d = 2 * (uu * vv - uv * uv);
    return { x: mx + (a * vv - b * uv) / d, y: my + (b * uu - a * uv) / d };
  }
  // Two lines, one above the other, both curved: each letter goes with the letters it is next to.
  function split(marks) {
    const left = [...marks].sort((a, b) => a.x - b.x), rows = [];
    for (const m of left) {
      const row = rows.filter((r) => { const e = r[r.length - 1]; return Math.abs(e.y - m.y) < typical * 1.1 && m.x - e.x < typical * 4; }).sort((a, b) => Math.abs(a[a.length - 1].y - m.y) - Math.abs(b[b.length - 1].y - m.y))[0];
      if (row) row.push(m); else rows.push([m]);
    }
    return rows.filter((r) => r.length > 2);
  }
  let i = -1;
  const plain = svg.replace(/<(path|use|circle|g)\b[^>]*>/g, (tag) => { i++; if (!how.at.includes(i) && !how.also?.includes(i)) return tag; if (!tag.endsWith("/>")) throw new Error(`${code}: tag ${i} isn't a plain shape`); return found.rest ? tag.replace(/ d="[^"]*"/, () => ` d="${found.rest}"`) : ""; });
  fs.writeFileSync(path.join(root, `flags/plain/${code}.svg`), plain);
  if (found.glyphs && found.glyphs.length !== letters.length) throw new Error("Check the glyphs for " + code);
  out[code] = { fill: found.fill, bold: how.bold || 0, arabic: how.arabic || 0, letters, glyphs: found.glyphs };
  console.log(code, found.fill, letters.length, "letters in", groups.map((g) => g.length).join(" + "), "unit", unit);
}
await browser.close();
fs.writeFileSync(path.join(root, "data/garble.js"), "// Written by tools/garble.mjs: don't edit by hand. Where the letters of a country's name stand on its flag:\n// [x, y, angle, height, width] of each, in the flag file's own units.\nexport default " + JSON.stringify(out).replace(/"([a-z]{2})":\{/g, '\n"$1":{') + ";\n");
