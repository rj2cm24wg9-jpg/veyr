// The browser game's map of cloud noise (web/src/game/look/clouds.ts, its shader said again in JavaScript) as a picture:
//   node tools/look/clouds.mjs     writes art/look/clouds.png: red the heaps, green their bites, blue the high streaks
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";

const N = 512, fract = (x) => x - Math.floor(x), mod = (x, n) => x - n * Math.floor(x / n);
const tables = new Map();
/** hash2 of every cell of a grid of n, kept */
const cells = (n) => {
  if (!tables.has(n)) {
    const t = new Float64Array(n * n * 2);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { t[(y * n + x) * 2] = fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453); t[(y * n + x) * 2 + 1] = fract(Math.sin(x * 269.5 + y * 183.3) * 43758.5453); }
    tables.set(n, t);
  }
  return tables.get(n);
};
function grad(px, py, n) {
  const t = cells(n), ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy, u = (f) => f * f * f * (f * (f * 6 - 15) + 10);
  const g = (ox, oy) => { const i = (mod(iy + oy, n) * n + mod(ix + ox, n)) * 2; return (t[i] * 2 - 1) * (fx - ox) + (t[i + 1] * 2 - 1) * (fy - oy); };
  const ux = u(fx), a = g(0, 0), b = g(1, 0), c = g(0, 1), d = g(1, 1), low = a + (b - a) * ux;
  return low + (c + (d - c) * ux - low) * u(fy);
}
function heads(px, py, n) {
  const t = cells(n), ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy;
  let d = 1;
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const i = (mod(iy + y, n) * n + mod(ix + x, n)) * 2; d = Math.min(d, Math.hypot(x + t[i] - fx, y + t[i + 1] - fy)); }
  return 1 - d;
}
const soft = (x, y, n) => { let s = 0, a = 0.5; for (let o = 0; o < 4; o++) { s += a * grad(x * n, y * n, n); a *= 0.5; n *= 2; } return s; };

const rows = Buffer.alloc(N * (N * 3 + 1)), byte = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const u = (x + 0.5) / N, v = (y + 0.5) / N; // row 0 of the target is v = 0, and of this picture too
  const px = u + soft(u + 0.31, v + 0.31, 6) * 0.035, py = v + soft(u + 0.77, v + 0.77, 6) * 0.035;
  const big = heads(px * 7, py * 7, 7) * 0.56 + heads(px * 15, py * 15, 15) * 0.29 + heads(px * 31, py * 31, 31) * 0.15;
  const land = soft(u + 0.13, v + 0.13, 3) * 1.5 + 0.5;
  const fine = heads(u * 24, v * 24, 24) * 0.55 + heads(u * 53, v * 53, 53) * 0.3 + heads(u * 111, v * 111, 111) * 0.15;
  const streak = soft(u + soft(u, v, 4) * 0.12, v * 4, 4) * 1.4 + 0.5;
  const at = y * (N * 3 + 1) + 1 + x * 3;
  rows[at] = byte(big + (land - big) * 0.42); rows[at + 1] = byte(fine); rows[at + 2] = byte(streak);
}
const chunk = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(data.length, 0); b.copy(o, 4); o.writeUInt32BE(crc32(b) >>> 0, b.length + 4); return o; };
const head = Buffer.alloc(13); head.writeUInt32BE(N, 0); head.writeUInt32BE(N, 4); head.set([8, 2, 0, 0, 0], 8);
const out = resolve(dirname(fileURLToPath(import.meta.url)), "../../art/look/clouds.png");
writeFileSync(out, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0))]));
