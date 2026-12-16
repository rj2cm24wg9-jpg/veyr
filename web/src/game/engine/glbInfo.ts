// Minimal GLB reader for asset tests. Node stdlib only; no three.js needed.
// Reads the header and JSON chunk, counts triangles from accessor metadata
// (instancing-aware) and reads image sizes for PNG, JPEG, WebP and KTX2.

import { readFileSync } from 'node:fs';

export interface GlbImage { w: number | null; h: number | null; fmt: string }
export interface GlbInfo {
  bytes: number;
  tris: number;
  primitives: number;
  skins: number;
  animations: number;
  materials: GltfMaterial[];
  extensionsUsed: string[];
  extensionsRequired: string[];
  images: GlbImage[];
}

/** Minimal glTF 2.0 JSON shape — only the fields this reader actually uses. */
export interface GltfAccessor {
  count: number;
}
export interface GltfPrimitive {
  indices?: number;
  attributes?: { POSITION?: number };
  mode?: number;
}
export interface GltfMesh {
  primitives: GltfPrimitive[];
}
export interface GltfNode {
  mesh?: number;
  children?: number[];
  extensions?: {
    EXT_mesh_gpu_instancing?: { attributes: Record<string, number> };
  };
}
export interface GltfScene {
  nodes?: number[];
}
export interface GltfBufferView {
  byteOffset?: number;
  byteLength: number;
}
export interface GltfImage {
  bufferView?: number;
  uri?: string;
}
export interface GltfMaterial {
  emissiveTexture?: unknown;
  emissiveFactor?: number[];
}
export interface Gltf {
  accessors?: GltfAccessor[];
  meshes?: GltfMesh[];
  nodes?: GltfNode[];
  scenes?: GltfScene[];
  scene?: number;
  skins?: unknown[];
  animations?: unknown[];
  materials?: GltfMaterial[];
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  images?: GltfImage[];
  bufferViews?: GltfBufferView[];
}

export function readGlb(path: string): GlbInfo {
  const buf = readFileSync(path);
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${path}: not a GLB`);
  if (buf.readUInt32LE(4) !== 2) throw new Error(`${path}: glTF version is not 2`);
  let off = 12;
  let json: Gltf | null = null;
  let bin: Buffer | null = null;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32LE(off);
    const type = buf.readUInt32LE(off + 4);
    const data = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(data.toString('utf8'));
    else if (type === 0x004e4942) bin = data;
    off += 8 + len;
  }
  if (!json) throw new Error(`${path}: no JSON chunk`);
  const { tris, primitives } = sceneTris(json);
  return {
    bytes: buf.length,
    tris,
    primitives,
    skins: json.skins?.length ?? 0,
    animations: json.animations?.length ?? 0,
    materials: json.materials ?? [],
    extensionsUsed: json.extensionsUsed ?? [],
    extensionsRequired: json.extensionsRequired ?? [],
    images: (json.images ?? []).map((img: GltfImage) => imageSize(imageBytes(json, bin, img))),
  };
}

function primTris(g: Gltf, p: GltfPrimitive): number {
  const idx = p.indices ?? p.attributes?.POSITION;
  const acc = idx !== undefined ? g.accessors?.[idx] : undefined;
  if (!acc) return 0;
  const mode = p.mode ?? 4;
  if (mode === 4) return Math.floor(acc.count / 3);
  if (mode === 5 || mode === 6) return Math.max(0, acc.count - 2);
  return 0;
}

function sceneTris(g: Gltf): { tris: number; primitives: number } {
  let tris = 0;
  let primitives = 0;
  const addMesh = (mi: number, copies: number) => {
    for (const p of g.meshes?.[mi]?.primitives ?? []) { tris += primTris(g, p) * copies; primitives += 1; }
  };
  const scene = g.scenes?.[g.scene ?? 0];
  if (scene && g.nodes) {
    const seen = new Set<number>();
    const visit = (ni: number) => {
      if (seen.has(ni)) return;
      seen.add(ni);
      const n = g.nodes?.[ni];
      if (!n) return;
      if (n.mesh !== undefined) {
        const inst = n.extensions?.EXT_mesh_gpu_instancing;
        const copies = inst ? g.accessors?.[Object.values(inst.attributes)[0]]?.count ?? 1 : 1;
        addMesh(n.mesh, copies);
      }
      for (const c of n.children ?? []) visit(c);
    };
    for (const ni of scene.nodes ?? []) visit(ni);
  } else {
    for (let i = 0; i < (g.meshes?.length ?? 0); i++) addMesh(i, 1);
  }
  return { tris, primitives };
}

function imageBytes(g: Gltf, bin: Buffer | null, img: GltfImage): Buffer | null {
  if (img.bufferView !== undefined && bin) {
    const bv = g.bufferViews?.[img.bufferView];
    if (!bv) return null;
    const start = bv.byteOffset ?? 0;
    return bin.subarray(start, start + bv.byteLength);
  }
  if (typeof img.uri === 'string' && img.uri.startsWith('data:')) return Buffer.from(img.uri.split(',')[1], 'base64');
  return null; // external images are not allowed in shipped GLBs; reported as 'missing'
}

export function imageSize(b: Buffer | null): GlbImage {
  if (!b) return { w: null, h: null, fmt: 'missing' };
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), fmt: 'png' };
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        return { w: b.readUInt16BE(i + 7), h: b.readUInt16BE(i + 5), fmt: 'jpeg' };
      }
      i += 2 + b.readUInt16BE(i + 2);
    }
    return { w: null, h: null, fmt: 'jpeg' };
  }
  if (b.length > 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const c = b.toString('ascii', 12, 16);
    if (c === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3), fmt: 'webp' };
    if (c === 'VP8L') { const v = b.readUInt32LE(21); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1, fmt: 'webp' }; }
    if (c === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff, fmt: 'webp' };
  }
  if (b.length > 28 && b[0] === 0xab && b.toString('ascii', 1, 4) === 'KTX') return { w: b.readUInt32LE(20), h: b.readUInt32LE(24), fmt: 'ktx2' };
  return { w: null, h: null, fmt: 'unknown' };
}
