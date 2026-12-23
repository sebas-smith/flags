// Fetches a photo of each footballer in tools/footballers.json: the lead picture of the player's English
// Wikipedia article, which for a living person is always a free-licence file on Wikimedia Commons. Saves it
// 320 wide as players/<cc>.jpg and writes who made it and under which licence to tools/player-credits.json
// (shown in Settings: the licences ask for credit). Afterwards run python tools/shrink-players.py, which makes
// each one a 300-wide JPEG (some arrive as PNG, and some are several times the size they need to be). Run: node tools/players.mjs [cc ...]   (no codes = all missing)
import fs from "node:fs";
import path from "node:path";
const root = path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const list = JSON.parse(fs.readFileSync(path.join(root, "tools/footballers.json"), "utf8"));
const creditsFile = path.join(root, "tools/player-credits.json");
const credits = fs.existsSync(creditsFile) ? JSON.parse(fs.readFileSync(creditsFile, "utf8")) : {};
const UA = { "User-Agent": "flags-quiz-build/1.0 (static site build script)" };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Wikimedia turns away quick runs of requests: go slowly, and try again when told to.
const get = async (url) => {
  for (let n = 0; ; n++) {
    const r = await fetch(url, { headers: UA });
    if (r.status !== 429 && r.status < 500 || n > 4) return r;
    await wait(5000 * (n + 1));
  }
};
const api = async (host, params) => {
  for (let n = 0; ; n++) {
    const t = await (await get(`https://${host}/w/api.php?` + new URLSearchParams({ format: "json", formatversion: "2", ...params }))).text();
    try { return JSON.parse(t); } catch { if (n > 4) throw new Error(t.slice(0, 200)); await wait(5000 * (n + 1)); }
  }
};
const text = (html) => (html || "").replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
fs.mkdirSync(path.join(root, "players"), { recursive: true });
const want = process.argv.slice(2);
for (const [code, p] of Object.entries(list)) {
  if (code[0] === "_" || (want.length ? !want.includes(code) : fs.existsSync(path.join(root, "players", code + ".jpg")) && credits[code])) continue;
  const page = (await api("en.wikipedia.org", { action: "query", redirects: "1", titles: p.file ? "x" : p.wiki || p.n, prop: "pageimages|description", piprop: "name" })).query.pages[0];
  const file = p.file || page.pageimage;
  if (!file) { console.log(`${code}: no picture for ${p.n}`); continue; }
  const info = (await api("commons.wikimedia.org", { action: "query", titles: "File:" + file, prop: "imageinfo", iiprop: "url|extmetadata|size", iiurlwidth: "320" })).query.pages[0].imageinfo?.[0];
  if (!info) { console.log(`${code}: ${file} isn't on Commons`); continue; }
  const m = info.extmetadata, licence = text(m.LicenseShortName?.value);
  if (!/^(CC BY|CC0|Public domain|PD|GODL)/i.test(licence)) { console.log(`${code}: ${file} has licence "${licence}", skipped`); continue; }
  const img = await get(info.thumburl);
  if (!img.ok || !/jpeg|png/.test(img.headers.get("content-type"))) { console.log(`${code}: couldn't fetch ${info.thumburl} (${img.status} ${img.headers.get("content-type")})`); continue; }
  const bytes = Buffer.from(await img.arrayBuffer());
  fs.writeFileSync(path.join(root, "players", code + ".jpg"), bytes);
  credits[code] = { by: text(m.Artist?.value).slice(0, 80) || "Unknown", licence, page: info.descriptionurl, w: info.thumbwidth, h: info.thumbheight };
  console.log(`${code}: ${p.n} | ${page.description || ""} | ${file} | ${info.thumbwidth}x${info.thumbheight} ${Math.round(bytes.length / 1024)} KB | ${licence} | ${credits[code].by}`);
  fs.writeFileSync(creditsFile, JSON.stringify(credits, null, 1) + "\n");
  await wait(1500);
}
