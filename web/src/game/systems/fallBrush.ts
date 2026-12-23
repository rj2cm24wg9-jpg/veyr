import * as THREE from "three";
import { tagOf } from "../engine/tag.ts";

/**
 * The ferns and grass between the view and a boss that has gone down, and under it: its fall presses them flat, and they
 * rise again as the view lets go. Only the drawn plants change, on this screen; nothing here is solid or shared.
 */
type Plant = { mesh: THREE.InstancedMesh; i: number; was: THREE.Matrix4 };
type P2 = { x: number; z: number };

/** how far either side of the line it faced along the head and the feet may lie */
const LENGTH = 2.2;
/** a plant's own spread, for one of size 1 */
const SPREAD = 0.75;
/** taller than this is a tree or a bush with a trunk, and stands */
const TALLEST = 2.2;
/** what is left of a pressed plant's height */
const FLAT = 0.1;

function toSegment(p: P2, a: P2, b: P2) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - dx * k, p.z - a.z - dz * k);
}

/** How far a point stands outside the triangle the view and the two ends of the body make (0 inside). */
export function outside(p: P2, a: P2, b: P2, c: P2) {
  const side = (u: P2, v: P2) => Math.sign((v.x - u.x) * (p.z - u.z) - (v.z - u.z) * (p.x - u.x));
  const s = [side(a, b), side(b, c), side(c, a)];
  if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) return 0;
  return Math.min(toSegment(p, a, b), toSegment(p, b, c), toSegment(p, c, a));
}

export class FallBrush {
  private plants: Plant[] = [];
  private meshes = new Set<THREE.InstancedMesh>();
  private k = 0;

  get count() {
    return this.plants.length;
  }

  /** Finds the plants to press: `view` is where the picture is taken from, `body` where the boss stood, `yaw` the way it faced. */
  find(root: THREE.Object3D, view: P2, body: P2, yaw: number) {
    this.release();
    const end = (s: number) => ({ x: body.x + Math.sin(yaw) * LENGTH * s, z: body.z + Math.cos(yaw) * LENGTH * s });
    const head = end(-1), feet = end(1);
    const far = Math.max(Math.hypot(view.x - body.x, view.z - body.z), LENGTH) + 2;
    const m = new THREE.Matrix4(), at = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3();
    root.traverseVisible((o) => {
      const mesh = o as THREE.InstancedMesh;
      if (!mesh.isInstancedMesh || tagOf(mesh).cat !== "foliage") return;
      if (!mesh.boundingSphere) mesh.computeBoundingSphere();
      const ball = at.copy(mesh.boundingSphere!.center).applyMatrix4(mesh.matrixWorld);
      if (Math.hypot(ball.x - body.x, ball.z - body.z) > mesh.boundingSphere!.radius + far) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const tall = mesh.geometry.boundingBox!.max.y;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        const was = m.clone();
        m.premultiply(mesh.matrixWorld).decompose(at, turn, size);
        if (tall * size.y > TALLEST || outside(at, view, head, feet) > SPREAD * size.x) continue;
        this.plants.push({ mesh, i, was });
        this.meshes.add(mesh);
      }
    });
  }

  /** 0 standing, 1 pressed flat. */
  press(k: number) {
    if (k === this.k) return;
    this.k = k;
    const m = new THREE.Matrix4();
    const down = new THREE.Matrix4().makeScale(1, 1 - (1 - FLAT) * k, 1);
    for (const p of this.plants) p.mesh.setMatrixAt(p.i, k === 0 ? p.was : m.multiplyMatrices(p.was, down));
    for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = true;
  }

  /** Everything stands exactly as it was. */
  release() {
    this.press(0);
    this.plants = [];
    this.meshes.clear();
  }
}
