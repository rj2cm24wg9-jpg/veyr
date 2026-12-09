import * as THREE from "three";
import type { Mats } from "../engine/materials";
import type { Colliders } from "./collide";

export type GraveKingArena = { root: THREE.Group; center: THREE.Vector3; radius: number };

/** Geometry and dressing only; intentionally contains no boss, combat, or AI state. */
export function buildGraveKingArenaKit(M: Mats, col: Colliders, x: number, z: number, h: (x: number, z: number) => number, radius = 13): GraveKingArena {
  const root = new THREE.Group(); root.name = "grave-king-arena-kit"; const y = h(x, z);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(radius, 48), M.flagstone); floor.rotation.x = -Math.PI / 2; floor.position.set(x, y + 0.02, z); root.add(floor);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius - 1.2, 0.65, 6, 48), M.stoneDark); ring.rotation.x = Math.PI / 2; ring.position.set(x, y + 0.35, z); root.add(ring);
  const gate = new THREE.Group(); gate.position.set(x, y, z - radius + 0.5);
  for (const sx of [-2.3, 2.3]) { const post = new THREE.Mesh(new THREE.BoxGeometry(1.1, 5.8, 1.1), M.stone); post.position.set(sx, 2.9, 0); gate.add(post); }
  const seal = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.16, 6, 24), M.metal); seal.position.y = 2.6; seal.rotation.x = Math.PI / 2; gate.add(seal); root.add(gate);
  const throne = new THREE.Group(); throne.position.set(x, y, z + radius * 0.42);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.65, 2.2), M.stoneDark); seat.position.y = 1.0; throne.add(seat);
  for (const sx of [-1.35, 1.35]) { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.3, 2.0), M.stone); arm.position.set(sx, 1.8, 0); throne.add(arm); }
  const back = new THREE.Mesh(new THREE.BoxGeometry(3.7, 4.4, 0.55), M.stone); back.position.set(0, 2.5, 0.75); back.rotation.z = -0.08; throne.add(back); root.add(throne);
  for (let i = 0; i < 22; i++) { const a = i * 2.399, r = radius * (0.42 + (i % 4) * 0.11), bone = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 0.8 + (i % 3) * 0.24, 5), M.stone); bone.position.set(x + Math.cos(a) * r, y + 0.18, z + Math.sin(a) * r); bone.rotation.z = a; root.add(bone); }
  col.circle(x, z, radius); return { root, center: new THREE.Vector3(x, y, z), radius };
}
