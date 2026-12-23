import * as THREE from "three";
import type { HumanAction } from "../engine/rig";
import type { ItemDef } from "../data/items";
import { Flashes, Trail } from "../engine/fx";
import { Particles } from "../engine/particles";
import { tag } from "../engine/tag";
import { loadModel } from "../engine/models";
import { weapons01Url } from "../engine/weapons01";
import { ARROW_SPEED, arrowFlight, bowReach, type BowSlot } from "../systems/combat/bow";
import { slashYaw } from "./peerblow";
import { trailOn } from "../systems/combat/cues";
import type { Work } from "./peerwork";

// What another player's blows look like: the slash and blade trail, the arrow, the ember. Only what is seen: damage is the
// sender's and the realm's business. The looks are the local player's own (Game.ts resolveSwing, looseArrow, launchBolt).

const EMBER_SPEED = 19;
const EMBER_LIFE = 0.9;
const ARROW_STICK = 0.35;

type Shot = { mesh: THREE.Object3D; dx: number; dz: number; speed: number; left: number; stick: number; ember: boolean; tail: Trail | null };

const ARROW = weapons01Url("shared_weapon_arrow_plain.glb");
const EMBER_SIZE = 0.85;

/** The ember: a hot heart that fades out through amber, one soft sprite shared by everyone. */
let emberMat: THREE.SpriteMaterial | null = null;
function emberLook() {
  if (emberMat) return emberMat;
  const n = 32;
  const px = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const r = Math.min(1, Math.hypot((i % n) - 15.5, Math.floor(i / n) - 15.5) / 15.5);
    const heart = Math.max(0, 1 - r * 2.6);
    const glow = (1 - r) ** 2;
    px.set([255, 110 + 130 * heart, 30 + 150 * heart, 255 * Math.min(1, glow * 0.8 + heart)], i * 4);
  }
  const map = new THREE.DataTexture(px, n, n);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return emberMat = new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
}

const drawSize = new THREE.Vector2();
const WOOD = 0x8a6a48;
const LEAF = 0x6f7f3a;
const STONE = 0x9a948a;
const SPARK = 0xffc070;
const STEAM = 0x8f897f;
const HIDE = 0x9a7c58;
const BLOOD = 0x5c1f1a;
const WARMTH = 0xffd28a;

const box = new THREE.Box3();
const part = new THREE.Box3();
const inv = new THREE.Matrix4();
const rel = new THREE.Matrix4();
const v = new THREE.Vector3();
const w = new THREE.Vector3();

/** Has the arrow ready before the first shot of someone seen holding a bow. */
export const readyArrow = () => void loadModel(ARROW).catch(() => {});

/** One player's effects. Made on their first blow; draws nothing between blows. */
export class PeerFx {
  private root = new THREE.Group();
  private flashes = new Flashes(this.root);
  private trail = new Trail(this.root);
  private shots: Shot[] = [];
  private blade: THREE.Object3D | null = null;
  private base = new THREE.Vector3();
  private tip = new THREE.Vector3();
  private bits: Particles | null = null;
  private gone = false;
  /** how many of each this player has been seen to strike (browser checks) */
  readonly count = { slash: 0, arrow: 0, ember: 0, work: 0, rise: 0 };

  constructor(scene: THREE.Object3D) {
    tag(this.root, "fx");
    scene.add(this.root);
  }

  strike(a: HumanAction, item: ItemDef | undefined, x: number, y: number, z: number, yaw: number) {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    if (a === "cast") {
      this.count.ember++;
      this.launch(true, x + fx * 0.8, y + 1.3, z + fz * 0.8, yaw, EMBER_SPEED, EMBER_LIFE);
      this.flashes.ring(x + fx * 0.8, y + 1.1, z + fz * 0.8, 0.5, 0xff8a30, 0.25);
    } else if (item?.family === "bow") {
      this.count.arrow++;
      this.launch(false, x + fx * 0.6, y + 1.35, z + fz * 0.6, yaw, ARROW_SPEED, arrowFlight(bowReach(item, a as BowSlot) - 0.6));
    } else {
      this.count.slash++;
      const heavy = a === "heavy";
      const reach = (item?.range ?? 1.6) + (heavy ? 0.9 : 0.7);
      const overhead = a === "light3" || heavy;
      this.flashes.arc(x + fx * 0.5, y + 1.15, z + fz * 0.5, overhead ? yaw : slashYaw(yaw), reach * 0.8, overhead, item?.id === "wpn_cookie_blade" ? 0xffb0a0 : 0xffe6b8);
    }
  }

  /** What a stroke of work throws up in front of the worker: chips and leaves, torn stems, stone and sparks, steam. */
  chips(work: Work, x: number, y: number, z: number, yaw: number) {
    this.count.work++;
    if (work === "read" || work === "make") return;
    const b = this.pool();
    const ahead = work === "chop" ? 1.15 : work === "stir" ? 0.8 : 0.9;
    const px = x + Math.sin(yaw) * ahead;
    const pz = z + Math.cos(yaw) * ahead;
    if (work === "chop") {
      b.burst(12, px, y + 1, pz, 3, WOOD, 0.7, 0.13, { up: 2, grav: 8 });
      b.burst(7, px, y + 2.9, pz, 1.1, LEAF, 1.5, 0.14, { grav: 1.6 });
    } else if (work === "forage") b.burst(10, px, y + 0.4, pz, 2, LEAF, 0.6, 0.11, { up: 1.8, grav: 7 });
    else if (work === "glean") b.burst(9, px, y + 0.35, pz, 1.8, STONE, 0.55, 0.11, { up: 1.6, grav: 8 });
    else if (work === "dress") {
      b.burst(11, px, y + 0.4, pz, 1.7, HIDE, 0.8, 0.11, { up: 1.7, grav: 5 });
      b.burst(5, px, y + 0.35, pz, 1.3, BLOOD, 0.45, 0.08, { up: 1.2, grav: 9 });
    } else if (work === "revive") b.burst(10, px, y + 0.3, pz, 0.7, WARMTH, 1.1, 0.12, { up: 1.1, grav: -0.5 });
    else if (work === "mine") {
      b.burst(12, px, y + 0.8, pz, 3, STONE, 0.65, 0.14, { up: 2.2, grav: 9 });
      b.burst(6, px, y + 0.8, pz, 4, SPARK, 0.3, 0.09, { up: 2 });
    } else if (work === "smith") b.burst(9, px, y + 0.95, pz, 3, SPARK, 0.35, 0.08, { up: 1.6, grav: 9 });
    else if (work === "build") b.burst(7, px, y + 0.95, pz, 2, WOOD, 0.45, 0.09, { up: 1.4, grav: 8 });
    else b.burst(3, px, y + 0.8, pz, 0.35, STEAM, 1.6, 0.16, { up: 0.55, grav: -0.2, a: 0.13, grow: 0.35 });
  }

  /** This player is pulled to their feet: the same warm sparks they see themselves (Game.ts "revive"). */
  rise(x: number, y: number, z: number) {
    this.count.rise++;
    this.pool().burst(24, x, y + 1, z, 3, WARMTH, 1, 0.2, { up: 2, grav: -0.5 });
  }

  private pool() {
    if (!this.bits) {
      const scale = { value: 400 };
      this.bits = new Particles(40, false, scale);
      this.bits.points.onBeforeRender = (r, _s, camera) => {
        scale.value = r.getDrawingBufferSize(drawSize).y * camera.projectionMatrix.elements[5] / 2;
      };
      this.root.add(this.bits.points);
    }
    return this.bits;
  }

  private launch(ember: boolean, x: number, y: number, z: number, yaw: number, speed: number, left: number) {
    const go = (s: Shot) => {
      s.mesh.position.set(x, y, z);
      s.mesh.rotation.set(0, yaw, 0);
      if (ember) s.mesh.scale.setScalar(EMBER_SIZE);
      s.mesh.visible = true;
      s.dx = Math.sin(yaw);
      s.dz = Math.cos(yaw);
      s.speed = speed;
      s.left = left;
      s.stick = ember ? 0 : ARROW_STICK;
    };
    const idle = this.shots.find((s) => s.ember === ember && s.left <= 0 && s.stick <= 0);
    if (idle) return go(idle);
    const add = (mesh: THREE.Object3D, tail: Trail | null) => {
      this.root.add(mesh);
      const s: Shot = { mesh, dx: 0, dz: 0, speed, left, stick: 0, ember, tail };
      this.shots.push(s);
      go(s);
    };
    if (ember) {
      const mesh = new THREE.Sprite(emberLook());
      mesh.raycast = () => {};
      add(mesh, new Trail(this.root, 16, 0.22));
    } else void loadModel(ARROW).then((g) => {
      if (!this.gone) add(g.scene.clone(true), null);
    }, () => {});
  }

  /** Every frame the player is in view. `held` is what is in their hand while `at` of action `a` has been played. */
  update(dt: number, a: HumanAction, at: number, held: THREE.Object3D | null, item: ItemDef | undefined) {
    this.flashes.update(dt);
    if (this.bits && (this.bits.count || this.bits.points.visible)) {
      this.bits.update(dt);
      this.bits.points.visible = this.bits.count > 0;
    }
    const grip = held?.parent;
    if (held && grip && item && item.family !== "bow" && trailOn(a, at, true)) {
      if (this.blade !== held) this.measure(held, grip);
      grip.updateWorldMatrix(true, false);
      const heavy = a === "heavy";
      this.trail.update(dt, grip.localToWorld(v.copy(this.base)), grip.localToWorld(w.copy(this.tip)), heavy ? 0xffc890 : 0xfff0dc, heavy ? 0.7 : 0.45);
    } else this.trail.update(dt);
    for (const s of this.shots) {
      if (s.left > 0) {
        const t = Math.min(dt, s.left);
        s.left -= t;
        s.mesh.position.x += s.dx * s.speed * t;
        s.mesh.position.z += s.dz * s.speed * t;
        if (s.ember) s.mesh.scale.setScalar(EMBER_SIZE * Math.min(1, s.left / 0.12));
      } else if (s.stick > 0) s.stick -= dt;
      const flying = s.left > 0;
      s.mesh.visible = flying || s.stick > 0;
      const p = s.mesh.position;
      if (flying) s.tail?.update(dt, v.set(p.x, p.y - 0.1, p.z), w.set(p.x, p.y + 0.1, p.z), 0xff7a2a, 0.8);
      else s.tail?.update(dt);
    }
  }

  /** The blade's foot and tip in the grip's space: the far end along the longest side of what is held. */
  private measure(held: THREE.Object3D, grip: THREE.Object3D) {
    this.blade = held;
    grip.updateWorldMatrix(true, true);
    inv.copy(grip.matrixWorld).invert();
    box.makeEmpty();
    held.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      box.union(part.copy(m.geometry.boundingBox!).applyMatrix4(rel.multiplyMatrices(inv, m.matrixWorld)));
    });
    const size = box.getSize(v);
    const ax = size.x > size.y && size.x > size.z ? "x" : size.y > size.z ? "y" : "z";
    const far = Math.abs(box.max[ax]) > Math.abs(box.min[ax]) ? box.max[ax] : box.min[ax];
    box.getCenter(this.tip);
    this.base.copy(this.tip);
    this.tip[ax] = far;
    this.base[ax] = far * 0.3;
  }

  show(on: boolean) {
    this.root.visible = on;
  }

  /** Meshes this player's effects draw right now (browser checks). */
  drawing() {
    let n = 0;
    if (this.root.visible) this.root.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh || (o as THREE.Sprite).isSprite || (o as THREE.Points).isPoints) n++; });
    return n;
  }

  /** What is in the air right now (browser checks). */
  flying() {
    return this.shots.filter((s) => s.left > 0).map((s) => ({ ember: s.ember, x: s.mesh.position.x, z: s.mesh.position.z }));
  }

  dispose() {
    this.gone = true;
    this.root.parent?.remove(this.root);
    const arrows = new Set(this.shots.filter((s) => !s.ember).map((s) => s.mesh));
    for (const o of this.root.children) {
      const m = o as THREE.Mesh;
      if ((!m.isMesh && !(o as THREE.Points).isPoints) || arrows.has(m)) continue; // the arrow's model and the ember's look are shared
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}
