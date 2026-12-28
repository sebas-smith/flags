// Checks the rules in core.js.  node tools/test.mjs
import assert from "node:assert/strict";
import * as core from "../core.js";

// ---- Typed answers ----
const J = (typed, code) => core.judge(typed, code);
const right = [
  ["France", "fr"], ["france ", "fr"], ["FRANCE", "fr"], ["Frnace", "fr"], ["Cote d'Ivoire", "ci"], ["Côte d’Ivoire", "ci"], ["ivory coast", "ci"],
  ["Czech Republic", "cz"], ["czechia", "cz"], ["Turkey", "tr"], ["Türkiye", "tr"], ["USA", "us"], ["United States", "us"], ["america", "us"],
  ["UK", "gb"], ["United Kingdom", "gb"], ["UAE", "ae"], ["Burma", "mm"], ["Swaziland", "sz"], ["eswatini", "sz"], ["DRC", "cd"], ["DR Congo", "cd"],
  ["Democratic Republic of the Congo", "cd"], ["Republic of the Congo", "cg"], ["Congo-Brazzaville", "cg"], ["North Korea", "kp"], ["south korea", "kr"],
  ["St Lucia", "lc"], ["Saint Lucia", "lc"], ["St. Kitts and Nevis", "kn"], ["Trinidad & Tobago", "tt"], ["Bosnia", "ba"], ["The Gambia", "gm"],
  ["Kyrgyzstan", "kg"], ["Kyrgystan", "kg"], ["Kazakstan", "kz"], ["Phillipines", "ph"], ["Vatican", "va"], ["Holland", "nl"], ["East Timor", "tl"],
  ["Cabo Verde", "cv"], ["Macedonia", "mk"], ["Palestine", "ps"], ["Taiwan", "tw"], ["Kosovo", "xk"], ["Guinea-Bissau", "gw"], ["Guinea Bissau", "gw"],
  ["Sao Tome and Principe", "st"], ["Micronesia", "fm"], ["Papua New Guinea", "pg"], ["Equatorial Guinea", "gq"], ["Dominican Republic", "do"],
];
for (const [typed, code] of right) assert.equal(J(typed, code).ok, true, `"${typed}" should be right for ${code}: ${JSON.stringify(J(typed, code))}`);

// One country's name is never let through as a slip for another.
const wrong = [
  ["Niger", "ng", "ne"], ["Nigeria", "ne", "ng"], ["Mali", "mt", "ml"], ["Malta", "ml", "mt"], ["Guinea", "gw", "gn"], ["Guinea", "gq", "gn"],
  ["Dominica", "do", "dm"], ["Dominican Republic", "dm", "do"], ["Sudan", "ss", "sd"], ["South Sudan", "sd", "ss"], ["Austria", "au", "at"],
  ["Australia", "at", "au"], ["Slovakia", "si", "sk"], ["Slovenia", "sk", "si"], ["Oman", "ro", "om"], ["Iran", "iq", "ir"], ["Iraq", "ir", "iq"],
  ["Chad", "ro", "td"], ["Romania", "td", "ro"], ["Indonesia", "mc", "id"], ["Ireland", "is", "ie"], ["Iceland", "ie", "is"], ["Gambia", "zm", "gm"],
  ["Zambia", "gm", "zm"], ["Liberia", "ly", "lr"], ["Libya", "lr", "ly"], ["Samoa", "so", "ws"], ["India", "id", "in"],
];
for (const [typed, shown, said] of wrong) assert.deepEqual(J(typed, shown), { ok: false, other: said }, `"${typed}" for ${shown}`);
assert.equal(J("Nigeri", "ne").ok, undefined, "between Niger and Nigeria: ask, don't mark");
assert.ok(J("Nigeri", "ng").ask);
assert.ok(J("Congo", "cg").ask); assert.ok(J("Congo", "cd").ask); assert.ok(J("Korea", "kr").ask); assert.ok(J("  ", "fr").ask);
assert.equal(J("zzzz", "fr").ok, false);
assert.equal(J("Germany", "fr").other, "de");
assert.equal(J("Dominican", "do").ok, true); assert.deepEqual(J("Dominican", "dm"), { ok: false, other: "do" });
assert.equal(J("Irland", "ie").ok, true); assert.equal(J("Czech", "cz").ok, true); assert.equal(J("Swiss", "ch").ok, true);

// No spelling belongs to two countries, and every country answers to its own name.
const seen = new Map();
for (const c of core.countries) {
  assert.equal(J(c.n, c.c).ok, true, `${c.n} should be right for itself`);
  for (const a of c.a) { assert.ok(!seen.has(a), `"${a}" is both ${seen.get(a)} and ${c.c}`); seen.set(a, c.c); }
}

// ---- A learner's first weeks ----
const DAY = 86400e3, MIN = 60e3;
let now = new Date(2026, 11, 21, 9, 0).getTime();
const store = core.emptyStore();
let q = core.today(store, now);
assert.equal(q.fresh.length, 10); assert.equal(q.left, 10); assert.equal(q.reverse.length, 0);
assert.equal(core.pick(store, now), "f_" + core.countries[0].c);

// Day 1: miss every new flag, then get each right ten minutes on.
for (let i = 0; i < 10; i++) { const id = core.pick(store, now); assert.ok(!store.cards[id]); core.answer(store, id, false, now); now += 20e3; }
q = core.today(store, now);
assert.equal(q.left, 0, "nothing more until the ten minutes are up"); assert.equal(q.later.length, 10);
assert.equal(core.pick(store, now), null); assert.ok(core.pick(store, now, true), "unless asked to go ahead");
now += 11 * MIN;
q = core.today(store, now); assert.equal(q.learning.length, 10);
for (let i = 0; i < 10; i++) { const id = core.pick(store, now); core.answer(store, id, true, now); assert.equal(store.cards[id].s, 2); now += 10e3; }
q = core.today(store, now);
assert.equal(q.left, 0); assert.equal(q.later.length, 0); assert.equal(q.reverse.length, 0, "the other direction waits for another day");
assert.equal(core.streak(store, now), 1);
assert.equal(store.days[core.dayKey(now)].n, 20); assert.equal(store.days[core.dayKey(now)].c, 10);

// Day 2: yesterday's ten are due, with ten more new ones; the reverse cards still wait (their flags were seen today).
now += DAY;
q = core.today(store, now);
assert.equal(q.reviews.length, 10); assert.equal(q.fresh.length, 10); assert.equal(q.reverse.length, 10);
let asked = [];
for (let id; (id = core.pick(store, now, false, asked.at(-1))); ) { asked.push(id); core.answer(store, id, true, now); now += 10e3; if (asked.length > 60) break; }
// Whichever of a country's two cards came first today, the other did not follow.
for (const id of asked) assert.ok(!asked.includes(core.sibling(id)), `${id} and its sibling both came up on one day`);
assert.equal(asked.filter((id) => id[0] === "f" && asked.indexOf(id) >= 10).length, 10, "ten new flags");
assert.equal(asked.slice(0, 10).every((id) => id[0] === "f"), true, "reviews first");

// A fortnight of right answers: everything met is known, both ways.
for (let d = 0; d < 40; d++) {
  now = core.dayEnd(now) + 5 * 3600e3;
  for (let n = 0, id; (id = core.pick(store, now, true)) && n < 500; n++) { core.answer(store, id, true, now); now += 8e3; }
}
const sum = core.summary(store, now);
assert.equal(sum.started, 197); assert.equal(sum.both, 197, JSON.stringify(sum));
assert.ok(sum.recall > 0.85 && sum.recall <= 1, "recall " + sum.recall);
assert.ok(Object.keys(store.days).length >= 25, "answers on most days");

// A miss on a known card brings it back the same day and counts as forgotten.
const some = "f_fr", before = structuredClone(store.cards[some]);
now = Math.max(now, before.d) + 1000;
const undo = core.answer(store, some, false, now);
assert.equal(store.cards[some].s, 3); assert.equal(store.cards[some].l, before.l + 1); assert.ok(store.cards[some].d - now <= 11 * MIN);
core.undo(store, some, undo, now);
assert.deepEqual(store.cards[some], before, "undo puts the card back");

// The card after an answer is never a country that the answer screen has just named.
{
  const s = core.emptyStore(); let t = new Date(2026, 11, 21, 9, 0).getTime();
  for (const code of ["fr", "nl", "lu", "ru"]) core.answer(s, "f_" + code, true, t);
  t = Math.max(...Object.values(s.cards).map((r) => r.d)) + 1000;
  for (let i = 0; i < 40; i++) {
    const id = core.pick(s, t, false, "f_fr", new Set(["nl", "lu"]));
    assert.ok(id === "f_ru" || !s.cards[id], `picked ${id}, which was just named`);
  }
  assert.equal(core.pick(s, t, false, "f_fr", new Set(["nl", "lu", "ru"])).slice(0, 2), "f_", "with nothing else due it still gives a card");
  const fresh = core.emptyStore(), first = core.countries[0].c, second = core.countries[1].c;
  assert.equal(core.pick(fresh, t, false, null, new Set([first])), "f_" + second, "a new flag that was just named waits a turn");
}

// ---- Two devices ----
const phone = core.emptyStore(), laptop = core.emptyStore();
core.answer(phone, "f_fr", true, 1000); core.answer(phone, "f_de", true, 2000);
core.answer(laptop, "f_fr", false, 5000); core.answer(laptop, "f_it", true, 6000);
const server = { cards: {}, days: {} };
const send = (dev) => { for (const p of Object.keys(dev.dirty)) { const [k, id] = p.split("/"); if (id) server[k][id] = core.at(dev, p); else server[k] = core.at(dev, p); } dev.dirty = {}; };
core.merge(phone, server); send(phone);
core.merge(laptop, structuredClone(server)); send(laptop);
core.merge(phone, structuredClone(server)); send(phone);
assert.deepEqual(Object.keys(phone.cards).sort(), ["f_de", "f_fr", "f_it"]);
assert.deepEqual(phone.cards, laptop.cards);
assert.equal(phone.cards.f_fr.t, 5000, "the later answer wins");
assert.equal(Object.keys(phone.dirty).length, 0);
// Rubbish in the database is ignored.
const clean = core.emptyStore();
assert.equal(core.merge(clean, { cards: { f_zz: { t: 1 }, f_fr: "x", "__proto__": { t: 1 }, f_de: { t: 9, s: 7 } }, days: { nope: { t: 1, n: 1 } }, meta: { t: 5, newPerDay: 999 } }), 1);
assert.deepEqual(clean.cards, {}); assert.equal(clean.meta.newPerDay, 30);
assert.equal(core.merge(core.emptyStore(), null), 0);

// ---- Choices ----
for (const c of core.countries) {
  const o = core.choices(c.c);
  assert.equal(o.length, 6); assert.equal(new Set(o).size, 6); assert.ok(o.includes(c.c));
}
// ---- Christmas Day ----
// Every country has a greeting, and a line on Christmas somewhere never names another of the 197: the answer
// screen must not name a flag that may still be asked today.
{
  const xmas = (await import("../data/xmas.js")).default;
  for (const c of core.countries) {
    const x = xmas[c.c];
    assert.ok(x && x[0] && x[1], `no Christmas greeting for ${c.c}`);
    assert.ok(x[3].length <= 240, `the Christmas line for ${c.c} is too long for the card`);
    for (const o of core.countries) if (o !== c) assert.ok(!new RegExp(`\\b${o.n}\\b`).test(x[3]), `the Christmas line for ${c.c} names ${o.n}`);
  }
}
// ---- Hints ----
// Each is short enough for its box and never names another of the 197 (it is on the answer screen).
for (const c of core.countries) {
  assert.ok(c.h && c.h.length <= 112, `the hint for ${c.c} is missing or too long`);
  const rest = c.h.replaceAll(c.n, "");
  for (const o of core.countries) if (o !== c) assert.ok(!new RegExp(`\\b${o.n}\\b`, "i").test(rest), `the hint for ${c.c} names ${o.n}`);
}
{
  const a = core.emptyStore(), b = core.emptyStore();
  assert.equal(core.hint(a, "fr").own, false);
  core.setHint(a, "fr", "  my   own ", 10);
  assert.deepEqual(core.hint(a, "fr"), { text: "my own", own: true });
  assert.equal(core.merge(b, { hints: structuredClone(a.hints) }), 1);
  assert.equal(core.hint(b, "fr").text, "my own", "a hint reaches the other device");
  core.setHint(b, "fr", "", 20); core.merge(a, { hints: structuredClone(b.hints) });
  assert.equal(core.hint(a, "fr").own, false, "and so does taking it away");
  assert.equal(core.merge(core.emptyStore(), { hints: { zz: { x: "a", t: 1 }, fr: { x: 5, t: 1 }, de: { x: "a".repeat(500), t: 1 } } }), 0, "rubbish is ignored");
}
// ---- The Map page ----
// Every country is on one map. On each, at every size it was worked out for: every dot is inside its country, every line
// goes from its dot to the edge of its flag, no two lines cross, none goes behind a flag or a name or through another
// country's dot, no flags touch, none stands on the land being studied, and all is inside the map and clear of the button.
{
  const atlas = await import("../atlas.js"), { between, width, FOOT } = await import("./atlas.mjs"), plans = (await import("../data/atlas.js")).default, world = (await import("../data/map.js")).default;
  assert.deepEqual(atlas.regions.flatMap((r) => r.codes).sort(), core.countries.map((c) => c.c).sort());
  const holds = (ring, x, y) => { let c = false; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) if (ring[i + 1] > y !== ring[j + 1] > y && x < ((ring[j] - ring[i]) * (y - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) c = !c; return c; };
  const big = (ring) => { let a = 0; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) a += ring[j] * ring[i + 1] - ring[i] * ring[j + 1]; return Math.abs(a); };
  for (const r of atlas.regions) for (const plan of plans[r.name]) {
    const where = `${r.name} at ${plan.W}x${plan.H}`, f = atlas.frame(r), count = { touch: 0, cross: 0, behind: 0, dots: 0 }, near = (a, b) => Math.abs(a - b) < 0.3;
    assert.deepEqual(plan.pins.map((p) => p[0]), r.codes, `${where} is out of date: run tools/atlas.mjs`);
    const pins = plan.pins.map(([code, x, y, w, below, lines, path]) => {
      const c = core.byCode.get(code), h = w / c.ar, half = Math.max(w, ...lines.map(width)) / 2, name = lines.length * atlas.LINE, dot = path[0], end = path[path.length - 1];
      assert.equal(lines.join(" "), c.n);
      const box = [x - half, y - h / 2 - (below ? 0 : name), x + half, y + h / 2 + (below ? name : 0)];
      assert.ok(box[0] >= -plan.W / 2 && box[2] <= plan.W / 2 && box[1] >= -plan.H / 2 && box[3] <= plan.H / 2 - FOOT + 8, `${code} sticks out: ${where}`);
      assert.ok((near(end[0], x) && near(Math.abs(end[1] - y), h / 2)) || (near(end[1], y) && near(Math.abs(end[0] - x), w / 2)), `${code}'s line misses its flag: ${where}`);
      if (end[0] === x) assert.equal(end[1] > y, !below, `${code}'s line meets its name: ${where}`);
      const lon = ((dot[0] - plan.x) * plan.unit) / f.k + f.lon, lat = f.lat - (dot[1] - plan.y) * plan.unit, rings = (world.shapes[code] || []).map(([ring]) => ring);
      if (rings.some((ring) => big(ring) * Math.cos((lat * Math.PI) / 180) > 0.2) && code !== "ki") assert.ok(rings.some((ring) => [-360, 0, 360].some((turn) => holds(ring, lon + turn, lat))), `${code}'s dot is outside it: ${where}`);
      const [sx, sy] = atlas.spot(code), off = lon - sx, across = Math.abs(off - Math.round(off / 360) * 360);
      assert.ok(Math.abs(dot[0]) < plan.W / 2 && Math.abs(dot[1]) < plan.H / 2 && across < 25 && Math.abs(lat - sy) < 20, `${code}'s dot is far away: ${where}`);
      return { code, box: [box[0] + 0.2, box[1] + 0.2, box[2] - 0.2, box[3] - 0.2], dot, path };
    });
    for (const a of pins) for (const b of pins) {
      if (a.code < b.code) between(a, b, count);
      assert.ok(!(b.dot[0] > a.box[0] && b.dot[0] < a.box[2] && b.dot[1] > a.box[1] && b.dot[1] < a.box[3]), `${a.code} covers ${b.code}: ${where}`);
    }
    // The land's frame, which no flag may stand on.
    const land = [plan.x - f.w / plan.unit / 2 + 1, plan.y - f.h / plan.unit / 2 + 1, plan.x + f.w / plan.unit / 2 - 1, plan.y + f.h / plan.unit / 2 - 1];
    for (const p of pins) assert.ok(p.box[2] <= land[0] || p.box[0] >= land[2] || p.box[3] <= land[1] || p.box[1] >= land[3], `${p.code} stands on the land: ${where}`);
    assert.deepEqual(count, { touch: 0, cross: 0, behind: 0, dots: 0 }, where);
  }
}
// ---- Names written on flags ----
{
  const garble = (await import("../data/garble.js")).default, fs = await import("node:fs");
  const written = { sv: 39, ni: 34, cr: 34, do: 19, bo: 7, py: 20 };   // how many letters each has
  for (const [code, n] of Object.entries(written)) assert.equal(garble[code].letters.length, n, `letters on ${code}`);
  assert.deepEqual(Object.keys(garble).sort(), ["af", "bn", "bo", "cr", "do", "eg", "ni", "py", "sv"]);
  const pieces = (svg) => [...svg.matchAll(/ d="([^"]*)"/g)].reduce((n, m) => n + m[1].match(/m/gi).length, 0);
  for (const code in garble) {
    const [a, b] = ["flags/", "flags/plain/"].map((d) => fs.readFileSync(new URL(`../${d}${code}.svg`, import.meta.url), "utf8"));
    assert.ok(pieces(b) < pieces(a) && pieces(b) > 0 && b.includes("</svg>"), `${code} still has its writing`);
  }
}
console.log("all passed");
