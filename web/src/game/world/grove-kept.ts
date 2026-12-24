import * as THREE from "three";
import { tag } from "../engine/tag";
import { haloAt } from "../systems/bramRoad";
import { CANDLES, GROVE, SHEAVES, TOLD, TOLD_YAW, burning, flame, kept, type Gift } from "../systems/groveKept";
import { glowing, halo, partsOf } from "./lantern-row";

/**
 * What the people of Hearthfen leave at Bram's stones (systems/groveKept.ts says where and when). Six draws, all instanced but
 * the told stone's own, on every tier; none from beyond the wood. No light, no shadow caster, no texture, nothing solid.
 */
const MODEL = "/models/over_prop_grovekept_a.glb", SIGHT = 62;
/** how the model lays its three parts out side by side */
const LAID = { candles: 0, sheaf: 1.1, stone: 2.6 };
/** the middle of a clump's flames, in its own size */
const FLAMES = 0.42;

export class GroveKept {
  readonly root = new THREE.Group();
  private is = false;
  private asked = false;
  private flames: THREE.InstancedMesh | null = null;
  private glow: THREE.InstancedMesh | null = null;
  private heart: THREE.Vector3[] = [];
  private lit = 0;
  private t = 0;
  private fight = false;

  constructor(parent: THREE.Object3D, private flat: THREE.Material, private groundAt: (x: number, z: number) => number) {
    this.root.name = "grove-kept";
    this.root.visible = false;
    parent.add(this.root);
  }

  /** where the told stone is read from, and whether there is anything on it to read */
  readonly told = { x: TOLD.x, z: TOLD.z };
  get kept() { return this.is; }
  get readable() { return this.is && !this.fight && !!this.flames; }
  leave() { this.is = false; }

  private build() {
    this.asked = true;
    const base = this.groundAt(GROVE.x, GROVE.z), up = new THREE.Vector3(0, 1, 0);
    const place = (g: Gift) => new THREE.Matrix4().compose(new THREE.Vector3(g.x, g.top === undefined ? this.groundAt(g.x, g.z) - 0.02 : base + g.top, g.z), new THREE.Quaternion().setFromAxisAngle(up, g.yaw), new THREE.Vector3().setScalar(g.size));
    void partsOf(MODEL).then((p) => {
      const many = (geo: THREE.BufferGeometry, mat: THREE.Material, at: THREE.Matrix4[], name: string) => {
        const m = new THREE.InstancedMesh(geo, mat, at.length);
        m.name = "grove-" + name;
        at.forEach((a, i) => m.setMatrixAt(i, a));
        m.computeBoundingSphere();
        this.root.add(m);
        return m;
      };
      const part = (k: keyof typeof LAID, mat: string) => p.get(`${k}-${mat}`)!.clone().translate(-LAID[k], 0, 0);
      const c = CANDLES.map(place);
      this.heart = CANDLES.map((g, i) => new THREE.Vector3(0, FLAMES, 0).applyMatrix4(c[i]));
      many(part("candles", "frame"), this.flat, c, "candles").receiveShadow = true;
      many(part("sheaf", "frame"), this.flat, SHEAVES.map(place), "roses").receiveShadow = true;
      this.flames = many(part("candles", "glow"), new THREE.MeshBasicMaterial({ vertexColors: true }), c, "flames");
      this.glow = many(halo(), glowing(), this.heart.map((h, i) => new THREE.Matrix4().makeScale(CANDLES[i].size * 0.84, CANDLES[i].size * 0.76, CANDLES[i].size * 0.84).setPosition(h)), "glow");
      const stone = new THREE.Matrix4().makeRotationY(TOLD_YAW).setPosition(TOLD.x, base, TOLD.z);
      for (const mat of ["frame", "glow"] as const) {
        const m = new THREE.Mesh(part("stone", mat).applyMatrix4(stone), mat === "frame" ? this.flat : new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xd8d8d8 }));
        m.name = "grove-stone-" + mat;
        m.receiveShadow = mat === "frame";
        this.root.add(m);
      }
      tag(this.root, "prop", "over");
    }).catch((e) => console.warn("veyrmarch: the grove's gifts failed to load", e));
  }

  update(dt: number, now: { green: boolean; first: boolean; here: boolean; fight: boolean; still: boolean; x: number; z: number; eye: THREE.Vector3 }) {
    const was = this.is;
    this.is = kept(was, { green: now.green, first: now.first, x: now.x, z: now.z });
    this.fight = now.fight;
    const far = Math.hypot(now.x - GROVE.x, now.z - GROVE.z);
    this.root.visible = this.is && now.here && far < SIGHT;
    if (!this.root.visible) return;
    if (!this.asked) this.build();
    // burning already for whoever walks up; lit again, one by one, when he has been called back and laid to rest
    this.lit = now.fight ? 0 : this.lit === 0 && !this.wasUp ? 60 : this.lit + dt;
    this.wasUp = now.fight || (this.wasUp && this.lit < 10);
    if (!this.flames || !this.glow) return;
    this.t += now.still ? 0 : dt;
    const c = new THREE.Color();
    for (let i = 0; i < this.heart.length; i++) {
      const k = flame(i, this.t, this.lit);
      this.flames.setColorAt(i, c.setScalar(0.35 + 0.8 * k));
      this.glow.setColorAt(i, c.setScalar(k * 0.45 * haloAt(this.heart[i].distanceTo(now.eye))));
    }
    this.flames.instanceColor!.needsUpdate = this.glow.instanceColor!.needsUpdate = true;
    // they catch in order, and a flame that is out is not there
    this.flames.count = this.glow.count = burning(this.lit);
    this.flames.visible = this.glow.visible = this.lit > 0;
  }
  private wasUp = false;

  state = () => ({ kept: this.is, shown: this.root.visible && !!this.flames, burning: this.lit });
}
