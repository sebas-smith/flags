// Puts a fact-checker's corrections into tools/why/*.json.   node tools/apply-why-fixes.mjs tools/why-check-b.json
// The check file is { fixes: { cc: { problem, text } } }; each corrected text replaces the entry for that code.
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const dir = path.join(root, "tools/why");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => path.join(dir, f));
for (const check of process.argv.slice(2)) {
  const { fixes } = JSON.parse(fs.readFileSync(path.resolve(root, check), "utf8"));
  let done = 0;
  for (const file of files) {
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    for (const [code, fix] of Object.entries(fixes)) {
      if (!(code in data)) continue;
      if (typeof fix.text !== "string" || fix.text.length < 100 || fix.text.length > 280 || /[\u2013\u2014]/.test(fix.text)) throw new Error(`bad text for ${code}`);
      data[code] = fix.text; done++;
    }
    fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
  }
  console.log(`${check}: ${done} of ${Object.keys(fixes).length} applied`);
}
