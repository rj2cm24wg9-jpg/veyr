import type * as THREE from "three";

export function foldBind(
  shared: THREE.Matrix4[],
  part: THREE.Matrix4[],
  bindMatrix: THREE.Matrix4,
  used: Iterable<number>,
  tol = 1e-5,
): THREE.Matrix4 | null {
  if (shared.length !== part.length) return null;
  let folded: THREE.Matrix4 | null = null;
  for (const i of used) {
    if (!Number.isInteger(i) || i < 0 || i >= shared.length || i >= part.length) return null;
    const candidate = shared[i].clone().invert().multiply(part[i]).multiply(bindMatrix);
    if (!folded) {
      folded = candidate;
      continue;
    }
    for (let j = 0; j < 16; j++) {
      const a = folded.elements[j], b = candidate.elements[j];
      if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a - b) > tol) return null;
    }
  }
  return folded;
}

export function usedBones(geometry: THREE.BufferGeometry): Set<number> {
  const indices = geometry.getAttribute("skinIndex");
  const weights = geometry.getAttribute("skinWeight");
  const used = new Set<number>();
  if (!indices || !weights) return used;
  const count = Math.min(indices.count, weights.count);
  const itemSize = Math.min(indices.itemSize, weights.itemSize);
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < itemSize; j++) {
      if (weights.getComponent(i, j) > 0) used.add(indices.getComponent(i, j));
    }
  }
  return used;
}
