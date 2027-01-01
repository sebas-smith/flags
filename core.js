// The parts with no page in them: reading a typed answer, deciding which card comes next, scheduling, and
// merging two devices' progress. tools/test.mjs runs these in Node.
import data from "./data/data.js";
import { fsrs, generatorParameters, createEmptyCard, Rating } from "./vendor/ts-fsrs.js";

export const countries = data.countries;
export const groups = data.groups;
export const byCode = new Map(countries.map((c) => [c.c, c]));

// ---- Reading a typed country name ----

// Same rule as tools/build.mjs (norm): keep the two in step. Dots between single letters close up, so that
// "U.S.A." reads as "usa"; any other dot is a space ("St. Lucia").
export const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ")
  .replace(/\b([a-z])\.\s*(?=[a-z]\b)/g, "$1").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w && w !== "the").map((w) => (w === "st" ? "saint" : w)).join(" ");

const spellings = new Map();   // accepted spelling -> country code
for (const c of countries) for (const a of c.a) spellings.set(a, c.c);

// Slips between two strings: a letter added, dropped or changed, or two neighbours swapped, each count one.
// Anything past max comes back as max + 1.
export function edits(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before = null, prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = prev; prev = row;
  }
  return Math.min(prev[b.length], max + 1);
}

// What a typed answer amounts to, for the country whose flag is showing:
//   { ok: true, spelt }    right; spelt is true when it was only close (the page then shows the spelling)
//   { ok: false, other }   wrong; other is the country they named, if it was one
//   { ask: "..." }         can't tell yet: nothing is marked, the page asks for more
export function judge(typed, code) {
  const q = norm(typed);
  if (!q) return { ask: "Type the country's name, or press Don't know." };
  if (data.ambiguous[q]) return { ask: data.ambiguous[q] };
  const exact = spellings.get(q);
  if (exact) return exact === code ? { ok: true } : { ok: false, other: exact };
  // A slip of the keyboard is let through, but never one that lands as near to another country (Niger and
  // Nigeria, Mali and Malta): short names must be exact, longer ones get one or two letters' grace.
  const grace = q.length <= 4 ? 0 : q.length <= 8 ? 1 : 2;
  if (!grace) return { ok: false };
  const near = new Map();
  for (const [a, c] of spellings) {
    const d = edits(q, a, grace);
    if (d <= grace && d < (near.get(c) ?? 9)) near.set(c, d);
  }
  if (!near.size) return { ok: false };
  const ranked = [...near].sort((x, y) => x[1] - y[1]);
  if (ranked.length > 1 && ranked[0][1] === ranked[1][1]) return { ask: "That is close to more than one country. Type it in full." };
  return ranked[0][0] === code ? { ok: true, spelt: true } : { ok: false, other: ranked[0][0] };
}

// ---- Days ----
// A day runs from 4 in the morning, so a session past midnight still counts as the evening's.
const SHIFT = 4 * 3600e3;
const dateKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const dayKey = (ms) => dateKey(new Date(ms - SHIFT));
export function dayEnd(ms) {
  const d = new Date(ms - SHIFT);
  d.setHours(24, 0, 0, 0);
  return d.getTime() + SHIFT;
}

// ---- Cards ----
// Two cards a country, each on its own schedule: "f_fr" shows the flag and asks the name, "n_fr" shows the
// name and asks the flag. A card that hasn't been met has no record. A record:
//   s state (1 learning, 2 review, 3 relearning)   d due (ms)   st stability (days)   df difficulty
//   r times answered   l times forgotten   ls learning step   sd days scheduled   lr last answered (ms)
//   f first met (ms)   t last changed (ms): the newer record wins when two devices disagree
export const cid = (dir, code) => `${dir}_${code}`;
export const parts = (id) => ({ dir: id[0], code: id.slice(2) });
export const sibling = (id) => cid(id[0] === "f" ? "n" : "f", id.slice(2));
export const isCard = (id) => /^[fn]_[a-z]{2}$/.test(id) && byCode.has(id.slice(2));

// FSRS-6 with its default weights: 90% of reviews should be remembered, and a card that is new or was
// forgotten comes back once the same day (10 minutes on) before it goes out to days.
const scheduler = fsrs(generatorParameters({ request_retention: 0.9, enable_fuzz: true, enable_short_term: true, learning_steps: ["10m"], relearning_steps: ["10m"] }));

const toFsrs = (r) => ({ due: new Date(r.d), stability: r.st, difficulty: r.df, elapsed_days: 0, scheduled_days: r.sd, reps: r.r, lapses: r.l, learning_steps: r.ls, state: r.s, last_review: new Date(r.lr) });

export function emptyStore() {
  return { cards: {}, days: {}, hints: {}, meta: { newPerDay: 10, t: 0 }, dirty: {}, code: "" };
}

// ---- Hints ----
// What to remember a flag by: the learner's own words where they have written some, otherwise the site's
// (tools/hints.json). A record is { x: text, t: last changed }; an empty x means "back to the site's", and is
// kept so that the other device hears of it. `saved` has the other hints they wrote, and `marks` when each was last
// chosen (the time) or deleted (minus the time), so that two devices' lists can be joined without bringing a
// deleted one back. Marks go by a short code made from the text: a deleted hint's words are not kept, and the
// database allows no dots or slashes in a key. Records from before there were marks have none.
export const HINT_MAX = 140;
function hintTag(text) {
  let a = 5381, b = 52711;
  for (let i = 0; i < text.length; i++) { a = Math.imul(a, 33) ^ text.charCodeAt(i); b = Math.imul(b, 31) ^ text.charCodeAt(i); }
  return `h${(a >>> 0).toString(36)}_${(b >>> 0).toString(36)}`;
}
export function hint(store, code) {
  const record = store.hints[code];
  const own = record?.selected ? record.x : "";
  const c = byCode.get(code);
  // Older records are still choices, but only an explicit selection overrides the site hint.
  if (!own) return { text: c.h, own: false };
  return { text: own, own: true };
}
export const savedHints = (store, code) => hintTexts(store.hints[code]);
function hintTexts(r) {
  const list = Array.isArray(r?.saved) ? r.saved : [];
  return [...new Set([r?.x, ...list].filter(x =>
    typeof x === "string" && x.trim() && x.length <= HINT_MAX))];
}
// A record's marks. A hint without one is as old as can be, so any deletion beats it, except the hint in use: that
// was chosen no later than the record was written.
function hintMarks(r) {
  const out = {};
  for (const x of hintTexts(r)) out[hintTag(x)] = r.selected && x === r.x ? r.t : 0;
  for (const [k, t] of Object.entries(r?.marks || {})) if (Number.isFinite(t)) out[k] = t;
  return out;
}
// A mark's time: now, or just after the mark it replaces if this device's clock is behind the one that made it
// (a hint deleted on such a device came back at the next sync).
const markAfter = (was, now) => Math.max(now, Math.abs(was || 0) + 1);
function putHint(store, code, x, texts, marks, now) {
  store.hints[code] = { x, t: Math.max(now, (store.hints[code]?.t || 0) + 1), saved: texts.filter(s => s !== x), selected: !!x, marks };
  store.dirty["hints/" + code] = 1;
}
export function setHint(store, code, text, now) {
  const x = text.replace(/\s+/g, " ").trim().slice(0, HINT_MAX), marks = hintMarks(store.hints[code]);
  if (x) marks[hintTag(x)] = markAfter(marks[hintTag(x)], now);
  putHint(store, code, x, savedHints(store, code), marks, now);
}
// Delete one of the learner's own hints. If it was the one in use, the site's takes its place.
export function deleteHint(store, code, text, now) {
  const h = hint(store, code), marks = hintMarks(store.hints[code]);
  marks[hintTag(text)] = -markAfter(marks[hintTag(text)], now);
  putHint(store, code, h.own && h.text !== text ? h.text : "", savedHints(store, code).filter(s => s !== text), marks, now);
}
// Two devices' records for one country: the newer one's choice, and every hint either has saved, unless it was
// deleted after it was last chosen. When that is more than the newer record says, the result is a moment newer than
// it, so that it is sent and the other device takes it.
export function joinHints(mine, theirs) {
  const [newer, older] = theirs.t > mine.t ? [theirs, mine] : [mine, theirs];
  const had = hintMarks(newer), marks = { ...had };
  for (const [k, t] of Object.entries(hintMarks(older))) {
    const m = marks[k];
    if (m === undefined || Math.abs(t) > Math.abs(m) || (t < 0 && t === -m)) marks[k] = t;
  }
  if (Object.keys(marks).every((k) => marks[k] === had[k])) return newer;
  const texts = [...new Set([...hintTexts(newer), ...hintTexts(older)])].filter((x) => marks[hintTag(x)] >= 0);
  const x = texts.includes(newer.x) ? newer.x : "";
  return { x, t: newer.t + 1, saved: texts.filter((s) => s !== x), selected: !!(x && newer.selected), marks };
}
// Import private alternatives only. Never change the chosen hint or learning progress.
export function importHints(store, backup, now) {
  if (!backup?.hints || typeof backup.hints !== "object" || Array.isArray(backup.hints)) throw new Error("Invalid hints");
  let added = 0;
  for (const { c } of countries) {
    const current = savedHints(store, c);
    const extra = savedHints(backup, c).filter(text => !current.includes(text));
    if (!extra.length) continue;
    const h = hint(store, c), marks = hintMarks(store.hints[c]);
    for (const text of extra) marks[hintTag(text)] = now;
    putHint(store, c, h.own ? h.text : "", [...current, ...extra], marks, now);
    added += extra.length;
  }
  return added;
}

// Mark one answer. Returns what to put back if it is undone ("I knew it").
export function answer(store, id, good, now) {
  const before = { card: store.cards[id], day: store.days[dayKey(now)] };
  const old = store.cards[id];
  // With the clock put back (a phone that was set wrong, then put right) `now` is before the card's last answer.
  // The scheduler refuses that outright, so it is asked as if at the last answer, and the wait it gives is
  // counted from now. The record is stamped later than the one it replaces whatever the clock says: the newer
  // stamp wins between devices, and with an older one the answer was thrown away at the next sync.
  const when = new Date(Math.max(now, old?.lr || 0)), later = (t) => Math.max(now, (t || 0) + 1);
  const next = scheduler.next(old ? toFsrs(old) : createEmptyCard(when), when, good ? Rating.Good : Rating.Again).card;
  store.cards[id] = {
    s: next.state, d: now + (next.due.getTime() - when.getTime()), st: next.stability, df: next.difficulty, r: next.reps, l: next.lapses,
    ls: next.learning_steps, sd: next.scheduled_days, lr: now, f: old ? old.f : now, t: later(old?.t),
  };
  store.dirty["cards/" + id] = 1;
  const k = dayKey(now), day = store.days[k] || { n: 0, c: 0, x: 0 };
  store.days[k] = { ...day, n: day.n + 1, c: day.c + (good ? 1 : 0), x: day.x || 0, t: later(day.t) };
  store.dirty["days/" + k] = 1;
  return before;
}
// The card goes back as it was. The day's count goes down by the one answer (`good`: it was right), and isn't put
// back whole: answers given since in another tab, or synced in from the phone, are in it too.
export function undo(store, id, before, now, good = false) {
  if (before.card) store.cards[id] = before.card; else delete store.cards[id];
  const k = dayKey(now), day = store.days[k];
  if (!day) return;
  if (!before.day && day.n <= 1) { delete store.days[k]; return; }
  store.days[k] = { ...day, n: Math.max(0, day.n - 1), c: Math.max(0, day.c - (good ? 1 : 0)), t: Math.max(now, day.t + 1) };
}

// How likely the card is to be remembered right now (0 to 1).
export const recall = (r, now) => scheduler.get_retrievability(toFsrs(r), new Date(now), false);

// Where today stands: what is waiting, and the card to show next.
//   learning   forgotten or new today, and due back now
//   reviews    due today
//   reverse    name-to-flag cards ready to start (their flag-to-name card has stuck)
//   fresh      countries not met yet, within today's allowance
//   later      learning cards due back later today: [id, due]
// A country's two cards never come up on the same day: whichever is answered first holds the other back. So only
// the one that will be asked is listed, and `left` is the number of questions there really are.
export function today(store, now) {
  const key = dayKey(now), end = dayEnd(now), cards = store.cards;
  const seenToday = (id) => cards[id] && dayKey(cards[id].lr) === key;
  // A review waits for another day when the country's other card was answered today, is being learnt (that is asked
  // first), or is due today as well and has been for longer.
  const held = (id, r) => {
    const other = cards[sibling(id)];
    return other && (seenToday(sibling(id)) || other.s !== 2 || (other.d < end && (other.d < r.d || (other.d === r.d && id[0] === "n"))));
  };
  const learning = [], reviews = [], later = [];
  for (const [id, r] of Object.entries(cards)) {
    if (!isCard(id)) continue;
    if (r.s === 2) { if (r.d < end && !held(id, r)) reviews.push(id); }
    else if (r.d <= now) learning.push(id);
    else later.push([id, r.d]);
  }
  learning.sort((a, b) => cards[a].d - cards[b].d);
  later.sort((a, b) => a[1] - b[1]);
  const allowance = pace(store) + (store.days[key]?.x || 0), metF = metToday(store, now, "f"), metN = metToday(store, now, "n");
  const reverse = [], fresh = [];
  for (const c of countries) {
    const f = cards[cid("f", c.c)], n = cards[cid("n", c.c)];
    if (!f) { if (fresh.length < allowance - metF) fresh.push(cid("f", c.c)); }
    // "5 more" is five more flags: the extra doesn't raise the number of these as well.
    else if (!n && f.s === 2 && f.d >= end && !seenToday(cid("f", c.c)) && reverse.length < pace(store) - metN) reverse.push(cid("n", c.c));
  }
  return { learning, reviews, reverse, fresh, later, left: learning.length + reviews.length + reverse.length + fresh.length };
}

const pace = (store) => store.meta.newPerDay || 10;
function metToday(store, now, dir) {
  const key = dayKey(now);
  return Object.entries(store.cards).filter(([id, r]) => id[0] === dir && isCard(id) && dayKey(r.f) === key).length;
}
// Today's extra allowance (`x` in the day's record) once the learner asks for n more flags. More may have been met
// today than the pace allows, on another device or before the pace was lowered: those are let off first, or asking
// for five more would give none.
export const moreToday = (store, now, n) => Math.max(store.days[dayKey(now)]?.x || 0, metToday(store, now, "f") - pace(store)) + n;

// How many days until the next review: 0 today, 1 tomorrow, null when no card has been met. A card that is due but
// held back today by the country's other one comes tomorrow.
export function daysToReview(store, now) {
  const noon = (ms) => new Date(ms - SHIFT).setHours(12, 0, 0, 0), key = dayKey(now);
  let least = null;
  for (const [id, r] of Object.entries(store.cards)) {
    if (!isCard(id)) continue;
    const other = store.cards[sibling(id)], wait = r.s === 2 && other && dayKey(other.lr) === key ? 1 : 0;
    const days = Math.max(wait, Math.round((noon(r.d) - noon(now)) / 86400e3));
    if (least === null || days < least) least = days;
  }
  return least;
}

// The next card: what was forgotten first, then today's reviews in no order, then new material (the older
// kind first). `ahead` also takes learning cards before their ten minutes are up, for when nothing else is left.
// It is never the card just answered, nor a country in `avoid` (the ones the last answer screen showed by name,
// which would give the answer away), unless nothing else is left in that queue.
export function pick(store, now, ahead, last, avoid) {
  const q = today(store, now);
  const not = (list) => {
    const clear = list.filter((id) => id !== last && !avoid?.has(id.slice(2)));
    if (clear.length) return clear;
    const other = list.filter((id) => id !== last);
    return other.length ? other : list;
  };
  if (q.learning.length) return not(q.learning)[0];
  if (q.reviews.length) { const r = not(q.reviews); return r[Math.floor(Math.random() * r.length)]; }
  if (q.reverse.length) return not(q.reverse)[0];
  if (q.fresh.length) return not(q.fresh)[0];
  if (ahead && q.later.length) return not(q.later.map((x) => x[0]))[0];
  return null;
}

// The six flags offered for a name: the right one, its look-alikes, then neighbours to fill.
export function choices(code, n = 6) {
  const c = byCode.get(code), out = [code];
  const take = (list) => { for (const o of shuffle(list)) if (out.length < n && !out.includes(o)) out.push(o); };
  take(c.sim.slice(0, 3)); take(c.sim);
  take(countries.filter((o) => o.s === c.s).map((o) => o.c));
  take(countries.filter((o) => o.r === c.r).map((o) => o.c));
  return shuffle(out);
}
export function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---- Two devices ----
// Take in another copy of the progress (the database's, or an imported file): for each record the newer one
// stays, and anything this device has that is newer or missing there is marked to be sent. Hints are joined instead
// (joinHints): the newer record alone would lose what was written on the other device.
const okRecord = (r) => r && typeof r === "object" && Number.isFinite(r.t);
const okCard = (r) => okRecord(r) && [1, 2, 3].includes(r.s) && ["d", "st", "df", "r", "l", "sd", "lr", "f"].every((k) => Number.isFinite(r[k]));
export function merge(store, remote) {
  remote = remote && typeof remote === "object" ? remote : {};
  let took = 0;
  for (const [kind, valid] of [["cards", (k, r) => isCard(k) && okCard(r)], ["days", (k, r) => /^\d{4}-\d\d-\d\d$/.test(k) && okRecord(r) && Number.isFinite(r.n)],
    ["hints", (k, r) => byCode.has(k) && okRecord(r) && typeof r.x === "string" && r.x.length <= HINT_MAX]]) {
    const theirs = remote[kind] && typeof remote[kind] === "object" ? remote[kind] : {};
    for (const [k, r] of Object.entries(theirs)) {
      if (!valid(k, r)) continue;
      const mine = store[kind][k];
      const best = !mine ? r : kind === "hints" ? joinHints(mine, r) : r.t > mine.t ? r : mine;
      if (best !== mine) { store[kind][k] = best; delete store.dirty[`${kind}/${k}`]; took++; }
    }
    for (const [k, mine] of Object.entries(store[kind])) if (!okRecord(theirs[k]) || mine.t > theirs[k].t) store.dirty[`${kind}/${k}`] = 1;
  }
  if (okRecord(remote.meta) && remote.meta.t > store.meta.t) { store.meta = { newPerDay: Math.min(30, Math.max(1, remote.meta.newPerDay | 0)) || 10, t: remote.meta.t }; delete store.dirty.meta; took++; }
  else if (store.meta.t && (!okRecord(remote.meta) || store.meta.t > remote.meta.t)) store.dirty.meta = 1;
  return took;
}
// The value at a path such as "cards/f_fr".
export function at(store, p) {
  const [kind, k] = p.split("/");
  return k ? store[kind][k] : store[kind];
}

// ---- Counting ----
export function summary(store, now) {
  const out = { f: { none: 0, learning: 0, young: 0, mature: 0 }, n: { none: 0, learning: 0, young: 0, mature: 0 }, started: 0, both: 0, recall: null };
  let sum = 0, count = 0;
  for (const c of countries) {
    const f = store.cards[cid("f", c.c)], n = store.cards[cid("n", c.c)];
    for (const [dir, r] of [["f", f], ["n", n]]) {
      out[dir][!r ? "none" : r.s !== 2 ? "learning" : r.sd >= 21 ? "mature" : "young"]++;
      if (r && r.s === 2) { sum += recall(r, now); count++; }
    }
    if (f) out.started++;
    if (f && n && f.s === 2 && n.s === 2) out.both++;
  }
  if (count) out.recall = sum / count;
  return out;
}
// Days in a row with at least one answer, ending today (or yesterday, if today hasn't started). It steps back by the
// date, from noon: the day the clocks change is 23 or 25 hours long, and steps of 24 could miss one.
export function streak(store, now) {
  const d = new Date(now - SHIFT), back = () => d.setDate(d.getDate() - 1);
  d.setHours(12, 0, 0, 0);
  let n = 0;
  if (!store.days[dateKey(d)]?.n) back();
  while (store.days[dateKey(d)]?.n) { n++; back(); }
  return n;
}
