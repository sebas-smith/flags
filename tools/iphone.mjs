// Runs the site in WebKit (the engine Safari is built on) at iPhone 13 mini size, pretends the keyboard is up the
// way Safari reports it, and prints where everything ends up; screenshots go to the folder given.
// Not a real iPhone: it can't open the real keyboard. Needs: npm i playwright (with its WebKit), and the site
// served on 127.0.0.1:8765 (python -m http.server 8765 --bind 127.0.0.1). Run: node tools/iphone.mjs <folder>
import { webkit, devices } from "playwright";
const out = process.argv[2], base = "http://127.0.0.1:8765/";
const browser = await webkit.launch();
const ctx = await browser.newContext({ ...devices["iPhone 13 Mini"] });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(base + "#learn");
await page.waitForSelector(".ask input");
const report = {};
report.viewport = await page.evaluate(() => [innerWidth, innerHeight, !!window.visualViewport]);
const measure = () => page.evaluate(() => {
  const vv = { top: parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--vvt")) || 0, h: parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--vvh")) };
  const box = (sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), Math.round(r.height)]; };
  const btns = [...document.querySelectorAll(".foot button")].map((b) => { const r = b.getBoundingClientRect(); return b.textContent + ":" + Math.round(r.top) + "-" + Math.round(r.bottom); });
  const body = document.querySelector(".body");
  return { visible: [Math.round(vv.top), Math.round(vv.top + vv.h)], bar: box("#learnbar"), strip: box(".strip"), flag: box(".stage .flag"), input: box(".ask input"), buttons: btns, bodyScroll: body ? body.scrollHeight - body.clientHeight : null, pageScroll: document.documentElement.scrollHeight - innerHeight };
});
report.question = await measure();
await page.screenshot({ path: out + "/1-question.png" });
// The keyboard: Safari leaves about 340px on a 13 mini and slides the page up. Pretend that, the way Safari reports it.
const keyboard = async (h, top) => {
  await page.evaluate(([h, top]) => {
    Object.defineProperty(visualViewport, "height", { get: () => h, configurable: true });
    Object.defineProperty(visualViewport, "offsetTop", { get: () => top, configurable: true });
    visualViewport.dispatchEvent(new Event("resize"));
  }, [h, top]);
  await page.waitForTimeout(150);
};
await keyboard(340, 0); report.keyboard340 = await measure(); await page.screenshot({ path: out + "/2-keyboard-340.png" });
await keyboard(340, 120); report.keyboard340slid = await measure();
await keyboard(300, 0); report.keyboard300 = await measure(); await page.screenshot({ path: out + "/3-keyboard-300.png" });
await keyboard(629, 0);
// Answer wrongly, look at the answer screen, the map and the card's back.
await page.fill(".ask input", "x");
await page.click("text=Check");
await page.waitForSelector(".feedback");
await page.waitForTimeout(400);
report.answer = await measure();
report.map = await page.evaluate(() => { const c = document.querySelector(".map canvas"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return { size: c.width + "x" + c.height, painted: Math.round((100 * n) / (d.length / 4)) + "%" }; });
await page.screenshot({ path: out + "/4-answer.png" });
await page.click(".infocard .facts");
await page.waitForTimeout(300);
report.cardTurned = await page.evaluate(() => !document.querySelector(".back").hidden);
await page.screenshot({ path: out + "/5-card-back.png" });
for (const [name, hash] of [["6-today", "#today"], ["7-flags", "#flags"], ["8-progress", "#progress"], ["9-settings", "#settings"]]) {
  await page.goto(base + hash); await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/${name}.png` });
}
report.errors = errors;
for (const k in report) console.log(k, JSON.stringify(report[k]));
await browser.close();
