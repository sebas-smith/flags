// Fetches a photo of each footballer in tools/footballers.json (a current player and a legend per country): the
// lead picture of the player's English Wikipedia article, which for a living person is always a free-licence
// file on Wikimedia Commons. Saves it as players/<cc>.jpg (current) or players/<cc>-l.jpg (legend) and writes
// who made it and under which licence to tools/player-credits.json (shown in Settings: the licences ask for
// credit). A player with no usable picture gets none, and the card shows without one. Afterwards run
// python tools/shrink-players.py, which makes each one a 300-wide JPEG.
// Run: node tools/players.mjs          (fetches what is missing or whose player has changed)
import fs from "node:fs";
import path from "node:path";
const root = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const list = JSON.parse(fs.readFileSync(path.join(root, "tools/footballers.json"), "utf8"));
const creditsFile = path.join(root, "tools/player-credits.json");
const credits = fs.existsSync(creditsFile) ? JSON.parse(fs.readFileSync(creditsFile, "utf8")) : {};
const UA = { "User-Agent": "flags-quiz-build/1.0 (static site build script)" };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Wikimedia turns away quick runs of requests: go slowly, ask for many at once, and try again when told to.
const get = async (url) => {
  for (let n = 0; ; n++) {
    const r = await fetch(url, { headers: UA });
    if (r.status !== 429 && r.status < 500 || n > 5) return r;
    await wait(8000 * (n + 1));
  }
};
const api = async (host, params) => {
  for (let n = 0; ; n++) {
    const t = await (await get(`https://${host}/w/api.php?` + new URLSearchParams({ format: "json", formatversion: "2", ...params }))).text();
    try { await wait(2000); return JSON.parse(t); } catch { if (n > 5) throw new Error(t.slice(0, 200)); await wait(8000 * (n + 1)); }
  }
};
const text = (html) => (html || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const file = (key) => path.join(root, "players", key + ".jpg");
const save = () => fs.writeFileSync(creditsFile, JSON.stringify(Object.fromEntries(Object.entries(credits).sort()), null, 1) + "\n");
fs.mkdirSync(path.join(root, "players"), { recursive: true });

// What is wanted: one job per card. A photo already here for the same player (under this key or another) is kept.
const wanted = new Map(), jobs = [];
for (const [code, both] of Object.entries(list)) {
  if (code[0] === "_") continue;
  for (const [kind, key] of [["now", code], ["legend", code + "-l"]]) if (both[kind]) wanted.set(key, both[kind]);
}
const had = Object.entries(credits).filter(([k]) => fs.existsSync(file(k))).map(([k, c]) => ({ ...c, bytes: fs.readFileSync(file(k)) }));
for (const key of Object.keys(credits)) if (wanted.get(key)?.n !== credits[key].n) delete credits[key];
for (const f of fs.readdirSync(path.join(root, "players"))) if (!credits[f.replace(".jpg", "")]) fs.unlinkSync(path.join(root, "players", f));
for (const [key, p] of wanted) {
  if (credits[key]) continue;
  const same = had.find((c) => c.n === p.n);
  if (same) { const { bytes, ...c } = same; fs.writeFileSync(file(key), bytes); credits[key] = c; } else jobs.push({ key, p });
}
save();
console.log(`${wanted.size} cards, ${Object.keys(credits).length} photos here, ${jobs.length} to fetch`);

const chunks = (a, n) => a.length ? [a.slice(0, n), ...chunks(a.slice(n), n)] : [];
// 1. Each article's lead picture.
for (const part of chunks(jobs, 40)) {
  const q = (await api("en.wikipedia.org", { action: "query", redirects: "1", titles: part.map((j) => j.p.wiki || j.p.n).join("|"), prop: "pageimages|description", piprop: "name", pilimit: "50" })).query;
  const to = new Map([...(q.normalized || []), ...(q.redirects || [])].map((r) => [r.from, r.to]));
  const pages = new Map(q.pages.map((p) => [p.title, p]));
  for (const j of part) {
    let t = j.p.wiki || j.p.n; for (let i = 0; i < 3 && to.has(t); i++) t = to.get(t);
    const page = pages.get(t);
    j.desc = page?.description || (page?.missing ? "NO SUCH ARTICLE" : "");
    j.image = j.p.file || page?.pageimage;
    if (!/football|soccer/i.test(j.desc)) console.log(`check ${j.key} ${j.p.n}: "${j.desc}"`);
  }
}
// 2. Each picture's address, maker and licence.
const withImage = jobs.filter((j) => j.image);
for (const part of chunks(withImage, 40)) {
  const q = (await api("commons.wikimedia.org", { action: "query", titles: part.map((j) => "File:" + j.image).join("|"), prop: "imageinfo", iiprop: "url|extmetadata", iiurlwidth: "320" })).query;
  const to = new Map((q.normalized || []).map((r) => [r.from, r.to]));
  const pages = new Map(q.pages.map((p) => [p.title, p]));
  for (const j of part) j.info = pages.get(to.get("File:" + j.image) || "File:" + j.image)?.imageinfo?.[0];
}
// 3. The pictures themselves.
for (const j of jobs) {
  if (!j.info) { console.log(`no picture: ${j.key} ${j.p.n}${j.image ? " (" + j.image + " isn't on Commons)" : ""}`); continue; }
  const m = j.info.extmetadata, licence = text(m.LicenseShortName?.value);
  if (!/^(CC BY|CC0|Public domain|PD|GODL|No restrictions|Attribution)/i.test(licence)) { console.log(`no picture: ${j.key} ${j.p.n} (licence "${licence}")`); continue; }
  const img = await get(j.info.thumburl);
  if (!img.ok || !/jpeg|png/.test(img.headers.get("content-type"))) { console.log(`no picture: ${j.key} ${j.p.n} (couldn't fetch: ${img.status} ${img.headers.get("content-type")})`); continue; }
  fs.writeFileSync(file(j.key), Buffer.from(await img.arrayBuffer()));
  credits[j.key] = { n: j.p.n, by: text(m.Artist?.value).slice(0, 80) || "Unknown", licence, page: j.info.descriptionurl };
  save();
  await wait(1200);
}
console.log(`${Object.keys(credits).length} of ${wanted.size} cards have a photo`);
