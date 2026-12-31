import type * as THREE from "three";

/**
 * `?diag=1` turns the diagnostic overlay on for this visit, `?diag=0` off for this device; anything else leaves the stored choice.
 * `?diag=pin` turns it on too, and for that visit the game does not lower the preset by itself (`diagPin`), so that
 * what is read is what was picked.
 */
export function diagFlag(search: string): boolean | null {
  const v = new URLSearchParams(search).get("diag");
  return v === "1" || v === "pin" ? true : v === "0" ? false : null;
}

export const diagPin = (search: string) => new URLSearchParams(search).get("diag") === "pin";

/** Bytes of vertex and index data of the geometries in a scene, each buffer counted once, drawn yet or not. */
export function sceneGeometryBytes(scene: THREE.Object3D): number {
  const seen = new Set<ArrayBufferLike | ArrayBufferView>();
  let bytes = 0;
  const add = (a: unknown) => {
    const attr = a as { array?: ArrayBufferView; data?: { array?: ArrayBufferView } } | null;
    const array = attr?.data?.array ?? attr?.array; // interleaved attributes share one buffer
    if (!array || seen.has(array)) return;
    seen.add(array);
    bytes += array.byteLength;
  };
  scene.traverse((o) => {
    const mesh = o as THREE.InstancedMesh;
    const g = mesh.geometry as THREE.BufferGeometry | undefined;
    if (!g?.attributes) return;
    for (const a of Object.values(g.attributes)) add(a);
    add(g.index);
    add(mesh.instanceMatrix);
    add(mesh.instanceColor);
  });
  return bytes;
}
