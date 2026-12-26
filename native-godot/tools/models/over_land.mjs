// What stands in Hearthfen's land outside the village, from the shipping game's own builder: the footbridge and the ford,
// the Broken Kingsbridge, the Green Gate and its wall, Cookie's castle front, the farms, the mill, Voss's checkpoint, the
// water, the woods on the skyline and Harrenvale beyond. Writes art/land/over_land.glb; colours are in the vertices.
//   node tools/models/over_land.mjs        (needs what export_data.mjs needs)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DATA, web } from "../export_data.mjs";
import { buildLand, outside } from "../land.mjs";

const SQUARE = 128; // all of it is under 40,000 triangles, so few large pieces cost a console less than many small ones
/** What a material's picture comes to from a few metres off, as the web's own sheets do (engine/textures.ts). */
const COAT = {
  stone: 0xb3aa9a, stoneGrey: 0x85837f, stoneDark: 0x5c5a5a, plaster: 0xcbbda4, thatch: 0xa08a5c, shingle: 0x5a5250, planks: 0x92765a, planksDark: 0x5b4636,
  paint: 0xb9a486, flagstone: 0x8a8478, bark: 0x5f5142, metal: 0xb0a898, flat: 0xffffff, timber: 0xffffff, window: 0x2a2018, ember: 0xff7a2a,
};

const kit = await web("game/engine/kit.ts"); // sets the hooks up before three is asked for
const modules = process.env.VEYR_WEB_MODULES ?? join(dirname(fileURLToPath(import.meta.url)), "../../../web/node_modules");
const THREE = await import(pathToFileURL(join(modules, "three/build/three.module.js")).href);
const land = await buildLand(web, THREE);
const { built } = land;

const shapes = new Map();
const into = (name) => shapes.get(name) ?? shapes.set(name, { at: [], up: [], tint: [] }).get(name);
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();

/** Adds a geometry's triangles, each with its own flat normals unless it brings good ones. The web's z points south: here
 * both x and z turn over, as GameData.from_web does. */
function lay(name, geo, coat, { smooth = false, keep = () => true } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.getAttribute("position"), col = g.getAttribute("color"), nor = g.getAttribute("normal");
  const s = into(name);
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    if (!keep((a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3)) continue;
    n.copy(b).sub(a).cross(c.clone().sub(a));
    if (n.lengthSq() < 1e-12) continue;
    n.normalize();
    for (let k = 0; k < 3; k++) {
      const v = [a, b, c][k], j = i + k;
      s.at.push(-v.x, v.y, -v.z);
      if (smooth && nor) s.up.push(-nor.getX(j), nor.getY(j), -nor.getZ(j));
      else s.up.push(-n.x, n.y, -n.z);
      s.tint.push(coat.r * (col ? col.getX(j) : 1), coat.g * (col ? col.getY(j) : 1), coat.b * (col ? col.getZ(j) : 1));
    }
  }
}
const square = (x, z) => `at_${Math.floor(-x / SQUARE)}_${Math.floor(-z / SQUARE)}`.replaceAll("-", "m");

for (const [key, geo] of land.pieces) {
  geo.computeBoundingBox();
  const mid = geo.boundingBox.getCenter(new THREE.Vector3());
  if (!outside(mid.x, mid.z)) continue;
  if (!(key in COAT)) throw new Error("no coat for " + key);
  lay(square(mid.x, mid.z), geo, new THREE.Color(COAT[key]));
}
// boulders and logs of the forest floor, in the web's coarser shapes
const rocks = [0, 1].map((i) => kit.rockGeo(i + 1, true, 0x8a847a, 0)), log = kit.logGeo(5, 0.42);
let turn = 0;
for (const p of land.plants) {
  if (p.kind !== "rock" && p.kind !== "log") continue;
  if (!outside(p.x, p.z)) continue;
  const g = (p.kind === "rock" ? rocks[turn++ % 2] : log).clone();
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.turn), new THREE.Vector3(p.size, p.tall, p.size)));
  lay(square(p.x, p.z), g, new THREE.Color(0xffffff));
}
// single pieces that move, or carry a picture, in the web: the doors as they stand, the key, the mill's sails, the toys
built.root.updateMatrixWorld(true);
const whole = (o, coat) => o.traverse((m) => {
  if (!m.isMesh) return;
  const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
  g.computeBoundingBox();
  const mid = g.boundingBox.getCenter(new THREE.Vector3());
  lay(square(mid.x, mid.z), g, new THREE.Color(coat ?? m.material.color ?? 0xffffff));
});
whole(built.gate.doorL, COAT.planksDark);
whole(built.gate.doorR, COAT.planksDark);
whole(built.key);
whole(built.sails);
built.toyBlocks.forEach((t, i) => whole(t, [0x8e2f2f, 0xb5893a, 0xcdbba6][[0, 0, 1, 2, 0, 2, 1][i]]));
built.banners.forEach((t) => whole(t, 0x3c4a6a));
lay("woods", built.root.getObjectByName("far-woods").geometry, new THREE.Color(0xffffff), { smooth: true });
lay("far", built.root.getObjectByName("far").geometry, new THREE.Color(0xffffff), { smooth: true });

// ------------------------------------------------------------------ the file
const parts = [], views = [], accessors = [], meshes = [], nodes = [];
let size = 0;
const put = (array, type, count, target, extra = {}) => {
  views.push({ buffer: 0, byteOffset: size, byteLength: array.byteLength, target });
  accessors.push({ bufferView: views.length - 1, componentType: { Float32Array: 5126, Uint32Array: 5125, Uint8Array: 5121 }[array.constructor.name], count, type, ...extra });
  parts.push(Buffer.from(array.buffer, array.byteOffset, array.byteLength));
  size += array.byteLength;
  return accessors.length - 1;
};
let triangles = 0;
const mesh = (name, { at, up, tint, order, ...more }) => {
  const count = at.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  at.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); });
  const f = new Float32Array(at);
  const box = { min: [0, 1, 2].map((i) => Math.fround(lo[i])), max: [0, 1, 2].map((i) => Math.fround(hi[i])) };
  const attributes = { POSITION: put(f, "VEC3", count, 34962, box), NORMAL: put(new Float32Array(up), "VEC3", count, 34962), COLOR_0: put(new Uint8Array(tint), "VEC4", count, 34962, { normalized: true }) };
  for (const [key, v] of Object.entries(more)) attributes[key] = put(new Float32Array(v), "VEC2", count, 34962);
  meshes.push({ name, primitives: [{ attributes, indices: put(new Uint32Array(order), "SCALAR", order.length, 34963), material: 0 }] });
  nodes.push({ name, mesh: meshes.length - 1 });
  triangles += order.length / 3;
  console.log(name, order.length / 3);
};
for (const [name, s] of [...shapes].sort(([x], [y]) => (x < y ? -1 : 1))) {
  const seen = new Map(), at = [], up = [], tint = [], order = [];
  for (let i = 0; i < s.at.length / 3; i++) {
    const row = [...s.at.slice(i * 3, i * 3 + 3).map((v) => Math.round(v * 1000) / 1000), ...s.up.slice(i * 3, i * 3 + 3).map((v) => Math.round(v * 100) / 100), ...s.tint.slice(i * 3, i * 3 + 3).map((v) => Math.round(255 * Math.min(1, v)))];
    const key = row.join();
    if (!seen.has(key)) {
      seen.set(key, at.length / 3);
      const l = Math.hypot(row[3], row[4], row[5]) || 1;
      at.push(row[0], row[1], row[2]); up.push(row[3] / l, row[4] / l, row[5] / l); tint.push(row[6], row[7], row[8], 255);
    }
    order.push(seen.get(key));
  }
  mesh(name, { at, up, tint, order });
}
// The water keeps what the web tells its shader at each point: in the colour, metres of water over the bed (4 is 255), how
// white it breaks, how fast it runs (2 is 255) and how much of it is left; then how far across and along the stream, and
// which way that is.
{
  const g = built.root.getObjectByName("river").geometry, get = (name) => g.getAttribute(name);
  const p = get("position"), bed = get("aBed"), flow = get("aFlow"), speed = get("aSpeed"), uv = get("uv");
  const w = { at: [], up: [], tint: [], order: [...g.index.array], TEXCOORD_0: [...uv.array], TEXCOORD_1: [] };
  const byte = (v) => Math.round(255 * Math.min(1, Math.max(0, v)));
  for (let i = 0; i < p.count; i++) {
    w.at.push(-p.getX(i), p.getY(i), -p.getZ(i));
    w.up.push(0, 1, 0);
    w.tint.push(byte(bed.getX(i) / 4), byte(bed.getY(i)), byte(speed.getX(i) / 2), byte(bed.getZ(i)));
    w.TEXCOORD_1.push(-flow.getX(i), -flow.getY(i));
  }
  mesh("water", w);
}
const json = Buffer.from(JSON.stringify({
  asset: { version: "2.0", generator: "native-godot/tools/models/over_land.mjs" }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes,
  materials: [{ name: "painted", pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.92 } }], accessors, bufferViews: views, buffers: [{ byteLength: size }],
}));
const pad = (buf, to) => Buffer.concat([buf, Buffer.alloc((4 - (buf.length % 4)) % 4, to)]);
const chunk = (type, buf) => { const h = Buffer.alloc(8); h.writeUInt32LE(buf.length, 0); h.write(type, 4, "latin1"); return Buffer.concat([h, buf]); };
const body = Buffer.concat([chunk("JSON", pad(json, 0x20)), chunk("BIN\0", pad(Buffer.concat(parts), 0))]);
const head = Buffer.alloc(12);
head.write("glTF", 0, "latin1"); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + body.length, 8);
const out = join(DATA, "../art/land/over_land.glb");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, Buffer.concat([head, body]));
console.log(out, triangles, "triangles", 12 + body.length, "bytes");
process.exit(0);
