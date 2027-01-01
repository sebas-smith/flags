// Checks the rules in core.js.  node tools/test.mjs
import fs from "node:fs";
import assert from "node:assert/strict";
import * as core from "../core.js";

process.env.TZ = "Europe/London";   // the days the clocks change are checked below, wherever this runs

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
  ["U.S.", "us"], ["U.S.A.", "us"], ["u.s.a", "us"], ["U. S. A.", "us"], ["U.K.", "gb"], ["U.A.E.", "ae"], ["D.R.C.", "cd"], ["D.R. Congo", "cd"], ["S. Korea", "kr"],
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
  for (const o of core.countries) if (o !== c) for (const a of [o.n, ...o.a]) assert.ok(!J(a, c.c).ok, `"${a}" should be wrong for ${c.c}`);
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
assert.equal(q.reviews.length, 10); assert.equal(q.fresh.length, 10); assert.equal(q.reverse.length, 0);
let asked = [];
const count = q.left;
for (let id; (id = core.pick(store, now, false, asked.at(-1))); ) {
  asked.push(id); core.answer(store, id, true, now); now += 10e3;
  assert.equal(core.today(store, now).left, count - asked.length, "each answer takes one off what is left");
  if (asked.length > 60) break;
}
assert.equal(asked.length, count, "as many questions as Today said");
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

// A country with both its cards waiting is counted once, and asked once: the one that has waited longer, or the one
// being learnt. The other comes another day.
{
  const t = new Date(2026, 11, 21, 9, 0).getTime(), end = core.dayEnd(t);
  const card = (s, d) => ({ s, d, st: 5, df: 5, r: 3, l: 0, ls: 0, sd: 5, lr: t - 5 * DAY, f: t - 20 * DAY, t: t - 5 * DAY });
  for (const [f, n, first] of [[card(2, t - DAY), card(2, t - 2 * DAY), "n_fr"], [card(2, t - DAY), card(2, t - DAY), "f_fr"], [card(3, t - DAY), card(2, t - 2 * DAY), "f_fr"], [card(2, end + DAY), card(2, t), "n_fr"]]) {
    const s = core.emptyStore(); s.cards = { f_fr: f, n_fr: n };
    const q = core.today(s, t);
    assert.equal(q.left - q.fresh.length, 1); assert.equal([...q.learning, ...q.reviews][0], first);
    core.answer(s, first, true, t);
    assert.equal(core.today(s, t + MIN).left, q.fresh.length, "the other one is held back");
    if (first === "n_fr" && f.d < end) assert.equal(core.daysToReview(s, t + MIN), 1, "until tomorrow");
  }
  const s = core.emptyStore();
  assert.equal(core.daysToReview(s, t), null);
  s.cards = { f_fr: card(2, t + 3 * DAY), f_de: card(2, t + 9 * DAY) };
  assert.equal(core.daysToReview(s, t), 3);
  assert.equal(core.daysToReview(s, t + 17 * 3600e3), 3, "at two in the morning it is still the evening before");
}
// Asking for more flags gives that many, however many were met today.
{
  const t = new Date(2026, 11, 21, 9, 0).getTime(), k = core.dayKey(t);
  for (const [met, x, pace] of [[10, 0, 10], [20, 0, 10], [15, 5, 10], [15, 5, 5]]) {
    const s = core.emptyStore(); s.meta.newPerDay = pace;
    for (const c of core.countries.slice(0, met)) core.answer(s, "f_" + c.c, true, t);
    s.days[k].x = x;
    assert.equal(core.today(s, t).fresh.length, 0);
    s.days[k].x = core.moreToday(s, t, 5);
    assert.equal(core.today(s, t).fresh.length, 5, `${met} met, ${x} extra, ${pace} a day`);
  }
  assert.equal(core.moreToday(core.emptyStore(), t, 5), 5);
}
// A streak goes by the date, over the days the clocks change too (28 March and 31 October 2027 in London).
for (const [month, day] of [[2, 30], [10, 2]]) {
  const s = core.emptyStore();
  for (let i = 0; i < 11; i++) s.days[core.dayKey(new Date(2027, month, day - i, 12).getTime())] = { n: 1, t: 1 };
  for (const [h, m] of [[4, 30], [12, 0], [23, 30], [27, 30]]) assert.equal(core.streak(s, new Date(2027, month, day, h, m).getTime()), 11, `${h}:${m}`);
  assert.equal(core.streak(s, new Date(2027, month, day + 1, 9).getTime()), 11, "today hasn't started");
  assert.equal(core.streak(s, new Date(2027, month, day + 2, 9).getTime()), 0);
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
const originals = JSON.parse(fs.readFileSync(new URL("../tools/hints.json", import.meta.url)));
for (const c of core.countries) {
  assert.equal(c.h, originals[c.c]);
  const s = core.emptyStore();
  s.hints[c.c] = { x: "Personal hint", t: 1 };
  assert.deepEqual(core.hint(s, c.c), { text: c.h, own: false });
  core.setHint(s, c.c, "Personal hint", 2);
  assert.equal(core.hint(s, c.c).own, true);
  core.setHint(s, c.c, "", 3);
  assert.equal(core.hint(s, c.c).text, c.h);
  assert.deepEqual(core.savedHints(s, c.c), ["Personal hint"]);
}
{
  const s = core.emptyStore(), backup = { hints: { dm: { x: "My note", saved: ["Second"] } }, cards: { ignored: true } };
  assert.equal(core.importHints(s, backup, 1), 2);
  assert.equal(core.importHints(s, backup, 2), 0);
  assert.deepEqual(s.cards, {});
  assert.deepEqual(core.savedHints(s, "dm"), ["My note", "Second"]);
  assert.equal(core.hint(s, "dm").text, originals.dm);
}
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
  assert.deepEqual(core.savedHints(a, "fr"), ["my own"]);
  core.setHint(a, "fr", "Another hint", 30);
  core.setHint(a, "fr", "my own", 40);
  assert.deepEqual(core.savedHints(a, "fr"), ["my own", "Another hint"]);
  core.merge(b, { hints: structuredClone(a.hints) });
  assert.deepEqual(core.savedHints(b, "fr"), core.savedHints(a, "fr"));
  assert.equal(core.merge(core.emptyStore(), { hints: { zz: { x: "a", t: 1 }, fr: { x: 5, t: 1 }, de: { x: "a".repeat(500), t: 1 } } }), 0, "rubbish is ignored");
}
// Hints written on two devices are all kept, a deleted one stays deleted, and both devices end up the same.
{
  const meet = (a, b) => { for (let i = 0; i < 2; i++) { core.merge(a, { hints: structuredClone(b.hints) }); core.merge(b, { hints: structuredClone(a.hints) }); } };
  const same = (a, b, hints, used) => {
    for (const s of [a, b]) { assert.deepEqual(core.savedHints(s, "fr").sort(), [...hints].sort()); assert.equal(core.hint(s, "fr").own ? core.hint(s, "fr").text : "", used); }
    assert.deepEqual(a.hints, b.hints);
    assert.equal(core.merge(a, { hints: structuredClone(b.hints) }), 0, "and there is nothing more to take");
  };
  const a = core.emptyStore(), b = core.emptyStore();
  core.setHint(a, "fr", "phone", 10); core.setHint(b, "fr", "laptop", 20);
  core.merge(b, { hints: structuredClone(a.hints) });
  assert.ok(b.dirty["hints/fr"], "the joined record is sent");
  meet(a, b); same(a, b, ["phone", "laptop"], "laptop");
  // Deleted on one while the other, which hasn't heard, writes another.
  core.deleteHint(a, "fr", "phone", 30); core.setHint(b, "fr", "third", 40);
  meet(a, b); same(a, b, ["laptop", "third"], "third");
  assert.ok(!JSON.stringify(a.hints).includes("phone"), "the words of a deleted hint are not kept");
  // The one in use is deleted: back to the site's. Written again later, it is back.
  core.deleteHint(b, "fr", "third", 50); meet(a, b); same(a, b, ["laptop"], "");
  core.setHint(a, "fr", "third", 60); meet(a, b); same(a, b, ["laptop", "third"], "third");
  // Deleted on one, chosen again later on the other: kept.
  core.deleteHint(a, "fr", "laptop", 70); core.setHint(b, "fr", "laptop", 80);
  meet(a, b); same(a, b, ["laptop", "third"], "laptop");
  // Records from before there were marks: both kept, and a deletion still counts.
  const c = core.emptyStore(), d = core.emptyStore();
  c.hints.fr = { x: "old", t: 10, saved: ["older"], selected: true }; d.hints.fr = { x: "other", t: 20, saved: ["older"], selected: true };
  meet(c, d); same(c, d, ["old", "older", "other"], "other");
  core.deleteHint(c, "fr", "older", 30); core.merge(c, { hints: { fr: { x: "other", t: 20, saved: ["older"], selected: true } } });
  assert.ok(!core.savedHints(c, "fr").includes("older"));
  // Bringing it back from a backup is a choice too.
  assert.equal(core.importHints(c, { hints: { fr: { x: "older" } } }, 40), 1);
  meet(c, d); same(c, d, ["old", "older", "other"], "other");
}
// ---- The Map page ----
// Every country is on one map, and every map, at each of its sizes, is as its flags were placed by hand and has nothing
// wrong with it: each dot in its country, each line from there to the edge of its flag, no lines crossing or going behind
// a flag, a name or another dot, nothing covering a country of the region, nothing touching or off the map (see check).
{
  const atlas = await import("../atlas.js"), { SHAPES, file, plan, check } = await import("./atlas.mjs"), plans = (await import("../data/atlas.js")).default;
  assert.deepEqual(atlas.regions.flatMap((r) => r.codes).sort(), core.countries.map((c) => c.c).sort());
  for (const r of atlas.regions) {
    const hand = JSON.parse(fs.readFileSync(file(r), "utf8"));
    const made = SHAPES.map(([W, H]) => plan(r, W, H, hand[`${W}x${H}`]));
    assert.deepEqual(plans[r.name], JSON.parse(JSON.stringify(made)), `${r.name} is out of date: run tools/atlas.mjs`);
    for (const p of made) assert.deepEqual(check(r, p).bad, [], `${r.name} at ${p.W}x${p.H}`);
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
