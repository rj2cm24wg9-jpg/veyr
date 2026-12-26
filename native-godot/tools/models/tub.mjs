// The live game's spoil tub, the pieces of the line it runs on, and the board that stands at each stop
// (web/src/game/world/seam-tub-mesh.ts, made in Blender by tools/asset-pipeline/ore_tub.py), written as they are into
// art/mine/tub.glb. UV is the part a corner belongs to and its pivot's x, UV2 the pivot's y and z: the shaders in shaders/ move
// the parts about by it, as the web game's do.   node tools/models/tub.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
const here = new URL("../../", import.meta.url), text = readFileSync(new URL("../web/src/game/world/seam-tub-mesh.ts", here), "utf8");
const parts = [], views = [], accessors = [], meshes = [], nodes = [];
let size = 0;
function put(values, width) {
  const b = Buffer.from(Float32Array.from(values).buffer), rows = [];
  for (let i = 0; i < values.length; i += width) rows.push(values.slice(i, i + width));
  const reach = (f) => Array.from({ length: width }, (_, k) => Math.fround(rows.reduce((a, r) => f(a, r[k]), rows[0][k])));
  views.push({ buffer: 0, byteOffset: size, byteLength: b.length, target: 34962 });
  accessors.push({ bufferView: views.length - 1, componentType: 5126, count: rows.length, type: `VEC${width}`, min: reach(Math.min), max: reach(Math.max) });
  parts.push(b); size += b.length;
  return accessors.length - 1;
}
/** `keep` says which parts go into this mesh. */
function mesh(name, from, keep = () => true) {
  const b = Buffer.from(text.match(new RegExp(`${from} = "([^"]+)"`))[1], "base64"), n = b.readUInt16LE(0) * 3;
  const pos = [], nor = [], shade = [], uv = [], uv2 = [];
  let at = 2;
  const metres = () => b.readInt16LE((at += 2) - 2) / 1000;
  for (let i = 0; i < n; i += 3) {
    const part = b[at++], pivot = [metres(), metres(), metres()], p = [], c = [];
    for (let k = 0; k < 3; k++) {
      p.push([metres(), metres(), metres()]);
      c.push([0, 1, 2].map(() => (b[at++] / 255) ** 2.2));
    }
    if (!keep(part)) continue;
    const u = p[1].map((v, k) => v - p[0][k]), w = p[2].map((v, k) => v - p[0][k]);
    const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...f) || 1;
    for (let k = 0; k < 3; k++) {
      pos.push(...p[k]); nor.push(...f.map((v) => v / l)); shade.push(...c[k]);
      uv.push(part, pivot[0]); uv2.push(pivot[1], pivot[2]);
    }
  }
  nodes.push({ name, mesh: meshes.length });
  meshes.push({ name, primitives: [{ attributes: { POSITION: put(pos, 3), NORMAL: put(nor, 3), COLOR_0: put(shade, 3), TEXCOORD_0: put(uv, 2), TEXCOORD_1: put(uv2, 2) } }] });
  console.log(name, pos.length / 9, "triangles");
}
mesh("tub", "TUB_MESH");
mesh("track", "LINE_MESH", (w) => w === 0);
mesh("stop", "LINE_MESH", (w) => w === 1);
mesh("tip", "LINE_MESH", (w) => w === 2 || w > 9);
mesh("board", "SIGN_MESH");
const json = Buffer.from(JSON.stringify({ asset: { version: "2.0", generator: "tools/models/tub.mjs" }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, accessors, bufferViews: views, buffers: [{ byteLength: size }] }));
const words = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]), head = Buffer.alloc(20), mid = Buffer.alloc(8);
head.write("glTF"); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + words.length + size, 8); head.writeUInt32LE(words.length, 12); head.write("JSON", 16);
mid.writeUInt32LE(size, 0); mid.write("BIN\0", 4);
mkdirSync(new URL("art/mine/", here), { recursive: true });
writeFileSync(new URL("art/mine/tub.glb", here), Buffer.concat([head, words, mid, ...parts]));
