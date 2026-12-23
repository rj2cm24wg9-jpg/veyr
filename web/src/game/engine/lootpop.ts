import * as THREE from "three";
import { tag } from "./tag.ts";

/**
 * What a foe carried, thrown clear of its body: small tied pouches hop out, settle, then fly to the
 * player who earned them, and only then is each one named. The items are already the player's before
 * this starts (the realm paid them); this only shows it, so losing it to a zone change loses nothing.
 *
 * One InstancedMesh, drawn only while something is in the air or on the ground: at most one draw call
 * and CAP * 80 triangles, no shadow.
 */

const CAP = 12;
const HOP = 0.5;
const REST = 0.4;
const FLY = 0.36;

export type Spoil = { color: number; land: () => void };
type Item = Spoil & { t: number; go: number; x: number; y: number; z: number; ax: number; ay: number; az: number; spin: number };

export class LootPop {
  readonly mesh: THREE.InstancedMesh;
  private items: Item[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();
  constructor(parent: THREE.Object3D) {
    // a tied pouch: round belly, pinched neck, flared lip
    const prof = [[0, 0], [0.1, 0.015], [0.15, 0.08], [0.13, 0.16], [0.045, 0.215], [0.085, 0.27]].map(([x, y]) => new THREE.Vector2(x, y));
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x4a3420, side: THREE.DoubleSide });
    this.mesh = tag(new THREE.InstancedMesh(new THREE.LatheGeometry(prof, 8), mat, CAP), "fx");
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < CAP; i++) this.mesh.setColorAt(i, this.c.setHex(0xffffff));
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    parent.add(this.mesh);
  }
  get live() {
    return this.items.length;
  }
  /** Throws `spoils` out of a body at (x, z) onto ground whose height `groundAt` gives. */
  burst(x: number, y: number, z: number, spoils: Spoil[], groundAt: (x: number, z: number) => number) {
    const turn = Math.random() * Math.PI * 2;
    spoils.forEach((s, i) => {
      if (this.items.length >= CAP) return s.land();
      const a = turn + (i / spoils.length) * Math.PI * 2;
      const r = 0.75 + Math.random() * 0.4;
      const ax = x + Math.sin(a) * r, az = z + Math.cos(a) * r;
      this.items.push({ ...s, t: 0, go: HOP + REST + i * 0.09, x, y: y + 0.7, z, ax, ay: groundAt(ax, az), az, spin: a });
    });
  }
  update(dt: number, to: { x: number; y: number; z: number }) {
    if (!this.items.length) return;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      if (it.t >= it.go + FLY) {
        this.items.splice(i, 1);
        it.land();
      }
    }
    this.items.forEach((it, i) => {
      let sq = 1;
      if (it.t < HOP) {
        const k = it.t / HOP;
        this.p.set(it.x + (it.ax - it.x) * k, it.y + (it.ay - it.y) * k + 4 * 0.75 * k * (1 - k), it.z + (it.az - it.z) * k);
      } else {
        // it lands with a squash, sits, then is drawn in, slowly at first
        const since = it.t - HOP;
        sq = since < 0.16 ? 1 - 0.35 * Math.sin((since / 0.16) * Math.PI) : 1;
        const f = Math.max(0, Math.min(1, (it.t - it.go) / FLY));
        const k = f * f;
        this.p.set(it.ax + (to.x - it.ax) * k, it.ay + (to.y + 1 - it.ay) * k, it.az + (to.z - it.az) * k);
        sq *= 1 - 0.55 * k;
      }
      const wide = it.t < HOP ? 1 : 2 - Math.min(1, sq);
      this.s.set(1.25 * (sq < 0.6 ? sq : wide), 1.25 * sq, 1.25 * (sq < 0.6 ? sq : wide));
      this.q.setFromEuler(this.e.set(it.t < HOP ? it.t * 9 : 0, it.spin, 0));
      this.mesh.setMatrixAt(i, this.m.compose(this.p, this.q, this.s));
      this.mesh.setColorAt(i, this.c.setHex(it.color));
    });
    this.mesh.count = this.items.length;
    this.mesh.visible = this.items.length > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  /** Names everything still out at once and clears it (a zone change, a death, leaving). */
  flush() {
    for (const it of this.items.splice(0)) it.land();
    this.mesh.count = 0;
    this.mesh.visible = false;
  }
  dispose() {
    this.items.length = 0;
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
