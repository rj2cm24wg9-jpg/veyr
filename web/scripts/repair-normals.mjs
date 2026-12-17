// Repair zero-length NORMALs in Meshopt GLBs (the check-normals.mjs defect): each bad vertex gets the
// area-weighted normal of its triangles, else straight up. Re-encodes only the NORMAL bufferView.
// Usage: node scripts/repair-normals.mjs models/a.glb [more.glb ...]   (paths relative to public/)
import { readFileSync, writeFileSync } from "node:fs";
import { MeshoptDecoder } from "meshoptimizer/decoder";
import { MeshoptEncoder } from "meshoptimizer/encoder";

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const pad4 = (n) => (n + 3) & ~3;
const decode = (bin, e) => {
  const out = new Uint8Array(e.count * e.byteStride);
  MeshoptDecoder.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset ?? 0, (e.byteOffset ?? 0) + e.byteLength), e.mode, e.filter);
  return out;
};

for (const rel of process.argv.slice(2)) {
  const path = new URL(`../public/${rel}`, import.meta.url);
  const glb = readFileSync(path);
  const jl = glb.readUInt32LE(12), doc = JSON.parse(glb.toString("utf8", 20, 20 + jl));
  const bs = 20 + jl, bl = glb.readUInt32LE(bs), bin = new Uint8Array(glb.buffer, glb.byteOffset + bs + 8, bl);
  const patched = new Map(); // bufferView -> new decoded bytes
  let fixed = 0;
  for (const mesh of doc.meshes) for (const prim of mesh.primitives) {
    const na = doc.accessors[prim.attributes.NORMAL], pa = doc.accessors[prim.attributes.POSITION], ia = doc.accessors[prim.indices];
    const nv = doc.bufferViews[na.bufferView], pv = doc.bufferViews[pa.bufferView], iv = doc.bufferViews[ia.bufferView];
    if (na.componentType !== 5122 || !na.normalized || pa.componentType !== 5122 || !pa.normalized || nv.extensions?.EXT_meshopt_compression?.filter > "NONE" && nv.extensions.EXT_meshopt_compression.filter !== "NONE") throw new Error(`${rel}: unsupported layout`);
    const nd = decode(bin, nv.extensions.EXT_meshopt_compression), pd = decode(bin, pv.extensions.EXT_meshopt_compression), id = decode(bin, iv.extensions.EXT_meshopt_compression);
    const N = new DataView(nd.buffer), P = new DataView(pd.buffer), I = new DataView(id.buffer);
    const ns = nv.byteStride, ps = pv.byteStride, isz = ia.componentType === 5125 ? 4 : 2;
    const idx = (k) => (isz === 4 ? I.getUint32(k * 4, true) : I.getUint16(k * 2, true));
    const pos = (v) => [0, 1, 2].map((c) => Math.max(-1, P.getInt16(v * ps + c * 2, true) / 32767));
    const nrm = (v) => [0, 1, 2].map((c) => Math.max(-1, N.getInt16(v * ns + c * 2, true) / 32767));
    const bad = new Set(); for (let v = 0; v < na.count; v++) if (Math.hypot(...nrm(v)) < 1e-6) bad.add(v);
    if (!bad.size) continue;
    const acc = new Map([...bad].map((v) => [v, [0, 0, 0]]));
    for (let t = 0; t + 2 < ia.count; t += 3) {
      const [a, b, c] = [idx(t), idx(t + 1), idx(t + 2)];
      if (!acc.has(a) && !acc.has(b) && !acc.has(c)) continue;
      const A = pos(a), B = pos(b), C = pos(c), u = B.map((x, i) => x - A[i]), w = C.map((x, i) => x - A[i]);
      const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      for (const v of [a, b, c]) if (acc.has(v)) f.forEach((x, i) => (acc.get(v)[i] += x));
    }
    for (const [v, s] of acc) {
      let l = Math.hypot(...s), n = l > 1e-12 ? s.map((x) => x / l) : [0, 1, 0];
      n.forEach((x, c) => N.setInt16(v * ns + c * 2, Math.round(x * 32767), true));
      fixed++;
    }
    patched.set(na.bufferView, nd);
  }
  if (!patched.size) { console.log(`${rel}: clean`); continue; }
  // rebuild buffer 0: texture view 0 untouched, then every compressed view (patched ones re-encoded)
  const parts = [bin.subarray(0, doc.bufferViews[0].byteLength)];
  let off = pad4(parts[0].length); parts.push(new Uint8Array(off - parts[0].length));
  doc.bufferViews.forEach((v, i) => {
    const e = v.extensions?.EXT_meshopt_compression; if (!e) return;
    const bytes = patched.has(i) ? MeshoptEncoder.encodeGltfBuffer(patched.get(i), e.count, e.byteStride, e.mode) : bin.subarray(e.byteOffset, e.byteOffset + e.byteLength);
    e.byteOffset = off; e.byteLength = bytes.length; if (patched.has(i)) e.filter = undefined;
    parts.push(bytes); off += bytes.length; const p = pad4(off) - off; parts.push(new Uint8Array(p)); off += p;
  });
  doc.buffers[0].byteLength = off;
  let js = Buffer.from(JSON.stringify(doc)); js = Buffer.concat([js, Buffer.alloc(pad4(js.length) - js.length, 0x20)]);
  const body = Buffer.concat(parts.map((p) => Buffer.from(p.buffer, p.byteOffset, p.length)));
  const head = Buffer.alloc(12); head.write("glTF", 0, "ascii"); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + body.length, 8);
  const c1 = Buffer.alloc(8); c1.writeUInt32LE(js.length, 0); c1.write("JSON", 4, "ascii");
  const c2 = Buffer.alloc(8); c2.writeUInt32LE(body.length, 0); c2.write("BIN\0", 4, "latin1");
  writeFileSync(path, Buffer.concat([head, c1, js, c2, body]));
  console.log(`${rel}: repaired ${fixed} normals`);
}
