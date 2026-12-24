import * as THREE from "three";
import type { Colliders } from "./collide";
import { tag } from "../engine/tag";
import { NEAR, OAK, TRUNK, heave, oakSpot, over, roots } from "../systems/beltOak";
import { partsOf } from "./lantern-row";

/** The belted oak on the grove road (systems/beltOak.ts). Three draws, four while the roots move; none from beyond the wood. */
const MODEL = "/models/over_prop_beltoak_a.glb", SIGHT = 66;
/** the root is laid out this far along the model's x; and how deep one lies before it heaves */
const LAID = 4, DEEP = 0.62;

export class BeltOak {
  readonly root = new THREE.Group();
  readonly at: ReturnType<typeof oakSpot>;
  private line: ReturnType<typeof roots>;
  private belt: THREE.Mesh[] = [];
  private green: THREE.Mesh | null = null;
  private roots: THREE.InstancedMesh | null = null;
  private asked = false;
  /** seconds since the first root broke the road; and whether they have stirred for whoever is in the world */
  private since: number | null = null;
  private stirred = false;
  private kept = false;
  private green0 = false;

  constructor(parent: THREE.Object3D, private flat: THREE.Material, private groundAt: (x: number, z: number) => number, col: Colliders, open: (x: number, z: number) => boolean, posts: { x: number; z: number }[],
    private say: (words: string) => void, private thud: (x: number, y: number, z: number, i: number) => void) {
    this.at = oakSpot(open, posts);
    this.line = roots(this.at);
    col.circle(this.at.x, this.at.z, TRUNK);
    this.root.name = "belt-oak";
    this.root.visible = false;
    parent.add(this.root);
  }

  get label() { return !this.belt.length ? null : this.kept ? "Look at the old oak" : "Look at the belted oak"; }
  lines(cookie: boolean) { return [...OAK.lines[this.kept ? "fallen" : cookie && !this.green0 ? "stands" : "dark"]]; }
  /** his name has been said */
  named() { if (!this.green0 && this.since === null) this.stir(); }
  leave() { this.stirred = false; this.since = null; }
  private stir() { this.stirred = true; this.since = 0; this.say(OAK.stir); }

  private build() {
    this.asked = true;
    void partsOf(MODEL).then((p) => {
      const { x, z, yaw } = this.at, here = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, this.groundAt(x, z) - 0.12, z);
      const add = (key: string, mat = this.flat) => {
        const m = new THREE.Mesh(p.get(key)!.clone().applyMatrix4(here), mat);
        m.name = "belt-oak-" + key;
        m.receiveShadow = mat === this.flat;
        this.root.add(m);
        return m;
      };
      add("oak-frame").castShadow = true;
      this.belt = [add("belt-frame"), add("belt-glow", new THREE.MeshBasicMaterial({ vertexColors: true, color: 0xe0e0e0 }))];
      this.green = add("green-frame");
      this.green.visible = this.kept;
      for (const m of this.belt) m.visible = !this.kept;
      this.roots = new THREE.InstancedMesh(p.get("root-frame")!.clone().translate(-LAID, 0, 0), this.flat, this.line.length);
      this.roots.name = "belt-oak-roots";
      this.roots.frustumCulled = false;
      this.roots.receiveShadow = true;
      this.roots.visible = false;
      this.root.add(this.roots);
      tag(this.root, "prop", "over");
    }).catch((e) => console.warn("veyrmarch: the belted oak failed to load", e));
  }

  update(dt: number, now: { green: boolean; kept: boolean; here: boolean; free: boolean; still: boolean; x: number; z: number }) {
    this.kept = now.kept;
    this.green0 = now.green;
    const far = Math.hypot(now.x - this.at.x, now.z - this.at.z);
    this.root.visible = now.here && far < SIGHT;
    if (!this.root.visible) { this.since = null; return; }
    if (!this.asked) this.build();
    if (!this.roots || !this.green) return;
    for (const m of this.belt) m.visible = !now.kept;
    this.green.visible = now.kept;
    if (!this.stirred && !now.green && now.free && far < NEAR) this.stir();
    this.roots.visible = this.since !== null;
    if (this.since === null) return;
    const was = this.since, m = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), all = over(this.line.length);
    this.since += dt;
    this.line.forEach((r, i) => {
      // nobody who has asked for stillness is shown them moving: they are up, and then they are not
      const k = now.still ? 1 : heave(i, this.since!), y = this.groundAt(r.x, r.z);
      if (!now.still && !heave(i, was) && k) this.thud(r.x, y, r.z, i);
      this.roots!.setMatrixAt(i, m.compose(new THREE.Vector3(r.x, y - DEEP * r.size * (1 - k), r.z), q.setFromAxisAngle(up, r.yaw), new THREE.Vector3().setScalar(r.size)));
    });
    this.roots.instanceMatrix.needsUpdate = true;
    if (this.since >= all) this.since = null;
  }

  state = () => ({ x: this.at.x, z: this.at.z, yaw: this.at.yaw, shown: this.root.visible && !!this.roots, belt: !!this.belt[0]?.visible, leaf: !!this.green?.visible, roots: this.since, n: this.line.length });
}
