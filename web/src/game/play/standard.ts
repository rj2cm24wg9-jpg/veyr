/**
 * FIGURES-01: the standard on the Standard Bearer's back, a dead kingdom's red with its crown broken, on an iron-shod pole.
 * Drawn in his body's own space (1.72 m tall, facing +z) and hung from the chest bone, so it leans as he does. One mesh, one draw.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** The sheet: cloth on the left seven eighths, then a strip of wood over a strip of iron. */
const CLOTH = 0.875, WOOD = [0.94, 0.75], IRON = [0.94, 0.25];

function strip(g: THREE.BufferGeometry, [u, v]: number[]) {
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u + (uv.getX(i) - 0.5) * 0.08, v + (uv.getY(i) - 0.5) * 0.4);
  return g;
}

export function standardGeometry(): THREE.BufferGeometry {
  const X = 0.19, Z = -0.23, TOP = 2.62; // behind the shoulder without the spear: behind the head it seemed to grow out of his helmet
  const pole = strip(new THREE.CylinderGeometry(0.014, 0.021, 1.62, 6, 1).translate(X, 1.02 + 0.81, Z), WOOD);
  const bar = strip(new THREE.CylinderGeometry(0.012, 0.012, 0.78, 5, 1).rotateZ(Math.PI / 2).translate(X, TOP, Z - 0.02), WOOD);
  const spike = strip(new THREE.ConeGeometry(0.03, 0.17, 5, 1).translate(X, 2.64 + 0.085, Z), IRON);
  const knobs = [-1, 1].map((s) => strip(new THREE.SphereGeometry(0.024, 6, 4).translate(X + s * 0.39, TOP, Z - 0.02), IRON));
  const cloth = new THREE.PlaneGeometry(0.7, 1.02, 7, 7), p = cloth.getAttribute("position") as THREE.BufferAttribute, uv = cloth.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), down = 0.51 - p.getY(i); // 0 at the bar, 1.02 at the ragged foot
    // it hangs in folds that open towards the foot, drawn in a little and blown back
    p.setXYZ(i, X + x * (1 - 0.1 * down), TOP - 0.01 - down, Z - 0.035 - 0.07 * down * down + Math.sin(x * 17 + down * 1.6) * (0.012 + 0.03 * down));
    uv.setX(i, uv.getX(i) * CLOTH);
  }
  const all = mergeGeometries([pole, bar, spike, ...knobs, cloth])!;
  for (const g of [pole, bar, spike, ...knobs, cloth]) g.dispose();
  all.computeVertexNormals();
  return all;
}

/** Hang it on a body at rest (its bind pose). Null when the body has no chest bone. */
export function hangStandard(root: THREE.Object3D, material: THREE.Material): THREE.Mesh | null {
  const chest = root.getObjectByName("chest");
  if (!chest) return null;
  root.updateMatrixWorld(true);
  const mesh = new THREE.Mesh(standardGeometry(), material);
  mesh.matrix.copy(chest.matrixWorld).invert().multiply(root.matrixWorld);
  mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
  mesh.castShadow = true;
  chest.add(mesh);
  return mesh;
}
