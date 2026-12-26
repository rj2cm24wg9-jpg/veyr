// Ground texture arrays (tools/asset-pipeline): several CC0 PBR sets -> two KTX2 2D arrays, one layer per surface.
//   node texture-array.mjs <spec.json> <sourceDir> <outPrefix> [--size 1024] [--rdo 1.5]
// writes <outPrefix>_color_<n>k.ktx2 (ETC1S sRGB: detail colour, height in alpha) and <outPrefix>_data_<n>k.ktx2
// (UASTC linear: world normal x, world normal z, roughness, ambient occlusion).
//
// The game paints its ground with vertex colours. So each scan is divided by its own average before it is stored: every
// layer averages MID, whatever the photograph's colour was, and only `hue` of that colour is let through. Broad light and
// dark patches are evened out (`flat`), because they are what makes a repeating tile show.
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(`--${k}`) ? Number(args[args.indexOf(`--${k}`) + 1]) : d);
const [specFile, src, out] = args;
if (!out) { console.log("usage: node texture-array.mjs <spec.json> <sourceDir> <outPrefix> [--size 1024] [--rdo 1.5]"); process.exit(2); }
const N = opt("size", 1024), RDO = opt("rdo", 1.5), P = N * N;
/** linear average of every stored colour layer: engine code divides by it (look/ground-shader.ts) */
const MID = 0.36;
const spec = JSON.parse(readFileSync(specFile, "utf8"));

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), "node_modules/ktx2-encoder/dist/basis");
const BASIS = (await import(join(pkg, "basis_encoder.js"))).default;
const basis = await BASIS({ print: () => {}, wasmBinary: readFileSync(join(pkg, "basis_encoder.wasm")) });
basis.initializeBasis();

const NAMES = { color: /(^diffuse|_color)\./i, normal: /(^nor_gl|_normalgl)\./i, rough: /(^rough|_roughness)\./i, ao: /(^ao|_ambientocclusion)\./i, height: /(^displacement|_displacement)\./i };
async function read(dir, kind, channels) {
  const file = readdirSync(dir).find((f) => NAMES[kind].test(f));
  if (!file) return null;
  let img = sharp(join(dir, file)).resize(N, N, { fit: "fill", kernel: "lanczos3" }).removeAlpha();
  img = channels === 1 ? img.toColourspace("b-w") : img.toColourspace("srgb");
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const px = new Float32Array(P * channels);
  for (let i = 0; i < P; i++) for (let c = 0; c < channels; c++) px[i * channels + c] = data[i * info.channels + Math.min(c, info.channels - 1)] / 255;
  return px;
}
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
/** three wrapped box blurs, close to a gaussian: the tile stays a tile */
function blur(a, r) {
  let from = a;
  for (let pass = 0; pass < 6; pass++) {
    const to = new Float32Array(P), across = pass % 2 === 0;
    for (let j = 0; j < N; j++) {
      const at = across ? (i) => j * N + (((i % N) + N) % N) : (i) => (((i % N) + N) % N) * N + j;
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += from[at(i)];
      for (let i = 0; i < N; i++) { to[at(i)] = sum / (2 * r + 1); sum += from[at(i + r + 1)] - from[at(i - r)]; }
    }
    from = to;
  }
  return from;
}
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

const colour = [], data = [];
for (const L of spec.layers) {
  const dir = join(src, L.source);
  const [c, n, r, ao, h] = await Promise.all([read(dir, "color", 3), read(dir, "normal", 3), read(dir, "rough", 1), read(dir, "ao", 1), read(dir, "height", 1)]);
  const lum = new Float32Array(P);
  for (let i = 0; i < P; i++) { for (let k = 0; k < 3; k++) c[i * 3 + k] = linear(c[i * 3 + k]); lum[i] = c[i * 3] * 0.2126 + c[i * 3 + 1] * 0.7152 + c[i * 3 + 2] * 0.0722; }
  const broad = blur(lum, Math.round(N * 0.06)), m = mean(lum), flat = L.flat ?? 0.7, contrast = L.contrast ?? 1, hue = L.hue ?? 0.3;
  for (let i = 0; i < P; i++) { const k = (m / broad[i]) ** flat; for (let j = 0; j < 3; j++) c[i * 3 + j] *= k; }
  const avg = [0, 1, 2].map((k) => { let s = 0; for (let i = 0; i < P; i++) s += c[i * 3 + k]; return s / P; });
  const grey = avg[0] * 0.2126 + avg[1] * 0.7152 + avg[2] * 0.0722;
  const tint = avg.map((v) => 1 + (v / grey - 1) * hue);
  const px = new Float32Array(P * 3);
  for (let i = 0; i < P; i++) for (let k = 0; k < 3; k++) {
    const v = MID * (c[i * 3 + k] / avg[k]) ** contrast * tint[k];
    px[i * 3 + k] = v < 0.6 ? v : 0.6 + 0.4 * (1 - Math.exp(-(v - 0.6) / 0.4)); // a soft shoulder: no clipped white leaves
  }
  // the shoulder and the contrast move the average a little: put it back, so no layer shifts the painted palette
  const back = MID / (mean(px) || 1);
  const sorted = Float32Array.from(h).sort(), lo = sorted[Math.floor(P * 0.01)], hi = sorted[Math.floor(P * 0.99)];
  const a = new Uint8Array(P * 4), b = new Uint8Array(P * 4), bump = L.bump ?? 1;
  for (let i = 0; i < P; i++) {
    for (let k = 0; k < 3; k++) a[i * 4 + k] = byte(srgb(Math.min(1, px[i * 3 + k] * back)));
    a[i * 4 + 3] = byte((h[i] - lo) / (hi - lo));
    // image rows run along world +z, and a GL normal map's green points up the image: so its sign turns
    b[i * 4] = byte(0.5 + (n[i * 3] - 0.5) * bump);
    b[i * 4 + 1] = byte(0.5 - (n[i * 3 + 1] - 0.5) * bump);
    b[i * 4 + 2] = byte(r[i]);
    b[i * 4 + 3] = byte(ao ? ao[i] : 1);
  }
  colour.push(a); data.push(b);
  console.log(`LAYER ${L.name} <- ${L.source} tint ${tint.map((v) => v.toFixed(2))} rough ${mean(r).toFixed(2)} height ${lo.toFixed(2)}..${hi.toFixed(2)}`);
}

function encode(slices, isData, file) {
  const e = new basis.BasisEncoder();
  e.setCreateKTX2File(true);
  e.setUASTC(isData);
  e.setMipGen(true);
  e.setTexType(1); // a 2D array, one slice per layer
  if (isData) {
    e.setKTX2UASTCSupercompression(true);
    e.setPerceptual(false);
    e.setRDOUASTC(true);
    e.setRDOUASTCQualityScalar(RDO);
  } else {
    (e.setKTX2AndBasisSRGBTransferFunc ?? e.setKTX2SRGBTransferFunc).call(e, true);
    e.setQualityLevel(spec.quality ?? 190);
  }
  slices.forEach((s, i) => e.setSliceSourceImage(i, s, N, N, 0));
  const buf = new Uint8Array(slices.length * P * 4 + 65536), n = e.encode(buf);
  e.delete();
  if (!n) throw new Error("encode failed: " + file);
  writeFileSync(file, buf.subarray(0, n));
  console.log(`ARRAY ${file}: ${slices.length} x ${N}px, ${statSync(file).size} bytes`);
}
const tag = N >= 1024 ? `${N / 1024}k` : String(N);
encode(colour, false, `${out}_color_${tag}.ktx2`);
encode(data, true, `${out}_data_${tag}.ktx2`);
