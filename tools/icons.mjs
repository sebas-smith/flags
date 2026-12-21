// Draws the app's icons (a quartered signal flag on a pole) as PNG files, with no libraries.
//   node tools/icons.mjs
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const out = path.resolve(import.meta.dirname, "..", "icons");
fs.mkdirSync(out, { recursive: true });

const NAVY = [16, 27, 45], YELLOW = [245, 197, 24], PAPER = [238, 241, 244];

function crc(buf) {
  let c, n = ~0;
  for (const b of buf) { c = (n ^ b) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; n = (n >>> 8) ^ c; }
  return ~n >>> 0;
}
function chunk(type, body) {
  const head = Buffer.alloc(4); head.writeUInt32BE(body.length);
  const data = Buffer.concat([Buffer.from(type), body]);
  const tail = Buffer.alloc(4); tail.writeUInt32BE(crc(data));
  return Buffer.concat([head, data, tail]);
}
function png(size, pixel) {
  const rows = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) rows.set(pixel(x / size, y / size), y * (size * 3 + 1) + 1 + x * 3);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
}

// Everything sits inside the middle 60% of the square, so a phone's round or squircle mask never cuts it.
function pixel(x, y) {
  if (x >= 0.27 && x < 0.30 && y >= 0.22 && y < 0.80) return PAPER;                 // the pole
  if (x >= 0.30 && x < 0.74 && y >= 0.26 && y < 0.58) {                                // the flag, quartered
    const left = x < 0.52, top = y < 0.42;
    return left === top ? YELLOW : PAPER;
  }
  return NAVY;
}

for (const size of [180, 192, 512]) fs.writeFileSync(path.join(out, `icon-${size}.png`), png(size, pixel));
console.log("icons written");
