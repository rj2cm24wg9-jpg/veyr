import type { BufferAttribute, BufferGeometry, Mesh, Object3D } from "three";

/**
 * The camp's props are corners of a few big meshes that a whole zone shares. A part that has to move is found again in
 * them by where its corners were put, and only those corners are sent to the graphics card: nothing extra is drawn.
 */
export type Part = { key: string; from: Float32Array; at?: { pos: BufferAttribute; nor: BufferAttribute; start: number } };

export const floats = (g: BufferGeometry, name: string) => Float32Array.from(g.getAttribute(name).array);

/** Whether every part was found among the merged meshes of `root`. */
export function find(root: Object3D, parts: Part[]) {
  for (const p of parts) p.at = undefined;
  for (const key of new Set(parts.map((p) => p.key))) {
    const want = new Map(parts.filter((p) => p.key === key).map((p) => [`${p.from[0]},${p.from[1]},${p.from[2]}`, p]));
    const xs = new Set([...want.values()].map((p) => p.from[0]));
    for (const o of root.children as Mesh[]) {
      if (o.name !== key || !o.isMesh) continue;
      const pos = o.geometry.getAttribute("position") as BufferAttribute, nor = o.geometry.getAttribute("normal") as BufferAttribute, a = pos.array;
      for (let i = 0; i < a.length; i += 3) {
        if (!xs.has(a[i])) continue;
        const p = want.get(`${a[i]},${a[i + 1]},${a[i + 2]}`);
        if (p && !p.at && p.from.every((v, k) => a[i + k] === v)) p.at = { pos, nor, start: i };
      }
    }
  }
  return parts.every((p) => p.at);
}

/** Tells the graphics card about a part whose corners were just written. */
export function sent({ from, at }: Part) {
  if (at) for (const a of [at.pos, at.nor]) {
    a.addUpdateRange(at.start, from.length);
    a.needsUpdate = true;
  }
}

/** A part that moves, and where each of its corners is before and after. */
export type Piece = Part & { to: Float32Array; before: Float32Array; after: Float32Array };

/** `k` of the way over, lifted by `up` half way. */
export function lay(piece: Piece, k: number, up: number) {
  const { from, to, before, after, at } = piece;
  if (!at) return;
  const p = at.pos.array, n = at.nor.array, rise = Math.sin(k * Math.PI) * up;
  for (let i = 0; i < from.length; i++) {
    p[at.start + i] = k === 1 ? to[i] : from[i] + (to[i] - from[i]) * k + (i % 3 === 1 ? rise : 0);
    n[at.start + i] = k < 0.5 ? before[i] : after[i];
  }
  sent(piece);
}
