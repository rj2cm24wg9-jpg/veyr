import * as THREE from "three";
import { flatten } from "../engine/kit.ts";
import { rng } from "../engine/rng.ts";

/** Bakes parts that never move apart into one mesh in the foe's own material (one draw call; it flashes when hit). */
function rigid(mat: THREE.Material, ...parts: THREE.Mesh[]): THREE.Mesh {
  const g = new THREE.Group();
  g.add(...parts);
  const m = flatten(g, mat);
  for (const p of parts) p.geometry.dispose();
  return m;
}

/**
 * A wild rabbit: brown back, pale belly, long ears that stand up when it listens and lie flat when it hides.
 * Four meshes, one per part that moves on its own (body, head, each ear): it was fifteen, each with its own draw.
 */
export function rabbitBody(mat: THREE.Material): THREE.Group {
  const v = 0.9 + rng() * 0.2;
  const fur = new THREE.MeshLambertMaterial({ color: new THREE.Color(0x8a7258).multiplyScalar(v) });
  const pale = new THREE.MeshLambertMaterial({ color: 0xd8ccb8 });
  const pink = new THREE.MeshLambertMaterial({ color: 0xc89a8a });
  const dark = new THREE.MeshLambertMaterial({ color: 0x1a1410 });
  const g = new THREE.Group();
  g.name = "rabbit";
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), fur);
  body.scale.set(0.95, 0.9, 1.35);
  body.position.set(0, 0.17, -0.03);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), pale);
  belly.scale.set(0.9, 0.7, 1.2);
  belly.position.set(0, 0.12, 0.0);
  const head = new THREE.Group();
  head.name = "head";
  head.position.set(0, 0.27, 0.16);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), fur);
  skull.scale.set(0.95, 0.95, 1.15);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 4), pink);
  nose.position.set(0, -0.01, 0.095);
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 4), dark);
  eyeL.position.set(0.05, 0.025, 0.055);
  const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 4), dark);
  eyeR.position.set(-0.05, 0.025, 0.055);
  head.add(rigid(mat, skull, nose, eyeL, eyeR));
  for (const sx of [1, -1]) {
    const ear = new THREE.Group();
    ear.name = sx > 0 ? "earL" : "earR";
    ear.position.set(0.035 * sx, 0.06, -0.02);
    const outer = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.13, 3, 6), fur);
    outer.scale.set(1, 1, 0.55);
    outer.position.y = 0.085;
    const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.013, 0.1, 3, 6), pink);
    inner.scale.set(1, 1, 0.4);
    inner.position.set(0, 0.085, 0.008);
    ear.add(rigid(mat, outer, inner));
    head.add(ear);
  }
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), pale);
  tail.position.set(0, 0.2, -0.24);
  const legs: THREE.Mesh[] = [];
  for (const sx of [1, -1]) {
    const hind = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), fur);
    hind.scale.set(0.7, 0.8, 1.5);
    hind.position.set(0.09 * sx, 0.06, -0.1);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.12, 5), fur);
    fore.position.set(0.05 * sx, 0.06, 0.1);
    legs.push(hind, fore);
  }
  g.add(rigid(mat, body, belly, tail, ...legs), head);
  for (const m of [fur, pale, pink, dark]) m.dispose();
  return g;
}
