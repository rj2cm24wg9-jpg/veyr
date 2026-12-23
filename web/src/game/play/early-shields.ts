import * as THREE from "three";

// The two oak shields. Face on +z, centred on the holder, like the other code-built shields.

const OAK = 0xa8753f, OAK_DARK = 0x7c5129, HIDE = 0x4a2c1a, IRON = 0x6a6d72, FIBRE = 0xd9c48a;

const lam = (color: number) => new THREE.MeshLambertMaterial({ color });

function add(g: THREE.Group, geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rz = 0) {
  const m = new THREE.Mesh(geo, lam(color));
  m.position.set(x, y, z);
  m.rotation.z = rz;
  m.castShadow = true;
  g.add(m);
  return m;
}

/** A round board of upright planks: alternating shades, each as tall as the circle allows. */
function planks(g: THREE.Group, r: number, n: number) {
  const w = (r * 2) / n;
  for (let i = 0; i < n; i++) {
    const x = -r + w * (i + 0.5);
    const h = 2 * Math.sqrt(Math.max(0, r * r - x * x));
    add(g, new THREE.BoxGeometry(w * 0.96, h, 0.05), i % 2 ? OAK_DARK : OAK, x, 0, 0);
  }
}

/** Oak Round Shield: oak planks, a stitched leather rim and a small iron boss. */
export function oakShield(g: THREE.Group) {
  planks(g, 0.32, 7);
  add(g, new THREE.TorusGeometry(0.32, 0.034, 6, 24), HIDE);
  add(g, new THREE.SphereGeometry(0.085, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), IRON, 0, 0, 0.025);
  for (let i = 0; i < 8; i++) add(g, new THREE.SphereGeometry(0.017, 5, 4), IRON, Math.cos((i * Math.PI) / 4) * 0.32, Math.sin((i * Math.PI) / 4) * 0.32, 0.03);
}

/** Oak Buckler: a small plank disc lashed crosswise with plant fibre, with a wooden boss. */
export function oakBuckler(g: THREE.Group) {
  planks(g, 0.21, 5);
  add(g, new THREE.TorusGeometry(0.21, 0.022, 6, 20), FIBRE);
  for (const rz of [Math.PI / 4, -Math.PI / 4]) add(g, new THREE.BoxGeometry(0.4, 0.032, 0.015), FIBRE, 0, 0, 0.032, rz);
  add(g, new THREE.ConeGeometry(0.065, 0.06, 8).rotateX(Math.PI / 2), OAK_DARK, 0, 0, 0.065);
}
