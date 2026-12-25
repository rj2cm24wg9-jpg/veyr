import * as THREE from "three";
import { lowTier } from "../engine/lowTier.ts";
import { tag, type Cat } from "../engine/tag.ts";
import { leafTint, treeHeight } from "../engine/wind.ts";

/**
 * A whole zone's trees, bushes and stones in one draw a pass. Each plant is an instance that shows one of three details by
 * its distance, chosen a few times a second, and each is tested against the view on its own: a baked chunk of wood drew
 * all of its trees in full when one of them was in sight. It takes the same calls as `ChunkBatch` (engine/kit.ts), so the
 * seeded placement does not know the difference. Low keeps ChunkBatch.
 */
export type Kin = readonly (readonly THREE.BufferGeometry[])[];
type Plant = { x: number; z: number; at: number; lods: readonly THREE.BufferGeometry[]; reach: number; matrix: THREE.Matrix4; tone: THREE.Vector4; ids: number[]; lod: number; /** the ground it stood on was dug up */ out?: boolean };

/** metres to the middle and the far detail, for a view of `dist` metres */
export const detailSteps = (dist: number): [number, number] => [Math.max(16, dist * 0.15), Math.max(46, dist * 0.38)];
const HOLD = 3;

/** Which of `n` shapes stands at a spot: a fixed answer for the spot, so nothing is taken from the world's own dice. */
export function kinAt(x: number, z: number, n: number) {
  let h = Math.imul(Math.round(x * 16) ^ 0x5bd1e995, 0x27d4eb2d) ^ Math.imul(Math.round(z * 16) + 0x3c6ef372, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return ((h ^ (h >>> 13)) >>> 0) % n;
}
/** 0 near, 1 middle, 2 far; a plant keeps the detail it has a little past the line */
export function detailAt(d: number, was: number, steps: readonly [number, number]) {
  const hold = (l: number) => (was >= 0 && was <= l ? HOLD : 0);
  return d < steps[0] + hold(0) ? 0 : d < steps[1] + hold(1) ? 1 : 2;
}

const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3(), white = [1, 1, 1] as const;
const ATTRS: readonly [string, number][] = [["position", 3], ["normal", 3], ["uv", 2], ["color", 3], ["aSway", 1], ["aBark", 4]];

/** The same six attributes on every shape, whoever made it: a batch takes nothing less. */
function even(g: THREE.BufferGeometry, sway?: { from: number; scale: number }) {
  const out = new THREE.BufferGeometry(), n = g.getAttribute("position").count;
  for (const [name, size] of ATTRS) {
    const have = g.getAttribute(name);
    if (have && name !== "aSway") out.setAttribute(name, have);
    else out.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * size), size));
  }
  if (sway && Number.isFinite(sway.scale)) {
    const pos = g.getAttribute("position"), a = out.getAttribute("aSway");
    for (let i = 0; i < n; i++) a.setX(i, Math.max(0, pos.getY(i) - sway.from) / sway.scale);
  }
  out.setIndex(g.index ?? Array.from({ length: n }, (_, i) => i));
  return out;
}

export class Woodland {
  cat: Cat = "foliage";
  lodNear = 0;
  mesh?: THREE.BatchedMesh;
  private plants: Plant[] = [];
  private px = Infinity;
  private pz = Infinity;
  private lim = 0;
  private step = false;
  private mat?: THREE.Material;
  private sways = new Map<THREE.BufferGeometry, { from: number; scale: number } | undefined>();
  maxDist: number;
  constructor(_chunk = 64, maxDist = 180) {
    this.maxDist = maxDist;
  }

  /** `geo.userData.kin` lists the shapes it may be swapped for; `geo.userData.shade` darkens it (red, green, blue, wood). */
  add(_key: string, mat: THREE.Material, geo: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, sc = 1, sy = sc, _shadow = false, sway?: { from: number; scale: number }, _far?: unknown, reach = Infinity) {
    this.mat = mat;
    if (sway && sway.from >= 2) sy *= treeHeight(x, z);
    const kin = geo.userData.kin as Kin | undefined, lods = kin ? kin[kinAt(x, z, kin.length)] : ((geo.userData.lods as THREE.BufferGeometry[] | undefined) ?? [geo]);
    for (const g of lods) if (!this.sways.has(g)) this.sways.set(g, sway);
    const t = sway ? leafTint(x, z, !!geo.userData.conifer) : white, d = (geo.userData.shade as number[] | undefined) ?? [1, 1, 1, 1];
    this.plants.push({
      x, z, reach, lods, at: 0, lod: -1, ids: [],
      matrix: new THREE.Matrix4().compose(p.set(x, y, z), q.setFromAxisAngle(up, ry), s.set(sc, sy, sc)),
      tone: new THREE.Vector4(t[0] * d[0], t[1] * d[1], t[2] * d[2], d[3] * (0.88 + 0.03 * kinAt(z, x, 9))),
    });
  }

  build(parent: THREE.Object3D) {
    if (!this.plants.length || !this.mat) return;
    const shapes = new Map([...this.sways].map(([g, sway]) => [g, even(g, sway)]));
    let verts = 0, index = 0;
    for (const g of shapes.values()) { verts += g.getAttribute("position").count; index += g.index!.count; }
    const mesh = (this.mesh = new THREE.BatchedMesh(this.plants.length, verts, index, this.mat)), ids = new Map<THREE.BufferGeometry, number>();
    for (const [g, e] of shapes) ids.set(g, mesh.addGeometry(e));
    for (const w of this.plants) {
      w.ids = w.lods.map((g) => ids.get(g)!);
      w.at = mesh.addInstance(w.ids[0]);
      mesh.setMatrixAt(w.at, w.matrix);
      mesh.setColorAt(w.at, w.tone as unknown as THREE.Color);
      mesh.setVisibleAt(w.at, false);
    }
    this.sways.clear();
    mesh.name = "woodland";
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false; // each plant is culled by itself
    mesh.matrixAutoUpdate = false;
    mesh.userData.plants = this;
    parent.add(tag(mesh, this.cat));
  }

  /** Takes away what stands where `gone` says so, and returns how to put it back: see `Plants` in engine/kit.ts. */
  pluck(gone: (x: number, z: number) => boolean) {
    const taken = this.plants.filter((w) => !w.out && gone(w.x, w.z));
    const set = (out: boolean) => {
      for (const w of taken) w.out = out;
      const { px, pz, lim } = this;
      this.px = Infinity;
      if (px < Infinity) this.cull(px, pz, lim);
    };
    if (!taken.length) return null;
    set(true);
    return () => set(false);
  }

  cull(px: number, pz: number, dist = this.maxDist) {
    const mesh = this.mesh, step = lowTier(); // grown on a higher tier, then switched to Low: no near detail
    if (!mesh || (step === this.step && dist === this.lim && Math.hypot(px - this.px, pz - this.pz) < 1)) return;
    this.px = px; this.pz = pz; this.lim = dist; this.step = step;
    const steps = detailSteps(dist);
    for (const w of this.plants) {
      const d = Math.hypot(w.x - px, w.z - pz), lod = w.out || d > Math.min(dist, w.reach) + (w.lod < 0 ? 0 : HOLD) ? -1 : Math.min(w.ids.length - 1, Math.max(step ? 1 : 0, detailAt(d, w.lod, steps)));
      if (lod === w.lod) continue;
      if (lod < 0 || w.lod < 0) mesh.setVisibleAt(w.at, lod >= 0);
      if (lod >= 0) mesh.setGeometryIdAt(w.at, w.ids[lod]);
      w.lod = lod;
    }
  }
}
