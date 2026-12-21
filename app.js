// The page: Today, the learning session, All flags, Progress and Settings. The rules live in core.js.
import { DB } from "./config.js";
import * as core from "./core.js";
import world from "./data/map.js";
const { countries, groups, byCode, cid, parts } = core;

// ---- Progress, kept on this device (and in the database, see "Two devices" below) ----
const KEY = "flags-v1";
let store = load();
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && typeof s.cards === "object") return { ...core.emptyStore(), ...s };
  } catch {}
  return core.emptyStore();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(store)); }
  catch { toast("This device couldn't save your progress. Free some space, or check that the browser allows storage."); }
}

// ---- Small helpers ----
const $ = (id) => document.getElementById(id);
function el(tag, cls, ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
  return e;
}
function button(cls, text, press) {
  const b = el("button", cls, text);
  b.type = "button";
  b.onclick = press;
  return b;
}
// A flag at its true shape, as tall as h allows and never wider than its box.
function flag(code, h, alt = "") {
  const i = el("img", "flag");
  i.src = `flags/${code}.svg`; i.alt = alt; i.draggable = false; i.decoding = "async";
  i.style.setProperty("--ar", byCode.get(code).ar);
  i.style.setProperty("--h", h + "px");
  return i;
}
let toastTimer;
function toast(text) {
  const t = $("toast");
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 6000);
}
function span(ms) {
  const m = Math.round(ms / 60e3);
  if (m < 1) return "under a minute";
  if (m < 60) return `${m} min`;
  if (m < 36 * 60) return m < 90 ? "1 hour" : `${Math.round(m / 60)} hours`;
  const d = Math.round(m / 1440);
  if (d < 60) return `${d} days`;
  return d < 700 ? `${Math.round(d / 30)} months` : `${(d / 365).toFixed(1)} years`;
}
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

// ---- Which view ----
const VIEWS = ["today", "learn", "flags", "progress", "settings"];
let view = "today";
let session = null;      // while learning: { ahead, last, cur }
let reloadWhenIdle = false;

function route() {
  // A sync link opened in a tab that already has the site only changes the address: take the code from it here.
  const given = /^#sync=([a-z2-9]{32})$/.exec(location.hash);
  if (given) { history.replaceState(null, "", location.pathname + "#today"); useCode(given[1]); }
  const h = location.hash.slice(1);
  view = VIEWS.includes(h) ? h : "today";
  if (view === "learn") session = session || { ahead: false, last: null, cur: null, done: 0 };
  else session = null;
  if (reloadWhenIdle && view !== "learn") { location.reload(); return; }
  render();
  window.scrollTo(0, 0);
}
function render() {
  document.body.classList.toggle("learning", view === "learn");
  for (const a of $("nav").children) a.classList.toggle("on", a.hash === "#" + view);
  const main = $("main");
  main.replaceChildren(...{ today: viewToday, learn: viewLearn, flags: viewFlags, progress: viewProgress, settings: viewSettings }[view]());
  if (view === "learn") focusMain();
}

// Where the keyboard should be after a card is drawn: in the answer box always (on a phone that is what brings
// the keyboard up); on the main button only for someone who is using a real keyboard, so that Enter moves on.
// After a tap or a click the button is left alone: focusing it draws a focus ring that nobody asked for.
let byKeys = false;
addEventListener("keydown", () => { byKeys = true; }, true);
addEventListener("pointerdown", () => { byKeys = false; }, true);
function focusMain() {
  const t = $("main").querySelector("[data-focus]");
  if (t && (t.tagName === "INPUT" || (byKeys && !matchMedia("(pointer: coarse)").matches))) t.focus({ preventScroll: true });
}

// ---- Today ----
function viewToday() {
  const now = Date.now(), q = core.today(store, now), sum = core.summary(store, now), days = core.streak(store, now);
  const out = [];
  const hero = el("section", "hero");
  if (q.left) {
    const bits = [
      q.learning.length + q.reviews.length && plural(q.learning.length + q.reviews.length, "review"),
      q.fresh.length && plural(q.fresh.length, "new flag"),
      q.reverse.length && `${q.reverse.length} new the other way round`,
    ].filter(Boolean);
    if (bits.length === 1) bits[0] = bits[0].replace(/^\d+ /, "");   // the big number already says how many
    hero.append(el("p", "eyebrow", "Today"), el("p", "count", String(q.left)), el("p", "lede", bits.join(", ")),
      link("btn primary", sum.started ? "Start" : "Learn the first flags", "#learn"));
  } else if (q.later.length) {
    hero.append(el("p", "eyebrow", "Today"), el("p", "count small", "Nearly done"),
      el("p", "lede", `${plural(q.later.length, "flag")} you met or missed today ${q.later.length === 1 ? "comes" : "come"} back in ${span(q.later[0][1] - now)}.`),
      link("btn primary", "Do them now", "#learn"));
  } else {
    const next = Math.min(...Object.values(store.cards).map((r) => r.d));
    hero.append(el("p", "eyebrow", "Today"), el("p", "count small", "Done for today"),
      el("p", "lede", sum.started < countries.length || Number.isFinite(next) ? "Next reviews tomorrow." : ""));
    if (sum.started < countries.length) hero.append(button("btn", "Learn 5 more flags", () => { more(5); location.hash = "#learn"; }));
  }
  out.push(hero);

  const stats = el("section", "tiles",
    tile(String(days), days === 1 ? "day in a row" : "days in a row"),
    tile(`${sum.started}`, `of ${countries.length} flags met`),
    tile(`${sum.both}`, "known both ways"));
  out.push(stats);

  if (!sum.started) {
    out.push(el("section", "note",
      el("h2", null, "How this works"),
      el("p", null, "Each day you meet about ten new flags and review the ones that are due. You type the country for a flag; later, once that sticks, you pick the flag for a country."),
      el("p", null, "Flags you get right come back after longer and longer gaps. Flags you miss come back the same day. Look-alikes are taught side by side."),
      el("p", null, "A few minutes every day beats a long session once a week.")));
  }
  if (DB && (sync$.failed || !navigator.onLine)) out.push(el("p", "syncline", syncText()));
  return out;
}
function link(cls, text, href) { const a = el("a", cls, text); a.href = href; return a; }
function tile(big, small) { return el("div", "tile", el("b", null, big), el("span", null, small)); }
// Raise today's allowance of new flags.
function more(n) {
  const now = Date.now(), k = core.dayKey(now), d = store.days[k] || { n: 0, c: 0, x: 0 };
  store.days[k] = { ...d, x: (d.x || 0) + n, t: now };
  store.dirty["days/" + k] = 1;
  save(); pushSoon();
}

// ---- The learning session ----
// Every card has the same parts in the same places, so nothing jumps from one to the next: a strip across the
// top that says what this is (and, after the answer, how it went), the stage (the flag, or the name when it is
// the flag being asked for), the working area, and two equal buttons with the main one on the right.
const TICK = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/></svg>';
const stage = (...kids) => el("div", "stage", kids);
const strip = (cls, text) => el("p", "strip " + cls, text);
const pair = (...kids) => el("div", "pair", kids);
// A card is three parts: the strip, the body (which gives up height first, and scrolls only if it must) and
// the foot, which holds the controls and is always in view. On a phone the card fills the space above the keyboard.
const body = (...kids) => el("div", "body", kids);
const foot = (...kids) => el("div", "foot", kids);

function viewLearn() {
  const now = Date.now();
  if (!session.cur) {
    const id = core.pick(store, now, session.ahead, session.last, session.avoid);
    if (!id) return viewRest(now);
    const { dir, code } = parts(id);
    session.cur = { id, dir, code, fresh: !store.cards[id], phase: "ask", hint: "" };
    if (dir === "n") session.cur.options = core.choices(code);
  }
  const cur = session.cur, q = core.today(store, now), left = q.left + q.later.length;
  meter(left);
  const body = cur.phase === "done" ? feedback(cur, now) : cur.dir === "f" ? askName(cur) : askFlag(cur);
  return [el("section", "card " + cur.phase, body)];
}
// The bar under the top of the page: how far through today's session. A miss adds the card back to what is
// left, so the bar slows down but never goes backwards.
function meter(left) {
  const done = session?.done || 0;
  $("meterfill").style.width = (done + left ? (done / (done + left)) * 100 : 100) + "%";
  $("leftcount").textContent = left ? `${left} left` : "";
}

// Nothing is due this minute.
function viewRest(now) {
  const q = core.today(store, now);
  meter(q.later.length);
  const box = el("section", "card rest");
  if (q.later.length) {
    const go = button("btn primary", "Do them now", () => { session.ahead = true; render(); });
    go.dataset.focus = "";
    box.append(strip("", "A short break"), body(stage(el("p", "bignum", span(q.later[0][1] - now))),
      el("p", "tell", `${plural(q.later.length, "flag")} from this session ${q.later.length === 1 ? "comes" : "come"} back then. A short gap before seeing them again is what makes them stick.`)),
      foot(pair(link("btn", "Finish for now", "#today"), go)));
  } else {
    const day = store.days[core.dayKey(now)], back = link("btn primary", "Back to Today", "#today");
    back.dataset.focus = "";
    const done = strip("good", "Done for today");
    done.insertAdjacentHTML("afterbegin", TICK);
    box.append(done, body(stage(el("p", "bignum", day?.n ? `${day.c} of ${day.n}` : "0")),
      el("p", "tell", day?.n ? "right today. Come back tomorrow for the next ones." : "Nothing is due.")), foot(back));
  }
  return [box];
}

// A flag is showing: type the country.
function askName(cur) {
  const form = el("form", "ask");
  const input = el("input");
  input.id = "answer"; input.type = "text"; input.autocomplete = "off"; input.spellcheck = false;
  input.setAttribute("autocapitalize", "words"); input.setAttribute("autocorrect", "off"); input.enterKeyHint = "done";
  input.setAttribute("aria-label", "Country"); input.placeholder = "Type the country"; input.dataset.focus = "";
  input.value = cur.typed || "";
  const hint = el("p", "hint", cur.hint);
  hint.setAttribute("aria-live", "polite");
  form.onsubmit = (e) => {
    e.preventDefault();
    const v = core.judge(input.value, cur.code);
    if (v.ask) { cur.hint = v.ask; cur.typed = input.value; hint.textContent = v.ask; input.focus(); return; }
    mark(cur, v.ok, { other: v.other, spelt: v.spelt, typed: input.value.trim() });
  };
  form.append(
    strip("", cur.fresh ? "New flag: have a guess" : "Which country?"),
    body(stage(flag(cur.code, 200))),
    foot(hint, input, pair(button("btn", "Don't know", () => mark(cur, false, { typed: "" })), el("button", "btn primary", "Check"))));
  return form;
}

// A name is showing: picture the flag, then pick it out.
function askFlag(cur) {
  const name = byCode.get(cur.code).n;
  if (cur.phase === "ask") {
    const show = button("btn primary", "Show the flags", () => { cur.phase = "choose"; render(); });
    show.dataset.focus = "";
    return el("div", "ask",
      strip("", cur.fresh ? "New this way round: picture its flag" : "Picture its flag"),
      body(stage(el("h1", "name", name)), el("p", "hint", "Get it clear in your head first, then look.")),
      foot(pair(button("btn", "Don't know", () => mark(cur, false, {})), show)));
  }
  const grid = el("div", "choices");
  cur.options.forEach((code, i) => {
    const b = button("choice", null, () => mark(cur, code === cur.code, { other: code === cur.code ? undefined : code }));
    b.append(flag(code, 96), el("kbd", null, String(i + 1)));
    b.setAttribute("aria-label", `Flag ${i + 1}`);
    grid.append(b);
  });
  return el("div", "ask", strip("", "Which is the flag of"), body(el("h1", "name", name), grid));
}

function mark(cur, ok, extra) {
  const now = Date.now();
  cur.keep = $("main").querySelector(".stage")?.getBoundingClientRect().height;   // so the answer's stage is the same size
  Object.assign(cur, extra, { ok, phase: "done", before: core.answer(store, cur.id, ok, now), at: now });
  session.done = (session.done || 0) + 1;
  save(); pushSoon();
  render();
}

// Where the country is: a map of its surroundings with the country lit up. Land is drawn flat, centred on the
// country (longitude squeezed by its latitude, so shapes look right where the country is).
// A country too small to see at that scale has a dot at its place and a lens in the corner: a round, magnified
// view of it. No rings (Seb, 21 Dec 2026: the outline is clear enough, zoom in or use a lens for the tiny).
// When `live`, two fingers zoom it and one drags it (a mouse: wheel and drag); a plain tap is left alone, so it
// still turns the card. Nothing is added to the screen for this. It is meant to feel like any map app: the
// land follows the finger exactly, and a flick glides to a stop. While fingers are down nothing is redrawn at
// all: the picture is three times the size of its window, and a gesture only slides and scales that picture (which the phone does without repainting); when
// the fingers lift, or the picture's edge or its sharpness runs out, it is drawn once at the new place. Moving
// the window over the drawing on every frame redrew every outline each time, and lagged (Seb, 21 Dec 2026).
function ringBox(r) {   // how far the ring reaches, east-west counted from its first point so it is in one piece
  if (r.b) return r.b;
  let x = 0, lo = 0, hi = 0, s = r[1], n = r[1];
  for (let i = 2; i < r.length; i += 2) {
    x += r[i] - r[i - 2] - Math.round((r[i] - r[i - 2]) / 360) * 360;
    if (x < lo) lo = x; else if (x > hi) hi = x;
    if (r[i + 1] < s) s = r[i + 1]; else if (r[i + 1] > n) n = r[i + 1];
  }
  return (r.b = [lo, hi, s, n]);
}
// The outlines at a coarser grain, for when the map is zoomed out: points within `tol` degrees of the line
// between their neighbours are dropped, and pieces smaller than that are left out. Made once for each grain.
// Drawing every point of the whole world when a pixel is half a degree across is what made redraws slow.
const GRAINS = [[14, 0], [35, 0.06], [80, 0.12], [Infinity, 0.22]];   // [views up to this many degrees tall, grain]: about half a pixel at each
const grains = new Map();
// Made ahead, in a quiet moment after the page opens, so the first zoom out doesn't have to stop and make one.
(window.requestIdleCallback || setTimeout)(() => GRAINS.forEach(([, tol]) => grain(tol)));
function grain(tol) {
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
function miniMap(c, live) {
  const [lon0, lat0, h, lens] = c.mv, k = Math.cos((lat0 * Math.PI) / 180), ASPECT = 2.2;
  const NORTH = 85, SOUTH = -60, HALF = 180 * k;   // the edges of the world that is drawn (no Antarctica), and half its width in drawn units
  // Drawn units: x is degrees east of the country's centre, squeezed by k; y is degrees south of it.
  // The land within rx of cx and ry of cy, as one path.
  const draw = (polys, cx, cy, rx, ry) => {
    let d = "";
    for (const poly of polys) for (const r of poly) {
      const b = ringBox(r), x1 = r[0] + Math.round((lon0 - r[0]) / 360) * 360;
      if ((x1 + b[0] - lon0) * k - cx > rx || (x1 + b[1] - lon0) * k - cx < -rx || lat0 - b[3] - cy > ry || lat0 - b[2] - cy < -ry) continue;
      let x = x1;
      for (let i = 0; i < r.length; i += 2) {
        if (i) x += r[i] - r[i - 2] - Math.round((r[i] - r[i - 2]) / 360) * 360;
        d += (i ? "L" : "M") + ((x - lon0) * k).toFixed(2) + " " + (lat0 - r[i + 1]).toFixed(2);
      }
      d += "Z";
    }
    return d;
  };
  // The land and the country for a view of height vh centred on cx, cy, reaching rx and ry: finer the closer in.
  const paths = (cx, cy, rx, ry, vh) => {
    const set = grain(GRAINS.find(([upTo]) => vh <= upTo)[1]);
    let land = draw(set.other, cx, cy, rx, ry);
    for (const code in set.shapes) if (code !== c.c) land += draw(set.shapes[code], cx, cy, rx, ry);
    return [land, draw(world.shapes[c.c] || [], cx, cy, rx, ry)];
  };
  const box = el("span", "map");
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", `Map: ${c.n} is in ${c.s}`);
  const view = { x: 0, y: 0, h };
  const OVER = live ? 3 : 1;   // how many times bigger than its window the picture is
  const frame = (v) => `${v.x - (v.h * ASPECT * OVER) / 2} ${v.y - (v.h * OVER) / 2} ${v.h * ASPECT * OVER} ${v.h * OVER}`;
  box.innerHTML = `<svg preserveAspectRatio="xMidYMid slice"><path class="land"/><path class="here"/>${lens || !world.shapes[c.c] ? `<path class="dot" d="M0 0h0"/>` : ""}</svg>`;
  const svg = box.firstChild, [landPath, herePath] = svg.children;
  // Draw the picture centred on v: only the land that picture covers, so it is quick wherever it is.
  const picture = (v) => {
    const [land, here] = paths(v.x, v.y, (v.h * ASPECT * OVER) / 2 + 1, (v.h * OVER) / 2 + 1, v.h);
    landPath.setAttribute("d", land); herePath.setAttribute("d", here);
    svg.setAttribute("viewBox", frame(v));
  };
  picture(view);
  let glass = null;
  if (lens) {
    const [llon, llat, lh] = lens, lx = (llon - lon0) * k, ly = lat0 - llat, [land, here] = paths(lx, ly, lh, lh, lh);
    glass = el("span", "lens");
    glass.innerHTML = `<svg viewBox="${lx - lh / 2} ${ly - lh / 2} ${lh} ${lh}" preserveAspectRatio="xMidYMid slice"><path class="land" d="${land}"/><path class="here" d="${here}"/></svg>`;
    box.append(glass);
  }
  if (!live) return box;

  box.classList.add("live");
  const near = lens ? Math.min(h / 8, lens[2] * 1.5) : h / 8;   // the closest zoom in
  const drawn = { ...view };   // where the picture was last drawn; `view` is where the gesture has got to
  const clamp = () => {   // the window stays on the world
    const r = box.getBoundingClientRect(), wide = Math.min(ASPECT, r.width / (r.height || 1));   // how many times wider than tall the window shows
    const far = Math.max(h, Math.min(NORTH - SOUTH, (2 * HALF) / wide));   // the furthest zoom out: the whole world's height, or its width if that runs out first
    view.h = Math.min(far, Math.max(near, view.h));
    const w = view.h * wide, roomX = Math.max(0, HALF - w / 2);
    view.x = Math.min(roomX, Math.max(-roomX, view.x));
    const top = lat0 - NORTH + view.h / 2, bottom = lat0 - SOUTH - view.h / 2;
    view.y = top > bottom ? (top + bottom) / 2 : Math.min(bottom, Math.max(top, view.y));
  };
  const drawAt = (v) => {   // draw the picture centred on v (the one thing here that repaints)
    Object.assign(drawn, v);
    picture(drawn);
    if (glass) glass.hidden = view.h < lens[2] * 5;   // zoomed in far enough to see it without the lens
  };
  const settle = () => { clamp(); drawAt(view); svg.style.transform = ""; };
  const apply = () => {    // slide and scale the picture already drawn
    clamp();
    const r = box.getBoundingClientRect(), u = Math.min((drawn.h * ASPECT) / r.width, drawn.h / r.height), z = drawn.h / view.h;
    const tx = (z * (drawn.x - view.x)) / u, ty = (z * (drawn.y - view.y)) / u;
    // Out of picture (slid past its spare edge, or zoomed out past it) or too blurred: draw afresh.
    if (z > 3 || (r.width * OVER * z) / 2 - Math.abs(tx) < r.width / 2 || (r.height * OVER * z) / 2 - Math.abs(ty) < r.height / 2) return settle();
    svg.style.transform = `translate(${tx}px, ${ty}px) scale(${z})`;
  };
  // Drawn units for each pixel, and the drawn point under a pixel.
  const scale = () => { const r = box.getBoundingClientRect(); return Math.min((view.h * ASPECT) / r.width, view.h / r.height); };
  const zoomAt = (px, py, factor) => {
    const r = box.getBoundingClientRect(), u = scale(), ox = (px - r.left - r.width / 2) * u, oy = (py - r.top - r.height / 2) * u;
    const before = view.h; view.h *= factor; clamp();
    const f = 1 - view.h / before; view.x += ox * f; view.y += oy * f;
  };
  const fingers = new Map();
  let moved = false, travel = 0, queued = 0, rest = 0, glide = 0, trail = [];
  const paint = () => { if (!queued) queued = requestAnimationFrame(() => { queued = 0; apply(); }); };
  // Let go of a drag while still moving and the map carries on and slows to a stop, as maps do. The picture is
  // drawn once as the finger lifts, centred halfway to where the glide will end, so the glide itself needs no
  // redrawing and stays smooth.
  const fling = (vx, vy) => {   // px per ms
    const TAU = 320, u = scale(), end = { ...view }, from = { ...view };
    view.x -= vx * TAU * u; view.y -= vy * TAU * u; clamp();
    Object.assign(end, view); Object.assign(view, from);
    // Only if the glide would run off the picture already there (a small flick doesn't, and then nothing is redrawn until it stops).
    const r = box.getBoundingClientRect(), z = drawn.h / view.h, ud = Math.min((drawn.h * ASPECT) / r.width, drawn.h / r.height);
    const off = (v) => (r.width * OVER * z) / 2 - Math.abs((z * (drawn.x - v.x)) / ud) < r.width / 2 + 8 || (r.height * OVER * z) / 2 - Math.abs((z * (drawn.y - v.y)) / ud) < r.height / 2 + 8;
    if (z !== 1 || off(end)) drawAt({ x: (from.x + end.x) / 2, y: (from.y + end.y) / 2, h: view.h });
    apply();
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(50, now - last), f = Math.exp(-dt / TAU); last = now;
      view.x -= vx * u * TAU * (1 - f); view.y -= vy * u * TAU * (1 - f); vx *= f; vy *= f;
      apply();
      glide = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(step) : (settle(), 0);
    };
    glide = requestAnimationFrame(step);
  };
  box.addEventListener("pointerdown", (e) => {
    if (!fingers.size) { moved = false; travel = 0; trail = []; }
    if (glide) { cancelAnimationFrame(glide); glide = 0; moved = true; }   // a touch on a gliding map stops it, and isn't a tap
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size > 1) moved = true;
  });
  box.addEventListener("pointermove", (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    const u = scale();
    if (fingers.size === 1) {
      travel += Math.hypot(e.clientX - was[0], e.clientY - was[1]);
      if (!moved && travel < 6) return;   // a wobbly tap is still a tap
      if (!moved) { moved = true; try { box.setPointerCapture(e.pointerId); } catch {} }
      view.x -= (e.clientX - was[0]) * u; view.y -= (e.clientY - was[1]) * u;
      trail.push([e.timeStamp, e.clientX, e.clientY]); if (trail.length > 12) trail.shift();
    } else if (fingers.size === 2) {
      trail = [];
      const other = [...fingers].find(([id]) => id !== e.pointerId)[1];
      const d0 = Math.hypot(was[0] - other[0], was[1] - other[1]), d1 = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
      view.x -= ((e.clientX - was[0]) / 2) * u; view.y -= ((e.clientY - was[1]) / 2) * u;
      if (d0 > 0 && d1 > 0) zoomAt((e.clientX + other[0]) / 2, (e.clientY + other[1]) / 2, d0 / d1);
    }
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    paint();
  });
  const lift = (e) => {
    if (!fingers.delete(e.pointerId) || fingers.size) { trail = []; return; }
    if (!moved) return;
    cancelAnimationFrame(queued); queued = 0;
    // How fast it was going over its last tenth of a second; a finger that had stopped before lifting doesn't fling.
    const t = e.timeStamp, a = trail.find((p) => t - p[0] <= 100), b = trail[trail.length - 1];
    if (e.type === "pointerup" && a && b && b[0] - a[0] >= 16 && t - b[0] < 60) {
      const vx = (b[1] - a[1]) / (b[0] - a[0]), vy = (b[2] - a[2]) / (b[0] - a[0]);
      if (Math.hypot(vx, vy) > 0.25) return fling(vx, vy);
    }
    settle();
  };
  box.addEventListener("pointerup", lift); box.addEventListener("pointercancel", lift);
  box.addEventListener("wheel", (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(e.deltaY * 0.0015)); paint(); clearTimeout(rest); rest = setTimeout(settle, 150); }, { passive: false });
  // The click that ends a drag or a pinch isn't a tap: don't let it turn the card.
  box.addEventListener("click", (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } });
  return box;
}
// Under the name: one card that fills the room left on the screen. Its front is the map with the capital and
// region in a row beneath; a tap anywhere on it turns it over to say why the flag looks the way it does, and a
// tap turns it back. It turns in its own space, so nothing else on the screen moves or resizes.
// (Earlier tries, all 21 Dec 2026: a popup, which covered the flag; an (i) beside the name opening a panel,
// which squeezed the flag; the map sharing the flag's box, which moved the flag; a small two-column card with a
// "Why this flag" button, which was cramped. Seb liked the tap to turn it, and wanted no (i) and no hint: as
// clean as possible.)
// The back also carries the look-alikes, when there are any, in a row under the explanation the way the capital
// and region sit under the map. They were a block of their own above Next, which took room from the card
// whenever it appeared; behind the tap the screen is the same every time (Seb, 21 Dec 2026).
function infoCard(c, state, alike = [], said, live) {
  const fact = (label, value) => value && el("span", "fact", el("span", null, label), el("b", null, value));
  const front = el("span", "front", miniMap(c, live), el("span", "facts", fact("Capital", c.cap), fact("Region", c.s)));
  if (!c.w && !alike.length) return el("div", "infocard", front);
  const back = el("span", "back", el("span", "whybox", el("span", "why", c.w || "")));
  if (alike.length) back.append(el("span", "alikebox", el("span", "eyebrow", "Don't confuse with"), alikeRow(alike, null, said, "span")));
  const names = alike.length ? ` Don't confuse with ${alike.map((code) => byCode.get(code).n).join(", ")}.` : "";
  const card = button("infocard", null, () => turn(!state.why));
  card.append(front, back);
  function turn(over) {
    state.why = over;
    front.hidden = over; back.hidden = !over;
    card.setAttribute("aria-label", over ? `Why ${c.n}'s flag looks the way it does. ${c.w || ""}${names} Press to show the map.` : `Map, capital and region of ${c.n}. Press to read why the flag looks the way it does.`);
    // The keyboard stays on Next, so Enter still moves on.
    focusMain();
  }
  turn(!!state.why);
  card.turn = () => turn(!state.why);
  return card;
}

// A row of small flags with their names, each in a box the same size.
function alikeRow(codes, press, said, tag = "div") {
  const row = el(tag, "alike");
  for (const code of codes) {
    const item = press ? button("alikeitem", null, () => press(code)) : el(tag, "alikeitem" + (code === said ? " wrong" : ""));
    item.append(el("span", "fbox", flag(code, 44, "")), el("span", null, byCode.get(code).n));
    row.append(item);
  }
  return row;
}

// After an answer: the right one, what was said instead, how to tell it from its look-alikes, and when it returns.
function feedback(cur, now) {
  const c = byCode.get(cur.code), rec = store.cards[cur.id];
  const tone = cur.ok ? "good" : cur.fresh ? "new" : "bad";
  const out = el("div", "feedback " + tone);
  // The strip says how it went and when the flag comes round again: one line, not two.
  const verdict = strip(tone, cur.ok ? "Correct" : cur.fresh ? "New flag" : "Incorrect");
  if (cur.ok) verdict.insertAdjacentHTML("afterbegin", TICK);
  // After the dot: on a miss, what was said instead (its flag is at the bottom, see below); otherwise when the
  // flag comes round again. A miss always comes back in ten minutes, so that isn't worth the space.
  const o = cur.other && byCode.get(cur.other);
  verdict.append(el("span", "later",
    o ? (cur.dir === "f" ? `you said ${o.n}` : `you picked ${o.n}`)
      : !cur.ok && cur.typed ? `you typed "${cur.typed}"`
      : cur.spelt ? "check the spelling"
      : rec.s === 2 ? `next in ${span(rec.d - now)}` : `back in ${span(rec.d - now)}`));

  // The screen is always the same blocks in the same places: the flag (where it was in the question, at the
  // size it was), the name straight under it, the card, and Next at the bottom. Nothing comes and goes: the
  // look-alikes are on the back of the card.
  // The look-alikes: the country that was said instead, first and marked, whether or not it is a usual look-alike and
  // whether or not it has been met (it was asked for by name, so "what does that one look like, then?" gets
  // an answer); then the usual look-alikes, but only ones already met, because naming a flag that hasn't come
  // up yet would give away a question still to come. Just the flags and their names: no third flag beside the
  // answer's and no paragraph on how they differ (Seb, 21 Dec 2026). All flags has the notes, for looking up.
  const met = (code) => !!store.cards[cid("f", code)];
  const alike = [...new Set([cur.other, ...c.sim])].filter((code) => code && (code === cur.other || met(code))).slice(0, 4);
  // Whatever this screen names besides the answer is kept off the next card.
  cur.shown = alike;
  const flagStage = stage(flag(c.c, 200, c.n));
  if (cur.keep) flagStage.style.setProperty("--keep", cur.keep + "px");
  out.append(verdict, body(flagStage, el("h1", "name", c.n), infoCard(c, cur, alike, cur.other, true)));

  const next = button("btn primary", "Next", () => { session.last = cur.id; session.avoid = new Set(cur.shown); session.cur = null; render(); });
  next.dataset.focus = "";
  if (!cur.ok && cur.dir === "f" && cur.typed && !cur.other) out.append(foot(pair(button("btn", "I knew it", () => {
    core.undo(store, cur.id, cur.before, cur.at);
    Object.assign(cur, { ok: true, other: undefined, before: core.answer(store, cur.id, true, cur.at) });
    // Stamped now, not at the first answer: the wrong answer may already be in the database with that time,
    // and only a later one replaces it there and on the other device.
    store.cards[cur.id].t = store.days[core.dayKey(cur.at)].t = Date.now();
    save(); pushSoon(); render();
  }), next)));
  else out.append(foot(next));
  return out;
}

// Number keys pick a flag; after an answer, i opens why the flag looks the way it does.
addEventListener("keydown", (e) => {
  const cur = session?.cur;
  if (!cur || e.ctrlKey || e.metaKey || e.altKey || $("detail").open) return;
  if (cur.phase === "done" && e.key.toLowerCase() === "i") { e.preventDefault(); $("main").querySelector(".infocard")?.turn?.(); return; }
  if (cur.phase !== "choose") return;
  const n = +e.key;
  if (n >= 1 && n <= cur.options.length) { e.preventDefault(); $("main").querySelectorAll(".choice")[n - 1]?.click(); }
});

// ---- All flags ----
let browse = { mode: "regions", find: "" };
function status(code) {
  const f = store.cards[cid("f", code)], n = store.cards[cid("n", code)];
  if (!f) return "none";
  return f.s === 2 && n && n.s === 2 ? "both" : f.s === 2 ? "one" : "learning";
}
function viewFlags() {
  const find = el("input");
  find.id = "find"; find.type = "search"; find.placeholder = "Find a country"; find.value = browse.find;
  find.setAttribute("aria-label", "Find a country"); find.autocomplete = "off";
  const list = el("div", "list");
  const tabs = el("div", "seg");
  for (const [mode, label] of [["regions", "By region"], ["alike", "Look-alikes"]]) {
    const b = button(browse.mode === mode ? "on" : "", label, () => { browse.mode = mode; render(); });
    b.setAttribute("aria-pressed", browse.mode === mode);
    tabs.append(b);
  }
  const fill = () => list.replaceChildren(...(browse.mode === "regions" ? listRegions() : listAlike()));
  find.oninput = () => { browse.find = find.value; fill(); };
  fill();
  return [el("div", "tools", find, tabs),
    el("p", "legend", el("span", "dot learning"), "learning", el("span", "dot one"), "flag to name", el("span", "dot both"), "both ways"),
    list];
}
function matches(c) { const q = core.norm(browse.find); return !q || core.norm(c.n).includes(q) || c.a.some((a) => a.startsWith(q)); }
function flagTile(c) {
  const b = button("ftile", null, () => showDetail(c.c));
  const st = status(c.c);   // a flag not met yet has no dot: most of the grid, at the start
  if (st !== "none") b.append(el("span", "dot " + st));
  b.append(el("span", "fbox", flag(c.c, 48, "")), el("span", "fname", c.n));
  return b;
}
function listRegions() {
  const out = [];
  for (const region of [...new Set(countries.map((c) => c.r))]) {
    const inRegion = countries.filter((c) => c.r === region && matches(c)).sort((a, b) => a.n.localeCompare(b.n));
    if (inRegion.length) out.push(el("h2", null, region, el("span", "n", String(inRegion.length))), el("div", "grid", inRegion.map(flagTile)));
  }
  return out.length ? out : [el("p", "empty", "No country matches that.")];
}
function listAlike() {
  const out = groups.filter((g) => g.codes.some((code) => matches(byCode.get(code)))).map((g) =>
    el("section", "set setcard", el("div", "grid", g.codes.map((code) => flagTile(byCode.get(code)))), el("p", "groupnote", g.note)));
  return out.length ? out : [el("p", "empty", groups.length ? "No look-alike set matches that." : "No look-alike sets yet.")];
}
function showDetail(code) {
  const c = byCode.get(code), d = $("detail"), now = Date.now();
  const line = (label, r) => el("p", "sched", el("b", null, label), !r ? "not started" : r.s === 2 ? `next review in ${span(Math.max(0, r.d - now))}` : "learning today");
  const close = button("quiet close", "Close", () => d.close());
  d.replaceChildren(close,
    stage(flag(c.c, 150, `Flag of ${c.n}`)),
    el("h1", "name", c.n),
    infoCard(c, {}),
    c.sim.length ? el("div", "alikebox", el("p", "eyebrow", "Don't confuse with"), alikeRow(c.sim.slice(0, 6), showDetail)) : "",   // "" and not null: replaceChildren would print the word
    el("div", "scheds", line("Flag to name: ", store.cards[cid("f", c.c)]), line("Name to flag: ", store.cards[cid("n", c.c)])));
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
// A tap outside the box closes it (the backdrop counts as the dialog itself, and so does its own padding).
for (const id of ["detail"]) $(id).addEventListener("click", (e) => {
  const d = e.currentTarget, r = d.getBoundingClientRect();
  if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
});

// ---- Progress ----
function viewProgress() {
  const now = Date.now(), sum = core.summary(store, now), days = core.streak(store, now);
  const out = [el("section", "tiles",
    tile(String(days), days === 1 ? "day in a row" : "days in a row"),
    tile(`${sum.both}`, `of ${countries.length} known both ways`),
    tile(sum.recall == null ? "–" : Math.round(sum.recall * 100) + "%", "you would get right today"))];

  const bars = el("section", "bars", el("h2", null, "Where the flags stand"));
  const KINDS = [["mature", "Solid (3 weeks or more between reviews)"], ["young", "Learnt"], ["learning", "Learning"], ["none", "Not met"]];
  for (const [dir, label] of [["f", "Flag to name"], ["n", "Name to flag"]]) {
    const bar = el("div", "bar");
    bar.setAttribute("role", "img");
    bar.setAttribute("aria-label", `${label}: ` + KINDS.map(([k, l]) => `${sum[dir][k]} ${l.toLowerCase()}`).join(", "));
    for (const [k] of KINDS) if (sum[dir][k]) { const s = el("span", k, String(sum[dir][k])); s.style.flexGrow = sum[dir][k]; bar.append(s); }
    bars.append(el("p", "barlabel", label), bar);
  }
  bars.append(el("p", "legend", ...KINDS.flatMap(([k, l]) => [el("span", "dot " + k), l])));
  out.push(bars);

  // Reviews coming up, a day at a time.
  const end = core.dayEnd(now), week = Array(7).fill(0);
  for (const [id, r] of Object.entries(store.cards)) {
    if (!core.isCard(id)) continue;
    const i = r.s === 2 ? Math.max(0, Math.ceil((r.d - end) / 86400e3)) : 0;
    if (i < 7) week[i]++;
  }
  const top = Math.max(1, ...week);
  const ahead = el("section", "bars", el("h2", null, "Reviews coming up"));
  week.forEach((n, i) => {
    const d = new Date(end - 12 * 3600e3 + i * 86400e3);   // midday of the app's day, which starts at 4am
    const fill = el("span", "fill"); fill.style.width = (n / top) * 100 + "%";
    ahead.append(el("div", "dayrow", el("span", "dayname", i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toLocaleDateString(undefined, { weekday: "long" })), el("span", "track", fill), el("span", "daycount", String(n))));
  });
  out.push(ahead, el("p", "legend", "New flags come on top of these."));

  const hard = Object.entries(store.cards).filter(([id, r]) => core.isCard(id) && r.l >= 2).sort((a, b) => b[1].l - a[1].l).slice(0, 12);
  if (hard.length) {
    out.push(el("section", "bars", el("h2", null, "The ones that keep slipping"),
      el("div", "grid", hard.map(([id, r]) => {
        const c = byCode.get(parts(id).code), b = flagTile(c);
        b.append(el("span", "miss", `${id[0] === "f" ? "Flag to name" : "Name to flag"}, missed ${r.l} times`));
        return b;
      }))));
  }
  return out;
}

// ---- Settings ----
let confirmErase = false;
function viewSettings() {
  const out = [];
  const pace = el("select");
  pace.id = "pace";
  for (const n of [5, 10, 15, 20]) { const o = el("option", null, `${n} a day`); o.value = n; o.selected = (store.meta.newPerDay || 10) === n; pace.append(o); }
  pace.onchange = () => { store.meta = { newPerDay: +pace.value, t: Date.now() }; store.dirty.meta = 1; save(); pushSoon(); toast(`New flags: ${pace.value} a day. At that pace all ${countries.length} take about ${Math.ceil(countries.length / pace.value)} days to meet.`); };
  const paceLabel = el("label", null, "New flags"); paceLabel.htmlFor = "pace";
  out.push(el("section", "set", el("h2", null, "Pace"), el("div", "field", paceLabel, pace),
    el("p", "help", "Ten a day gets through all 197 in about three weeks. Each new flag adds reviews on later days, so raise it only if the daily session feels short.")));

  const syncBox = el("section", "set", el("h2", null, "Phone and computer"));
  if (!DB) syncBox.append(el("p", "help", "Syncing isn't switched on yet, so progress is kept on this device only."));
  else {
    const url = location.origin + location.pathname + "#sync=" + store.code;
    const paste = el("input"); paste.id = "code"; paste.type = "text"; paste.autocomplete = "off"; paste.placeholder = "Paste sync link";
    paste.setAttribute("aria-label", "Sync link from your other device");
    const join = el("form", "field", paste, el("button", "btn", "Use it"));
    join.onsubmit = (e) => { e.preventDefault(); if (!useCode(paste.value)) toast("That doesn't look like a sync link. Copy it again from the other device's Settings."); };
    syncBox.append(
      el("p", "help syncline", syncText()),
      el("p", "help", "To share progress with another device, copy this link and paste it into Settings there. Keep it private and keep a copy: anyone with it can change your progress, and it is how you get your progress back on a new phone."),
      el("div", "row", button("btn", "Copy this device's sync link", async () => {
        try { await navigator.clipboard.writeText(url); toast("Sync link copied. Open it on your other device."); }
        catch { toast("Couldn't copy. Use Export below instead."); }
      })),
      join);
  }
  out.push(syncBox);

  const file = el("input"); file.type = "file"; file.accept = "application/json,.json"; file.id = "import"; file.hidden = true;
  file.onchange = async () => {
    try {
      const took = core.merge(store, JSON.parse(await file.files[0].text()));
      save(); pushSoon(); render();
      toast(took ? `Brought in ${plural(took, "newer record")}.` : "Nothing in that file was newer than what is here.");
    } catch { toast("That file isn't a Flags backup."); }
  };
  out.push(el("section", "set", el("h2", null, "Backup"),
    el("div", "row", button("btn", "Export progress", exportFile), button("btn", "Import a backup", () => file.click()), file)));

  const erase = el("section", "set", el("h2", null, "Start again"));
  if (!confirmErase) erase.append(el("div", "row", button("btn", "Erase all progress", () => { confirmErase = true; render(); })));
  else erase.append(el("p", "help", "This erases every flag's progress here and in the database, and gives this device a new sync link. Other devices keep their copy until you open the new link on them."),
    el("div", "row", button("btn danger", "Erase everything", eraseAll), button("btn", "Keep my progress", () => { confirmErase = false; render(); })));
  out.push(erase);

  out.push(el("section", "set about", el("h2", null, "About"),
    el("p", "help", "Reviews are timed by FSRS-6 (ts-fsrs), aiming for 9 in 10 remembered. Flag images come from flagcdn.com. Country names, capitals and regions come from the mledoze/countries dataset (ODbL). The map outlines are Natural Earth's, by way of world-atlas.")));
  return out;
}
function exportFile() {
  const blob = new Blob([JSON.stringify({ cards: store.cards, days: store.days, meta: store.meta, exported: new Date().toISOString() })], { type: "application/json" });
  const a = el("a"); a.href = URL.createObjectURL(blob); a.download = `flags-progress-${core.dayKey(Date.now())}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function eraseAll() {
  const old = store.code;
  store = { ...core.emptyStore(), code: newCode() };
  save(); confirmErase = false;
  if (DB) fetch(`${DB}/v1/${old}.json`, { method: "DELETE" }).catch(() => {});
  render(); toast("Progress erased.");
}

// ---- Two devices ----
// Progress lives at <DB>/v1/<sync code>/{cards, days, meta}. The code is 32 random letters and digits made on
// the first visit; the database lets anyone who knows a code read and write under it and lists no codes, so the
// code is the key. Opening this device's sync link (…#sync=<code>) on another device gives it the same code.
// Each record carries when it last changed, and the newer one wins (core.merge).
function newCode() {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  return [...crypto.getRandomValues(new Uint8Array(32))].map((b) => letters[b % letters.length]).join("");
}
const okCode = (s) => /^[a-z2-9]{32}$/.test(s);
function useCode(text) {
  const code = (/([a-z2-9]{32})\s*$/.exec(text.trim()) || [])[1];
  if (!code || !okCode(code)) return false;
  if (code !== store.code) {
    store.code = code;
    for (const kind of ["cards", "days"]) for (const k of Object.keys(store[kind])) store.dirty[`${kind}/${k}`] = 1;   // what this device has goes up too
    save(); sync(true);
    toast("This device now shares progress with the other one.");
  } else toast("This device already uses that link.");
  return true;
}
const sync$ = { at: 0, failed: false, busy: false };
function syncText() {
  if (!DB) return "Progress is kept on this device.";
  if (sync$.failed || !navigator.onLine) return "Offline: progress is saved on this device and will sync when you are back online.";
  if (sync$.at) return `Synced at ${new Date(sync$.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`;
  return "Syncing…";
}
async function sync(redraw) {
  if (!DB || sync$.busy) return;
  sync$.busy = true;
  try {
    const r = await fetch(`${DB}/v1/${store.code}.json`, { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    const took = core.merge(store, await r.json());
    save();
    await push();
    sync$.at = Date.now(); sync$.failed = false;
    if ((took || redraw) && view !== "learn" && !$("detail").open && document.activeElement?.tagName !== "INPUT") render();
  } catch { sync$.failed = true; }
  sync$.busy = false;
  paintSync();
}
function paintSync() { for (const line of document.querySelectorAll(".syncline")) line.textContent = syncText(); }
async function push(leaving) {
  const paths = Object.keys(store.dirty);
  if (!DB || !paths.length) return;
  const body = {}, sent = {};
  for (const p of paths) { const v = core.at(store, p); body[p] = v || null; sent[p] = v?.t; }
  const text = JSON.stringify(body);
  const r = await fetch(`${DB}/v1/${store.code}.json`, { method: "PATCH", body: text, keepalive: !!leaving && text.length < 60000 });
  if (!r.ok) throw new Error(r.status);
  for (const p of paths) if (core.at(store, p)?.t === sent[p]) delete store.dirty[p];
  save();
}
let pushTimer;
function pushSoon() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => push().then(() => { sync$.at = Date.now(); sync$.failed = false; }, () => { sync$.failed = true; }).then(paintSync), 1500);
}

// ---- Start ----
if (!okCode(store.code)) { store.code = newCode(); save(); }
// Ask the browser not to clear this site's storage when space runs short. (Safari still clears a site that
// isn't on the home screen after a week unvisited; the database copy and the sync link cover that.)
navigator.storage?.persist?.().catch(() => {});

addEventListener("hashchange", route);
addEventListener("online", () => sync());
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") { sync(); if (view === "today") render(); }
  else { clearTimeout(pushTimer); push(true).catch(() => {}); }
});
route();
sync();

// Keep the site on the device for offline use. When a new version has been fetched, load it at the next
// quiet moment (never in the middle of a question).
if ("serviceWorker" in navigator && location.protocol === "https:") {
  const had = !!navigator.serviceWorker.controller;
  // "none": the browser's own cache (GitHub Pages lets it keep a file ten minutes) is skipped for sw.js and the
  // list it loads, so a new version is never installed with an old list.
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
    // A home-screen app can sit open for days: look for a new version each time it comes back to the front.
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
  }, () => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!had) return;
    if (view === "learn") reloadWhenIdle = true; else location.reload();
  });
}
