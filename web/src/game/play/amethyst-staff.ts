import * as THREE from "three";

export const AMETHYST = 0xb266ff;
const GILT = 0xd8a62e, IRONWOOD = 0x3b2a24;

/** The Amethyst Staff, as its description has it: an amethyst in a cage of gold and ironwood. Built along +y. */
export function amethystStaff(g: THREE.Group) {
  const part = (geo: THREE.BufferGeometry, color: number, y: number, ry = 0, shine = 30) => {
    const m = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color, shininess: shine, specular: 0x555566 }));
    m.position.y = y;
    m.rotation.y = ry;
    m.castShadow = true;
    g.add(m);
    return m;
  };
  part(new THREE.CylinderGeometry(0.024, 0.028, 1.56, 6), IRONWOOD, 0.43);
  for (const y of [-0.34, 0.34, 1.2]) part(new THREE.CylinderGeometry(0.038, 0.038, 0.05, 8), GILT, y, 0, 80);
  // four ribs bowing out from the head of the pole and closing over the stone
  for (let i = 0; i < 4; i++) {
    const t = (i * Math.PI) / 2, curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.02, 1.22, 0), new THREE.Vector3(0.24, 1.4, 0), new THREE.Vector3(0.012, 1.6, 0));
    part(new THREE.TubeGeometry(curve, 6, 0.014, 4), i % 2 ? IRONWOOD : GILT, 0, t, 80);
  }
  part(new THREE.OctahedronGeometry(0.095), AMETHYST, 1.4, Math.PI / 4, 100).scale.set(1, 1.5, 1);
  part(new THREE.ConeGeometry(0.028, 0.09, 6), GILT, 1.645, 0, 80);
}
