// Writes shapes as one .glb without any library: a node per shape, one surface each, no material and no picture in it.
// Godot reads TEXCOORD_0 as UV and TEXCOORD_1 as UV2. Colours are stored as they are painted (sRGB), a byte a channel:
// linear bytes would show steps in the dark, so the shaders turn them (look.gdshaderinc, `paint_of`).
import { writeFileSync } from "node:fs";

const F32 = 5126, U8 = 5121, U16 = 5123, U32 = 5125;

/** shapes: [{ name, position, normal, uv, uv2?, color?: Uint8 rgba, index }] with typed arrays; extra goes into the node */
export function writeGlb(file, shapes) {
  const chunks = [], views = [], accessors = [], meshes = [], nodes = [];
  let at = 0;
  const view = (a, target) => {
    const pad = (4 - (at % 4)) % 4;
    if (pad) { chunks.push(Buffer.alloc(pad)); at += pad; }
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
    views.push({ buffer: 0, byteOffset: at, byteLength: b.length, target });
    chunks.push(b); at += b.length;
    return views.length - 1;
  };
  const add = (a, type, componentType, n, extra = {}) => {
    accessors.push({ bufferView: view(a, type === "SCALAR" ? 34963 : 34962), componentType, count: a.length / n, type, ...extra });
    return accessors.length - 1;
  };
  for (const s of shapes) {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < s.position.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], s.position[i]); hi[k] = Math.max(hi[k], s.position[i]); }
    const attributes = { POSITION: add(s.position, "VEC3", F32, 3, { min: lo, max: hi }), NORMAL: add(s.normal, "VEC3", F32, 3), TEXCOORD_0: add(s.uv, "VEC2", F32, 2) };
    if (s.uv2) attributes.TEXCOORD_1 = add(s.uv2, "VEC2", F32, 2);
    if (s.color) attributes.COLOR_0 = add(s.color, "VEC4", U8, 4, { normalized: true });
    const small = s.position.length / 3 < 65536, index = small ? Uint16Array.from(s.index) : Uint32Array.from(s.index);
    meshes.push({ name: s.name, primitives: [{ attributes, indices: add(index, "SCALAR", small ? U16 : U32, 1), mode: 4 }] });
    nodes.push({ name: s.name, mesh: meshes.length - 1 });
  }
  const pad4 = (b, fill) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4), fill)]) : b);
  const bin = pad4(Buffer.concat(chunks), 0);
  const json = pad4(Buffer.from(JSON.stringify({
    asset: { version: "2.0", generator: "Veyrmarch tools/look" }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes, meshes, accessors, bufferViews: views, buffers: [{ byteLength: bin.length }],
  })), 0x20);
  const head = Buffer.alloc(12), j = Buffer.alloc(8), b = Buffer.alloc(8);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  j.writeUInt32LE(json.length, 0); j.writeUInt32LE(0x4e4f534a, 4);
  b.writeUInt32LE(bin.length, 0); b.writeUInt32LE(0x004e4942, 4);
  writeFileSync(file, Buffer.concat([head, j, json, b, bin]));
}
