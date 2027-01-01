// The page: Today, the learning session, All flags, Progress and Settings. The rules live in core.js.
import { DB as REAL_DB, HINT_BOARD } from "./config.js";
import * as core from "./core.js";
import * as atlas from "./atlas.js";
import world from "./data/map.js";
import { GRAINS, grain, scene, draw, ASPECT, NORTH, SOUTH, SEEN } from "./map-draw.js";
import xmas from "./data/xmas.js";
import garble from "./data/garble.js";
const { countries, groups, byCode, cid, parts } = core;

// ---- Progress, kept on this device (and in the database, see "Two devices" below) ----
// Test mode (the address ends ?test; Settings has the way in and out): a second, throwaway copy of progress that
// is never synced and has no daily limit, for trying the site out without touching real progress or having to
// ask for "5 more" (Seb, 23 Dec 2026). Everything else is the real page.
const TEST = new URLSearchParams(location.search).has("test");
const DB = TEST ? "" : REAL_DB;
const KEY = TEST ? "flags-test" : "flags-v1";
let known = null;   // what is saved on this device, as this page last read or wrote it
let store = load();
function load() {
  try {
    known = localStorage.getItem(KEY);
    const s = JSON.parse(known);
    if (s && typeof s.cards === "object") return { ...core.emptyStore(), ...s };
  } catch {}
  return blank();
}
function blank() {
  const s = core.emptyStore();
  if (TEST) s.meta.newPerDay = countries.length;   // test mode: every flag is on offer straight away
  return s;
}
// The app can be open twice on one device: two tabs, or the home-screen app and a tab. Each used to read what was
// saved once, when it opened, and write the whole of its own copy back, so the one that saved last wiped out what
// the other had done: answers, a join to another device's sync link, even an erase (review, 1 Jan 2027). Now
// what the other has saved is taken in before this one saves, when it says it has saved (the "storage" event)
// and when this one comes back to the front. Record by record the newer wins, as between two devices; a different
// sync code means the other joined or erased, and its copy is taken whole. Returns "code" for that, true if
// anything was taken.
function adopt() {
  let text, s;
  try { text = localStorage.getItem(KEY); if (text === known || text == null) return false; s = JSON.parse(text); } catch { return false; }
  known = text;
  if (!s || typeof s.cards !== "object") return false;
  if (s.code !== store.code) { store = { ...core.emptyStore(), ...s }; return "code"; }
  let took = false;
  const take = (p, set) => { set(); if (s.dirty?.[p]) store.dirty[p] = 1; else delete store.dirty[p]; took = true; };   // still to go to the database if the other hadn't sent it
  for (const kind of ["cards", "days", "hints"]) for (const [k, r] of Object.entries(s[kind] || {})) {
    const mine = store[kind][k], p = `${kind}/${k}`;
    const best = !r ? mine : !mine ? r : kind === "hints" ? core.joinHints(mine, r) : r.t > mine.t ? r : mine;   // hints written in both are both kept
    if (best !== mine) { take(p, () => { store[kind][k] = best; }); if (best !== r) store.dirty[p] = 1; }
  }
  if (s.meta?.t > store.meta.t) take("meta", () => { store.meta = s.meta; });
  if (!s.unmerged) delete store.unmerged;
  return took;
}
function save() {
  const took = adopt();
  try { const text = JSON.stringify(store); localStorage.setItem(KEY, text); known = text; }
  catch { toast("This device couldn't save your progress. Free some space, or check that the browser allows storage."); }
  // Another tab joined a sync link or erased, and this save was the first to find out: its copy is now this page's,
  // and the page starts again on it (what the page was in the middle of belongs to the old one).
  if (took === "code") location.reload();
}

// What this device shows, apart from progress: kept on its own so that erasing progress or joining another
// device's sync link leaves it alone. Not synced: each device chooses.
const SHOW = "flags-show";
let show = {};
try { show = JSON.parse(localStorage.getItem(SHOW)) || {}; } catch {}
if (show.footballer === true) show.footballer = "now";   // from before there were legends
// The footballer a country's card shows: the current player or the legend, as Settings says, or the other one
// where a country has only one.
function player(c) {
  if (!show.footballer || !c.fb) return null;
  const kind = c.fb[show.footballer] ? show.footballer : c.fb.now ? "now" : "legend";
  return { ...c.fb[kind], legend: kind === "legend", src: `players/${c.c}${kind === "legend" ? "-l" : ""}.jpg` };
}
// The photos aren't part of the site's offline copy (there are hundreds): with the setting on, fetch the chosen
// set quietly so the service worker keeps them, and they are there offline too.
function keepPhotos() {
  if (!show.footballer || !navigator.onLine || !navigator.serviceWorker?.controller) return;
  const urls = countries.map(player).filter((p) => p && p.img).map((p) => p.src);
  let i = 0;
  const next = () => { if (i < urls.length) fetch(urls[i++]).catch(() => {}).finally(next); };
  for (let n = 0; n < 3; n++) next();
}
(window.requestIdleCallback || setTimeout)(keepPhotos, { timeout: 4000 });

// ---- Christmas Day ----
// On 25 December (by this device's calendar) the page dresses up (Seb, 25 Dec 2026: "fun and cute and smart"):
// pine, berry and gold for the colours, lights along the top, snow, a hat on the mark. Then the parts that
// belong to this site and no other: a flag that was got right gets a Santa hat; the map carries a gift tag with
// "Merry Christmas" in the country's language, and a tap on the card shows it in its own script, with a line
// on Christmas there for the countries that have one (tools/xmas.json, checked against the web); and every
// flag got right today is hung on a tree, which is shown when the day's session is done.
// Nothing is added to a question: the hat, the tag and the tree only ever show a flag that has been answered.
// ?xmas on the address shows it on any other day; Settings can switch it off on the day (kept in `show`).
const XMAS = new URLSearchParams(location.search).has("xmas");
function xmasDay() { const d = new Date(); return d.getMonth() === 11 && d.getDate() === 25; }
const festive = () => show.xmas !== false && (XMAS || xmasDay());
const HAT = '<svg class="hat" viewBox="0 0 40 36" aria-hidden="true"><path d="M6 27C7 13 17 3 27 4c6 1 9 7 8 13-2-4-6-5-9-3 3 5 4 9 4 13z" fill="#d42a22"/><path d="M26 14c3 5 4 9 4 13h-6c0-5 0-9 2-13z" fill="#b01e18"/><rect x="2.5" y="24.5" width="31" height="9" rx="4.5" fill="#fff" stroke="#d3dde6"/><circle cx="35" cy="18.5" r="4.5" fill="#fff" stroke="#d3dde6"/></svg>';
// The tree: the flags got right today (each country once), kept on the device so a reload doesn't strip it.
const TREE = KEY + "-tree";
let tree = [];
try {
  const t = JSON.parse(localStorage.getItem(TREE));
  if (t && t.y === new Date().getFullYear() && Array.isArray(t.codes)) tree = t.codes.filter((code) => byCode.has(code));
} catch {}
function hang(code) {
  if (!festive() || tree.includes(code)) return;
  tree.push(code);
  try { localStorage.setItem(TREE, JSON.stringify({ y: new Date().getFullYear(), codes: tree })); } catch {}
}
function unhang(code) {
  if (!tree.includes(code)) return;
  tree = tree.filter((x) => x !== code);
  try { localStorage.setItem(TREE, JSON.stringify({ y: new Date().getFullYear(), codes: tree })); } catch {}
}
// A triangle of baubles under a star: a flag on each bauble that has been earned, plain pine on the rest. The
// tree grows a row when it is full. Which bauble a flag hangs on is fixed for a tree of a given size, and
// scattered, so the flags are spread over the tree and stay put as more are added.
function xmasTree() {
  const codes = tree.slice(-36);
  let rows = 5;
  while ((rows * (rows + 1)) / 2 < codes.length) rows++;
  const slots = (rows * (rows + 1)) / 2;
  const spread = [...Array(slots).keys()].sort((a, b) => (Math.imul(a + 1, 2654435761) >>> 0) - (Math.imul(b + 1, 2654435761) >>> 0));
  const at = new Map(codes.map((code, i) => [spread[i], [code, i]]));
  const box = el("span", "xtree", el("span", "xstar"));
  box.style.setProperty("--rows", rows);
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", `A Christmas tree hung with the ${plural(codes.length, "flag")} you got right today`);
  for (let r = 1, n = 0; r <= rows; r++) {
    const row = el("span", "xrow");
    for (let k = 0; k < r; k++, n++) {
      const b = el("i", "xb");
      if (at.has(n)) { b.classList.add("on"); b.style.backgroundImage = `url(flags/${at.get(n)[0]}.svg)`; b.style.setProperty("--i", at.get(n)[1]); }
      row.append(b);
    }
    box.append(row);
  }
  box.append(el("span", "xtrunk"));
  return box;
}
// Puts the page's Christmas clothes on or off: called on every draw, so it follows the clock and the setting.
function dress() {
  const on = festive();
  document.documentElement.classList.toggle("xmas", on);
  for (const m of document.querySelectorAll('meta[name="theme-color"]')) {
    m.dataset.plain ||= m.content;
    m.content = !on ? m.dataset.plain : m.media.includes("dark") ? "#08140f" : "#edf2ef";
  }
  if (!on || $("snow")) return;
  const snow = el("div"), lights = el("div");
  snow.id = "snow"; lights.id = "lights";
  snow.setAttribute("aria-hidden", "true"); lights.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 26; i++) {   // each flake has its own place, size, speed and sway; style.css does the falling
    const f = el("i"), r = Math.random;
    f.style.cssText = `--x:${(r() * 100).toFixed(1)}%;--s:${(4 + r() * 5).toFixed(1)}px;--t:${(9 + r() * 10).toFixed(1)}s;--w:-${(r() * 19).toFixed(1)}s;--dx:${(r() * 80 - 40).toFixed(0)}px`;
    snow.append(f);
  }
  document.body.append(lights, snow);
  document.querySelector(".mark").insertAdjacentHTML("beforeend", HAT);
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
// Paraguay's flag is not the same on both sides: the arms on the front, the treasury's seal (a lion, "Paz y
// Justicia") on the back. A question shows one or the other by chance, and only once it is answered can the flag
// be turned over, or the other side would be there to check against (Seb, 1 Jan 2027). flags/back/<cc>.svg.
const BACK = new Set(["py"]);
// Which side of `code` this card shows: chosen once, so it is the same however often the card is drawn again.
const backOf = (cur, code) => BACK.has(code) && ((cur.sides ??= {})[code] ??= Math.random() < 0.5);
// The button that turns a flag over, for the corner of its stage; nothing for a flag with one face.
function flipper(img, code) {
  if (!BACK.has(code)) return null;
  new Image().src = `flags/back/${code}.svg`;   // fetched now, so that it turns without a blank
  const b = button("flip", null, () => {
    const to = img.src.includes("/back/") ? `flags/${code}.svg` : `flags/back/${code}.svg`;
    const swap = () => { img.src = to; say(); };
    if (!img.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return swap();
    img.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: 130, easing: "ease-in" }).onfinish = () => {
      swap(); img.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 130, easing: "ease-out" });
    };
  });
  const say = () => { const back = img.src.includes("/back/"); b.textContent = back ? "Back · flip" : "Front · flip"; b.setAttribute("aria-label", back ? "This is the back. Show the front" : "This is the front. Show the back"); };
  say();
  img.classList.add("turns"); img.onclick = () => b.click();
  return b;
}
function flag(code, h, alt = "", back = false) {
  const i = el("img", "flag");
  i.src = back && BACK.has(code) ? `flags/back/${code}.svg` : `flags/${code}.svg`; i.alt = alt; i.draggable = false; i.decoding = "async";
  i.style.setProperty("--ar", byCode.get(code).ar);
  i.style.setProperty("--h", h + "px");
  return i;
}
// The same for a question. Eight flags have the country's name written on them, which would give it away, so there the
// writing is random letters, new ones each time: it can be seen that there is writing, and the answer shows what
// it says (Seb, 28 Dec 2026). The flags without it, and where the letters stand, are tools/garble.mjs's.
function questionFlag(code, h, alt = "", back = false) {
  const g = garble[code], i = flag(code, h, alt, back);
  if (!g || (back && BACK.has(code))) return i;   // the back of Paraguay's doesn't name it
  const real = i.getAttribute("src");
  i.removeAttribute("src");
  const any = (s) => s[Math.floor(Math.random() * s.length)], plain = `flags/plain/${code}.svg`;
  const letters = g.letters.map(([x, y, turn, high, wide], index) => {
    if (g.glyphs) {
      // Move an original outlined letter to this position on the curved band.
      const j = any(g.letters.map((_, k) => k).filter(k => k !== index));
      const [sx, sy, angle] = g.letters[j];
      return `<g transform="translate(${x} ${y}) rotate(${turn - angle}) translate(${-sx} ${-sy})">${g.glyphs[j]}</g>`;
    }
    const text = g.arabic ? Array.from({ length: Math.max(2, Math.min(5, Math.round((wide / high) * 1.6))) }, () => any("بتثجحسشصطعفقكلمنهي")).join("") : any(wide < high * 0.4 ? "IJ" : "ABCDEFGHKLNOPRSTUVXYZ");
    const size = g.arabic ? high * 0.95 : high / 0.72;
    return `<text transform="translate(${x} ${y}) rotate(${turn})" y="${(g.arabic ? high * 0.22 : high / 2).toFixed(2)}" font-size="${size.toFixed(2)}"${wide < high * 0.4 ? "" : ` textLength="${wide}" lengthAdjust="spacingAndGlyphs"`}>${text}</text>`;
  }).join("");
  fetch(plain).then((r) => (r.ok ? r.text() : Promise.reject())).then((svg) => {
    const at = svg.lastIndexOf("</svg>");
    const made = svg.slice(0, at) + `<g fill="${g.fill}" text-anchor="middle" font-family="Arial, Roboto, Helvetica, sans-serif" font-weight="${g.bold ? 700 : 400}">${letters}</g></svg>`;
    i.onerror = () => { i.onerror = null; i.src = g.glyphs ? plain : real; };
    i.src = "data:image/svg+xml," + encodeURIComponent(made);   // not a blob: the copy that is zoomed needs it again
  }).catch(() => { i.src = g.glyphs ? plain : real; });
  return i;
}
// Holding a finger on a flag (or a right click) opens the browser's picture menu, which shows the file's name, "ni.svg", and
// offers to look the picture up: the answer. So there is no such menu in a question, but for the answer box, to paste.
// The flags there also let touches through (style.css), so nothing under the finger is a picture (Seb, 28 Dec 2026).
document.addEventListener("contextmenu", (e) => { if (e.target.closest?.(".ask") && !e.target.closest("input")) e.preventDefault(); });
// Two fingers on a flag in a session zoom it, to study an emblem, and once it is big one finger moves it; let go and it
// slides back to its place. It is a copy laid over the page, so nothing under it moves. The browser's own zoom is off
// there, because it moves the whole page about and the layout with it (Seb, 28 Dec 2026: "I want to be able to zoom").
{
  let z = null;   // { real, copy, shade, left, top, s, x, y, mx, my, d }: the flag, its place on the page, how big and how far from it
  const hold = (t) => {   // where the fingers are now: the next move is measured from here
    z.mx = t.length > 1 ? (t[0].clientX + t[1].clientX) / 2 : t[0].clientX; z.my = t.length > 1 ? (t[0].clientY + t[1].clientY) / 2 : t[0].clientY;
    z.d = t.length > 1 ? Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) : 0;
  };
  const show = () => { z.copy.style.transform = `translate(${z.x}px, ${z.y}px) scale(${z.s})`; z.shade.style.opacity = Math.min(1, (z.s - 1) * 0.8); };
  document.addEventListener("touchstart", (e) => {
    if (z) { e.preventDefault(); hold(e.touches); return; }
    if (e.touches.length !== 2 || !document.body.classList.contains("learning")) return;
    const [a, b] = e.touches;
    if ([a, b].some((t) => t.target.closest?.(".infocard, dialog, input"))) return;   // the map there has its own
    const at = document.elementFromPoint((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
    const real = [at, a.target, b.target].map((n) => n?.closest?.(".choice")?.querySelector(".flag")).find(Boolean) || document.querySelector(".stage .flag");
    if (!real?.currentSrc) return;
    e.preventDefault();
    const r = real.getBoundingClientRect(), copy = el("img", "zoomed"), shade = el("div", "zoomshade");
    copy.src = real.currentSrc; copy.alt = "";
    copy.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
    document.body.append(shade, copy);
    z = { real, copy, shade, left: r.left, top: r.top, s: 1, x: 0, y: 0 };
    copy.decode().catch(() => {}).then(() => { if (copy.isConnected) real.style.visibility = "hidden"; });
    hold(e.touches);
  }, { passive: false });
  document.addEventListener("touchmove", (e) => {
    if (!z) return;
    e.preventDefault();
    const { mx, my, d } = z; hold(e.touches);
    const s = d && z.d ? Math.max(1, Math.min(8, (z.s * z.d) / d)) : z.s, k = s / z.s;
    // What was between the fingers stays between them.
    z.x = z.mx - z.left - (mx - z.left - z.x) * k; z.y = z.my - z.top - (my - z.top - z.y) * k; z.s = s;
    show();
  }, { passive: false });
  const end = (e) => {
    if (!z) return;
    if (e.cancelable) e.preventDefault();   // no tap comes of it: a choice under a finger isn't picked
    if (e.touches.length) { hold(e.touches); return; }
    const { real, copy, shade } = z; z = null;
    copy.classList.add("back"); shade.classList.add("back"); copy.style.transform = "none"; shade.style.opacity = 0;
    setTimeout(() => { real.style.visibility = ""; copy.remove(); shade.remove(); }, 200);
  };
  document.addEventListener("touchend", end, { passive: false }); document.addEventListener("touchcancel", end);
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
const VIEWS = ["today", "learn", "map", "flags", "progress", "settings"];
let view = "today";
let session = null;      // while learning: { ahead, last, cur }
let reloadWhenIdle = false;

function route() {
  // Back, or a link, leaves whatever was open over the page: a flag's box used to stay there on top of Today.
  for (const d of document.querySelectorAll("dialog[open]")) d.close();
  confirmErase = false;   // "Erase everything" isn't left armed for the next visit to Settings
  // A sync link opened in a tab that already has the site only changes the address: take the code from it here.
  const given = /^#sync=([a-z2-9]{32})$/.exec(location.hash);
  if (given) { history.replaceState(null, "", location.pathname + "#today"); useCode(given[1]); }
  const shared = /^#hint=([a-z]{2})(?:\/(.+))?$/.exec(location.hash);
  if (shared) {
    history.replaceState(null, "", location.pathname + location.search + "#settings");
    view = "settings"; session = null; render();
    if (!shared[2] && byCode.has(shared[1])) return editHint(shared[1], render);
    let text = "";
    try { text = decodeURIComponent(shared[2]).replace(/\s+/g, " ").trim(); } catch {}
    if (byCode.has(shared[1]) && text && text.length <= core.HINT_MAX) editHint(shared[1], render, text);
    else toast("This hint link is invalid.");
    return;
  }
  const h = location.hash.slice(1);
  view = VIEWS.includes(h) ? h : "today";
  if (view === "learn") session = session || { ahead: false, last: null, cur: null, done: 0 };
  else session = null;
  if (reloadWhenIdle && view !== "learn") { location.reload(); return; }
  render();
  window.scrollTo(0, 0);
}
let drawn = null;   // the view that is on the page now
function render() {
  cancelSpeech?.();
  clearTimeout(waking);
  dress();
  document.body.classList.toggle("learning", view === "learn");
  document.body.classList.toggle("mapping", view === "map");
  for (const a of $("nav").children) {
    a.classList.toggle("on", a.hash === "#" + view);
    if (a.hash === "#" + view) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  const main = $("main"), held = drawn === view && main.contains(document.activeElement) ? focusKey(document.activeElement) : "";
  main.replaceChildren(...{ today: viewToday, learn: viewLearn, map: viewMap, flags: viewFlags, progress: viewProgress, settings: viewSettings }[view]());
  drawn = view;
  // The card had no size until now, so what it shows is fitted to it here.
  if (view === "learn") { main.querySelector(".infocard")?.settle?.(); focusMain(); }
  else if (held) refocus(main, held);
  wake();
}
// Drawing a view again replaces the control that was just used, and the keyboard was left on nothing: the next Tab
// started from the top of the page. So the new copy of it is found, by its id, its label or its words, and focused.
// Only where something in the view had the focus, and the ring only shows for someone who is using a keyboard.
const focusKey = (e) => e.dataset.stay || e.id || e.getAttribute("aria-label") || e.textContent;
function refocus(main, key) {
  // Never the button that erases everything: Enter held down on "Erase all progress" would go on to press it.
  const to = [...main.querySelectorAll("a, button, input, select, summary")].find((e) => focusKey(e) === key && !e.matches(".danger"));
  to?.focus({ preventScroll: true, focusVisible: byKeys });
}

// Today and "A short break" say how long until the next flag comes back. They were drawn once and left, so half an
// hour later the break still said "10 min", and Today stayed on yesterday past 4 in the morning. One timer keeps the
// words right minute by minute, and draws the view again when a flag falls due or the app's day ends.
let waking;
const resting = () => view === "learn" && !session?.cur;   // nothing is due: viewRest is showing
function wait(due) { const s = el("span", "wait", span(due - Date.now())); s.dataset.until = due; return s; }
function wake() {
  clearTimeout(waking);
  if (view !== "today" && !resting()) return;
  const now = Date.now(), at = Math.min(core.dayEnd(now), core.today(store, now).later[0]?.[1] ?? Infinity);
  const words = $("main").querySelectorAll(".wait");
  waking = setTimeout(() => {
    if (Date.now() >= at) return render();
    for (const w of words) w.textContent = span(w.dataset.until - Date.now());   // only the words: drawing the card again would move it
    wake();
  }, Math.min(at - now + 50, words.length ? 20e3 : Infinity, 2 ** 31 - 1));
}

// A box is open over the page, perhaps with a hint half written in it: not the moment to load a new version. If one
// is waiting, it is loaded when the last box closes (in a session, when that is left: see route).
const busyTyping = () => !!document.querySelector("dialog[open]");
for (const d of document.querySelectorAll("dialog")) d.addEventListener("close", () => { if (reloadWhenIdle && view !== "learn" && !busyTyping()) location.reload(); });

// Where the keyboard should be after a card is drawn: in the answer box always (on a phone that is what brings
// the keyboard up); on the main button only for someone who is using a real keyboard, so that Enter moves on.
// After a tap or a click the button is left alone: focusing it draws a focus ring that nobody asked for.
let byKeys = false;
addEventListener("keydown", () => { byKeys = true; }, true);
addEventListener("pointerdown", () => { byKeys = false; }, true);
function focusMain() {
  const t = $("main").querySelector("[data-focus]");
  if (t && (t.tagName === "INPUT" || (byKeys && !matchMedia("(pointer: coarse)").matches))) t.focus({ preventScroll: true });
  // On a phone on its side the page is longer than the screen, and the answer box could be below it. (Upright, the
  // session is pinned to the screen and must not be scrolled.)
  if (t?.tagName === "INPUT" && innerWidth > 599 && t.getBoundingClientRect().bottom > innerHeight) t.scrollIntoView({ block: "end" });
}

// ---- Today ----
function viewToday() {
  const now = Date.now(), q = core.today(store, now), sum = core.summary(store, now), days = core.streak(store, now);
  const out = [], jolly = festive(), eyebrow = () => el("p", "eyebrow", jolly ? "Christmas Day" : "Today");
  const hero = el("section", "hero");
  if (q.left) {
    const bits = [
      q.learning.length + q.reviews.length && plural(q.learning.length + q.reviews.length, "review"),
      q.fresh.length && (jolly ? plural(q.fresh.length, "new flag to unwrap", "new flags to unwrap") : plural(q.fresh.length, "new flag")),
      q.reverse.length && `${q.reverse.length} new the other way round`,
    ].filter(Boolean);
    if (bits.length === 1) bits[0] = bits[0].replace(/^\d+ /, "");   // the big number already says how many
    hero.append(eyebrow(), el("p", "count", String(q.left)), el("p", "lede", bits.join(", ")),
      link("btn primary", sum.started ? "Start" : "Learn the first flags", "#learn"));
  } else if (q.later.length) {
    hero.append(eyebrow(), el("p", "count small", "Nearly done"),
      el("p", "lede", `${plural(q.later.length, "flag")} you met or missed today ${q.later.length === 1 ? "comes" : "come"} back in `, wait(q.later[0][1]), "."),
      link("btn primary", "Do them now", "#learn"));
  } else {
    hero.append(eyebrow(), ...(jolly && tree.length ? [el("div", "treebox", xmasTree())] : []), el("p", "count small", jolly ? "All wrapped up" : "Done for today"),
      el("p", "lede", (jolly && tree.length ? `${plural(tree.length, "flag")} on the tree: each one you got right today. ` : "") + comeBack(now, "Next reviews ", "New flags tomorrow, next reviews ") + "."));
    if (sum.started < countries.length) hero.append(button("btn", "Learn 5 more flags", () => { more(5); location.hash = "#learn"; }));
  }
  out.push(hero);

  const stats = el("section", "tiles",
    tile(String(days), days === 1 ? "day in a row" : "days in a row"),
    tile(`${sum.started}`, `of ${countries.length} flags met`),
    tile(`${sum.both}`, "known both ways"));
  out.push(stats);
  if (jolly) {
    // Santa has been to all of them; how many would this learner know? (Flag to name, learnt.)
    const known = sum.f.young + sum.f.mature, all = countries.length;
    out.push(el("p", "santa", `Santa called at all ${all} countries last night. ` + (known >= all ? "You know every one of their flags." : known ? `You would know the flag of ${known} of them.` : "Their flags are yours to learn.")));
  }

  if (!sum.started) {
    out.push(el("section", "note",
      el("h2", null, "How this works"),
      el("p", null, "Each day you meet about ten new flags and review the ones that are due. You type the country for a flag; later, once that sticks, you pick the flag for a country."),
      el("p", null, "Flags you get right come back after longer and longer gaps. Flags you miss come back the same day. Look-alikes are taught side by side."),
      el("p", null, "A few minutes every day beats a long session once a week.")));
  }
  if (DB && (sync$.failed || !navigator.onLine)) out.push(el("p", "syncline", syncText()));
  if (TEST) out.push(el("p", "syncline", "Test mode: nothing here counts. Leave it in Settings."));
  return out;
}
function link(cls, text, href) { const a = el("a", cls, text); a.href = href; return a; }
function tile(big, small) { return el("div", "tile", el("b", null, big), el("span", null, small)); }
// When there is next something to do, after a lead-in: "tomorrow", or "in 3 days" when nothing is due tomorrow
// (it used to say tomorrow whatever the truth). `fresh` is the lead-in for when only new flags come tomorrow.
function comeBack(now, lead, fresh) {
  const t = core.today(store, core.dayEnd(now)), wait = core.daysToReview(store, now);
  if (t.reviews.length + t.learning.length || wait === null || wait <= 1) return lead + "tomorrow";
  if (t.left) return fresh ? fresh + `in ${wait} days` : lead + "tomorrow";
  return lead + `in ${wait} days`;
}
// Raise today's allowance of new flags.
function more(n) {
  const now = Date.now(), k = core.dayKey(now), d = store.days[k] || { n: 0, c: 0, x: 0 };
  store.days[k] = { ...d, x: core.moreToday(store, now, n), t: now };   // n more than have been met today, whatever the allowance was
  store.dirty["days/" + k] = 1;
  save(); pushSoon();
}

// ---- The learning session ----
// Every card has the same parts in the same places, so nothing jumps from one to the next: a strip across the
// top that says what this is (and, after the answer, how it went), the stage (the flag, or the name when it is
// the flag being asked for), the working area, and two equal buttons with the main one on the right.
const TICK = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/></svg>';
const stage = (...kids) => el("div", "stage", kids);
// The stage told its flag's shape, so style.css can stand every flag at the same place in it.
const shaped = (box, code) => { box.style.setProperty("--ar", byCode.get(code).ar); return box; };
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
    box.append(strip("", "A short break"), body(stage(el("p", "bignum", wait(q.later[0][1]))),
      el("p", "tell", `${plural(q.later.length, "flag")} from this session ${q.later.length === 1 ? "comes" : "come"} back then. A short gap before seeing them again is what makes them stick.`)),
      foot(pair(link("btn", "Finish for now", "#today"), go)));
  } else {
    const day = store.days[core.dayKey(now)], back = link("btn primary", "Back to Today", "#today");
    back.dataset.focus = "";
    const hung = festive() && tree.length > 0;   // Christmas Day: the flags got right today, on a tree
    const done = strip("good", festive() ? "All wrapped up" : "Done for today");
    done.insertAdjacentHTML("afterbegin", TICK);
    box.append(done, body(stage(hung ? xmasTree() : el("p", "bignum", day?.n ? `${day.c} of ${day.n}` : "0")),
      el("p", "tell", hung ? `${day?.n ? `${day.c} of ${day.n} right today` : "Nothing is due"}, and ${plural(tree.length, "flag")} on the tree. ${comeBack(Date.now(), "Come back ")} for the next ones.`
        : day?.n ? `right today. ${comeBack(Date.now(), "Come back ")} for the next ones.` : "Nothing is due.")), foot(back));
  }
  return [box];
}

// Only listen on a tap. A late result must never overwrite typing or reach another card.
const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
let cancelSpeech = null;
addEventListener("pagehide", () => cancelSpeech?.());
document.addEventListener("visibilitychange", () => { if (document.hidden) cancelSpeech?.(); });

function speechButton(input, top, go, label, resetPrompt) {
  const mic = button("btn mic", null, listen);
  mic.dataset.focus = "";
  mic.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4M9 22h6"/></svg>';
  function listening(on) {
    mic.title = on ? "Cancel listening" : "Speak the country";
    mic.setAttribute("aria-label", mic.title);
    mic.classList.toggle("primary", on);
    go.disabled = on;
  }
  listening(false);
  function listen() {
    if (cancelSpeech) return cancelSpeech();

    const retry = "Didn't catch that. Try again or type.";
    let recognition;
    function finish(message) {
      if (cancelSpeech !== cancel) return;
      cancelSpeech = null;
      listening(false);
      if (!message) return resetPrompt();
      top.textContent = message;
      top.classList.add("says");
    }
    function cancel() {
      finish();
      recognition.abort();
    }
    cancelSpeech = cancel;
    listening(true);
    top.textContent = "Starting microphone…";
    try {
      recognition = new Speech();
      recognition.lang = navigator.language.startsWith("en") ? navigator.language : "en-GB";
      recognition.onaudiostart = () => {
        if (cancelSpeech === cancel) top.textContent = "Listening… Say the country.";
      };
      recognition.onresult = (event) => {
        if (cancelSpeech !== cancel) return;
        const name = event.results[0][0].transcript.trim().replace(/[.!?]+$/, "");
        if (!name) return finish(retry);
        input.value = name;
        label();
        finish("Check the name or tap the mic to retry.");
      };
      recognition.onerror = ({ error }) => {
        if (cancelSpeech !== cancel) return;
        if (["network", "service-not-allowed", "language-not-supported"].includes(error)) {
          input.focus();
          input.select();
          finish(/Windows/.test(navigator.userAgent)
            ? "Speech unavailable. Press Windows + H to dictate."
            : "Speech unavailable. Try keyboard dictation.");
          return;
        }
        finish(error === "not-allowed" ? "Allow microphone access or type." :
          error === "audio-capture" ? "Check your microphone or type." : retry);
      };
      recognition.onend = () => finish(retry);
      recognition.start();
    } catch {
      finish("Voice unavailable. Please type.");
    }
  }
  return mic;
}

// A flag is showing: type or speak the country.
function askName(cur) {
  const form = el("form", "ask typed");
  const input = el("input");
  input.id = "answer"; input.type = "text"; input.autocomplete = "off"; input.spellcheck = false;
  input.setAttribute("autocapitalize", "words"); input.setAttribute("autocorrect", "off"); input.enterKeyHint = "done";
  const voice = show.voice && Speech;
  input.setAttribute("aria-label", "Country"); input.placeholder = voice ? "Tap mic or type" : "Type the country";
  if (!voice) input.dataset.focus = "";
  input.value = cur.typed || "";
  // "Which Congo?" and the like take the strip's place at the top, so nothing under it moves.
  const title = !cur.fresh ? "Which country?" : festive() ? "A new flag to unwrap: have a guess" : "New flag: have a guess";
  const top = strip(cur.hint ? "says" : "", cur.hint || title);
  top.setAttribute("aria-live", "polite");
  // One button beside the box, so the flag can have the room a second row would take: "Don't know" until something
  // is typed, then "Check".
  const go = button("btn", null, () => { if (input.value.trim()) form.requestSubmit(); else mark(cur, false, { typed: "" }); });
  const label = () => { const has = !!input.value.trim(); go.textContent = has ? "Check" : "Don't know"; go.classList.toggle("primary", has); };
  const mic = voice ? speechButton(input, top, go, label, resetPrompt) : null;
  function resetPrompt() {
    top.textContent = cur.hint || title;
    top.classList.toggle("says", !!cur.hint);
  }
  input.oninput = () => {
    cancelSpeech?.();
    resetPrompt();
    label();
  };
  label();
  form.onsubmit = (e) => {
    e.preventDefault();
    if (cancelSpeech) return;
    const v = core.judge(input.value, cur.code);
    if (v.ask) {
      cur.hint = v.ask; cur.typed = input.value;
      top.textContent = v.ask; top.classList.add("says");
      (mic || input).focus();
      return;
    }
    mark(cur, v.ok, { other: v.other, spelt: v.spelt, typed: input.value.trim() });
  };
  form.append(
    top,
    body(shaped(stage(questionFlag(cur.code, 400, "", backOf(cur, cur.code))), cur.code)),
    foot(el("div", voice ? "answerrow voice" : "answerrow", mic, input, go)));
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
      foot(show));
  }
  const grid = el("div", "choices");
  cur.options.forEach((code, i) => {
    const b = button("choice", null, () => mark(cur, code === cur.code, { other: code === cur.code ? undefined : code }));
    b.append(questionFlag(code, 96, "", backOf(cur, code)), el("kbd", null, String(i + 1)));
    b.setAttribute("aria-label", `Flag ${i + 1}`);
    grid.append(b);
  });
  return el("div", "ask", strip("", "Which is the flag of"), body(el("h1", "name", name), grid));
}

function mark(cur, ok, extra) {
  const now = Date.now();
  Object.assign(cur, extra, { ok, phase: "done", before: core.answer(store, cur.id, ok, now), at: now });
  if (ok) hang(cur.code);
  session.done = (session.done || 0) + 1;
  save(); pushSoon();
  render();
}

// Where the country is: a map of its surroundings with the country lit up. Land is drawn flat, centred on the
// country (longitude squeezed by its latitude, so shapes look right where the country is).
// A country too small to see at that scale is drawn fatter (see paint) and has a lens in the corner: a round,
// magnified view of it. No rings (Seb, 21 Dec 2026: the outline is clear enough, zoom in or use a lens for the tiny).
// When `live`, two fingers zoom it and one drags it anywhere in the world (a mouse: wheel and drag), and a flick
// glides to a stop; a plain tap is left alone, so it still turns the card. Nothing is added to the screen for
// this. It is meant to feel like any map app (Seb: "just like google maps panning wise").
// It is painted on a canvas, afresh on every frame of a gesture: only the countries in view, at a grain to suit
// the zoom, which takes a few thousandths of a second. Two earlier ways, both 21 Dec 2026: an SVG whose window
// moved on each frame (every outline was redrawn each time: laggy), then an SVG picture three times the
// window's size that was slid about and redrawn only now and then (smooth until a redraw, and the redraw came
// just as a swipe was let go: a hitch every time). Painting every frame has no such moment.
// The outlines at a coarser grain, for when the map is zoomed out: points within `tol` degrees of the line
// between their neighbours are dropped, and pieces smaller than that are left out. Made once for each grain.
// Drawing every point of the whole world when a pixel is half a degree across is what made redraws slow.
// Made ahead, in a quiet moment after the page opens, so the first zoom out doesn't have to stop and make one.
(window.requestIdleCallback || setTimeout)(() => GRAINS.forEach(([, tol]) => grain(tol)));
// The worker that draws the map ahead of the page (see miniMap), shared by every map; null where the browser can't.
let mapWorker = null, mapWorkerDead = false, mapIds = 0;
const mapHandlers = new Map();   // each map's id -> what to do with a picture that comes back for it
function sheets() {
  if (mapWorkerDead || typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined" || !OffscreenCanvas.prototype.transferToImageBitmap) return null;
  if (!mapWorker) {
    try {
      mapWorker = new Worker(new URL("./map-worker.js", import.meta.url), { type: "module" });
      mapWorker.onmessage = ({ data }) => { const to = mapHandlers.get(data.id); if (to) to(data); else data.bitmap?.close(); };
      mapWorker.onerror = () => { mapWorkerDead = true; mapWorker = null; for (const to of [...mapHandlers.values()]) to({ dead: true }); };
    } catch { mapWorkerDead = true; return null; }
  }
  return mapWorker;
}
// The maps that can be dragged. One whose card has left the page is let go of when the next is made: the sheets
// it holds are some 20 MB a map on a phone, and kept for good they would fill its memory in a long session.
const liveMaps = new Set();   // each { gone(), drop(), release() }
const sweepMaps = () => { for (const m of liveMaps) if (m.gone()) { m.drop(); liveMaps.delete(m); } };
// A press can end without the map being told when the window is left for another (alt-tab with the button down).
// Not while the page is being built: a map is made before it is put on the page. A moment later the new ones are
// on it and the old ones are off. (A map whose side of the card was never shown was never let go: 154 of them
// after 155 cards with the footballer first.)
let sweeping = 0;
const sweepSoon = () => { clearTimeout(sweeping); sweeping = setTimeout(sweepMaps, 0); };
window.addEventListener("blur", () => { sweepMaps(); for (const m of liveMaps) m.release(); });
// A canvas doesn't follow the stylesheet: when the phone goes dark or light the map is painted again in the new colours.
window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", () => { sweepMaps(); for (const m of document.querySelectorAll(".map")) m.recolor?.(); });
// The Map page uses it too, for a region at a time (see viewMap): `region` is then { has(code), fit(W, H), over(ctx, at), tap(x, y, code) }.
function miniMap(c, live, region) {
  let h = c.mv[2];
  const [lon0, lat0, , lens] = c.mv, SETUP = { lon0, lat0, flat: !!region, own: c.c, here: region?.codes || null };
  // The shapes to draw and how (map-draw.js, which the worker that draws ahead uses too): k is how much east-west
  // is squeezed, HALF half the world's width in drawn units, Y where a latitude falls.
  const sc = scene(SETUP), { k, HALF, Y, build } = sc;
  // It starts no wider than once round the world: Russia's and Canada's maps would otherwise open on three of them.
  if (!region) h = Math.min(h, (2 * HALF) / ASPECT);
  const tone = {};
  const tones = (node) => {   // the page's colours, which a canvas can't take from the stylesheet itself
    const css = getComputedStyle(node), get = (name) => css.getPropertyValue(name).trim();
    const rgb = (hex) => (/^#[0-9a-f]{6}$/i.test(hex) ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) : null);
    const muted = rgb(get("--muted")), well = rgb(get("--well"));
    tone.well = get("--well"); tone.here = get(region ? "--region" : "--signal"); tone.ink = get("--ink"); tone.mark = get("--mark"); tone.edge = get("--edge");
    tone.land = muted && well ? `rgb(${muted.map((m, i) => Math.round(m * 0.34 + well[i] * 0.66)).join(",")})` : get("--muted");
  };
  const fit = (canvas) => {   // as many dots as the screen has, so it is sharp
    const d = window.devicePixelRatio || 1, w = Math.round(canvas.clientWidth * d), t = Math.round(canvas.clientHeight * d);
    if (!w || !t) return false;
    if (canvas.width !== w || canvas.height !== t) { canvas.width = w; canvas.height = t; }
    return true;
  };
  const paint = (canvas, v, dot, seenPx) => {
    const W = canvas.width, H = canvas.height;
    if (!W || !H) return;
    const ctx = canvas.getContext("2d"), s = Math.max(W / (v.h * ASPECT), H / v.h);
    const px = (window.devicePixelRatio || 1) / s;   // one screen pixel, in drawn units
    draw(ctx, sc, { v, s, W, H, px, tone, seenPx, tall: v.h });
    if (region) region.over(ctx, { v, s, W, H, d: window.devicePixelRatio || 1, tone, build, round: 2 * HALF });
    if (dot) { ctx.fillStyle = tone.mark; ctx.beginPath(); ctx.arc(0, 0, 4.5 * px, 0, 2 * Math.PI); ctx.fill(); }
  };
  const box = el("span", "map");
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", `Map: ${c.n} is in ${c.s}`);
  const view = { x: 0, y: 0, h }, canvas = document.createElement("canvas"), dot = !region && !world.shapes[c.c];
  const home = { y: 0, h };   // where the map starts: it can always be dragged back to there
  box.append(canvas);
  let glass = null, glassCanvas = null, glassView = null;
  if (lens) {
    glassView = { x: (lens[0] - lon0) * k, y: Y(lens[1]), h: lens[2] };
    glass = el("span", "lens"); glassCanvas = document.createElement("canvas");
    glass.append(glassCanvas); box.append(glass);
  }
  const show = () => {
    if (!fit(canvas)) return;   // not on the page, or the card is turned over
    mounted = true;
    tones(box);
    if (region) { const f = region.fit(box.clientWidth, box.clientHeight); if (f) { h = view.h = home.h = f.h; view.x = f.x; view.y = home.y = f.y; } }
    paint(canvas, view, dot);
    if (glass && fit(glassCanvas)) paint(glassCanvas, glassView, false, 3);
    ahead?.();
  };
  let ahead = null, mounted = false;   // ahead: for a map that can be dragged, starts the drawing ahead (below)
  const watch = new ResizeObserver(show);
  watch.observe(box);
  box.redraw = () => { if (canvas.width && canvas.isConnected) paint(canvas, view, dot); };
  box.recolor = () => {   // in the page's new colours
    if (!canvas.isConnected || !canvas.width) return;
    tones(box); paint(canvas, view, dot);
    if (glass && glassCanvas.width) paint(glassCanvas, glassView, false, 3);
    ahead?.();
  };
  if (!live) return box;

  box.classList.add("live");
  const near = () => (region ? h / 14 : lens ? Math.min(h / 8, lens[2] * 1.5) : h / 8);   // the closest zoom in
  const clamp = () => {   // the window stays on the world north and south; east and west it goes round
    const far = Math.max(h, Y(SOUTH) - Y(NORTH));   // the furthest zoom out: the whole world's height
    view.h = Math.min(far, Math.max(near(), view.h));
    view.x = ((((view.x + HALF) % (2 * HALF)) + 2 * HALF) % (2 * HALF)) - HALF;   // the same place, counted from the nearest copy
    // North and south it stops at the world's edge, or at the edge of where it started if that was past it: a
    // country far north or south starts in the middle of its map with some of the window off the world, and
    // holding it to the world made the first touch a jump (Seb, 1 Jan 2027).
    const top = Math.min(Y(NORTH), home.y - home.h / 2) + view.h / 2, bottom = Math.max(Y(SOUTH), home.y + home.h / 2) - view.h / 2;
    view.y = top > bottom ? (top + bottom) / 2 : Math.min(bottom, Math.max(top, view.y));
  };
  // Dragging must never wait for drawing. Painting the land afresh on every frame, which is how this was done,
  // takes 4 to 20 thousandths of a second of the browser's time a frame and up to 90 for a country drawn fat, so a
  // long drag ran at some 15 frames a second (Seb, 1 Jan 2027: "make it super smooth"). Now a worker
  // (map-worker.js) paints a sheet: the land for twice the window's width and height round where the map is
  // looking. A frame only lays that picture down where it belongs, which costs next to nothing, and asks for a
  // new sheet when the window nears the edge of this one or the zoom has changed. Until the new one comes the old
  // is shown, moved and stretched, and where it doesn't reach, a small picture of the whole world made at the
  // start: soft for a moment, never blank and never a stall. This is how Google Maps does it.
  // With no worker (an old browser), or before the first sheet has come, a frame paints the land itself as before.
  sweepSoon();
  const id = ++mapIds;
  let worker = sheets(), sheet = null, base = null, pending = false, seq = 0, soon = 0, gone = false;
  const shut = () => { sheet?.bitmap.close(); base?.bitmap.close(); sheet = base = null; };
  liveMaps.add({
    gone: () => !canvas.isConnected,   // no longer on the page (looked at once the page has been built: see sweepSoon)
    drop: () => { gone = true; shut(); mapHandlers.delete(id); clearTimeout(soon); watch.disconnect(); },
    release: () => { fingers.clear(); trail = []; },
  });
  const scaleOf = (W, H) => Math.max(W / (view.h * ASPECT), H / view.h);
  const ask = (kind, v, s, W, H, px, tall) => worker.postMessage({ id, seq, kind, setup: SETUP, v, s, W, H, px, tone: { ...tone }, seenPx: SEEN, tall });
  const want = () => {
    const W = canvas.width, H = canvas.height, s = scaleOf(W, H), grow = Math.min(2, Math.sqrt(8e6 / (W * H)));   // no more than eight million pixels
    pending = true;
    ask("sheet", { x: view.x, y: view.y }, s, Math.round(W * grow), Math.round(H * grow), (window.devicePixelRatio || 1) / s, view.h);
  };
  const frame = () => {
    const W = canvas.width, H = canvas.height;
    if (!W || !H) return;
    const s = scaleOf(W, H), ROUND = 2 * HALF;
    let at = null;
    if (sheet) {
      const r = s / sheet.s, exact = Math.abs(r - 1) < 0.001, w = sheet.W * r, t = sheet.H * r;
      let dx = sheet.x - view.x; dx -= Math.round(dx / ROUND) * ROUND;   // the nearest way round to it
      let left = W / 2 + dx * s - w / 2, top = H / 2 + (sheet.y - view.y) * s - t / 2;
      if (exact) { left = Math.round(left); top = Math.round(top); }   // on whole pixels, so it is as sharp as it was painted
      // Room to move before a new one is wanted: a quarter of the window, or half of what this sheet has to spare
      // where that is less (a very big window's sheet is held to eight million pixels, and asked for a quarter
      // it could never have, the map asked for a new sheet on every frame for ever).
      const room = Math.max(0, Math.min(Math.min(W, H) / 4, (sheet.W - W) / 4, (sheet.H - H) / 4));
      at = { left, top, w, t, exact, covers: left <= 0 && top <= 0 && left + w >= W && top + t >= H, roomy: left <= -room && top <= -room && left + w >= W + room && top + t >= H + room };
    }
    if (!at || (!at.covers && !base)) paint(canvas, view, dot);   // nothing ready to lay down
    else {
      const ctx = canvas.getContext("2d");
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
      if (!at.covers) {
        // Only the part of the small picture that is in the window, which when zoomed right in is a few of its dots.
        const hw = W / 2 / s, hh = H / 2 / s, bw = base.W / base.s, bt = base.H / base.s, y0 = Math.max(base.y - bt / 2, view.y - hh), y1 = Math.min(base.y + bt / 2, view.y + hh);
        for (let n = Math.floor((view.x - hw + HALF) / ROUND); y1 > y0 && n <= Math.floor((view.x + hw + HALF) / ROUND); n++) {
          const left = base.x + n * ROUND - bw / 2, x0 = Math.max(left, view.x - hw), x1 = Math.min(left + bw, view.x + hw);
          if (x1 > x0) ctx.drawImage(base.bitmap, (x0 - left) * base.s, (y0 - base.y + bt / 2) * base.s, (x1 - x0) * base.s, (y1 - y0) * base.s, W / 2 + (x0 - view.x) * s, H / 2 + (y0 - view.y) * s, (x1 - x0) * s, (y1 - y0) * s);
        }
        ctx.clearRect(at.left, at.top, at.w, at.t);
      }
      ctx.drawImage(sheet.bitmap, at.left, at.top, at.w, at.t);
      ctx.setTransform(s, 0, 0, s, W / 2 - view.x * s, H / 2 - view.y * s);
      if (region) region.over(ctx, { v: view, s, W, H, d: window.devicePixelRatio || 1, tone, build, round: 2 * HALF });
      if (dot) { ctx.fillStyle = tone.mark; ctx.beginPath(); ctx.arc(0, 0, (4.5 * (window.devicePixelRatio || 1)) / s, 0, 2 * Math.PI); ctx.fill(); }
    }
    if (worker && mounted && !gone && !pending && !(at && at.exact && at.roomy)) want();   // mounted: not for a canvas that has yet to be given its size
  };
  if (worker) {
    mapHandlers.set(id, (m) => {
      if (m.dead) { worker = null; shut(); mapHandlers.delete(id); clearTimeout(soon); pending = false; if (canvas.isConnected) frame(); return; }   // the worker failed: the page paints
      if (gone || m.seq !== seq) { m.bitmap.close(); return; }   // asked for before the map changed size or colours: the one asked for since is still to come
      if (m.kind === "base") { base?.bitmap.close(); base = m; return; }
      sheet?.bitmap.close(); sheet = m; pending = false;
      later();
    });
    ahead = () => {   // the map has just been painted afresh, at a new size or in new colours: what was drawn ahead is no use
      // Nothing is asked for until the size has settled: a card changes size several times as it opens and as
      // the phone's keyboard slides away, and every size asked for is one the worker paints before the next.
      seq++; pending = true; shut();
      clearTimeout(soon);
      soon = setTimeout(() => {
        pending = false;
        if (gone || !worker || !canvas.isConnected || !canvas.width) return;
        const wide = 2 * HALF, tall = Y(SOUTH) - Y(NORTH), s = Math.min(2048 / wide, 2048 / tall);
        ask("base", { x: 0, y: (Y(NORTH) + Y(SOUTH)) / 2 }, s, Math.round(wide * s), Math.round(tall * s), 1 / s);
        want();
      }, 80);
    };
  }
  box.redraw = () => { if (canvas.width && canvas.isConnected) frame(); };
  const apply = () => {
    clamp(); frame();
    if (glass) glass.hidden = view.h < lens[2] * 2.5;   // zoomed in far enough to see it as big as the lens shows it
  };
  const scale = () => Math.min((view.h * ASPECT) / box.clientWidth, view.h / box.clientHeight);   // drawn units for each pixel
  const zoomAt = (px, py, factor) => {   // keeping the point under px, py where it is
    const r = box.getBoundingClientRect(), u = scale(), ox = (px - r.left - r.width / 2) * u, oy = (py - r.top - r.height / 2) * u;
    const before = view.h; view.h *= factor; clamp();
    const f = 1 - view.h / before; view.x += ox * f; view.y += oy * f;
  };
  const fingers = new Map();
  let moved = false, travel = 0, queued = 0, glide = 0, trail = [], shownAt = 0, frameMs = 1000 / 60;
  const later = () => {
    if (!queued) queued = requestAnimationFrame((now) => {
      queued = 0;
      if (now - shownAt > 3 && now - shownAt < 40) frameMs = now - shownAt;   // how long this screen's frames are (8ms at 120 a second)
      shownAt = now; apply();
    });
  };
  // Let go of a drag while still moving and the map carries on at that speed and slows to a stop, as maps do.
  // The glide has to pick up exactly where the drag left off: the frame after the last one the finger moved
  // in shows one frame's worth of glide, and so on, with no frame standing still and none making up for lost
  // time. Either shows as a small catch on letting go (Seb felt it, 21 Dec 2026). So it is timed from when the
  // drag was last painted, in whole frames, and not from when the lift happened to arrive.
  const fling = (vx, vy) => {   // px per ms
    const TAU = 400;
    const advance = (dt) => {
      if (!box.clientWidth) { vx = vy = 0; return; }   // the card was turned over mid-glide: stop where it is
      const f = Math.exp(-dt / TAU), u = scale();
      view.x -= vx * u * TAU * (1 - f); view.y -= vy * u * TAU * (1 - f); vx *= f; vy *= f;
      apply();
    };
    let last;
    if (queued) last = null;   // the finger's last movement is still to be painted, in the coming frame: the glide starts the frame after
    else if (performance.now() - shownAt > frameMs * 0.6) {   // that frame has gone by: this one is the glide's first
      advance(frameMs);
      last = shownAt + Math.max(1, Math.round((performance.now() - shownAt) / frameMs)) * frameMs;
    } else last = shownAt;     // painted in this very frame
    const step = (now) => {
      if (last !== null) advance(Math.max(0, Math.min(64, now - last)));
      last = now;
      glide = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(step) : 0;
    };
    glide = requestAnimationFrame(step);
  };
  box.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;   // only the main button drags
    if (!fingers.size) { moved = false; travel = 0; trail = []; }
    if (glide) { cancelAnimationFrame(glide); glide = 0; moved = true; }   // a touch on a gliding map stops it, and isn't a tap
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size > 1) moved = true;
  });
  box.addEventListener("pointermove", (e) => {
    const was = fingers.get(e.pointerId);
    if (!was) return;
    // A mouse button let go where the map couldn't see it (off the map before it had moved far enough to be a
    // drag, or outside the window) left the map thinking it was still held, and following the mouse about
    // (Seb, 1 Jan 2027). A move with no button down is the proof that it was.
    if (e.pointerType === "mouse" && !(e.buttons & 1)) { fingers.delete(e.pointerId); trail = []; return; }
    const u = scale();
    if (fingers.size === 1) {
      travel += Math.hypot(e.clientX - was[0], e.clientY - was[1]);
      if (!moved && travel < 6) return;   // a wobbly tap is still a tap
      moved = true;   // and it is held on to, so the drag goes on past the map's edge (also when it began by catching a glide)
      if (!box.hasPointerCapture(e.pointerId)) try { box.setPointerCapture(e.pointerId); } catch {}
      view.x -= (e.clientX - was[0]) * u; view.y -= (e.clientY - was[1]) * u;
      // Every position the finger reported, not just the one a frame: a truer speed for the glide.
      for (const p of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) trail.push([p.timeStamp, p.clientX, p.clientY]);
      if (trail.length > 40) trail.splice(0, trail.length - 40);
    } else if (fingers.size === 2) {
      trail = [];
      const other = [...fingers].find(([id]) => id !== e.pointerId)[1];
      const d0 = Math.hypot(was[0] - other[0], was[1] - other[1]), d1 = Math.hypot(e.clientX - other[0], e.clientY - other[1]);
      view.x -= ((e.clientX - was[0]) / 2) * u; view.y -= ((e.clientY - was[1]) / 2) * u;
      if (d0 > 0 && d1 > 0) zoomAt((e.clientX + other[0]) / 2, (e.clientY + other[1]) / 2, d0 / d1);
    }
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    later();
  });
  const lift = (e) => {
    if (!fingers.delete(e.pointerId) || fingers.size) { trail = []; return; }
    if (!moved || e.type !== "pointerup") return;
    // How fast it was going over its last 70ms, so the glide starts at the finger's own speed; a finger that had
    // stopped before lifting doesn't fling.
    const b = trail[trail.length - 1], a = b && trail.find((p) => b[0] - p[0] <= 70);
    if (a && b[0] - a[0] >= 12 && e.timeStamp - b[0] < 60) {
      const vx = (b[1] - a[1]) / (b[0] - a[0]), vy = (b[2] - a[2]) / (b[0] - a[0]);
      if (Math.hypot(vx, vy) > 0.2) fling(vx, vy);
    }
  };
  box.addEventListener("pointerup", lift); box.addEventListener("pointercancel", lift);
  // Another way a press can end without the map being told: the browser takes the pointer away. (Leaving the
  // window for another is seen to for every map at once: see liveMaps.)
  // Only when it is the map's own hold that is lost. A finger is held by the canvas it came down on, and when the
  // drag takes hold of it for the map the canvas reports losing it: taken for the end of the press, that stopped
  // every one-finger drag on a phone after its first step (live for some hours on 1 Jan 2027; a mouse is not
  // held by what it presses, so the tests with one never showed it).
  box.addEventListener("lostpointercapture", (e) => { if (e.target === box) lift(e); });
  box.addEventListener("wheel", (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(e.deltaY * 0.0015)); later(); }, { passive: false });
  // The click that ends a drag or a pinch isn't a tap: don't let it turn the card.
  box.addEventListener("click", (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; return; }
    if (!region?.tap) return;
    const r = box.getBoundingClientRect(), u = scale(), y = view.y + (e.clientY - r.top - r.height / 2) * u, ROUND = 2 * HALF;
    const ctx = document.createElement("canvas").getContext("2d");
    const under = (x) => build(0).find((o) => o.code && x >= o.x0 && x <= o.x1 && y >= o.y0 && y <= o.y1 && ctx.isPointInPath(o.path, x, y, "evenodd"))?.code;
    // The outlines are kept for one copy of the world, the one round the map's middle: a tap on another copy is
    // a tap on the same place there (taps on land past the date line did nothing). A country that lies across
    // the join is partly a world further along.
    let x = view.x + (e.clientX - r.left - r.width / 2) * u; x -= Math.round(x / ROUND) * ROUND;
    const code = under(x) || under(x - ROUND) || under(x + ROUND);
    region.tap(x, y, code);
  });
  return box;
}
// Under the name: one card that fills the room left on the screen. Its front is the map with the capital and
// region in a row beneath; a tap anywhere on it turns it over to say why the flag looks the way it does, and a
// tap turns it back. With "Famous footballer" on in Settings, a country that has one shows a card of its
// best-known footballer first, and taps go on to the map, then the explanation, then round to the player again
// (Seb, 23 Dec 2026). The card is our own design in the manner of a football card: the real FIFA cards are EA's
// artwork and can't be copied onto a public site. It turns in its own space, so nothing else on the screen moves or resizes.
// (Earlier tries, all 21 Dec 2026: a popup, which covered the flag; an (i) beside the name opening a panel,
// which squeezed the flag; the map sharing the flag's box, which moved the flag; a small two-column card with a
// "Why this flag" button, which was cramped. Seb liked the tap to turn it, and wanted no (i) and no hint: as
// clean as possible.)
// The back also carries the look-alikes, when there are any, in a row under the explanation the way the capital
// and region sit under the map. They were a block of their own above Next, which took room from the card
// whenever it appeared; behind the tap the screen is the same every time (Seb, 21 Dec 2026).
function infoCard(c, state, alike = [], said, map = miniMap(c)) {
  const fact = (label, value) => value && el("span", "fact", el("span", null, label), el("b", null, value));
  const faces = [];   // each: the element, and what a screen reader hears for it
  const p = player(c);
  if (p) {
    const none = () => el("span", "pnone");
    let pic = none();
    if (p.img) { pic = el("img", "pphoto"); pic.src = p.src; pic.alt = ""; pic.draggable = false; pic.onerror = () => pic.replaceWith(none()); }   // offline before the photo was kept
    const flag = el("img", "pflag"); flag.src = `flags/${c.c}.svg`; flag.alt = "";
    faces.push([el("span", "face player", el("span", "pcard" + (p.legend ? " legend" : ""), pic, el("span", "pside", el("b", "povr", String(p.ovr)), el("span", "ppos", p.pos), flag), el("span", "pname", p.n))),
      `${p.n}, ${c.n}'s best-known ${p.legend ? "footballer of the past" : "footballer"}. Rated ${p.ovr}.`]);
  }
  // Christmas Day: x is [language, "Merry Christmas" in it, the same in Latin letters or "", a line on Christmas there or ""].
  // The map carries it as a gift tag. The next face has it in its own script with the line, for a country that
  // has either; for the rest the tag has said it all.
  const x = festive() && xmas[c.c];
  const mapLabel = map.getAttribute("aria-label");
  faces.push([el("span", "face front", map, x && el("span", "xtag", x[2] || x[1]), el("span", "facts", fact("Capital", c.cap?.replace("Jayawardenepura", "Jaya\u00adwardene\u00adpura")), fact("Region", c.s))), mapLabel || `Map, capital and region of ${c.n}.`]);
  if (x && (x[2] || x[3])) {
    const greet = el("b", "xgreet", x[1]);
    greet.dir = "auto";
    faces.push([el("span", "face back xface", el("span", "xbox", el("span", "eyebrow", `Merry Christmas in ${x[0]}`), greet, x[2] && el("span", "xroman", x[2]), x[3] && el("span", "xfact", x[3]))),
      `Merry Christmas in ${x[0]}: ${x[2] || x[1]}. ${x[3]}`]);
  }
  if (c.w || alike.length) {
    const back = el("span", "face back", el("span", "whybox", el("span", "why", c.w || "")));
    if (alike.length) back.append(el("span", "alikebox", el("span", "eyebrow", "Don't confuse with"), alikeRow(alike, null, said, "span")));
    back.roomy = () => split(back);
    faces.push([back, `Why ${c.n}'s flag looks the way it does. ${c.w || ""}${alike.length ? ` Don't confuse with ${alike.map((code) => byCode.get(code).n).join(", ")}.` : ""}`]);
  }
  if (faces.length < 2) return el("div", "infocard", faces[0][0]);
  const card = button("infocard", null, () => turn((state.face || 0) + 1));
  card.append(...faces.map((f) => f[0]));
  // Nothing on the card is ever cut off or left to be scrolled for. When a long explanation and its look-alikes
  // don't both fit (it depends on the phone), the look-alikes get a side of their own, straight after it; and if the
  // explanation is still too long by itself, its type comes down a size. (Seb, 28 Dec 2026: the names were cut)
  function split(back) {
    const over = () => back.scrollHeight > back.clientHeight, box = back.querySelector(".alikebox");
    if (!over()) return;
    if (box && back.querySelector(".why").textContent) {
      const own = el("span", "face back", box);
      own.hidden = true;
      back.after(own);
      faces.splice(faces.findIndex((f) => f[0] === back) + 1, 0, [own, box.innerText]);
    }
    if (over()) back.classList.add("tight");
  }
  function turn(n) {
    state.face = n % faces.length;
    faces.forEach((f, k) => { f[0].hidden = k !== state.face; });
    faces[state.face][0].roomy?.();
    card.setAttribute("aria-label", `${faces[state.face][1]} Press for more.`);
    // The keyboard stays on Next, so Enter still moves on.
    focusMain();
  }
  const at = state.face || 0;
  turn(at);
  // The card is drawn before it is on the page, where nothing has a height and everything seems to fit. Drawn again on
  // the explanation ("I knew it", Undo), it was cut off on a short screen, so render() has the face fitted again
  // once it is there. The look-alikes' own side only exists after the explanation has been split.
  card.settle = () => { if (at >= faces.length) turn(faces.length - 1); turn(at); };
  card.turn = () => turn((state.face || 0) + 1);
  return card;
}

// What to remember the flag by, straight under the name after an answer (never in a question, which would turn
// recalling into being told): the learner's own words if they have written some, otherwise the site's. The pencil
// opens a box to write your own; making up a link yourself is remembered better than being given one. Plain words
// under the name, in no box of their own: with a box and a bar it was one card too many. (Seb, 28 Dec 2026)
const PENCIL = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M4 20l1-4.5L16.5 4a2 2 0 0 1 3 0l.5.5a2 2 0 0 1 0 3L8.500 19z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
function hintLine(code) {
  const text = el("span", "hinttext"), b = button("hintline", null, () => editHint(code, fill));
  const fill = () => {
    const h = core.hint(store, code);
    // The pencil follows the last word, and never goes to a line of its own.
    const at = h.text.lastIndexOf(" ") + 1, end = el("span", "hintend", h.text.slice(at));
    end.insertAdjacentHTML("beforeend", PENCIL);
    text.replaceChildren(h.text.slice(0, at), end);
    b.classList.toggle("own", h.own);
    b.setAttribute("aria-label", `${h.own ? "Your hint" : "Hint"}: ${h.text} Press to choose or write a hint.`);
  };
  b.append(text);
  fill();
  return b;
}
const localBoard = location.hostname === "127.0.0.1" && HINT_BOARD === "/board";
const board = TEST && !localBoard ? "" : HINT_BOARD;
function hintLibrary() {
  const find = el("input"), list = el("div", "hintlist");
  find.type = "search"; find.placeholder = "Find a country or hint";
  find.setAttribute("aria-label", find.placeholder);
  const ordered = [...countries].sort((a, b) => a.n.localeCompare(b.n));
  function fill() {
    const q = find.value.toLowerCase().trim();
    const rows = [];
    for (const c of ordered) {
      const saved = core.savedHints(store, c.c);
      if (![c.n, c.h, ...saved].some(s => s.toLowerCase().includes(q))) continue;
      const row = button("hintcountry", null, () => editHint(c.c, fill));
      row.append(flag(c.c, 24), el("span", null, c.n), el("small", null, saved.length ? `+${saved.length} saved ›` : "›"));
      rows.push(row);
    }
    list.replaceChildren(...(rows.length ? rows : [el("p", "help", "No matches.")]));
  }
  const browse = el("details", "hintbrowse", el("summary", null, "Browse all hints"), find, list);
  browse.ontoggle = () => { if (browse.open) fill(); };
  find.oninput = fill;
  const toggle = el("input"); toggle.type = "checkbox"; toggle.checked = !!show.community;
  toggle.onchange = () => {
    show.community = toggle.checked;
    try { localStorage.setItem(SHOW, JSON.stringify(show)); } catch {}
  };
  const file = el("input"); file.type = "file"; file.accept = ".json,application/json"; file.hidden = true;
  file.onchange = async () => {
    if (!file.files.length) return;
    try {
      const added = core.importHints(store, JSON.parse(await file.files[0].text()), Date.now());
      if (added) { save(); pushSoon(); fill(); }
      toast(added ? `Added ${plural(added, "private hint")}.` : "No new hints in this backup.");
    } catch { toast("Choose a Flags progress backup containing hints."); }
    file.value = "";
  };
  return el("section", "set", el("h2", null, "Memory hints"),
    el("p", "help", "Choose a country to see the original hint and any saved hints. Tap a hint to use it after each answer."),
    board ? el("label", "hinttoggle", toggle, "Show other players’ hints")
      : el("p", "help", "The shared list is not enabled here. Open a hint link from another player to add their hint."),
    browse, button("btn", "Import hints only", () => file.click()), file,
    el("p", "help", "Use a Flags progress backup to add private hints. Your scores and current choices stay the same."));
}

// A link shares one hint, never a progress code. Opening it previews the hint before saving.
function hintLink(code, text) {
  return location.origin + location.pathname + (TEST ? "?test" : "") + "#hint=" + code + "/" + encodeURIComponent(text);
}
function editHint(code, done, incoming = "") {
  const c = byCode.get(code), d = $("hintedit");
  const box = el("textarea"), choices = el("div", "hintchoices");
  const summary = el("summary");
  const dropdown = el("details", "hintdropdown", summary, choices);
  dropdown.open = true;
  const count = () => { summary.textContent = `Choose a hint (${choices.childElementCount})`; };
  const community = board && show.community;
  const url = board + "/" + code + ".json";
  const shared = new Set();
  const publishButtons = new Map();
  function published(text) {
    shared.add(text);
    const b = publishButtons.get(text);
    if (b) { b.disabled = true; b.textContent = "Shared"; }
  }
  box.maxLength = core.HINT_MAX; box.rows = 2; box.placeholder = "What does it make you think of?";
  box.setAttribute("aria-label", `New hint for ${c.n}`); box.enterKeyHint = "done";
  const keep = (text) => {
    core.setHint(store, code, text, Date.now());
    save(); pushSoon(); d.close(); done();
  };
  const confirmShare = text => confirm("Share only this hint with everyone? It will stay on the shared list even if you delete your copy. Leave out personal details.\n\n" + text);
  async function shareOne(text) {
    const r = await fetch(url, { method: "POST", body: JSON.stringify(text) });
    if (!r.ok) throw new Error();
    published(text);
  }
  const status = el("p", "help");
  status.setAttribute("role", "status");
  const seen = new Set();
  function choice(text, source) {
    const original = source === "Original hint";
    if (!original && seen.has(text)) return;
    if (!original) seen.add(text);
    const h = core.hint(store, code);
    const active = original ? !h.own : h.own && h.text === text;
    const pick = button("hintpick", null, () => keep(original ? "" : text));
    pick.setAttribute("aria-pressed", String(active));
    pick.append(el("small", null, source + (active ? " · In use" : "")), el("span", null, text));
    const row = el("div", "hintoption", pick);
    if (source === "My hint") {
      const copy = button("hintaction", "Copy link", async () => {
        const url = hintLink(code, text);
        try { await navigator.clipboard.writeText(url); status.textContent = "Link copied. Anyone with it can read this hint."; }
        catch {
          const field = el("input"); field.type = "text"; field.readOnly = true; field.value = url;
          status.replaceChildren("Copy this hint link", field); field.select();
        }
      });
      const remove = button("hintaction", "Delete", () => {
        if (!confirm(`Delete this saved hint for ${c.n}? Any shared copies will remain.\n\n${text}`)) return;
        core.deleteHint(store, code, text, Date.now());   // it leaves a mark, so another device's copy of it doesn't bring it back
        save(); pushSoon(); done();
        row.remove();
        count();
        seen.delete(text);
        if (shared.has(text)) choice(text, "Community");
        if (active) {
          const suggested = choices.querySelector(".hintpick");
          suggested.setAttribute("aria-pressed", "true");
          suggested.firstChild.textContent = "Original hint · In use";
        }
        status.textContent = "Saved hint deleted.";
      });
      const actions = el("div", "hintactions", copy);
      if (board) {
        const post = button("hintaction", "Share", async () => {
          if (!confirmShare(text)) return;
          post.disabled = true;
          try {
            await shareOne(text); status.textContent = "Shared with other players.";
          } catch { post.disabled = false; status.textContent = "Couldn't share. Your hint is still saved."; }
        });
        publishButtons.set(text, post); actions.append(post);
      }
      actions.append(remove); row.append(actions);
    }
    choices.append(row);
    count();
  }
  choice(c.h, "Original hint");
  for (const text of core.savedHints(store, code)) choice(text, "My hint");
  if (incoming) choice(incoming, "Shared with you");
  if (community) {
    status.textContent = "Loading shared hints…";
    fetch(url, { cache: "no-store" }).then(r => {
      if (!r.ok) throw new Error();
      return r.json();
    }).then(data => {
      for (const text of Object.values(data || {})) {
        if (typeof text !== "string" || !text.trim() || text.length > core.HINT_MAX) continue;
        published(text); choice(text, "Community");
      }
      status.textContent = shared.size ? "" : "No shared hints yet for this country.";
    }).catch(() => { status.textContent = "Shared hints unavailable. Try again later."; });
  }
  const submit = el("button", "btn primary", "Save & use");
  const share = el("input"); share.type = "checkbox"; share.autocomplete = "off";
  share.onchange = () => { submit.textContent = share.checked ? "Save & share" : "Save & use"; };
  submit.disabled = true;
  box.oninput = () => { submit.disabled = !box.value.trim(); };
  const form = el("form", null,
    el("div", "hinthead", flag(code, 32), el("h2", null, c.n)),
    dropdown, status, el("b", null, "Add a hint"), box,
    board && el("label", "hinttoggle", share, "Share just this hint with everyone"),
    pair(button("btn", "Close", () => d.close()), submit),
    el("p", "help", board ? "New hints stay private by default. You can share each one later." : "Saved hints stay private. Use Copy link to share just one."));
  form.onsubmit = (e) => {
    e.preventDefault();
    const text = box.value.replace(/\s+/g, " ").trim();
    if (!text) return;
    const send = board && share.checked && !shared.has(text);
    if (send && !confirmShare(text)) {
      share.checked = false; share.onchange(); return;
    }
    keep(text);
    if (send) shareOne(text).then(() => toast("Hint shared."), () => toast("Hint saved. Sharing failed. Try Share again later."));
  };
  box.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
  d.replaceChildren(form);
  d.showModal(); d.scrollTop = 0;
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
  verdict.setAttribute("role", "status"); verdict.setAttribute("aria-live", "polite");   // read out without the focus going to it
  if (cur.ok) verdict.insertAdjacentHTML("afterbegin", TICK);
  // After the dot: on a miss, what was said instead (its flag is at the bottom, see below); otherwise when the
  // flag comes round again. A miss always comes back in ten minutes, so that isn't worth the space.
  // Nothing on this screen may name a flag that still has a question to come today: a review due later in the
  // session, the other way round starting today, or a ten-minute repeat. Showing it was a way to "recall" it
  // without recalling it (Seb, 23 Dec 2026: "i don't actually recall from previous days and can cheat"). Being
  // met isn't enough; the next card alone being kept clear wasn't enough either.
  const q = core.today(store, now);
  const due = new Set([...q.learning, ...q.reviews, ...q.reverse, ...q.fresh, ...q.later.map(([id]) => id)].map((id) => parts(id).code));
  // The country said instead is named when it was typed (the name is the user's own), or picked and not due.
  const said = cur.other && (cur.dir === "f" || !due.has(cur.other)) ? cur.other : null;
  const o = said && byCode.get(said);
  verdict.append(el("span", "later",
    o ? (cur.dir === "f" ? `you said ${o.n}` : `you picked ${o.n}`)
      : cur.other ? "not that flag"
      : !cur.ok && cur.typed ? `you answered "${cur.typed}"`
      : cur.spelt ? "check the spelling"
      : rec.s === 2 ? `next in ${span(rec.d - now)}` : `back in ${span(rec.d - now)}`));

  // The screen is always the same blocks in the same places: the flag (where it was in the question, at the
  // size it was), the name straight under it, the card, and Next at the bottom. Nothing comes and goes: the
  // look-alikes are on the back of the card.
  // The look-alikes: the country that was said instead, first and marked, whether or not it is a usual look-alike and
  // whether or not it has been met (it was asked for by name, so "what does that one look like, then?" gets
  // an answer); then the usual look-alikes, but only ones already met and with nothing still to be asked today,
  // because naming a flag would give away a question still to come. On the first days the row is often empty
  // for that reason; it fills as flags go out to longer gaps. Just the flags and their names: no third flag beside the
  // answer's and no paragraph on how they differ (Seb, 21 Dec 2026). All flags has the notes, for looking up.
  const met = (code) => !!store.cards[cid("f", code)] && !due.has(code);
  const alike = [...new Set([said, ...c.sim])].filter((code) => code && (code === said || met(code))).slice(0, 4);
  // Whatever this screen names besides the answer is kept off the next card.
  cur.shown = alike;
  // Christmas Day: a flag that was got right wears a Santa hat. It hangs off the corner, on a wrapper the flag's
  // own size, so the flag is where and as big as it was.
  const shown = flag(c.c, 400, c.n, backOf(cur, c.c)), hatted = cur.ok && festive() && el("span", "hatted", shown);
  if (hatted) hatted.insertAdjacentHTML("beforeend", HAT);
  const top = shaped(stage(hatted || shown, flipper(shown, c.c)), c.c);
  const region = show.answerRegion && atlas.regions.find(r => r.codes.includes(c.c));
  const map = region ? regionMap(region, null, {
    highlight: c.c,
    hide: code => code !== c.c && due.has(code),
  }) : miniMap(c, true);
  out.append(verdict, body(top, el("h1", "name", c.n), hintLine(c.c),
    infoCard(c, cur, alike, said, map)));

  const next = button("btn primary", "Next", () => { session.last = cur.id; session.avoid = new Set(cur.shown); session.cur = null; fit(); render(); });
  next.dataset.focus = "";
  // "I knew it" marks a miss as right; until Next is pressed, Undo in the same place puts the miss back exactly
  // as it was.
  const day = core.dayKey(cur.at);
  if (cur.missed) out.append(foot(pair(button("btn", "Undo", () => {
    const { card, hung } = cur.missed, t = Math.max(Date.now(), store.cards[cur.id].t + 1), now = store.days[day];
    // One fewer right today; the rest of the day's count is left as it is now (other answers may have come in).
    store.cards[cur.id] = { ...card, t }; store.days[day] = { ...now, c: Math.max(0, now.c - 1), t: Math.max(Date.now(), now.t + 1) };
    store.dirty["cards/" + cur.id] = store.dirty["days/" + day] = 1;
    if (hung) unhang(cur.code);
    Object.assign(cur, { ok: false, missed: null });
    save(); pushSoon(); render();
  }), next)));
  else if (!cur.ok && cur.dir === "f" && cur.typed && !cur.other) out.append(foot(pair(button("btn", "I knew it", () => {
    cur.missed = { card: store.cards[cur.id], hung: !tree.includes(cur.code) };
    const wrong = store.cards[cur.id].t;
    core.undo(store, cur.id, cur.before, cur.at);
    Object.assign(cur, { ok: true, before: core.answer(store, cur.id, true, cur.at) });
    hang(cur.code);
    // Stamped now, not at the first answer: the wrong answer may already be in the database with that time,
    // and only a later one replaces it there and on the other device.
    store.cards[cur.id].t = Math.max(Date.now(), wrong + 1); store.days[day].t = Math.max(Date.now(), store.days[day].t);
    save(); pushSoon(); render();
  }), next)));
  else out.append(foot(next));
  return out;
}

// Number keys pick a flag; after an answer, i opens why the flag looks the way it does.
addEventListener("keydown", (e) => {
  const cur = session?.cur;
  if (!cur || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
  if (cur.phase === "done" && e.key.toLowerCase() === "i") { e.preventDefault(); $("main").querySelector(".infocard")?.turn?.(); return; }
  if (cur.phase !== "choose") return;
  const n = +e.key;
  if (n >= 1 && n <= cur.options.length) { e.preventDefault(); $("main").querySelectorAll(".choice")[n - 1]?.click(); }
});

// ---- Map ----
// A region at a time: its land in the middle with every country's flag round it, each with its name and a line to
// its place, big enough to study (Seb, 28 Dec 2026, from a map of Central America he had: "something like this, but
// better"). Fingers move and zoom the whole picture, flags and all, close enough to look at an emblem. A tap on a
// flag or its country opens it; a tap on land outside the region goes to that region. The names can be hidden, to
// try recalling them. It is for studying, so it shows every flag, met or not.
let chart = { at: -1, names: true };
const pictures = new Map();   // code -> { img, canvas }: each flag as a picture, redrawn sharper when it is shown bigger
function viewMap() {
  if (chart.at < 0) {   // to begin with: where the learner has got to
    const last = Object.entries(store.cards).filter(([id]) => core.isCard(id)).sort((a, b) => b[1].f - a[1].f)[0];
    chart.at = last ? atlas.regions.findIndex((r) => r.codes.includes(parts(last[0]).code)) : 0;
  }
  const go = (i) => { chart.at = (i + atlas.regions.length) % atlas.regions.length; render(); };
  const list = el("select");
  list.id = "region"; list.setAttribute("aria-label", "Region");
  for (const part of [...new Set(atlas.regions.map((r) => r.part))]) {
    const group = el("optgroup"); group.label = part;
    atlas.regions.forEach((r, i) => { if (r.part !== part) return; const o = el("option", null, r.name); o.value = i; o.selected = i === chart.at; group.append(o); });
    list.append(group);
  }
  list.onchange = () => go(+list.value);
  const arrow = (label, d, step) => { const b = button("btn step", null, () => go(chart.at + step)); b.setAttribute("aria-label", label); b.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`; return b; };
  const map = regionMap(atlas.regions[chart.at], go);
  const names = button("btn names", chart.names ? "Hide names" : "Show names", () => { chart.names = !chart.names; names.textContent = chart.names ? "Hide names" : "Show names"; map.redraw(); });
  return [el("div", "mapbar", arrow("Previous region", "M15 5l-7 7 7 7", -1), list, arrow("Next region", "M9 5l7 7-7 7", 1)),
    el("div", "mapcard", map, names)];
}
function regionMap(region, go, { highlight, hide = () => false } = {}) {
  const f = atlas.frame(region), inside = new Set(region.codes);
  let unit = 0, pins = [];   // unit: drawn units (degrees) for each pixel of the plan, which the pins are in
  const font = (px) => `600 ${px}px Instrument, system-ui, sans-serif`;
  let plan = null;
  const fit = (W, H) => {
    if (!W || !H) return 0;
    plan = atlas.layout(region, W, H);
    unit = plan.unit;
    // The plan counts from the middle of the map, and may have the land to one side of that; here all is counted
    // from the middle of the land, and the view starts to the side of it.
    const here = ([x, y]) => [x - plan.x, y - plan.y];
    pins = plan.pins.filter(([code]) => !hide(code)).map(([code, x, y, w, below, lines, path]) => {
      const [cx, cy] = here([x, y]);
      return { code, x: cx, y: cy, w, h: w / byCode.get(code).ar, below, lines, path: path.map(here) };
    });
    return { h: (unit / plan.scale) * H, x: -plan.x * unit, y: -plan.y * unit };
  };
  let sharpen = 0;
  const over = (ctx, { v, s, W, H, d, tone, round }) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // The flags go on every copy of the world in view, as the land does: `by` is how far along the one being drawn is.
    let by = 0;
    const copies = [0, round, -round, 2 * round, -2 * round].filter((b) => Math.abs(b - v.x) < W / 2 / s + round);
    const z = s * unit, X = (x) => (x * unit - v.x + by) * s + W / 2, Y = (y) => (y * unit - v.y) * s + H / 2;   // z: device pixels for each pixel of the layout
    // The lines, each with a dark (or light) edge so it stands out from the borders it crosses.
    ctx.lineCap = ctx.lineJoin = "round";
    for (by of copies) for (const [wide, tint, r] of [[3.4, tone.well, 4], [1.4, tone.ink, 2.8]]) {
      ctx.strokeStyle = ctx.fillStyle = tint; ctx.lineWidth = wide * d;
      for (const p of pins) {
        ctx.beginPath(); p.path.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.stroke();
        ctx.beginPath(); ctx.arc(X(p.path[0][0]), Y(p.path[0][1]), r * d, 0, 2 * Math.PI); ctx.fill();
      }
    }
    const px = Math.min(11 * z, 16 * d);
    ctx.font = font(px); ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.lineJoin = "round";
    let blurred = false;
    for (by of copies) for (const p of pins) {
      const w = p.w * z, t = p.h * z, x = X(p.x) - w / 2, y = Y(p.y) - t / 2;
      if (x > W || x + w < 0 || y - 60 * d > H || y + t + 60 * d < 0) continue;
      const pic = pictures.get(p.code);
      ctx.fillStyle = tone.well; ctx.fillRect(x, y, w, t);
      if (pic?.canvas) ctx.drawImage(pic.canvas, x, y, w, t);
      if (!pic?.canvas || (pic.canvas.width < w * 0.95 && pic.canvas.width < 1800)) blurred = true;
      ctx.lineWidth = (p.code === highlight ? 3 : 1) * d;
      ctx.strokeStyle = p.code === highlight ? tone.mark : tone.edge;
      ctx.strokeRect(x, y, w, t);
      if (!highlight && !chart.names) continue;
      ctx.strokeStyle = tone.well; ctx.lineWidth = 3.5 * d; ctx.fillStyle = tone.ink;
      p.lines.forEach((line, i) => {
        const ty = p.below ? y + t + px * (1.05 + i * 1.12) : y - 4 * d - (p.lines.length - 1 - i) * px * 1.12;
        ctx.strokeText(line, x + w / 2, ty); ctx.fillText(line, x + w / 2, ty);
      });
    }
    by = 0;
    // Pictures are only made when the map is still: making one takes longer than a frame.
    clearTimeout(sharpen);
    if (blurred) sharpen = setTimeout(() => {
      const shown = pins.filter((p) => { const x = X(p.x), y = Y(p.y), r = p.w * z; return x > -r && x < W + r && y > -r && y < H + r; });
      Promise.all(shown.map((p) => picture(p.code, Math.min(1800, p.w * z * 1.25)))).then((made) => { if (made.some(Boolean)) box.redraw(); });
    }, 60);
  };
  const tap = (x, y, code) => {
    x /= unit; y /= unit;
    const hit = pins.find((p) => { const name = p.lines.length * atlas.LINE; return Math.abs(x - p.x) <= p.w / 2 + 4 && y >= p.y - p.h / 2 - (p.below ? 4 : name) && y <= p.y + p.h / 2 + (p.below ? name : 4); });
    if (hit) return showDetail(hit.code);
    if (inside.has(code)) return showDetail(code);
    const off = (p) => Math.hypot(x - p.path[0][0], y - p.path[0][1]), near = pins.filter((p) => off(p) < 16).sort((a, b) => off(a) - off(b))[0];   // an island too small to hit
    if (near) return showDetail(near.code);
    if (code) go(atlas.regions.findIndex((r) => r.codes.includes(code)));
  };
  const box = miniMap({ c: "", n: "", s: region.name, mv: [f.lon, f.lat, 40, 0] }, true, { codes: region.codes, fit, over, tap: go ? tap : null });
  box.setAttribute("aria-label", `Map of ${region.name} with the flags of ${region.codes.filter(code => !hide(code)).map(code => byCode.get(code).n).join(", ")}`);
  document.fonts?.ready.then(() => box.redraw());
  return box;
}
// A flag as a picture at least `width` wide. True if it had to be made.
async function picture(code, width) {
  let p = pictures.get(code);
  if (!p) { p = { img: new Image() }; p.img.src = `flags/${code}.svg`; pictures.set(code, p); }
  if (p.canvas && p.canvas.width >= width * 0.76) return false;
  try { await p.img.decode(); } catch { pictures.delete(code); return false; }
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width); canvas.height = Math.ceil(width / byCode.get(code).ar);
  canvas.getContext("2d").drawImage(p.img, 0, 0, canvas.width, canvas.height);
  p.canvas = canvas;
  return true;
}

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
  // Keep this list independent of the country search and the region tabs.
  const heading = el("summary"), extras = el("div", "hintlist");
  const saved = el("details", "hintbrowse set", heading, extras);
  function refreshHints() {
    const rows = [];
    for (const c of [...countries].sort((a, b) => a.n.localeCompare(b.n))) {
      const n = core.savedHints(store, c.c).length;
      if (!n) continue;
      const row = button("hintcountry", null, () => editHint(c.c, refreshHints));
      row.append(flag(c.c, 24), el("span", null, c.n), el("small", null, `${n + 1} hints ›`));
      rows.push(row);
    }
    heading.textContent = `Flags with more than one hint (${rows.length})`;
    extras.replaceChildren(el("p", "help", "Includes the original hint and hints saved on this device."), ...rows);
  }
  refreshHints();
  saved.ontoggle = refreshHints;
  saved.refreshHints = refreshHints;
  saved.id = "saved-flags";
  return [el("div", "tools", find, tabs),
    saved,
    el("p", "legend", legendKey("learning", "learning"), legendKey("one", "flag to name"), legendKey("both", "both ways")),
    list];
}
// A dot and what it stands for, kept together when the line wraps.
const legendKey = (kind, text) => el("span", "key", el("span", "dot " + kind), el("span", null, text));
// The pencil in a flag's detail dialog can also add or remove a saved hint.
$("hintedit").addEventListener("close", () => $("saved-flags")?.refreshHints());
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
  const held = d.open && d.contains(document.activeElement);   // a look-alike was pressed in the box, and is about to go
  const face = flag(c.c, 150, `Flag of ${c.n}`);
  d.replaceChildren(close,
    stage(face, flipper(face, c.c)),
    el("h1", "name", c.n),
    hintLine(c.c),
    infoCard(c, {}),
    c.sim.length ? el("div", "alikebox", el("p", "eyebrow", "Don't confuse with"), alikeRow(c.sim.slice(0, 6), showDetail)) : "",   // "" and not null: replaceChildren would print the word
    el("div", "scheds", line("Flag to name: ", store.cards[cid("f", c.c)]), line("Name to flag: ", store.cards[cid("n", c.c)])));
  if (!d.open) d.showModal();
  else if (held) close.focus({ preventScroll: true, focusVisible: byKeys });   // where it starts when the box opens
  d.scrollTop = 0;
}
// A tap outside the box closes it (the backdrop counts as the dialog itself, and so does its own padding). The press
// has to have begun out there too: selecting text in the hint box and letting go past its edge is also a click on
// the backdrop, and it closed the box and lost what had been written.
for (const id of ["detail", "hintedit"]) {
  const d = $(id);
  let began = false;
  const outside = (e) => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  d.addEventListener("pointerdown", (e) => { began = outside(e); });
  d.addEventListener("click", (e) => { if (began && outside(e)) d.close(); });
}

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
  bars.append(el("p", "legend", ...KINDS.map(([k, l]) => legendKey(k, l))));
  out.push(bars);

  // Reviews coming up, a day at a time.
  const end = core.dayEnd(now), week = Array(7).fill(0), q = core.today(store, now), due = new Set([...q.learning, ...q.reviews, ...q.later.map(([id]) => id)]);
  for (const [id, r] of Object.entries(store.cards)) {
    if (!core.isCard(id)) continue;
    // Today is what Today says: a country is asked one way a day, so its other card, due too, is tomorrow's.
    const i = due.has(id) ? 0 : Math.max(1, r.s === 2 ? Math.ceil((r.d - end) / 86400e3) : 1);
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
const stay = (key, b) => { b.dataset.stay = key; return b; };   // buttons that take each other's place: see focusKey
function viewSettings() {
  const out = [];
  const pace = el("select");
  pace.id = "pace";
  for (const n of [5, 10, 15, 20]) { const o = el("option", null, `${n} a day`); o.value = n; o.selected = (store.meta.newPerDay || 10) === n; pace.append(o); }
  pace.onchange = () => { store.meta = { newPerDay: +pace.value, t: Date.now() }; store.dirty.meta = 1; save(); pushSoon(); toast(`New flags: ${pace.value} a day. At that pace all ${countries.length} take about ${Math.ceil(countries.length / pace.value)} days to meet.`); };
  const paceLabel = el("label", null, "New flags"); paceLabel.htmlFor = "pace";
  if (!TEST) out.push(el("section", "set", el("h2", null, "Pace"), el("div", "field", paceLabel, pace),
    el("p", "help", "Ten a day gets through all 197 in about three weeks. Each new flag adds reviews on later days, so raise it only if the daily session feels short.")));

  const pick = (id, label, options, value, change) => {
    const s = el("select"); s.id = id;
    for (const [v, text] of options) { const o = el("option", null, text); o.value = v; o.selected = v === value; s.append(o); }
    s.onchange = () => change(s.value);
    const l = el("label", null, label); l.htmlFor = id;
    return el("div", "field", l, s);
  };
  const keepShow = () => { try { localStorage.setItem(SHOW, JSON.stringify(show)); } catch {} };
  out.push(el("section", "set", el("h2", null, "Country names"),
    Speech && pick("voice", "Speak answers", [["", "Off"], ["on", "On"]], show.voice ? "on" : "",
      (v) => { show.voice = !!v; keepShow(); }),
    el("p", "help", Speech
      ? "Tap the microphone, say the country in English, then tap Check. You can still type. Your browser may send audio to a speech service and need an internet connection."
      : "Voice answers are unavailable in this browser. You can still type country names.")));
  const setShow = (v) => { show.footballer = v || false; keepShow(); keepPhotos(); render(); };
  // Only on the day itself (or with ?xmas): the way to have the plain page back.
  if (XMAS || xmasDay()) out.push(el("section", "set", el("h2", null, "Christmas Day"),
    pick("xmastheme", "Christmas theme", [["on", "On"], ["", "Off"]], show.xmas === false ? "" : "on", (v) => { show.xmas = !!v; keepShow(); render(); }),
    el("p", "help", "For today only: lights, snow, a hat for every flag you get right, Merry Christmas in each country's language on its map, and a tree hung with the flags you get right.")));
  const have = (kind) => countries.filter((c) => c.fb?.[kind]).length;
  out.push(el("section", "set", el("h2", null, "After an answer"),
    pick("answerregion", "Region map", [["", "Off"], ["on", "On"]], show.answerRegion ? "on" : "",
      v => { show.answerRegion = !!v; keepShow(); }),
    el("p", "help", "Shows the surrounding region on the answer card instead of the close-up country map."),
    pick("footballer", "Famous footballer", [["", "Off"], ["on", "On"]], show.footballer ? "on" : "", (v) => setShow(v && "now")),
    show.footballer && pick("fbkind", "Which player", [["now", "Current"], ["legend", "Legend"]], show.footballer, setShow),
    el("p", "help", `Shows a card of the country's best-known footballer first; tap it for the map, and again for the explanation. ${have("now")} countries have a current player and ${have("legend")} a legend; where one is missing the other is shown. The ratings are our own estimates.`)));

  out.push(hintLibrary());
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
  if (!confirmErase) erase.append(el("div", "row", stay("erase", button("btn", "Erase all progress", () => { confirmErase = true; render(); }))));
  else erase.append(el("p", "help", "This erases every flag's progress here and in the database, and gives this device a new sync link. Other devices keep their copy until you open the new link on them."),
    el("div", "row", stay("erase", button("btn danger", "Erase everything", eraseAll)), stay("erase", button("btn", "Keep my progress", () => { confirmErase = false; render(); }))));
  out.push(erase);

  out.push(TEST
    ? el("section", "set", el("h2", null, "Test mode"),
      el("p", "help", "You are in test mode. Every flag is on offer with no daily limit, and nothing you do here touches your real progress or is synced."),
      el("div", "row", button("btn", "Start the test again", () => { localStorage.removeItem(KEY); localStorage.removeItem(TREE); location.reload(); }), button("btn primary", "Leave test mode", () => { location.href = location.pathname; })))
    : el("section", "set", el("h2", null, "Test mode"),
      el("p", "help", "A separate, throwaway copy for trying things out: every flag on offer, no daily limit, and your real progress is left alone."),
      el("div", "row", button("btn", "Open test mode", () => { location.href = location.pathname + "?test"; }))));

  out.push(el("section", "set about", el("h2", null, "About"),
    el("p", "help", "Reviews are timed by FSRS-6 (ts-fsrs), aiming for 9 in 10 remembered. Flag images come from flagcdn.com. Country names, capitals and regions come from the mledoze/countries dataset (ODbL). The map outlines are Natural Earth's, by way of world-atlas. Eight very small countries have finer ones: Monaco and Nauru © OpenStreetMap contributors (ODbL); and by way of geoBoundaries, San Marino from Istat, Tuvalu and the Marshall Islands from the World Bank, Kiribati from the U.S. Department of State and ESA WorldCover (all CC BY 4.0), the Maldives from OCHA (CC BY 3.0 IGO) and the Vatican from Wikimedia Commons (public domain). The footballers' photos come from Wikimedia Commons, shrunk and cropped to fit the card."),
    // The photos' licences ask for the maker and the licence to be named, with a way to the original.
    creditsBox()));
  return out;
}
// The photos' licences ask for the maker and the licence to be named, with a way to the original. The list is
// long, so it is fetched when it is opened.
function creditsBox() {
  const list = el("ul"), box = el("details", "credits", el("summary", null, "Photo credits"), list);
  box.ontoggle = async () => {
    if (!box.open || list.childElementCount) return;
    try {
      for (const [name, by, licence, page] of Object.values((await import("./data/credits.js")).default)) {
        const a = el("a", null, name); a.href = page; a.target = "_blank"; a.rel = "noopener";
        list.append(el("li", null, a, `: ${by}, ${licence}`));
      }
    } catch { list.append(el("li", null, "The list couldn't be loaded. Try again with a connection.")); }
  };
  return box;
}
function exportFile() {
  const blob = new Blob([JSON.stringify({ cards: store.cards, days: store.days, hints: store.hints, meta: store.meta, exported: new Date().toISOString() })], { type: "application/json" });
  const a = el("a"); a.href = URL.createObjectURL(blob); a.download = `flags-progress-${core.dayKey(Date.now())}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function eraseAll() {
  fromOther();   // as in useCode
  const old = store.code;
  store = { ...blank(), code: newCode() };
  tree = []; localStorage.removeItem(TREE);
  save(); confirmErase = false;
  if (DB) forget(old);
  render(); toast("Progress erased.");
}

// ---- Two devices ----
// Progress lives at <DB>/v1/<sync code>/{cards, days, hints, meta}. The code is 32 random letters and digits made on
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
    fromOther();   // what another tab saved a moment ago is taken in first: found at the save below, it would undo the join
    store.code = code;
    for (const kind of ["cards", "days", "hints"]) for (const k of Object.keys(store[kind])) store.dirty[`${kind}/${k}`] = 1;   // what this device has goes up too
    // Nothing goes up until what is there has come down and been merged: sent blind, this device's older record
    // of a flag replaced the newer one there, for good if this was a new phone being given its progress back
    // (review, 1 Jan 2027: it happened when the first fetch failed, or a sync for the old code was under way).
    store.unmerged = true;
    save(); sync(true);
    toast("This device now shares progress with the other one.");
  } else toast("This device already uses that link.");
  return true;
}
const sync$ = { at: 0, failed: false, busy: false, again: null };
function syncText() {
  if (!DB) return "Progress is kept on this device.";
  if (sync$.failed || !navigator.onLine) return "Offline: progress is saved on this device and will sync when you are back online.";
  if (sync$.at) return `Synced at ${new Date(sync$.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.`;
  return "Syncing…";
}
async function sync(redraw) {
  if (!DB) return;
  if (sync$.busy) { sync$.again = { redraw: redraw || sync$.again?.redraw }; return; }   // once the one under way is done
  sync$.busy = true;
  try {
    forget();
    const code = store.code, r = await fetch(`${DB}/v1/${code}.json`, { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    const theirs = await r.json();
    if (code !== store.code) { sync$.again = { redraw: true }; throw new Error("the code changed"); }   // joined or erased meanwhile: that was the old code's
    const took = core.merge(store, theirs);
    delete store.unmerged;
    save();
    await push();
    sync$.at = Date.now(); sync$.failed = false;
    if ((took || redraw) && view !== "learn" && view !== "map" && !document.querySelector("dialog[open]") && document.activeElement?.tagName !== "INPUT") render();
  } catch { sync$.failed = true; }
  sync$.busy = false;
  paintSync();
  if (sync$.again) { const { redraw } = sync$.again; sync$.again = null; sync(redraw); }
}
// Progress erased on this device is erased in the database too: at once if it can be, and if not (offline), the
// next time there is a sync. The codes still to go are kept until then.
const GONE = "flags-gone";
function forget(code) {
  let list = [];
  try { list = JSON.parse(localStorage.getItem(GONE)) || []; } catch {}
  if (code) list.push(code);
  list = [...new Set(list.filter(okCode))].filter((c) => c !== store.code);
  const keep = () => { try { if (list.length) localStorage.setItem(GONE, JSON.stringify(list)); else localStorage.removeItem(GONE); } catch {} };
  keep();
  if (!DB) return;
  for (const c of [...list]) fetch(`${DB}/v1/${c}.json`, { method: "DELETE" }).then((r) => {
    if (!r.ok) return;
    try { list = JSON.parse(localStorage.getItem(GONE)) || []; } catch { list = []; }   // as it is now: another erase may have added to it
    list = list.filter((x) => x !== c); keep();
  }, () => {});
}
function paintSync() { for (const line of document.querySelectorAll(".syncline")) line.textContent = syncText(); }
// Hints go on their own: the database refuses a whole batch if it refuses any of it, and a hint must never hold
// up progress.
async function push(leaving) {
  const dirty = Object.keys(store.dirty), isHint = (p) => p.startsWith("hints/");
  const sent = await Promise.allSettled([send(dirty.filter((p) => !isHint(p)), leaving), send(dirty.filter(isHint), leaving)]);
  const bad = sent.find((r) => r.status === "rejected");
  if (bad) throw bad.reason;
}
async function send(paths, leaving) {
  if (!DB || !paths.length) return;
  if (store.unmerged) throw new Error("not merged yet");   // see useCode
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
  // After a sync that failed, a sync and not a bare push: what is there is fetched and merged before anything goes up.
  pushTimer = setTimeout(() => store.unmerged || sync$.failed ? sync() : push().then(() => { sync$.at = Date.now(); sync$.failed = false; }, () => { sync$.failed = true; }).then(paintSync), 1500);
}

// ---- Start ----
// The part of the screen that can be seen, for style.css: on an iPhone the keyboard covers the page without
// resizing it, and only this says how much is left and how far Safari has slid the page up.
// A short screen (an iPhone 13 mini in Safari has 629 of height; a Pixel 10 over 800): the flag is a little smaller
// throughout, so the card under it has room for its text. Measured once, with no keyboard up.
// The height the flag's space gets on a phone is settled here too, from the whole screen, and then left alone: a
// question is laid out from the top down (flag, answer box, buttons) and comes to less than what a keyboard leaves,
// so it fits whether the keyboard is up, down, or up without the browser saying so. It used to be stretched to
// the height the browser reported, which made the flag change size with the keyboard, and Chrome on Android
// sometimes reports nothing until the app is restarted, which left the answer box under the keyboard (Seb, 28 Dec 2026).
// How much the keyboard leaves differs from phone to phone, so it is remembered from the last time it was up, and the
// answer box sits just above the keys with the flag in the middle of the space over it. The flags' own size doesn't
// depend on it. A new figure waits for the next question, so nothing moves under the learner's eyes. (Seb, 28 Dec
// 2026, on a big gap there; and then: don't change the flag sizes)
const ROOM = "flags-room";
let measured = 0, tall = 0, room = {}, need = 0, noting;
try { room = JSON.parse(localStorage.getItem(ROOM)) || {}; } catch {}
function note() {   // the keyboard has been up and still for a moment
  clearTimeout(noting);
  noting = setTimeout(() => {
    const h = Math.round(window.visualViewport ? visualViewport.height : innerHeight);
    if (document.activeElement?.id !== "answer" || innerWidth > 599 || h < tall * 0.4 || h > tall - 150 || (room.w === innerWidth && room.h === h)) return;
    room = { w: innerWidth, h };
    try { localStorage.setItem(ROOM, JSON.stringify(room)); } catch {}
  }, 500);
}
function fit() {
  // The bar, the strip, the answer row and the gaps take 148, and there is a little under the row. Until a keyboard
  // has been seen: about half the screen, or 340 on a small iPhone.
  const low = tall < 700, half = low ? 340 : tall / 2, left = room.w === innerWidth ? room.h : half;
  // The tallest a flag gets: one of the usual shape (3 by 2) is then the full width of the screen.
  const flag = Math.max(96, Math.min((innerWidth - 32) / 1.5, half - 156));
  const space = Math.max(96, Math.min(tall * 0.4, left - 148 - (low ? 8 : 16)));   // the answer's map needs its share
  const set = (name, n) => document.documentElement.style.setProperty(name, Math.round(n) + "px");
  set("--tall", flag); set("--stage", space);
  need = space + 148;
}
function measure() {
  if (innerWidth !== measured) { measured = innerWidth; tall = 0; }   // turned round, or unfolded
  if (innerHeight <= tall) return;
  tall = innerHeight;
  document.documentElement.classList.toggle("low", tall < 700);
  fit();
}
measure();
addEventListener("resize", measure);
if (window.visualViewport) {
  // While a keyboard slides up, Chrome can say for a moment that far less is left than there will be, and the flag shrank
  // and sprang back (Seb, 28 Dec 2026). So a height the question doesn't fit in only counts once it has lasted.
  let last = 0, doubt = 0;
  const seen = (sure) => {
    if (visualViewport.scale > 1.01) return;   // pinched in to look closer: leave the layout alone (a session can't be: style.css)
    if (visualViewport.height >= need) { clearTimeout(doubt); doubt = 0; }
    else if (sure !== true) { doubt ||= setTimeout(() => { doubt = 0; seen(true); }, 600); return; }
    document.documentElement.style.setProperty("--vvh", visualViewport.height + "px");
    document.documentElement.style.setProperty("--vvt", visualViewport.offsetTop + "px");
    if (visualViewport.height !== last) { last = visualViewport.height; note(); }
  };
  visualViewport.addEventListener("resize", seen); visualViewport.addEventListener("scroll", seen);
  // Asked again at the moments a report has been known to go missing: the answer box gaining or losing the
  // keyboard, and the app coming back to the front.
  const again = () => { for (const ms of [0, 150, 400, 900]) setTimeout(seen, ms); };
  for (const type of ["focusin", "focusout", "resize", "pageshow", "visibilitychange"]) (type === "visibilitychange" ? document : window).addEventListener(type, again);
  seen();
}
if (!okCode(store.code)) { store.code = newCode(); save(); }
// Ask the browser not to clear this site's storage when space runs short. (Safari still clears a site that
// isn't on the home screen after a week unvisited; the database copy and the sync link cover that.)
navigator.storage?.persist?.().catch(() => {});

addEventListener("hashchange", route);
addEventListener("online", () => sync());
// What another tab has just saved (see adopt). A new sync code there is a join or an erase: this page starts again on it.
const fromOther = () => {
  const took = adopt();
  if (took === "code") location.reload();
  else if (took && view !== "learn" && view !== "map" && !document.querySelector("dialog[open]") && document.activeElement?.tagName !== "INPUT") render();
};
addEventListener("storage", (e) => { if (e.key === KEY) fromOther(); });
// A window that stays in view on a desk isn't "coming back to the front" when it is clicked on, so it never asked
// the database what the phone had done since: it asks when it is given the focus too, at most twice a minute.
addEventListener("focus", () => { if (Date.now() - sync$.at > 30000) sync(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") { fromOther(); sync(); if (view === "today" || resting()) render(); }
  else { clearTimeout(pushTimer); push(true).catch(() => {}); }
});
route();
sync();

// Keep the site on the device for offline use. When a new version has been fetched, load it at the next
// quiet moment (never in the middle of a question).
if ("serviceWorker" in navigator && location.protocol === "https:") {
  let had = !!navigator.serviceWorker.controller;
  // "none": the browser's own cache (GitHub Pages lets it keep a file ten minutes) is skipped for sw.js and the
  // list it loads. GitHub's servers can still hand out a new one with an old one just after a release; sw.js
  // then refuses to install, and it is tried again later.
  navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then((reg) => {
    // A home-screen app can sit open for days: look for a new version each time it comes back to the front.
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
  }, () => {});
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!had) { had = true; return; }   // the first worker taking charge of a first visit; the next one is an update
    if (view === "learn" || busyTyping()) reloadWhenIdle = true; else location.reload();   // not under a hint being typed
  });
}
