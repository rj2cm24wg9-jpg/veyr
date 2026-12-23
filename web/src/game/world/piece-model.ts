import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** Untextured meshes as one geometry for the homestead's own material: their flat colours become vertex colours. */
export function pieceGeometry(meshes: readonly THREE.Mesh[]) {
  const geos: THREE.BufferGeometry[] = [];
  for (const mesh of meshes) {
    const g = new THREE.BufferGeometry();
    g.setIndex(mesh.geometry.index);
    for (const a of ["position", "normal"]) g.setAttribute(a, mesh.geometry.getAttribute(a));
    const flat = g.toNonIndexed();
    const c = (mesh.material as THREE.MeshStandardMaterial).color;
    const n = flat.getAttribute("position").count, rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(rgb, i * 3);
    flat.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    geos.push(flat);
  }
  return mergeGeometries(geos);
}
