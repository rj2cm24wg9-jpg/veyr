// Reads the shipped people and suits in Node, for tests: whole numbers as they are stored, metres where a test measures.
// No loader and no browser: the numbers are those the game's own loader ends up with, before any code of the game touches them.
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { imageSize, type GlbImage } from "./glbInfo.ts";

const MODELS = fileURLToPath(new URL("../../../public/models/", import.meta.url));

type View = { buffer: number; byteOffset?: number; byteLength: number; byteStride?: number; extensions?: Record<string, { byteOffset?: number; byteLength: number; byteStride: number; count: number; mode: string; filter?: string }> };
type Json = {
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string; normalized?: boolean }[];
  bufferViews: View[]; images?: { bufferView: number; mimeType?: string }[];
  materials: { name?: string; alphaMode?: string; doubleSided?: boolean }[];
  meshes: { name: string; extras?: { targetNames?: string[] }; primitives: { attributes: Record<string, number>; indices: number; material: number; mode?: number; targets?: Record<string, number>[] }[] }[];
  nodes: { name: string; mesh?: number; skin?: number; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; matrix?: number[] }[];
  skins?: { joints: number[]; inverseBindMatrices: number }[];
  extensionsRequired?: string[];
};
type Numbers = Int8Array | Uint8Array | Int16Array | Uint16Array | Uint32Array | Float32Array;

/** One mesh: `position` and `shifts` are the stored whole numbers, `unit` metres each. */
export type FilePart = {
  name: string; unit: number; count: number; index: Uint32Array; section: Uint8Array;
  position: Numbers; normal: Numbers; uv: Numbers; joints: Uint8Array; weights: Uint8Array;
  shiftNames: string[]; shifts: Numbers[]; material: Json["materials"][number];
};
export type PeopleFile = {
  file: string; bytes: number; requires: string[]; images: (GlbImage & { mime?: string })[]; parts: FilePart[];
  /** a person's joints, the exporter's prefix left off; empty in a suit, which hangs on its wearer's */
  joints: string[]; parent: number[]; at: number[][]; inverse: number[][]; turned: string[];
};

const SIZE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const ARRAY = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array } as const;

export async function readPeopleFile(file: string): Promise<PeopleFile> {
  await MeshoptDecoder.ready;
  const buf = readFileSync(MODELS + file), length = buf.readUInt32LE(12), g = JSON.parse(buf.toString("utf8", 20, 20 + length)) as Json, bin = buf.subarray(28 + length);
  const views = new Map<number, Uint8Array>();
  const view = (i: number) => {
    let out = views.get(i);
    if (!out) {
      const v = g.bufferViews[i], packed = v.extensions?.EXT_meshopt_compression;
      if (packed) {
        out = new Uint8Array(packed.count * packed.byteStride);
        MeshoptDecoder.decodeGltfBuffer(out, packed.count, packed.byteStride, bin.subarray(packed.byteOffset ?? 0, (packed.byteOffset ?? 0) + packed.byteLength), packed.mode, packed.filter ?? "NONE");
      } else out = Uint8Array.from(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength));
      views.set(i, out);
    }
    return out;
  };
  const read = (i: number): Numbers => {
    const a = g.accessors[i], size = SIZE[a.type], T = ARRAY[a.componentType as keyof typeof ARRAY], v = g.bufferViews[a.bufferView];
    const stride = v.extensions?.EXT_meshopt_compression?.byteStride ?? v.byteStride ?? size * T.BYTES_PER_ELEMENT, bytes = view(a.bufferView), from = new DataView(bytes.buffer, bytes.byteOffset), out = new T(a.count * size);
    const get = { 5120: "getInt8", 5121: "getUint8", 5122: "getInt16", 5123: "getUint16", 5125: "getUint32", 5126: "getFloat32" }[a.componentType] as "getInt16";
    for (let n = 0; n < a.count; n++) for (let c = 0; c < size; c++) out[n * size + c] = from[get]((a.byteOffset ?? 0) + n * stride + c * T.BYTES_PER_ELEMENT, true);
    return out;
  };
  const skin = g.skins?.[0], bones = skin?.joints ?? [], parentOf = new Map<number, number>();
  g.nodes.forEach((n, i) => n.children?.forEach((c) => parentOf.set(c, i)));
  const parent = bones.map((b) => bones.indexOf(parentOf.get(b) ?? -1));
  const place = (b: number): number[] => { const t = g.nodes[b].translation ?? [0, 0, 0], p = parentOf.get(b); return p === undefined ? t : place(p).map((x, c) => x + t[c]); };
  const flat = skin ? Array.from(read(skin.inverseBindMatrices)) : [], inverse = bones.map((_, i) => flat.slice(i * 16, i * 16 + 16));
  const parts = g.nodes.filter((n) => n.mesh !== undefined).map((n): FilePart => {
    const mesh = g.meshes[n.mesh!], p = mesh.primitives[0], at = (k: string) => read(p.attributes[k]);
    if (mesh.primitives.length !== 1 || (p.mode ?? 4) !== 4) throw new Error(`${file}: ${mesh.name} is not one list of triangles`);
    return {
      // a skinned mesh ignores its node, so its unit is in the inverse bind matrices; a suit's is the scale of its node
      name: n.name, unit: n.skin === undefined ? n.scale?.[0] ?? 1 : Math.hypot(...inverse[0].slice(0, 3)), count: g.accessors[p.attributes.POSITION].count,
      index: Uint32Array.from(read(p.indices)), section: Uint8Array.from(at("_SECTION")), position: at("POSITION"), normal: at("NORMAL"), uv: at("TEXCOORD_0"),
      joints: Uint8Array.from(at("JOINTS_0")), weights: Uint8Array.from(at("WEIGHTS_0")), shiftNames: mesh.extras?.targetNames ?? [], shifts: (p.targets ?? []).map((t) => read(t.POSITION)), material: g.materials[p.material],
    };
  });
  return {
    file, bytes: statSync(MODELS + file).size, requires: g.extensionsRequired ?? [], parts, parent, inverse,
    images: (g.images ?? []).map((im) => ({ ...imageSize(Buffer.from(view(im.bufferView))), mime: im.mimeType })),
    joints: bones.map((b) => g.nodes[b].name.replace(/^mixamorig[:.]?/, "")), at: bones.map(place),
    turned: bones.map((b) => g.nodes[b]).filter((n) => n.matrix || n.scale?.some((s) => s !== 1) || (n.rotation && Math.abs(n.rotation[3]) < 0.999999)).map((n) => n.name),
  };
}

/**
 * The pictures of a shipped file that say of themselves the wrong thing. A KTX2 picture is marked as colour (sRGB) or as plain numbers,
 * and the graphics card believes it: a bump picture marked as colour leans every surface away from the light, which comes out nearly black.
 */
export function wronglyMarked(file: string): string[] {
  type Slot = { index: number } | undefined;
  const buf = readFileSync(MODELS + file), length = buf.readUInt32LE(12), g = JSON.parse(buf.toString("utf8", 20, 20 + length)), wrong: string[] = [];
  for (const m of g.materials ?? []) {
    const pbr = m.pbrMetallicRoughness ?? {}, slots: [string, Slot, number][] = [["colour", pbr.baseColorTexture, 2], ["glow", m.emissiveTexture, 2], ["shine", pbr.metallicRoughnessTexture, 1], ["bumps", m.normalTexture, 1], ["shade", m.occlusionTexture, 1]];
    for (const [what, slot, mark] of slots) {
      const source = slot && g.textures[slot.index].extensions?.KHR_texture_basisu?.source;
      if (source === undefined) continue;
      // the data format descriptor of the picture: its third word holds the transfer function, 1 linear and 2 sRGB
      const at = 28 + length + (g.bufferViews[g.images[source].bufferView].byteOffset ?? 0), says = buf[at + buf.readUInt32LE(at + 48) + 14];
      if (says !== mark) wrong.push(`${file} ${m.name ?? ""}: ${what} is marked ${says}, not ${mark}`);
    }
  }
  return wrong;
}

/** The points of a part in metres, as one of the five wears it: `shift` is the number of their shift (people.ts adds it up the same way). */
export function placed(p: FilePart, shift = -1): Float64Array {
  const by = p.shifts[shift];
  return Float64Array.from(p.position, (v, i) => (v + (by ? by[i] : 0)) * p.unit);
}

/** Points sorted into boxes, to ask how far the nearest one is. Answers `limit` when none is nearer than that. */
export class Nearby {
  private cells = new Map<number, number[]>();
  private points: ArrayLike<number>;
  private size: number;
  constructor(points: ArrayLike<number>, size = 0.05) {
    this.points = points;
    this.size = size;
    for (let i = 0; i < points.length; i += 3) {
      const k = this.key(...[0, 1, 2].map((c) => Math.floor(points[i + c] / size)) as [number, number, number]), at = this.cells.get(k);
      if (at) at.push(i);
      else this.cells.set(k, [i]);
    }
  }
  private key(x: number, y: number, z: number) { return ((x + 512) * 1024 + (y + 512)) * 1024 + z + 512; }
  distance(x: number, y: number, z: number, limit = 1) {
    const { size, points } = this, [a, b, c] = [x, y, z].map((v) => Math.floor(v / size));
    let best = limit;
    // ring by ring outwards, until no ring can hold a nearer one
    for (let r = 0; (r - 1) * size < best; r++)
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k += Math.abs(i) === r || Math.abs(j) === r ? 1 : Math.max(1, 2 * r))
        for (const n of this.cells.get(this.key(a + i, b + j, c + k)) ?? []) best = Math.min(best, Math.hypot(points[n] - x, points[n + 1] - y, points[n + 2] - z));
    return best;
  }
}

/** Triangles sorted into boxes, to ask whether a short line meets one. */
export class Shell {
  private cells = new Map<number, number[]>();
  private points: ArrayLike<number>;
  private index: ArrayLike<number>;
  private size: number;
  constructor(points: ArrayLike<number>, index: ArrayLike<number>, size = 0.04) {
    this.points = points;
    this.index = index;
    this.size = size;
    for (let t = 0; t < index.length; t += 3) {
      const box = [0, 1, 2].map((c) => { const v = [0, 1, 2].map((k) => points[index[t + k] * 3 + c]); return [Math.floor(Math.min(...v) / size), Math.floor(Math.max(...v) / size)]; });
      for (let x = box[0][0]; x <= box[0][1]; x++) for (let y = box[1][0]; y <= box[1][1]; y++) for (let z = box[2][0]; z <= box[2][1]; z++) {
        const k = this.key(x, y, z), at = this.cells.get(k);
        if (at) at.push(t);
        else this.cells.set(k, [t]);
      }
    }
  }
  private key(x: number, y: number, z: number) { return ((x + 512) * 1024 + (y + 512)) * 1024 + z + 512; }
  /** How far along the line from `o` towards the unit vector `d` the first triangle is, or null within `reach`. */
  hit(o: number[], d: number[], reach: number): number | null {
    const { points: p, index, size } = this, seen = new Set<number>();
    let best: number | null = null;
    for (let s = 0; s <= reach + size / 2; s += size / 2) {
      const k = this.key(...[0, 1, 2].map((c) => Math.floor((o[c] + d[c] * Math.min(s, reach)) / size)) as [number, number, number]);
      for (const t of this.cells.get(k) ?? []) {
        if (seen.has(t)) continue;
        seen.add(t);
        const [a, b, c] = [0, 1, 2].map((n) => index[t + n] * 3);
        const e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
        const h = cross(d, e2), det = dot(e1, h);
        if (Math.abs(det) < 1e-14) continue;
        const q = [o[0] - p[a], o[1] - p[a + 1], o[2] - p[a + 2]], u = dot(q, h) / det, r = cross(q, e1), v = dot(d, r) / det, far = dot(e2, r) / det;
        if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 && far >= 0 && far <= reach && (best === null || far < best)) best = far;
      }
    }
    return best;
  }
}
export const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
