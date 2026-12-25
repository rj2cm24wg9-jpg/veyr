/**
 * FIGURES-01: the kennelmaster's iron: a spiked collar on every kennel hound. Drawn in the hound's own space (one unit tall, facing +z),
 * round the neck its body was measured to have, and hung from the neck bone. One mesh, one draw.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** The hound's neck where the collar sits: its middle, the way it points, and half its width and depth. */
export const NECK = { at: [0, 0.729, 0.2575], axis: [0, 0.87, 0.493], wide: 0.123, deep: 0.13 } as const;
const LEATHER = 0x3a2418, IRON = 0x8d8a88, SIDES = 14;

function painted(g: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const c = new THREE.Color(hex), n = g.attributes.position.count, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(out, i * 3);
  g.deleteAttribute("uv");
  return g.setAttribute("color", new THREE.BufferAttribute(out, 3));
}

export function collarGeometry(): THREE.BufferGeometry {
  // the ring lies flat round the y axis first: x is the width of the neck, z its depth
  const round = (a: number, r: number) => [Math.sin(a) * (NECK.wide + r), Math.cos(a) * (NECK.deep + r)];
  const band = new THREE.CylinderGeometry(1, 1, 1, SIDES, 3), p = band.attributes.position as THREE.BufferAttribute;
  // the wall of the cylinder is folded into a strap: its two edges turn in towards the neck
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(x, z), edge = Math.abs(y) > 0.4, [u, w] = round(a, edge ? 0.004 : 0.015);
    p.setXYZ(i, Math.hypot(x, z) < 0.5 ? 0 : u, (y < 0 ? -1 : 1) * 0.026, Math.hypot(x, z) < 0.5 ? 0 : w);
  }
  const wall = band.toNonIndexed(), strap = new THREE.BufferGeometry(), keep: number[] = [], q = wall.attributes.position as THREE.BufferAttribute;
  for (let t = 0; t < q.count; t += 3) if ([0, 1, 2].every((k) => Math.hypot(q.getX(t + k), q.getZ(t + k)) > 0.05)) for (let k = 0; k < 3; k++) keep.push(q.getX(t + k), q.getY(t + k), q.getZ(t + k));
  strap.setAttribute("position", new THREE.Float32BufferAttribute(keep, 3));
  strap.computeVertexNormals();
  const spikes = Array.from({ length: 11 }, (_, i) => {
    const a = ((i + 0.5) / 11) * Math.PI * 2, [x, z] = round(a, 0.013), long = i % 2 ? 0.062 : 0.074;
    return painted(new THREE.ConeGeometry(0.015, long, 5, 1, true).translate(0, long / 2, 0).rotateX(Math.PI / 2).rotateY(a).translate(x, 0, z).toNonIndexed(), IRON);
  });
  const all = mergeGeometries([painted(strap, LEATHER), ...spikes])!;
  for (const g of [band, wall, strap, ...spikes]) g.dispose();
  // stand it on the neck: the ring's own up becomes the way the neck points
  all.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...NECK.axis).normalize()));
  return all.translate(NECK.at[0], NECK.at[1], NECK.at[2]);
}

/** Hang it on a hound at rest (its bind pose). Null when the body has no neck of that name. */
export function hangCollar(root: THREE.Object3D, material: THREE.Material): THREE.Mesh | null {
  const neck = root.getObjectByName("Neck1");
  if (!neck) return null;
  root.updateMatrixWorld(true);
  const mesh = new THREE.Mesh(collarGeometry(), material);
  mesh.matrix.copy(neck.matrixWorld).invert().multiply(root.matrixWorld);
  mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
  mesh.castShadow = true;
  neck.add(mesh);
  return mesh;
}
