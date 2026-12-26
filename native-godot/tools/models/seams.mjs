// The live game's ore rocks (web/src/game/world/seam-meshes.ts, made in Blender by web/tools/asset-pipeline/ore_seam.py),
// written as they are into art/places/ore_seam.glb: a boulder and a tall pillar. UV.x is the lump a corner belongs to, 0 for
// the rock itself; the vertex colour is the baked shade.   node tools/models/seams.mjs
import { readFileSync, writeFileSync } from "node:fs";
const here = new URL("../../", import.meta.url), text = readFileSync(new URL("../web/src/game/world/seam-meshes.ts", here), "utf8");
const parts = [], views = [], accessors = [], meshes = [], nodes = [];
let size = 0;
function put(values, width) {
  const b = Buffer.from(Float32Array.from(values).buffer), rows = [];
  for (let i = 0; i < values.length; i += width) rows.push(values.slice(i, i + width));
  const reach = (f) => Array.from({ length: width }, (_, k) => Math.fround(f(...rows.map((r) => r[k]))));
  views.push({ buffer: 0, byteOffset: size, byteLength: b.length, target: 34962 });
  accessors.push({ bufferView: views.length - 1, componentType: 5126, count: rows.length, type: `VEC${width}`, min: reach(Math.min), max: reach(Math.max) });
  parts.push(b); size += b.length;
  return accessors.length - 1;
}
/** Corners that meet share a normal unless the edge between them is sharp (web look/crag.ts, wornNormals). */
function worn(pos, id) {
  const n = pos.length / 3, face = [], at = new Map(), out = [];
  for (let i = 0; i < n; i += 3) {
    const p = [0, 1, 2].map((k) => pos.slice((i + k) * 3, (i + k) * 3 + 3)), a = p[1].map((v, k) => v - p[0][k]), b = p[2].map((v, k) => v - p[0][k]);
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...c) || 1;
    for (let k = 0; k < 3; k++) {
      face.push(c.map((v) => v / l));
      const key = `${id[i + k]},${p[k].map((v) => Math.round(v * 500))}`;
      at.set(key, [...(at.get(key) ?? []), i + k]);
    }
  }
  for (const list of at.values()) for (const i of list) {
    const sum = [0, 0, 0];
    for (const k of list) if (face[i].reduce((s, v, j) => s + v * face[k][j], 0) > 0.2) face[k].forEach((v, j) => (sum[j] += v));
    const l = Math.hypot(...sum) || 1;
    out[i] = sum.map((v) => v / l);
  }
  return out.flat();
}
for (const shape of ["boulder", "pillar"]) {
  const b = Buffer.from(text.match(new RegExp(`${shape}: "([^"]+)"`))[1], "base64"), n = b.readUInt16LE(0) * 3;
  const pos = [], shade = [], uv = [], id = [];
  let at = 2;
  const metres = () => b.readInt16LE((at += 2) - 2) / 1000;
  for (let i = 0; i < n; i += 3) {
    const part = b[at++];
    at += 6; // the point it swings about
    for (let k = 0; k < 3; k++) {
      pos.push(metres(), metres(), metres());
      for (let c = 0; c < 3; c++) shade.push((b[at++] / 255) ** 2.2);
      uv.push(part, 0); id.push(part);
    }
  }
  nodes.push({ name: shape, mesh: meshes.length });
  meshes.push({ name: shape, primitives: [{ attributes: { POSITION: put(pos, 3), NORMAL: put(worn(pos, id), 3), COLOR_0: put(shade, 3), TEXCOORD_0: put(uv, 2) } }] });
  console.log(shape, n / 3, "triangles, lumps", Math.max(...id), "top", Math.max(...pos.filter((_, i) => i % 3 === 1)));
}
const json = Buffer.from(JSON.stringify({ asset: { version: "2.0", generator: "tools/models/seams.mjs" }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, accessors, bufferViews: views, buffers: [{ byteLength: size }] }));
const words = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]), head = Buffer.alloc(20), mid = Buffer.alloc(8);
head.write("glTF"); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + words.length + size, 8); head.writeUInt32LE(words.length, 12); head.write("JSON", 16);
mid.writeUInt32LE(size, 0); mid.write("BIN\0", 4);
writeFileSync(new URL("art/places/ore_seam.glb", here), Buffer.concat([head, words, mid, ...parts]));
