import * as THREE from "three";
import { tagOf } from "../engine/tag.ts";

/**
 * The ferns and grass between the view and a boss that has gone down, and under it: its fall presses them flat, and they
 * rise again as the view lets go. Only the drawn plants change, on this screen; nothing here is solid or shared.
 */
type P2 = { x: number; z: number };

/** how far either side of the line it faced along the head and the feet may lie */
const LENGTH = 2.2;
/** a plant's own spread, for one of size 1 */
const SPREAD = 0.95;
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

/** The meshes of low plants near the body. Low redraws its own as the view moves, so each is looked at again whenever it changed. */
type Bed = { mesh: THREE.InstancedMesh; seen: number; plants: { i: number; was: THREE.Matrix4; now: Float32Array }[] };

export class FallBrush {
  private beds: Bed[] = [];
  private spot: { view: P2; head: P2; feet: P2 } | null = null;
  private k = 0;

  get count() {
    return this.beds.reduce((n, b) => n + b.plants.length, 0);
  }

  /** Finds the plants to press: `view` is where the picture is taken from, `body` where the boss stood, `yaw` the way it faced. */
  find(root: THREE.Object3D, view: P2, body: P2, yaw: number) {
    this.release();
    const end = (s: number) => ({ x: body.x + Math.sin(yaw) * LENGTH * s, z: body.z + Math.cos(yaw) * LENGTH * s });
    this.spot = { view, head: end(-1), feet: end(1) };
    root.traverse((o) => {
      const mesh = o as THREE.InstancedMesh;
      if (mesh.isInstancedMesh && tagOf(mesh).cat === "foliage") this.beds.push({ mesh, seen: -1, plants: [] });
    });
    for (const b of this.beds) this.look(b);
    // a mesh that is never rewritten and has nothing here never will
    this.beds = this.beds.filter((b) => b.plants.length || b.mesh.instanceMatrix.usage === THREE.DynamicDrawUsage);
  }

  private look(bed: Bed) {
    const { view, head, feet } = this.spot!;
    const { mesh } = bed;
    bed.plants = [];
    bed.seen = mesh.instanceMatrix.version;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const tall = mesh.geometry.boundingBox!.max.y;
    const a = mesh.instanceMatrix.array, at = new THREE.Vector3();
    const far = Math.max(Math.hypot(view.x - head.x, view.z - head.z), Math.hypot(view.x - feet.x, view.z - feet.z)) + TALLEST;
    const n = mesh.instanceMatrix.usage === THREE.DynamicDrawUsage ? mesh.count : mesh.instanceMatrix.count;
    for (let i = 0; i < n; i++) {
      at.fromArray(a, i * 16 + 12).applyMatrix4(mesh.matrixWorld);
      if (Math.abs(at.x - view.x) > far || Math.abs(at.z - view.z) > far) continue;
      const wide = Math.hypot(a[i * 16], a[i * 16 + 1], a[i * 16 + 2]), high = Math.hypot(a[i * 16 + 4], a[i * 16 + 5], a[i * 16 + 6]);
      if (tall * high > TALLEST || outside(at, view, head, feet) > SPREAD * wide) continue;
      const was = new THREE.Matrix4().fromArray(a, i * 16);
      bed.plants.push({ i, was, now: Float32Array.from(was.elements) });
    }
  }

  private write(bed: Bed, k: number) {
    const { instanceMatrix } = bed.mesh, a = instanceMatrix.array;
    const down = new THREE.Matrix4().makeScale(1, 1 - (1 - FLAT) * k, 1), m = new THREE.Matrix4();
    let wrote = false;
    for (const p of bed.plants) {
      // a place that has been given to another plant since is not ours to put back
      if (p.now.some((v, c) => a[p.i * 16 + c] !== v)) continue;
      (k === 0 ? m.copy(p.was) : m.multiplyMatrices(p.was, down)).toArray(a, p.i * 16);
      p.now = Float32Array.from(m.elements);
      wrote = true;
    }
    if (wrote) instanceMatrix.needsUpdate = true;
    bed.seen = instanceMatrix.version;
  }

  /** 0 standing, 1 pressed flat. Call once the plants have been laid out for the frame. */
  press(k: number) {
    for (const bed of this.beds) {
      const redrawn = bed.seen !== bed.mesh.instanceMatrix.version;
      if (redrawn) {
        // what was left alone is stood up first, so that nothing is pressed twice
        this.write(bed, 0);
        this.look(bed);
      }
      if (bed.plants.length && (redrawn || k !== this.k)) this.write(bed, k);
    }
    this.k = k;
  }

  /** Everything stands exactly as it was. */
  release() {
    for (const bed of this.beds) this.write(bed, 0);
    this.beds = [];
    this.spot = null;
    this.k = 0;
  }
}
