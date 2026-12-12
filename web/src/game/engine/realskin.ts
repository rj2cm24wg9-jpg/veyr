/**
 * Realistic player skin: a Meshy library humanoid (Mixamo-style skeleton) worn over the procedural
 * player rig. The procedural rig keeps doing everything it did (locomotion, attacks, dodge, death,
 * sockets, collision); each frame its bone rotations are retargeted onto the Meshy skeleton by
 * bone direction, and the procedural body is hidden. No new animation file: the GLB is the
 * already-registered MESHY-21 hero `shared_player_archer_a.glb` (CC BY 4.0, CREDITS.md) —
 * the low-poly archer, Blender-decimated to ~half its tris (see
 * web/scripts/optimize-meshy21-blender.mjs). Its own 11 Mixamo clips are NOT played here;
 * they drive remote players instead (poseMeshyPlayer, play/remote.ts).
 *
 * Retarget per mapped bone b, in the player group's space:
 *   align(b)   rotation taking the Meshy bone's rest direction onto the procedural one's
 *   rest'(b)   align(b) * meshyRest(b)       (the Meshy bone posed like the procedural rest)
 *   target(b)  procedural(b) * rest'(b)      (procedural rest rotations are identity)
 */
import * as THREE from "three";
import type { Rig } from "./rig.ts";

export const REAL_SKIN_URL = "/models/shared_player_archer_a.glb";

/** procedural bone → Meshy (Mixamo) bone, with the child each direction is measured to */
export const SKIN_MAP: { p: string; m: string; pc: string; mc: string }[] = [
  { p: "hips", m: "mixamorig:Hips", pc: "spine", mc: "mixamorig:Spine" },
  { p: "spine", m: "mixamorig:Spine", pc: "chest", mc: "mixamorig:Spine2" },
  { p: "chest", m: "mixamorig:Spine2", pc: "neck", mc: "mixamorig:Neck" },
  { p: "neck", m: "mixamorig:Neck", pc: "head", mc: "mixamorig:Head" },
  { p: "head", m: "mixamorig:Head", pc: "", mc: "" },
  ...(["L", "R"] as const).flatMap((s) => {
    const side = s === "L" ? "Left" : "Right";
    return [
      { p: "arm" + s, m: `mixamorig:${side}Arm`, pc: "fore" + s, mc: `mixamorig:${side}ForeArm` },
      { p: "fore" + s, m: `mixamorig:${side}ForeArm`, pc: "hand" + s, mc: `mixamorig:${side}Hand` },
      { p: "hand" + s, m: `mixamorig:${side}Hand`, pc: "", mc: "" },
      { p: "thigh" + s, m: `mixamorig:${side}UpLeg`, pc: "shin" + s, mc: `mixamorig:${side}Leg` },
      { p: "shin" + s, m: `mixamorig:${side}Leg`, pc: "foot" + s, mc: `mixamorig:${side}Foot` },
      { p: "foot" + s, m: `mixamorig:${side}Foot`, pc: "", mc: "" },
    ];
  }),
];

const _m = new THREE.Matrix4();
const _inv = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _s = new THREE.Vector3();

type Pair = { p: THREE.Bone; m: THREE.Bone; rest: THREE.Quaternion; restLocal: THREE.Quaternion };

/** group-space quaternion and position of `o` (scale dropped) */
function inGroup(o: THREE.Object3D, groupInv: THREE.Matrix4, q: THREE.Quaternion, v?: THREE.Vector3) {
  _m.multiplyMatrices(groupInv, o.matrixWorld).decompose(v ?? _v2, q, _s);
}

export class RealSkin {
  readonly root: THREE.Group;
  private pairs: Pair[] = [];
  private others: { b: THREE.Bone; q: THREE.Quaternion }[] = [];
  private order: THREE.Bone[] = [];
  private hipsRest = new THREE.Vector3();
  private procHipsRest = new THREE.Vector3();
  private hipsK = 1;
  private grips: { socket: THREE.Object3D; hand: THREE.Bone; meshyHand: THREE.Bone; base: THREE.Vector3 }[] = [];
  private hidden: THREE.Object3D[] = [];

  /** `model`: a fresh clone of the Meshy scene, in its bind pose. */
  private rig: Rig;
  constructor(rig: Rig, model: THREE.Object3D) {
    this.rig = rig;
    const g = rig.group;
    this.root = new THREE.Group();
    this.root.name = "real-skin";
    g.add(this.root);
    // stand the model on the floor, as tall as the procedural body (group space is 1.8 m tall)
    this.root.add(model);
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();
    const box = new THREE.Box3();
    model.traverse((o) => {
      const sm = o as THREE.SkinnedMesh;
      if (sm.isSkinnedMesh) {
        sm.frustumCulled = false;
        sm.castShadow = true;
        sm.geometry.computeBoundingBox();
        box.union(sm.geometry.boundingBox!.clone().applyMatrix4(_m.multiplyMatrices(_inv, sm.matrixWorld)));
      }
    });
    const h = box.max.y - box.min.y || 1;
    const k = 1.8 / h;
    model.scale.multiplyScalar(k);
    model.position.y -= box.min.y * k;
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();

    const byName = new Map<string, THREE.Bone>();
    model.traverse((o) => (o as THREE.Bone).isBone && byName.set(o.name.replace(/[.:]/g, ":"), o as THREE.Bone));
    const find = (n: string) => byName.get(n) ?? byName.get(n.replace("mixamorig:", "mixamorig")) ?? null;
    // procedural rest: identity rotations, so a bone's rest direction is its child's rest offset
    const restDir = (pc: string) => _v.copy(rig.rest[pc]).normalize();
    for (const e of SKIN_MAP) {
      const pb = rig.bones[e.p];
      const mb = find(e.m);
      if (!pb || !mb) continue;
      const mRest = new THREE.Quaternion();
      inGroup(mb, _inv, mRest);
      const rest = mRest.clone();
      const mc = e.mc ? find(e.mc) : null;
      if (e.pc && mc && rig.rest[e.pc] && rig.rest[e.pc].lengthSq() > 1e-8) {
        const a = new THREE.Vector3(), b = new THREE.Vector3();
        inGroup(mb, _inv, _q, a);
        inGroup(mc, _inv, _q, b);
        const md = b.sub(a).normalize();
        const pd = restDir(e.pc).clone();
        rest.premultiply(new THREE.Quaternion().setFromUnitVectors(md, pd));
      }
      this.pairs.push({ p: pb, m: mb, rest, restLocal: mb.quaternion.clone() });
    }
    // every bone of the model, parents first, so world matrices can be rebuilt in one pass
    model.traverse((o) => (o as THREE.Bone).isBone && this.order.push(o as THREE.Bone));
    const mapped = new Set(this.pairs.map((p) => p.m));
    for (const b of this.order) if (!mapped.has(b)) this.others.push({ b, q: b.quaternion.clone() });
    const hips = this.pairs.find((p) => p.p === rig.bones.hips);
    if (hips) {
      inGroup(hips.m, _inv, _q, this.hipsRest);
      this.procHipsRest.copy(rig.rest.root ?? new THREE.Vector3()).add(rig.rest.hips);
      this.hipsK = this.hipsRest.y / Math.max(0.1, this.procHipsRest.y);
    }
    // held items follow the Meshy hands
    for (const s of ["L", "R"] as const) {
      const socket = rig.sockets["grip" + s];
      const meshyHand = find(`mixamorig:${s === "L" ? "Left" : "Right"}Hand`);
      if (socket && meshyHand) this.grips.push({ socket, hand: rig.bones["hand" + s], meshyHand, base: socket.position.clone() });
    }
    // hide the procedural body and its crowd LOD; bones and sockets stay live
    for (const o of [rig.mesh, g.getObjectByName("human-lod")]) if (o && o.visible) { o.visible = false; this.hidden.push(o); }
  }

  /** Bones the retarget drives (tests, diagnostics). */
  get mapped() { return this.pairs.length; }

  /** Call after the procedural pose for the frame is set. */
  sync() {
    const g = this.rig.group;
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();
    // group-space targets for the mapped bones, taken from the procedural pose
    const targets = new Map<THREE.Bone, THREE.Quaternion>();
    for (const pr of this.pairs) {
      inGroup(pr.p, _inv, _q);
      targets.set(pr.m, _q.clone().multiply(pr.rest));
    }
    // hips follow the procedural hips' travel (bob, dodge roll, the fall when dead)
    const hips = this.pairs[0];
    let hipsTarget: THREE.Vector3 | null = null;
    if (hips && hips.p === this.rig.bones.hips) {
      inGroup(hips.p, _inv, _q, _v);
      hipsTarget = _v.sub(this.procHipsRest).multiplyScalar(this.hipsK).add(this.hipsRest).clone();
    }
    for (const b of this.order) {
      const parent = b.parent!;
      _m.multiplyMatrices(_inv, parent.matrixWorld);
      const t = targets.get(b);
      if (t) {
        _m.decompose(_v2, _q2, _s);
        b.quaternion.copy(_q2.invert().multiply(t));
      }
      if (hipsTarget && b === hips.m) {
        b.position.copy(hipsTarget.applyMatrix4(_m.clone().invert()));
      }
      b.updateMatrix();
      b.matrixWorld.multiplyMatrices(parent.matrixWorld, b.matrix);
    }
    for (const gp of this.grips) {
      gp.meshyHand.getWorldPosition(_v);
      gp.socket.position.copy(gp.hand.worldToLocal(_v)).add(gp.base);
    }
  }

  dispose() {
    this.root.parent?.remove(this.root);
    for (const o of this.hidden) o.visible = true;
    for (const gp of this.grips) gp.socket.position.copy(gp.base);
  }
}

/** On unless the player chose the classic body (`veyrmarch.skin` = "classic"). */
export function realSkinOn(): boolean {
  try { return localStorage.getItem("veyrmarch.skin") !== "classic"; } catch { return true; }
}
