// Asset gate: scan web/public, or use --root <directory> to scan fixture GLBs.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

const components = {
  5120: [1, "readInt8", 127],
  5121: [1, "readUInt8", 255],
  5122: [2, "readInt16LE", 32767],
  5123: [2, "readUInt16LE", 65535],
  5125: [4, "readUInt32LE", 4294967295],
  5126: [4, "readFloatLE", 1],
};

function* glbs(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* glbs(path);
    else if (entry.isFile() && /\.glb$/i.test(entry.name)) yield path;
  }
}

function slice(buffer, offset, size) {
  if (!buffer || offset < 0 || size < 0 || offset + size > buffer.length) throw new Error("truncated buffer");
  return buffer.subarray(offset, offset + size);
}

function auditGlb(glb) {
  if (glb.toString("ascii", 0, 4) !== "glTF" || glb.readUInt32LE(4) !== 2 ||
      glb.readUInt32LE(8) !== glb.length || glb.toString("ascii", 16, 20) !== "JSON") {
    throw new Error("invalid GLB header");
  }
  const jsonSize = glb.readUInt32LE(12);
  const doc = JSON.parse(slice(glb, 20, jsonSize).toString("utf8"));
  const binStart = 20 + jsonSize;
  const bin = glb.toString("ascii", binStart + 4, binStart + 8) === "BIN\0"
    ? slice(glb, binStart + 8, glb.readUInt32LE(binStart)) : null;
  const buffers = new Map(), views = new Map();
  function buffer(id) {
    if (!buffers.has(id)) {
      const uri = doc.buffers[id]?.uri;
      const inline = uri?.match(/^data:[^,]*;base64,(.*)$/);
      if (inline) buffers.set(id, Buffer.from(inline[1], "base64"));
      else if (id === 0 && !uri && bin) buffers.set(id, bin);
      else throw new Error(`buffer ${id} is not embedded`);
    }
    return buffers.get(id);
  }
  function view(id) {
    if (!views.has(id)) {
      const v = doc.bufferViews[id], ext = v.extensions?.EXT_meshopt_compression;
      if (ext) {
        const data = Buffer.alloc(v.byteLength);
        if (ext.count * ext.byteStride !== data.length) throw new Error("invalid Meshopt bufferView length");
        MeshoptDecoder.decodeGltfBuffer(data, ext.count, ext.byteStride,
          slice(buffer(ext.buffer), ext.byteOffset ?? 0, ext.byteLength), ext.mode, ext.filter);
        views.set(id, data);
      } else views.set(id, slice(buffer(v.buffer), v.byteOffset ?? 0, v.byteLength));
    }
    return views.get(id);
  }
  function normals(id, delta) {
    const a = doc.accessors[id], format = components[a.componentType];
    if (a.type !== "VEC3" || !format || !Number.isSafeInteger(a.count) || a.count < 1) {
      throw new Error(`invalid NORMAL accessor ${id}`);
    }
    const [size, read, max] = format;
    const base = a.bufferView == null ? null : view(a.bufferView);
    const stride = doc.bufferViews?.[a.bufferView]?.byteStride ?? 3 * size;
    const sparse = new Map();
    let values;
    if (a.sparse) {
      const { count, indices } = a.sparse;
      const [step, readIndex] = components[indices.componentType];
      const indexData = view(indices.bufferView);
      values = view(a.sparse.values.bufferView);
      for (let i = 0; i < count; i++) {
        const index = indexData[readIndex]((indices.byteOffset ?? 0) + i * step);
        if (index >= a.count) throw new Error(`invalid sparse index ${index}`);
        sparse.set(index, (a.sparse.values.byteOffset ?? 0) + i * 3 * size);
      }
    }
    let zero = 0, nonFinite = 0;
    for (let i = 0; i < a.count; i++) {
      const data = sparse.has(i) ? values : base;
      const offset = sparse.get(i) ?? (a.byteOffset ?? 0) + i * stride;
      const xyz = [0, 1, 2].map(c => {
        const value = data ? data[read](offset + c * size) : 0;
        return a.normalized && Number.isFinite(value) ? Math.max(-1, value / max) : value;
      });
      if (!xyz.every(Number.isFinite)) nonFinite++;
      else if (!delta && Math.hypot(...xyz) < 1e-6) zero++;
    }
    return { count: a.count, zero, nonFinite };
  }

  const errors = [];
  let count = 0, zero = 0, nonFinite = 0;
  for (const [mi, mesh] of (doc.meshes ?? []).entries()) {
    for (const [pi, primitive] of mesh.primitives.entries()) {
      if (primitive.extensions?.KHR_draco_mesh_compression) throw new Error("Draco-compressed primitives cannot be audited");
      const sets = [primitive.attributes, ...(primitive.targets ?? [])];
      for (const [i, attributes] of sets.entries()) {
        if (attributes?.NORMAL == null) continue;
        // A morph target stores a delta, so zero is valid there.
        const result = normals(attributes.NORMAL, i > 0);
        count += result.count;
        zero += result.zero;
        nonFinite += result.nonFinite;
        if (result.zero || result.nonFinite) {
          const target = i ? ` morph target ${i - 1}` : "";
          errors.push(`mesh ${mi}${mesh.name ? ` (${mesh.name})` : ""}, primitive ${pi}${target}: ${result.zero} zero-length, ${result.nonFinite} non-finite normals`);
        }
      }
    }
  }
  return { count, zero, nonFinite, errors, meshopt: doc.extensionsUsed?.includes("EXT_meshopt_compression") };
}

const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== "--root")) {
  console.error("usage: node scripts/check-normals.mjs [--root <directory>]");
  process.exit(1);
}
const root = args[1] ?? fileURLToPath(new URL("../public/", import.meta.url));
await MeshoptDecoder.ready;
let files = 0, meshopt = 0, count = 0, zero = 0, nonFinite = 0, failed = 0;
for (const path of glbs(root)) {
  files++;
  try {
    const r = auditGlb(readFileSync(path));
    if (r.meshopt) meshopt++;
    count += r.count;
    zero += r.zero;
    nonFinite += r.nonFinite;
    if (r.errors.length) failed++;
    for (const error of r.errors) console.error(`${relative(root, path)}: ${error}`);
  } catch (error) {
    failed++;
    console.error(`${relative(root, path)}: ${error.message}`);
  }
}
console.log(`${files} GLBs (${meshopt} Meshopt), ${count} vertex normals, ${zero} zero-length, ${nonFinite} non-finite, ${failed} files failed`);
if (failed) process.exitCode = 1;
