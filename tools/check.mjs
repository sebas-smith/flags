// Checks the files that are published, without running them:  node tools/check.mjs
//   - every JavaScript file the page loads, and the service worker's two, reads without a syntax error
//   - every file that a script, the style sheet, index.html or the manifest asks for exists and is in the offline list
//     (sw-assets.js): one left out works for everybody with a connection, and breaks the app for everybody without
//   - a flag that is said to have another side (BACK in app.js) has the picture of it
// GitHub runs it on every pull request (.github/workflows/test.yml). It goes by the list as it is, so after adding a
// file run the build first.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const text = (f) => fs.readFileSync(path.join(root, f), "utf8");
const wrong = [];
const need = (ok, what) => { if (!ok) wrong.push(what); };

const list = {};
new Function("self", text("sw-assets.js"))(list);
const assets = new Set(list.ASSETS.map(([f]) => f));
for (const f of assets) need(fs.existsSync(path.join(root, f)), `${f} is in the offline list and doesn't exist`);
need(/^const BUILT = "(.*)";$/m.exec(text("sw.js"))?.[1] === list.VERSION, "sw.js and sw-assets.js are from two different builds");

// The page's files are modules; the service worker and its list are plain scripts, which are read by other rules.
const modules = [...assets].filter((f) => f.endsWith(".js") && fs.existsSync(path.join(root, f)));
const syntax = (f, ...how) => {
  const r = spawnSync(process.execPath, [...how, "--check", "-"], { input: text(f), encoding: "utf8" });
  need(r.status === 0, `${f} has a syntax error\n${r.stderr || r.error}`);
};
for (const f of modules) syntax(f, "--input-type=module");
for (const f of ["sw.js", "sw-assets.js"]) syntax(f, "--input-type=commonjs");

// What each file asks for. Addresses in a script's import and in a style sheet are counted from the file itself.
let asked = 0;
const asks = (f, patterns) => {
  for (const pattern of patterns) for (const [, url] of text(f).matchAll(pattern)) {
    if (/^([a-z]+:|#|\/\/)/i.test(url)) continue;   // another site, a picture written out in place, or a spot on the page
    const to = url === "./" ? url : path.posix.join(path.posix.dirname(f), url.split(/[?#]/)[0]);
    asked++;
    need(fs.existsSync(path.join(root, to)), `${f} asks for ${to}, which doesn't exist`);
    need(assets.has(to), `${f} asks for ${to}, which isn't in the offline list (the list of files in tools/build.mjs)`);
  }
};
for (const f of modules) asks(f, [/\bfrom\s*["'](\.[^"']+)["']/g, /\bimport\s*\(?\s*["'](\.[^"']+)["']/g, /\bnew URL\(\s*["'](\.[^"']+)["']\s*,\s*import\.meta\.url/g]);
for (const f of assets) if (f.endsWith(".css")) asks(f, [/\burl\(\s*["']?([^"')]+)/g]);
asks("index.html", [/<(?:script|img)\b[^>]*?\ssrc="([^"]+)"/g, /<link\b[^>]*?\shref="([^"]+)"/g]);
asks("manifest.webmanifest", [/"(?:src|start_url)":\s*"([^"]+)"/g]);

const back = /^const BACK = new Set\((\[.*?\])\)/m.exec(text("app.js"));
need(back, "app.js has no line that starts `const BACK = new Set([`: the check for the other sides of flags looks for it");
for (const code of back ? JSON.parse(back[1]) : []) {
  need(fs.existsSync(path.join(root, `flags/back/${code}.svg`)), `BACK in app.js names ${code}, and there is no flags/back/${code}.svg`);
  need(assets.has(`flags/back/${code}.svg`), `flags/back/${code}.svg isn't in the offline list`);
}

if (wrong.length) { console.error([...new Set(wrong)].join("\n")); process.exit(1); }
console.log(`${modules.length + 2} scripts read, ${asked} files asked for, all in the offline list`);
