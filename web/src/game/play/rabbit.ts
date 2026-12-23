import * as THREE from "three";
import { merge, tint } from "../engine/kit.ts";
import { surface } from "../engine/surface.ts";

const PALE = 0xd8ccb8, PINK = 0xc89a8a, DARK = 0x1a1410;
/** One coat for every rabbit: the colours are in the vertices. */
let coat: THREE.MeshStandardMaterial | undefined;

/**
 * A wild rabbit: brown back, pale belly, long ears that stand up when it listens and lie flat when it hides.
 * One skinned mesh, so one draw. Its bones carry the names the animation asks for: `head`, `earL` and `earR`.
 * `shade` is this animal's own fur tone, about 1.
 */
export function buildRabbit(shade: number): { group: THREE.Group; mesh: THREE.SkinnedMesh } {
  const fur = new THREE.Color(0x8a7258).multiplyScalar(shade);
  const bone = (name: string, parent: THREE.Bone | null, x: number, y: number, z: number) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent?.add(b);
    return b;
  };
  const trunk = bone("trunk", null, 0, 0, 0);
  const head = bone("head", trunk, 0, 0.27, 0.16);
  const earL = bone("earL", head, 0.035, 0.06, -0.02);
  const earR = bone("earR", head, -0.035, 0.06, -0.02);
  const bones = [trunk, head, earL, earR];
  trunk.updateMatrixWorld(true);

  const geos: THREE.BufferGeometry[] = [];
  const follows: number[] = [];
  /** a shape placed in its bone's own space, moving only with that bone */
  const part = (b: THREE.Bone, geo: THREE.BufferGeometry, colour: THREE.ColorRepresentation, at: [number, number, number], size: [number, number, number] = [1, 1, 1]) => {
    geo.scale(...size).translate(...at).applyMatrix4(b.matrixWorld);
    tint(geo, colour);
    for (let i = geo.getAttribute("position").count; i > 0; i--) follows.push(bones.indexOf(b), 0, 0, 0);
    geos.push(geo);
  };
  part(trunk, new THREE.SphereGeometry(0.16, 10, 8), fur, [0, 0.17, -0.03], [0.95, 0.9, 1.35]);
  part(trunk, new THREE.SphereGeometry(0.12, 8, 6), PALE, [0, 0.12, 0], [0.9, 0.7, 1.2]);
  part(trunk, new THREE.SphereGeometry(0.045, 6, 5), PALE, [0, 0.2, -0.24]);
  part(head, new THREE.SphereGeometry(0.085, 10, 8), fur, [0, 0, 0], [0.95, 0.95, 1.15]);
  part(head, new THREE.SphereGeometry(0.02, 6, 4), PINK, [0, -0.01, 0.095]);
  for (const sx of [1, -1]) {
    const ear = sx > 0 ? earL : earR;
    part(head, new THREE.SphereGeometry(0.016, 6, 4), DARK, [0.05 * sx, 0.025, 0.055]);
    part(ear, new THREE.CapsuleGeometry(0.022, 0.13, 3, 6), fur, [0, 0.085, 0], [1, 1, 0.55]);
    part(ear, new THREE.CapsuleGeometry(0.013, 0.1, 3, 6), PINK, [0, 0.085, 0.008], [1, 1, 0.4]);
    part(trunk, new THREE.SphereGeometry(0.06, 6, 5), fur, [0.09 * sx, 0.06, -0.1], [0.7, 0.8, 1.5]);
    part(trunk, new THREE.CylinderGeometry(0.018, 0.02, 0.12, 5), fur, [0.05 * sx, 0.06, 0.1]);
  }
  const geo = merge(geos);
  for (const g of geos) g.dispose();
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(follows, 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(follows.map((_, i) => (i % 4 ? 0 : 1)), 4));

  const mesh = new THREE.SkinnedMesh(geo, (coat ??= surface({ vertexColors: true })));
  mesh.name = "rabbit-body";
  mesh.add(trunk);
  mesh.bind(new THREE.Skeleton(bones));
  // covers the ears in every pose, so the bounds never need working out again
  mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.24, 0), 0.45);
  const group = new THREE.Group();
  group.name = "rabbit";
  group.add(mesh);
  return { group, mesh };
}
