// Builds what the site loads, from the raw inputs. Run from the project folder:  node tools/build.mjs
//   raw/countries.json   mledoze/countries (ODbL): names, alternative spellings, regions
//   tools/content.json   look-alike groups, checked against the flag images (its one-line "tells" of what is on
//                        each flag are no longer shown: Seb, 21 Dec 2026, "I can see that")
//   tools/why/*.json     why each flag looks the way it does, shown from the (i) button
//   flags/<cc>.svg       the flag images (flagcdn.com), at their true proportions
// Writes data/data.js (the countries in the order they are taught, and the groups) and sw-assets.js (the list
// of files the service worker keeps for offline use, with a version that changes whenever any of them does).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const root = path.resolve(import.meta.dirname, "..");
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));

const EXTRA = ["VA", "PS", "XK", "TW"];           // with the 193 UN members: 197
const raw = read("raw/countries.json").filter((c) => c.unMember || EXTRA.includes(c.cca2));
const content = fs.existsSync(path.join(root, "tools/content.json")) ? read("tools/content.json") : { tells: {}, groups: [] };

// The name shown, where the dataset's common name isn't the one to teach.
const NAME = { CG: "Republic of the Congo", TR: "Turkey", FM: "Micronesia" };
// Spellings accepted on top of the dataset's own. Lower case, plain letters.
const ALIASES = {
  US: ["usa", "us", "america", "united states of america", "the states"], GB: ["uk", "great britain", "britain"],
  AE: ["uae", "emirates", "arab emirates"], TR: ["turkey", "turkiye"], CZ: ["czech republic", "czech"], CV: ["cabo verde"],
  VA: ["vatican", "holy see"], CI: ["cote d ivoire", "cote divoire"],
  CD: ["drc", "dr congo", "democratic republic of congo", "congo kinshasa", "dem rep congo"],
  CG: ["congo brazzaville", "republic of congo", "congo republic"],
  KR: ["south korea", "republic of korea", "s korea"], KP: ["north korea", "dprk", "n korea"], MK: ["macedonia"], SZ: ["swaziland"],
  MM: ["burma"], TL: ["east timor", "timor"], FM: ["federated states of micronesia"], ST: ["sao tome"],
  KN: ["saint kitts", "st kitts"], VC: ["saint vincent", "st vincent"], AG: ["antigua"], TT: ["trinidad"],
  BA: ["bosnia"], PG: ["png"], CF: ["car"], RU: ["russian federation"], NL: ["holland"], SA: ["saudi"],
  SB: ["solomons"], VN: ["viet nam"], KG: ["kirghizia", "kyrgyz republic", "kyrgyz"], PS: ["state of palestine"],
  BN: ["brunei darussalam"], DO: ["dominican"], CH: ["swiss"], BF: ["burkina"], MH: ["marshall is"], GM: ["the gambia"], BS: ["the bahamas"], MV: ["maldive islands"], WS: ["western samoa"],
};
// Spellings in the dataset that are wrong for English: "island" is Iceland in Icelandic, and one slip from Ireland.
const NOT = { IS: ["island"] };
// Typed alone these could mean two countries, so the page asks for more instead of marking them.
const AMBIGUOUS = { congo: "Which Congo? Add Republic or Democratic Republic.", korea: "North or South?" };

// Same rule as the page's (app.js norm): keep the two in step.
const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ")
  .replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w && w !== "the").map((w) => (w === "st" ? "saint" : w)).join(" ");

// Teaching order: one region at a time, the nearest first, and inside it by neighbourhood.
const ORDER = [
  "Western Europe", "Northern Europe", "Southern Europe", "Central Europe", "Southeast Europe", "Eastern Europe",
  "North America", "Central America", "Caribbean", "South America",
  "Eastern Asia", "South-Eastern Asia", "Southern Asia", "Western Asia", "Central Asia",
  "Northern Africa", "Western Africa", "Middle Africa", "Eastern Africa", "Southern Africa",
  "Australia and New Zealand", "Melanesia", "Micronesia", "Polynesia",
];
for (const c of raw) if (!ORDER.includes(c.subregion)) throw new Error(`No place in the order for ${c.subregion} (${c.cca2})`);

// Why each flag looks the way it does: tools/why/<region>.json, each a map of code -> a few sentences.
const why = {};
const whyDir = path.join(root, "tools/why");
for (const f of fs.existsSync(whyDir) ? fs.readdirSync(whyDir).filter((f) => f.endsWith(".json")) : []) Object.assign(why, read("tools/why/" + f));

const inScope = new Set(raw.map((c) => c.cca2.toLowerCase()));
const groups = content.groups.map((g) => ({ id: g.id, codes: g.codes, note: g.note, twins: !!g.twins }));
for (const g of groups) for (const c of g.codes) if (!inScope.has(c)) throw new Error(`Group ${g.id} names ${c}, which isn't one of the 197`);

// A country's look-alikes: the members of its groups, closest first (twins before the looser sets, then by how
// near they sit in the group's own order).
function lookalikes(code) {
  const best = new Map();
  groups.forEach((g) => {
    const i = g.codes.indexOf(code);
    if (i < 0) return;
    g.codes.forEach((o, j) => {
      if (o === code) return;
      const score = (g.twins ? 0 : 100) + Math.abs(i - j);
      if (!best.has(o) || best.get(o) > score) best.set(o, score);
    });
  });
  return [...best].sort((a, b) => a[1] - b[1]).map(([o]) => o).slice(0, 10);
}

const byCode = new Map(raw.map((c) => [c.cca2.toLowerCase(), c]));
const sorted = [...raw].sort((a, b) => ORDER.indexOf(a.subregion) - ORDER.indexOf(b.subregion) || a.name.common.localeCompare(b.name.common));
// Twins are taught in the same lesson: when a country comes up, its twins come straight after it.
const order = [], seen = new Set();
const add = (code) => {
  if (seen.has(code)) return;
  seen.add(code); order.push(code);
  for (const g of groups) if (g.twins && g.codes.includes(code)) g.codes.forEach(add);
};
sorted.forEach((c) => add(c.cca2.toLowerCase()));

// A flag's width over its height, from its own file: the page sizes each image by it, so every flag keeps its
// true shape (Switzerland square, Monaco squarer than Indonesia). Qatar's file stretches its drawing to its
// width and height, so those come before the viewBox.
function ratio(code) {
  const tag = /<svg[^>]*>/.exec(fs.readFileSync(path.join(root, "flags", code + ".svg"), "utf8"))[0];
  const w = /\swidth="([\d.]+)"/.exec(tag), h = /\sheight="([\d.]+)"/.exec(tag), vb = /viewBox="([^"]+)"/.exec(tag);
  if (w && h) return +(w[1] / h[1]).toFixed(3);
  const p = vb[1].trim().split(/[\s,]+/).map(Number);
  return +(p[2] / p[3]).toFixed(3);
}

const countries = order.map((code) => {
  const c = byCode.get(code), CC = c.cca2;
  const name = NAME[CC] || c.name.common;
  const names = [name, c.name.common, c.name.official, ...(c.altSpellings || []).filter((a) => a.length > 3), ...(ALIASES[CC] || [])];
  return {
    c: code, n: name, r: c.region, s: c.subregion, ar: ratio(code),
    a: [...new Set(names.map(norm).filter((a) => a && !(NOT[CC] || []).includes(a)))],
    w: why[code] || "",
    sim: lookalikes(code),
    g: groups.map((g, i) => (g.codes.includes(code) ? i : -1)).filter((i) => i >= 0).sort((a, b) => groups[b].twins - groups[a].twins),
  };
});

// A spelling that two countries share can't pick either: it goes, unless it is one of them's own name.
const owners = new Map();
for (const c of countries) for (const a of c.a) owners.set(a, [...(owners.get(a) || []), c]);
for (const [a, list] of owners) {
  if (list.length < 2 && !AMBIGUOUS[a]) continue;
  const own = list.filter((c) => norm(c.n) === a && !AMBIGUOUS[a]);
  for (const c of list) if (!own.includes(c) || own.length > 1) c.a = c.a.filter((x) => x !== a);
  console.log(`shared spelling "${a}": ${list.map((c) => c.c).join(", ")} -> ${own.length === 1 ? "kept for " + own[0].c : "dropped"}`);
}

for (const c of countries) {
  if (!fs.existsSync(path.join(root, "flags", c.c + ".svg"))) throw new Error(`No flag image for ${c.c}`);
  if (!c.w) console.warn(`no "why" for ${c.c}`);
}

fs.mkdirSync(path.join(root, "data"), { recursive: true });
fs.writeFileSync(path.join(root, "data/data.js"),
  "// Written by tools/build.mjs: don't edit by hand.\nexport default " +
  JSON.stringify({ countries, groups, ambiguous: AMBIGUOUS }).replace(/\{"c":/g, "\n{\"c\":").replace(/\{"id":/g, "\n{\"id\":") + ";\n");

// Everything the page needs offline, and a version made from all of it.
const files = [
  "index.html", "style.css", "app.js", "core.js", "config.js", "data/data.js", "vendor/ts-fsrs.js", "manifest.webmanifest",
  ...fs.readdirSync(path.join(root, "fonts")).map((f) => "fonts/" + f),
  ...fs.readdirSync(path.join(root, "icons")).map((f) => "icons/" + f),
  ...countries.map((c) => `flags/${c.c}.svg`),
];
const hash = crypto.createHash("sha256");
const STAMP = /^\/\/ version: .*$/m;
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
for (const f of files) hash.update(f).update(fs.readFileSync(path.join(root, f)));
hash.update(sw.replace(STAMP, ""));
const version = hash.digest("hex").slice(0, 12);
// The version also goes into sw.js itself: some Safari versions only look at that file when checking for an update.
if (!STAMP.test(sw)) throw new Error("sw.js has lost its version line");
fs.writeFileSync(path.join(root, "sw.js"), sw.replace(STAMP, "// version: " + version));
fs.writeFileSync(path.join(root, "sw-assets.js"),
  `// Written by tools/build.mjs: don't edit by hand.\nself.VERSION = ${JSON.stringify(version)};\nself.ASSETS = ${JSON.stringify(["./", ...files])};\n`);

console.log(`${countries.length} countries, ${groups.length} groups, ${files.length} files, version ${version}`);
