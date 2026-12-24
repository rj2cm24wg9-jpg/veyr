import * as THREE from "three";
import { HUMAN_BASE_HEIGHT, type Rig } from "./rig.ts";

/**
 * One skeleton for every person. The five people, and every suit fitted to them, share the same 52 joints (names, order and
 * resting directions), so this file is all there is to moving any of them: it reads the pose of the procedural rig, which
 * locomotion, combat and the sockets already drive, and lays it on the realistic body.
 *
 * Joints rest without rotation in the files, so a joint at rest is only a place, and turning one turns everything below it.
 */
export type Frame = {
  /** joint names without the exporter's prefix, in the order skin indices count them; parents first */
  names: string[];
  parent: number[];
  /** where each joint rests: metres, y up, facing +z, the left at +x */
  at: THREE.Vector3[];
  inverses: THREE.Matrix4[];
  /** how tall the bare person stands, metres */
  height: number;
  /** the soles, from the shoes: how far behind the ankle the heel ends, and how far ahead of the toe joint the toe does */
  heel: number;
  toe: number;
};

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0), AHEAD = new THREE.Vector3(0, 0, 1);
const FINGERS = ["Index", "Middle", "Ring", "Pinky"] as const;
/** how far each finger joint bends, radians: a hand at ease, and one closed on a haft */
const EASE = [0.16, 0.24, 0.16], CLOSED = [1.02, 1.28, 0.72];
/** limbs lie along the rig's own; the trunk, neck and head keep the posture the person was modelled with */
const TRUNK: [string, string][] = [["hips", "Hips"], ["spine", "Spine"], ["chest", "Spine2"], ["neck", "Neck"], ["head", "Head"]];

const _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _s = new THREE.Vector3();
const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4();
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

type Drive = { i: number; bone: THREE.Bone; turn: THREE.Quaternion; anchor: THREE.Group; lean: THREE.Vector3 | null };
type Hand = { side: "L" | "R"; sign: number; hinge: THREE.Vector3; joints: { i: number; j: number; f: number }[]; thumb: { i: number; axis: THREE.Vector3; ease: number; shut: number }[] };

export class PersonSkin {
  readonly root = new THREE.Group();
  readonly bones: THREE.Bone[];
  readonly skeleton: THREE.Skeleton;
  /** sitting astride: the legs go round the saddle whatever the rig's do */
  ride = false;
  private rig: Rig;
  private frame: Frame;
  private k: number;
  private off: THREE.Vector3[];
  private rot: THREE.Quaternion[];
  private pos: THREE.Vector3[];
  private local: (THREE.Quaternion | null)[];
  private aim: (THREE.Quaternion | null)[];
  private drives: Drive[] = [];
  private hands: Hand[] = [];
  private at = new Map<string, number>();
  private grips: { socket: THREE.Object3D; was: THREE.Vector3 }[] = [];
  private hipsRest = new THREE.Vector3();
  private rigHips = new THREE.Vector3();
  private travel = 1;
  private drawn = Infinity;
  private lod: THREE.LOD | null = null;
  private lit = true;

  constructor(rig: Rig, frame: Frame) {
    this.rig = rig;
    this.frame = frame;
    const n = frame.names.length, k = (this.k = HUMAN_BASE_HEIGHT / frame.height), g = rig.group;
    frame.names.forEach((name, i) => this.at.set(name, i));
    this.off = frame.at.map((p, i) => p.clone().sub(frame.parent[i] < 0 ? _v.set(0, 0, 0) : frame.at[frame.parent[i]]));
    this.rot = Array.from({ length: n }, () => new THREE.Quaternion());
    this.pos = frame.at.map((p) => p.clone().multiplyScalar(k));
    this.local = new Array(n).fill(null);
    this.aim = new Array(n).fill(null);
    this.bones = frame.names.map((name, i) => { const b = new THREE.Bone(); b.name = "mixamorig" + name; b.position.copy(this.off[i]); return b; });
    for (const o of this.off) o.multiplyScalar(k);
    this.root.name = "real-skin";
    this.root.scale.setScalar(k);
    frame.parent.forEach((p, i) => (p < 0 ? this.root : this.bones[p]).add(this.bones[i]));
    this.skeleton = new THREE.Skeleton(this.bones, frame.inverses);
    g.add(this.root);

    const rest = (name: string) => { const v = new THREE.Vector3(); for (let b: THREE.Object3D | null = rig.bones[name]; b && (b as THREE.Bone).isBone; b = b.parent) v.add(rig.rest[b.name] ?? _v.set(0, 0, 0)); return v; };
    const drive = (name: string, joint: string, turn: THREE.Quaternion, trunk = false) => {
      const bone = rig.bones[name], i = this.at.get(joint);
      if (!bone || i === undefined) return;
      const anchor = new THREE.Group();
      anchor.name = "skin-anchor:" + name;
      for (const c of [...bone.children]) if (!(c as THREE.Bone).isBone) anchor.add(c);
      bone.add(anchor);
      // what hangs on the trunk was placed against the rig's body: keep it there, whatever height this person's joint is at
      this.drives.push({ i, bone, turn, anchor, lean: trunk ? rest(name).sub(this.pos[i]) : null });
      this.aim[i] = new THREE.Quaternion();
    };
    for (const [name, joint] of TRUNK) drive(name, joint, new THREE.Quaternion(), true);
    for (const side of ["L", "R"] as const) {
      const S = side === "L" ? "Left" : "Right", at = (j: string) => frame.at[this.at.get(S + j)!];
      const hang = (a: string, b: string) => new THREE.Quaternion().setFromUnitVectors(_v.copy(at(b)).sub(at(a)).normalize(), DOWN);
      drive("arm" + side, S + "Arm", hang("Arm", "ForeArm"));
      const fore = hang("ForeArm", "Hand");
      drive("fore" + side, S + "ForeArm", fore);
      drive("hand" + side, S + "Hand", this.fist(side, S, fore));
      drive("thigh" + side, S + "UpLeg", hang("UpLeg", "Leg"));
      drive("shin" + side, S + "Leg", hang("Leg", "Foot"));
      drive("foot" + side, S + "Foot", new THREE.Quaternion());
      for (const j of ["Shoulder", "ToeBase"]) this.local[this.at.get(S + j)!] = new THREE.Quaternion();
    }
    this.hipsRest.copy(this.pos[this.at.get("Hips")!]);
    this.rigHips.copy(rest("hips"));
    const leg = (this.pos[this.at.get("LeftUpLeg")!].y - this.pos[this.at.get("LeftFoot")!].y) / -(rig.rest.shinL.y + rig.rest.footL.y);
    this.travel = THREE.MathUtils.clamp(leg, 0.8, 1.15);

    // the rig's own body draws nothing while this one is worn; its bones still carry the pose and the sockets
    const body = rig.mesh;
    this.drawn = body.geometry.drawRange.count;
    body.geometry.setDrawRange(0, 0);
    this.lit = body.layers.isEnabled(0);
    body.layers.disable(0);
    const lod = g.getObjectByName("human-lod") as THREE.LOD | undefined;
    if (lod?.isLOD) {
      this.lod = lod;
      lod.autoUpdate = false;
      lod.levels.forEach((l, i) => (l.object.visible = i === 0));
    }
  }

  /** How this hand sits at rest, with the fist's axis exactly along the haft it will hold; and the socket moved into the fist. */
  private fist(side: "L" | "R", S: string, fore: THREE.Quaternion) {
    const { at } = this.frame, j = (n: string) => at[this.at.get(S + "Hand" + n)!], sign = side === "L" ? -1 : 1;
    const wrist = at[this.at.get(S + "Hand")!], hinge = j("Index1").clone().sub(j("Pinky1")).normalize();
    const knuckles = FINGERS.reduce((v, f) => v.add(j(f + "1")), new THREE.Vector3()).multiplyScalar(0.25).sub(wrist);
    const palm = hinge.clone().cross(knuckles).normalize().multiplyScalar(sign);
    const turn = new THREE.Quaternion().setFromUnitVectors(_v.copy(hinge).applyQuaternion(fore), AHEAD).multiply(fore);
    const joints: Hand["joints"] = [];
    FINGERS.forEach((f, n) => { for (let p = 1; p <= 3; p++) joints.push({ i: this.at.get(`${S}Hand${f}${p}`)!, j: p - 1, f: n }); });
    // the thumb swings in under the palm, then folds over the fingers
    const reach = knuckles.clone().normalize(), along = j("Thumb3").clone().sub(j("Thumb1")).normalize(), fold = along.clone().cross(palm).normalize();
    const thumb = [
      { i: this.at.get(S + "HandThumb1")!, axis: reach.clone(), ease: -0.12 * sign, shut: -0.62 * sign },
      { i: this.at.get(S + "HandThumb2")!, axis: fold, ease: 0.1, shut: 0.42 },
      { i: this.at.get(S + "HandThumb3")!, axis: fold, ease: 0.12, shut: 0.62 },
    ];
    this.hands.push({ side, sign, hinge, joints, thumb });
    for (const { i } of [...joints, ...thumb]) this.local[i] = new THREE.Quaternion();
    const socket = this.rig.sockets["grip" + side];
    if (socket) {
      this.grips.push({ socket, was: socket.position.clone() });
      socket.position.copy(knuckles).multiplyScalar(0.96).addScaledVector(palm, 0.043).multiplyScalar(this.k).applyQuaternion(turn);
    }
    return turn;
  }

  /** The point in the closed fist a haft runs through, on the visible hand. */
  holder(bone: string): THREE.Object3D | null {
    return this.drives.find((d) => d.bone.name === bone)?.anchor ?? null;
  }

  /** Bones the rig drives (tests, diagnostics). */
  get mapped() { return this.drives.length; }

  /** Replace what is drawn: skinned meshes made for this frame's joint order. */
  put(meshes: THREE.SkinnedMesh[]) {
    for (const m of meshes) {
      m.bind(this.skeleton, new THREE.Matrix4());
      // the pose moves the body out of the box of its resting shape; one ball round any pose lets it be culled
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.9);
      m.frustumCulled = true;
      this.root.add(m);
    }
  }

  private holds(side: "L" | "R") {
    const full = (o: THREE.Object3D | null | undefined) => !!o?.children.some((c) => c.visible);
    return full(this.rig.sockets["grip" + side]) || (side === "L" && full(this.holder("foreL")));
  }

  /** Call after the procedural pose for the frame is set. */
  sync() {
    const { rig, frame, rot, pos, aim, local, off } = this, g = rig.group, at = (n: string) => this.at.get(n)!;
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();
    for (const d of this.drives) {
      _m.multiplyMatrices(_inv, d.bone.matrixWorld).decompose(_v, _q, _s);
      aim[d.i]!.copy(_q).multiply(d.turn);
      if (d.bone === rig.bones.hips) pos[d.i].copy(_v).sub(this.rigHips).multiplyScalar(this.travel).add(this.hipsRest);
      // things hung on the rig after the skin was put on follow it too
      for (const c of d.bone.children) if (c !== d.anchor && !(c as THREE.Bone).isBone) { d.anchor.add(c); break; }
    }
    const hips = at("Hips");
    if (this.ride) this.saddle(hips);
    for (const h of this.hands) {
      const shut = this.holds(h.side) ? 1 : 0;
      for (const { i, j, f } of h.joints) local[i]!.setFromAxisAngle(h.hinge, h.sign * (shut ? CLOSED[j] : EASE[j] + f * 0.045));
      for (const t of h.thumb) local[t.i]!.setFromAxisAngle(t.axis, shut ? t.shut : t.ease);
    }
    for (let i = 0; i < rot.length; i++) {
      const p = frame.parent[i], name = frame.names[i];
      const by = p < 0 ? _r.identity() : rot[p];
      if (i !== hips) pos[i].copy(off[i]).applyQuaternion(by).add(p < 0 ? _v.set(0, 0, 0) : pos[p]);
      if (aim[i]) rot[i].copy(aim[i]!);
      else if (name === "Spine1") rot[i].copy(rot[p]).slerp(aim[at("Spine2")]!, 0.5);
      else {
        if (name.endsWith("Shoulder")) this.shrug(i, name.startsWith("Left") ? 1 : -1, by);
        else if (name.endsWith("ToeBase")) {
          // the ball of the foot stays flat while the heel comes up
          const pitch = Math.asin(THREE.MathUtils.clamp(-_v.copy(AHEAD).applyQuaternion(by).y, -1, 1));
          local[i]!.setFromAxisAngle(_v.set(1, 0, 0), -THREE.MathUtils.clamp(pitch, 0, 0.85));
        }
        rot[i].copy(by);
        if (local[i]) rot[i].multiply(local[i]!);
      }
    }
    const rise = this.ride ? 0 : this.ground(hips);
    for (let i = 0; i < rot.length; i++) {
      const p = frame.parent[i], b = this.bones[i];
      pos[i].y += rise;
      if (p < 0) b.quaternion.copy(rot[i]);
      else b.quaternion.copy(rot[p]).invert().multiply(rot[i]);
    }
    this.bones[hips].position.copy(pos[hips]).divideScalar(this.k);
    this.root.updateMatrixWorld(true);
    for (const d of this.drives) {
      _v.copy(pos[d.i]);
      if (d.lean) _v.add(_w.copy(d.lean).applyQuaternion(rot[d.i]));
      d.anchor.position.copy(d.bone.worldToLocal(_v.applyMatrix4(g.matrixWorld)));
      d.anchor.updateMatrixWorld(true);
    }
  }

  /** A raised arm takes the collarbone with it, or the shoulder folds in on itself. */
  private shrug(i: number, side: number, chest: THREE.Quaternion) {
    const arm = this.aim[this.at.get(side > 0 ? "LeftArm" : "RightArm")!]!, turn = this.drives.find((d) => d.i === this.at.get(side > 0 ? "LeftArm" : "RightArm"))!.turn;
    // where the upper arm points, seen from the chest
    _v.copy(DOWN).applyQuaternion(_q.copy(turn).invert().premultiply(arm)).applyQuaternion(_q.copy(chest).invert());
    const up = Math.acos(THREE.MathUtils.clamp(-_v.y, -1, 1));
    this.local[i]!.setFromAxisAngle(AHEAD, side * 0.42 * smooth(1.0, 2.7, up)).multiply(_q.setFromAxisAngle(UP, -side * 0.3 * smooth(0.5, 1.6, up) * Math.max(0, _v.z) * 0.8));
  }

  /** Metres to lift the body so its lowest part rests where the rig's does. */
  private ground(hips: number) {
    const { rot, pos, frame, k, rig } = this;
    let sole = Infinity, rigSole = Infinity;
    for (const S of ["Left", "Right"]) {
      const f = this.at.get(S + "Foot")!, t = this.at.get(S + "ToeBase")!, drop = -frame.at[f].y * k, ball = -frame.at[t].y * k;
      sole = Math.min(sole, _v.set(0, drop, -frame.heel * k).applyQuaternion(rot[f]).y + pos[f].y, _v.set(0, ball, 0).applyQuaternion(rot[t]).y + pos[t].y, _v.set(0, ball, frame.toe * k).applyQuaternion(rot[t]).y + pos[t].y);
      const b = rig.bones["foot" + S[0]];
      _m.multiplyMatrices(_inv, b.matrixWorld).decompose(_w, _q, _s);
      for (const z of [-0.07, 0.17]) rigSole = Math.min(rigSole, _v.set(0, -0.057, z).applyQuaternion(_q).y + _w.y);
    }
    const stands = smooth(0.45, 0.85, _v.copy(UP).applyQuaternion(rot[hips]).y);
    if (stands >= 1) return rigSole - sole;
    // rolling or lying: whatever is lowest touches the ground
    let low = sole;
    for (const [n, x, y, z] of [["Hips", 0, 0.02, -0.13], ["Hips", 0, 0, 0.12], ["Spine2", 0, 0.08, -0.15], ["Spine2", 0, 0.1, 0.14], ["Head", 0, 0.12, -0.1], ["Head", 0, 0.2, 0], ["Head", 0, 0.08, 0.1], ["LeftLeg", 0, 0, 0.07], ["RightLeg", 0, 0, 0.07], ["LeftForeArm", 0, 0, -0.05], ["RightForeArm", 0, 0, -0.05], ["LeftHand", 0, 0, 0], ["RightHand", 0, 0, 0]] as const) {
      const i = this.at.get(n)!;
      low = Math.min(low, _v.set(x, y, z).applyQuaternion(rot[i]).y + pos[i].y);
    }
    return THREE.MathUtils.lerp(Math.max(-0.6, -low), rigSole - sole, stands);
  }

  /** Astride: hips on the saddle, thighs forward and round the barrel, shins hanging, toes up. */
  private saddle(hips: number) {
    const lean = this.aim[hips]!;
    this.pos[hips].y = 0.3 + (this.hipsRest.y - 0.95) * 0.1;
    for (const [S, s] of [["Left", 1], ["Right", -1]] as const) {
      const turn = (n: string) => this.drives.find((d) => d.i === this.at.get(S + n))!.turn;
      const set = (n: string, x: number, y: number, z: number, roll: number) => this.aim[this.at.get(S + n)!]!.copy(lean).multiply(_q.setFromUnitVectors(DOWN, _v.set(x * s, y, z).normalize())).multiply(_r.setFromAxisAngle(DOWN, -s * roll)).multiply(turn(n));
      set("UpLeg", 0.62, -0.5, 0.72, 0.35);
      set("Leg", 0.05, -1, -0.16, 0.35);
      this.aim[this.at.get(S + "Foot")!]!.copy(lean).multiply(_q.setFromAxisAngle(UP, s * 0.35)).multiply(_r.setFromAxisAngle(_v.set(1, 0, 0), -0.18));
    }
  }

  dispose() {
    this.root.removeFromParent();
    for (const d of this.drives) {
      for (const c of [...d.anchor.children]) d.bone.add(c);
      d.anchor.removeFromParent();
    }
    this.drives = [];
    for (const { socket, was } of this.grips) socket.position.copy(was);
    this.skeleton.dispose();
    const body = this.rig.mesh;
    body.geometry.setDrawRange(0, this.drawn);
    if (this.lit) body.layers.enable(0);
    if (this.lod) this.lod.autoUpdate = true;
  }
}
