import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export function batchStarterProp(parent: THREE.Group, parts: THREE.Mesh[], quality: string, starter: boolean) {
  if (quality !== "low" || !starter || parts.length < 2) return;
  const first = parts[0]!;
  const material = first.material;
  if (Array.isArray(material) || material.transparent) return;
  if (parts.some((part) => part.parent !== parent || part.material !== material)) return;
  const geos = parts.map((part) => {
    part.updateMatrix();
    return part.geometry.clone().applyMatrix4(part.matrix);
  });
  const geometry = mergeGeometries(geos);
  for (const geo of geos) geo.dispose();
  if (!geometry) return;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = first.name;
  parent.add(mesh);
  for (const part of parts) {
    parent.remove(part);
    part.geometry.dispose();
  }
}
