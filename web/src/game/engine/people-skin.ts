import * as THREE from "three";
import { gaitCadence, swingKeys } from "./procedural-locomotion.ts";
import { HUMAN_BASE_HEIGHT, type HumanPose, type Rig } from "./rig.ts";

/**
 * One skeleton for every person. The five people, and every suit fitted to them, share the same 52 joints (names, order and
 * resting directions), so this file is all there is to moving any of them: it reads the pose of the procedural rig, which
 * locomotion, combat and the sockets already drive, and lays it on the realistic body.
 *
 * Joints rest without rotation in the files, so a joint at rest is only a place, and turning one turns everything below it.
 *
 * The rig's poses were drawn for a blocky figure. Where they do not suit a person (standing, walking, kneeling, guarding, lying)
 * they are corrected here: `asked()` reads what `poseHuman` was asked for and fades each correction in and out by the rig's own
 * clock, `trunk()`, `legs()` and `arms()` lay them on, and `ground()` stands the result on the ground.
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
/**
 * Someone's own way of standing when nothing is asked of them and their hands are empty. `hips`, `chest`, `head`: pitch, turn and
 * roll, radians. `feet`, left then right: metres to the side and ahead, and how far the toes turn out. `hands`, left then right:
 * where the wrist is, seen from the hips, and which way the elbow, the fingers and the back of the hand point.
 */
type Three = readonly [number, number, number];
export type Stance = {
  hips?: Three; chest?: Three; head?: Three; feet?: readonly [Three, Three];
  hands?: readonly [OwnHand | null, OwnHand | null];
};
export type OwnHand = { at: Three; elbow: Three; fingers: Three; back: Three; shut?: number };
const LEVEL: Three = [0, 0, 0];
/** The joints a skirt has beside the body's own, in the order they follow it (people.ts weights suits to them). */
export const HEM = ["SkirtFront", "SkirtBack"];
const FINGERS = ["Index", "Middle", "Ring", "Pinky"] as const;
/** how far each finger joint bends, radians: a hand at ease, and one closed on a haft */
const EASE = [0.38, 0.52, 0.34], CLOSED = [1.02, 1.28, 0.72];
/** limbs lie along the rig's own; the trunk, neck and head keep the posture the person was modelled with */
const TRUNK: [string, string][] = [["hips", "Hips"], ["spine", "Spine"], ["chest", "Spine2"], ["neck", "Neck"], ["head", "Head"]];

const _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _s = new THREE.Vector3();
const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _box = new THREE.Box3(), _haft = new THREE.Vector3(), _fist = new THREE.Vector3(), _hold = new THREE.Vector3(), _wrist = new THREE.Vector3(), _kept = Array.from({ length: 6 }, () => new THREE.Quaternion());
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _t = new THREE.Vector3();
const _own = new THREE.Quaternion(), _bent = new THREE.Quaternion(), _turn = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _qd = new THREE.Quaternion(), _euler = new THREE.Euler();
const lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, TAU = Math.PI * 2;
/** how high the knee joint is with the knee on the ground */
const KNEE = 0.05;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** `was` is how the rig holds the bone this frame, seen from the group; `now` how the person does */
type Drive = { i: number; bone: THREE.Bone; turn: THREE.Quaternion; anchor: THREE.Group; lean: THREE.Vector3 | null; was: THREE.Quaternion; now: THREE.Quaternion };
/** x, z: where the ankle stands when the foot is flat; `up` lifts it, `tip` raises the heel (or, below nought, the toes), `yaw` turns the toes out */
type Leg = { side: number; thigh: Drive; shin: Drive; foot: Drive; a: number; b: number; hip: THREE.Vector3; ball: THREE.Vector3; heel: THREE.Vector3; ankle: number; toe: number; x: number; z: number; up: number; tip: number; yaw: number; rigZ: number };
type Arm = { side: number; upper: Drive; fore: Drive; hand: Drive; a: number; b: number; at: THREE.Vector3 };
/** how far each correction is in, 0 to 1 */
type Fade = { walk: number; act: number; kneel: number; dead: number; shield: number; guard: number; left: number; right: number; feet: number; roll: number; still: number; armed: number; two: number; thrust: number; back: number; out: number; heavy: number };
type Hand = { side: "L" | "R"; sign: number; hinge: THREE.Vector3; joints: { i: number; j: number; f: number }[]; thumb: { i: number; axis: THREE.Vector3; ease: number; shut: number }[] };

export class PersonSkin {
  readonly root = new THREE.Group();
  readonly bones: THREE.Bone[];
  readonly skeleton: THREE.Skeleton;
  /** two joints no file has, at the end of the skeleton: the front and the back of a skirt, carried by whichever leg is out furthest */
  private hem: THREE.Bone[];
  /** sitting astride: the legs go round the saddle whatever the rig's do */
  ride = false;
  stance: Stance | null = null;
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
  /** left, then right: where each socket was, and where and how it sits in the fist */
  private grips: { socket: THREE.Object3D; was: THREE.Vector3; at: THREE.Vector3; turn: THREE.Quaternion }[] = [];
  private dropped = false;
  private hipsRest = new THREE.Vector3();
  private rigHips = new THREE.Vector3();
  private travel = 1;
  private drawn = Infinity;
  private lod: THREE.LOD | null = null;
  private lit = true;
  private body!: { hips: Drive; spine: Drive; chest: Drive; neck: Drive; head: Drive };
  private leg: Leg[] = [];
  private arm: Arm[] = [];
  /** every bone of the left arm, then of the right */
  private sleeves: Drive[] = [];
  /** the joints from the hips up to the chest */
  private back: number[] = [];
  /** what this person's legs measure against the ones the distances below were drawn for */
  private size = 1;
  private fade: Fade = { walk: 0, act: 0, kneel: 0, dead: 0, shield: 0, guard: 0, left: 0, right: 0, feet: 0, roll: 0, still: 0, armed: 0, two: 0, thrust: 0, back: 0, out: 0, heavy: 0 };
  private pose: HumanPose | null = null;
  private clock = -1;
  private since = 0;
  /** `move`, eased: how fast the legs go */
  private pace = 0;
  /** where the ground is, seen from the group: a remote player who kneels is let down into it */
  private floor = 0;
  /** balls that fill the body, for whoever rolls, lies or kneels */
  private touch: { i: number; r: number; at: THREE.Vector3 }[] = [];
  private breath = 0;
  /** how much further out a shield hangs for what is worn on the left arm, metres: carried at the side, and raised */
  private slack: [number, number] = [0, 0];
  private over = 0;
  /** how far up the haft from the right hand the left takes hold, metres */
  private hold = 0;
  /** what the right hand holds, how far that goes on below the fist, and how far it has been let slide through: metres */
  private tool: THREE.Object3D | null = null;
  private butt = 0;
  private slid = 0;
  private rise = 0;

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
    const between = frame.at[this.at.get("LeftUpLeg")!].clone().add(frame.at[this.at.get("RightUpLeg")!]).multiplyScalar(0.5), hips = this.at.get("Hips")!;
    this.hem = HEM.map((name) => { const b = new THREE.Bone(); b.name = "mixamorig" + name; b.position.copy(between).sub(frame.at[hips]); this.bones[hips].add(b); return b; });
    const from = frame.inverses[hips].clone();
    from.elements.splice(12, 3, -between.x, -between.y, -between.z);
    this.skeleton = new THREE.Skeleton([...this.bones, ...this.hem], [...frame.inverses, from, from]);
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
      this.drives.push({ i, bone, turn, anchor, lean: trunk ? rest(name).sub(this.pos[i]) : null, was: new THREE.Quaternion(), now: new THREE.Quaternion() });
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
    this.limbs();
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

  private limbs() {
    const { off, frame, k } = this, by = (n: string) => this.drives.find((d) => d.bone.name === n)!, at = (n: string) => this.at.get(n)!;
    this.body = { hips: by("hips"), spine: by("spine"), chest: by("chest"), neck: by("neck"), head: by("head") };
    this.back = ["Hips", "Spine", "Spine1", "Spine2"].map(at);
    for (const side of [1, -1]) {
      const S = side > 0 ? "Left" : "Right", s = S[0], foot = at(S + "Foot"), toe = at(S + "ToeBase"), ankle = frame.at[foot].y * k;
      this.leg.push({
        side, thigh: by("thigh" + s), shin: by("shin" + s), foot: by("foot" + s), a: off[at(S + "Leg")].length(), b: off[foot].length(), hip: off[at(S + "UpLeg")],
        ball: new THREE.Vector3(0, off[toe].y, off[toe].z), heel: new THREE.Vector3(0, -ankle, -frame.heel * k), ankle, toe, x: 0, z: 0, up: 0, tip: 0, yaw: 0, rigZ: 0,
      });
      this.arm.push({ side, upper: by("arm" + s), fore: by("fore" + s), hand: by("hand" + s), a: off[at(S + "ForeArm")].length(), b: off[at(S + "Hand")].length(), at: off[at(S + "Shoulder")].clone().add(off[at(S + "Arm")]) });
    }
    this.sleeves = this.arm.flatMap((a) => [a.upper, a.fore, a.hand]);
    // the back and belly are measured from the middle of the body: everyone's spine runs a little differently through it
    this.touch = ([["Hips", 0, 0.015, 0.105], ["Spine", 0, 0.02, 0.115], ["Spine1", 0.03, 0.02, 0.12], ["Spine2", 0.08, 0.02, 0.13], ["Head", 0.1, 0.03, 0.115], ["LeftArm", 0, 0, 0.075], ["RightArm", 0, 0, 0.075], ["LeftForeArm", 0, 0, 0.05], ["RightForeArm", 0, 0, 0.05], ["LeftHand", 0, 0, 0.035], ["RightHand", 0, 0, 0.035], ["LeftHandMiddle3", 0, 0, 0.035], ["RightHandMiddle3", 0, 0, 0.035], ["LeftUpLeg", 0, 0, 0.09], ["RightUpLeg", 0, 0, 0.09], ["LeftLeg", 0, 0, 0.055], ["RightLeg", 0, 0, 0.055]] as const).map(([n, y, z, r]) => ({ i: at(n), r, at: new THREE.Vector3(0, y, n === "Hips" || n.startsWith("Spine") ? z - frame.at[at(n)].z * k : z) }));
    this.size = (this.leg[0].a + this.leg[0].b) / 0.94;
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
      const was = socket.position.clone();
      socket.position.copy(knuckles).multiplyScalar(0.96).addScaledVector(palm, 0.043).multiplyScalar(this.k).applyQuaternion(turn);
      this.grips.push({ socket, was, at: socket.position.clone(), turn: socket.quaternion.clone() });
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
    this.slack = this.straps(meshes);
  }

  /** A shield is strapped over whatever is on the arm: reads off the meshes how far plates and sleeves stand out round the elbow. */
  private straps(meshes: THREE.SkinnedMesh[]): [number, number] {
    const { frame, k } = this, { upper, fore, a: length } = this.arm[0], unit = Math.cbrt(Math.abs(frame.inverses[0].determinant()));
    const way = (d: Drive, x: number, y: number) => new THREE.Vector3(x, y, 0).applyQuaternion(_q.copy(d.turn).invert());
    const sides = [upper, fore].map((d) => ({ i: d.i, out: way(d, 1, 0), up: way(d, 0, 1), most: 0 }));
    for (const { geometry: g } of meshes) {
      const { position: p, skinIndex: j, skinWeight: w } = g.attributes, seen = new Uint8Array(p.count), index = g.index!;
      for (let t = 0; t < index.count; t++) {
        const v = index.getX(t);
        if (seen[v]++) continue;
        for (const s of sides) {
          let on = 0;
          for (let c = 0; c < 4; c++) if (j.getComponent(v, c) === s.i) on += w.getComponent(v, c);
          if (on < 0.5) continue;
          _v.fromBufferAttribute(p, v).multiplyScalar(unit).sub(frame.at[s.i]);
          // a shield reaches a hand's breadth above the elbow
          if (s.i === fore.i || _v.dot(s.up) * k < 0.2 - length) s.most = Math.max(s.most, _v.dot(s.out) * k);
        }
      }
    }
    // its board is six centimetres from the arm's middle as it is
    const [above, below] = sides.map((s) => Math.max(0, s.most - 0.06));
    return [Math.max(above, below), below];
  }

  private holds(side: "L" | "R") {
    return this.full(this.rig.sockets["grip" + side]) || (side === "L" && this.full(this.arm[0].fore.anchor));
  }

  /** Call after the procedural pose for the frame is set. */
  sync() {
    const { rig, frame, rot, pos, aim, local, off, body } = this, g = rig.group, hips = body.hips.i;
    g.updateMatrixWorld(true);
    _inv.copy(g.matrixWorld).invert();
    for (const d of this.drives) {
      _m.multiplyMatrices(_inv, d.bone.matrixWorld).decompose(_v, d.was, _s);
      d.now.copy(d.was);
      if (d === body.hips) pos[hips].copy(_v).sub(this.rigHips).multiplyScalar(this.travel).add(this.hipsRest);
      for (const l of this.leg) if (l.foot === d) l.rigZ = _v.z;
      // things hung on the rig after the skin was put on follow it too
      for (const c of d.bone.children) if (c !== d.anchor && !(c as THREE.Bone).isBone) { d.anchor.add(c); break; }
    }
    this.asked();
    if (this.ride) this.saddle(hips);
    this.trunk();
    if (!this.ride) this.legs();
    this.arms();
    this.both();
    for (const d of this.drives) aim[d.i]!.copy(d.now).multiply(d.turn);
    for (const h of this.hands) {
      const shut = this.holds(h.side) || this.ride ? 1 - 0.45 * this.fade.dead : Math.max(this.fade.guard, h.side === "L" ? this.fade.two : 0, (this.own(h.side === "L" ? 0 : 1)?.shut ?? 0) * this.fade.still);
      for (const { i, j, f } of h.joints) local[i]!.setFromAxisAngle(h.hinge, h.sign * lerp(EASE[j] + f * 0.045, CLOSED[j], shut));
      for (const t of h.thumb) local[t.i]!.setFromAxisAngle(t.axis, lerp(t.ease, t.shut, shut));
    }
    for (let i = 0; i < rot.length; i++) {
      const p = frame.parent[i], name = frame.names[i];
      const by = p < 0 ? _r.identity() : rot[p];
      if (i !== hips) pos[i].copy(off[i]).applyQuaternion(by).add(p < 0 ? _v.set(0, 0, 0) : pos[p]);
      if (aim[i]) rot[i].copy(aim[i]!);
      else if (name === "Spine1") rot[i].copy(rot[p]).slerp(body.chest.now, 0.5);
      else {
        if (name.endsWith("Shoulder")) this.shrug(i, name.startsWith("Left") ? 1 : -1, by);
        else if (name.endsWith("ToeBase")) {
          // the ball of the foot stays flat while the heel comes up
          const pitch = Math.asin(clamp(-_v.copy(AHEAD).applyQuaternion(by).y, -1, 1));
          local[i]!.setFromAxisAngle(_v.set(1, 0, 0), -clamp(pitch, 0, 0.85 + 0.3 * this.fade.kneel));
        }
        rot[i].copy(by);
        if (local[i]) rot[i].multiply(local[i]!);
      }
    }
    // into a roll the body falls, it is not set down
    const low = this.ride ? 0 : this.ground(), rise = this.fade.roll > 0 ? Math.max(low, this.rise - 5 * this.since) : low;
    this.rise = rise;
    for (let i = 0; i < rot.length; i++) {
      const p = frame.parent[i], b = this.bones[i];
      pos[i].y += rise;
      if (p < 0) b.quaternion.copy(rot[i]);
      else b.quaternion.copy(rot[p]).invert().multiply(rot[i]);
    }
    this.bones[hips].position.copy(pos[hips]).divideScalar(this.k);
    let ahead = 0, behind = 0;
    _q.copy(rot[hips]).invert();
    for (const l of this.leg) {
      const d = _v.copy(DOWN).applyQuaternion(rot[l.thigh.i]).applyQuaternion(_q), pitch = Math.atan2(d.z, -d.y);
      ahead = Math.max(ahead, pitch);
      // behind, a bent knee pushes it out too: it lies against the shin a little below
      d.multiplyScalar(l.a).add(_w.copy(DOWN).applyQuaternion(rot[l.shin.i]).applyQuaternion(_q).multiplyScalar(0.14 * this.size));
      behind = Math.min(behind, pitch, Math.atan2(d.z, -d.y));
    }
    this.hem[0].rotation.x = -ahead;
    this.hem[1].rotation.x = -behind;
    this.root.updateMatrixWorld(true);
    if (this.fade.dead > 0 || this.dropped) this.drop();
    for (const d of this.drives) {
      _v.copy(pos[d.i]);
      if (d.lean) _v.add(_w.copy(d.lean).applyQuaternion(rot[d.i]));
      d.anchor.quaternion.copy(d.was).invert().multiply(d.now);
      if (d === this.arm[0].fore) this.strap(d);
      d.anchor.position.copy(d.bone.worldToLocal(_v.applyMatrix4(g.matrixWorld)));
      d.anchor.updateMatrixWorld(true);
    }
  }

  /** Reads what the rig was asked for and moves every correction towards where that wants it. */
  private asked() {
    const said = this.rig.group.userData as { pose?: HumanPose; posed?: number }, p = (this.pose = said.pose ?? null), f = this.fade, clock = said.posed ?? 0;
    // the first look at a person is of someone already standing as they should
    const dt = this.clock < 0 ? 10 : clamp(clock - this.clock, 0, 0.1);
    this.clock = clock;
    this.floor = 0;
    this.breath = 0;
    if (!p) return;
    const { action, move, block } = p, L = this.arm[0], R = this.arm[1];
    this.since = dt;
    const down = action === "dead", rolls = action === "dodge", styled = !!p.style, swings = action === "heavy" || action === "windup" || action === "thrust" || action.startsWith("light");
    // someone else on their knees: the rig is let down by remote.ts, with both thighs forward, which no step or blow does
    const other = action === "none" && !this.ride ? clamp(-2 * (this.leg[0].thigh.bone.quaternion.x + this.leg[1].thigh.bone.quaternion.x) / 1.67, 0, 1) : 0;
    this.floor = 0.42 * (other > 0.02 ? other : 0);
    if (other > 0.1) f.kneel = other;
    else this.to("kneel", action === "gather" && !p.armed, 6, 5);
    this.to("dead", down ? Math.min(1, p.at * 1.7) : 0, 6, 3);
    this.to("walk", smooth(0.03, 0.3, move), 5);
    // a stop within a frame still takes the legs a moment
    this.pace += clamp(move - this.pace, -9 * dt, 9 * dt);
    this.to("act", swings || action === "hurt" || action === "gather" || action === "hammer" || ((action === "charge" || action === "cast") && move < 0.1), 12, 5);
    this.to("feet", !down && !rolls && !this.ride, 9, 7);
    this.to("roll", rolls, 14, 8);
    this.to("still", !this.ride && !down && action === "none" && !block ? 1 - smooth(0.03, 0.3, move) : 0, 6, 4);
    this.to("armed", p.armed && this.holds("R"), 8);
    const shielded = this.full(L.fore.anchor);
    if (p.two !== undefined) this.hold = p.two;
    this.to("two", p.two !== undefined && (swings || block || action === "charge" || action === "cast" || (action === "gather" && p.armed)) && !this.holds("L") && !this.ride, 9, 6);
    // a spear is drawn back along the ribs and goes straight out; how far it has come is eased, for a blow may begin or break off anywhere
    const lunges = p.style === "spear" && (swings || action === "charge" || action === "cast"), drawn = action === "charge" || action === "windup", key = swingKeys(lunges ? p.at : 0, 0.35, p.strikeAt);
    this.to("thrust", lunges, 12, 8);
    this.to("back", !lunges ? 0 : drawn ? 1 : key.w * (1 - key.r), 16, 5);
    this.to("out", !lunges || drawn ? 0 : key.s * (1 - key.r), 40, 7);
    this.to("shield", block && shielded, 7, 6);
    this.to("guard", block && !shielded && p.style !== "bow", 7, 6);
    // an arm the rig does something particular with is left to it: a blow, a parry, a wave
    const free = action === "none" || action === "march";
    this.to("left", (free || (swings && !styled && action !== "heavy" && action !== "windup") || action === "talk") && !block ? this.hangs(L) : 0, 5, block ? 6 : 14);
    this.to("right", free && !block ? this.hangs(R) : 0, 5, block ? 6 : action === "heavy" ? 8 : 14);
  }

  private to(k: keyof Fade, on: boolean | number, quick = 6, slow = quick) {
    this.fade[k] += clamp(+on - this.fade[k], -slow * this.since, quick * this.since);
  }

  /** 1 while the rig leaves this arm hanging, 0 once it is raised for something. */
  private hangs(a: Arm) {
    return 1 - smooth(1, 1.4, Math.acos(clamp(-_v.copy(DOWN).applyQuaternion(a.upper.was).applyQuaternion(_q.copy(this.body.chest.was).invert()).y, -1, 1)));
  }

  /** What this hand does of its own accord while both are empty. */
  private own(n: 0 | 1) {
    const own = this.stance?.hands?.[n];
    return own && !this.holds("L") && !this.holds("R") ? own : null;
  }

  private full(o: THREE.Object3D | null | undefined) {
    if (o) for (const c of o.children) if (c.visible) return true;
    return false;
  }

  /** Bends the back joint by joint, pitch, turn and roll laid over what the rig does with it. */
  private trunk() {
    const { fade: f, pose: p } = this, { hips, spine, chest, neck, head } = this.body;
    if (!p) return;
    const t = p.t + (this.rig.group.id % 17) * 1.3, walk = smooth(0, 1, f.walk) * (1 - f.act) * (1 - f.kneel) * (1 - f.dead), run = smooth(0.35, 1, this.pace) * walk, fast = smooth(1.2, 2, this.pace) * walk;
    const alive = 1 - f.dead, still = smooth(0, 1, f.still) * (1 - f.kneel) * alive, sw = Math.sin(p.phase), b = (this.breath = Math.sin(t * 1.75) * alive);
    // the weight rests on one leg for a while, then on the other
    const w = Math.sin(t * 0.55), lean = w * (1.5 - 0.5 * w * w) * still, look = (Math.sin(t * 0.37) + 0.6 * Math.sin(t * 0.83 + 1)) * still;
    const turn = sw * (0.1 * walk + 0.08 * run + 0.05 * fast), guard = Math.max(f.shield, f.guard) * (1 - f.act);
    const { hips: h = LEVEL, chest: c = LEVEL, head: n = LEVEL } = this.stance ?? {};
    this.bend(hips, null, 0.02 * run + 0.05 * fast + h[0] * still, -turn - 0.04 * lean + h[1] * still, -0.045 * lean + Math.cos(p.phase) * 0.03 * walk + h[2] * still);
    this.bend(spine, hips, 0.03 * run + 0.05 * fast + 0.04 * guard, turn * 1.2 + 0.03 * lean, 0.035 * lean - Math.cos(p.phase) * 0.03 * walk);
    this.bend(chest, spine, 0.03 * run + 0.05 * fast - 0.022 * b + 0.04 * guard + c[0] * still, turn * 1.3 + c[1] * still, 0.03 * lean + c[2] * still);
    this.bend(neck, chest, -0.03 * run - 0.05 * fast + 0.015 * b, -turn * 0.7 + look * 0.05, -0.01 * lean);
    this.bend(head, neck, -0.05 * run - 0.08 * fast + 0.012 * b + 0.02 * Math.sin(t * 0.61) * still + n[0] * still, -turn * 0.7 + look * 0.09 + n[1] * still, -0.02 * lean + n[2] * still);
    // head over heels: the further over, the rounder the back
    // and coming up the legs open sooner and slower than they closed
    _v.copy(UP).applyQuaternion(hips.now);
    const over = (this.over = (_v.z < 0 ? smooth(1, -0.4, _v.y) : smooth(0.95, 0.1, _v.y)) * f.roll);
    if (over > 0) {
      this.bend(spine, hips, 0.3 * over, 0, 0); this.bend(chest, spine, 0.35 * over, 0, 0); this.bend(neck, chest, 0.25 * over, 0, 0); this.bend(head, neck, 0.2 * over, 0, 0);
    }
    if (f.dead > 0) {
      // nobody falls like a plank: the back curls and the chin comes in on the way down
      const curl = Math.sin(Math.PI * f.dead);
      this.bend(spine, hips, 0.2 * curl, 0, 0); this.bend(chest, spine, 0.25 * curl, 0, 0); this.bend(neck, chest, 0.2 * curl, 0, 0); this.bend(head, neck, 0.2 * curl, 0, 0);
    }
    if (f.kneel > 0) {
      const k = smooth(0, 1, f.kneel);
      this.bow(hips, 0.42, 0.12, k); this.bow(spine, 0.8, 0.08, k); this.bow(chest, 1.12, 0, k); this.bow(neck, 0.96, 0, k); this.bow(head, 0.8, 0, k);
    }
  }

  private bow(d: Drive, x: number, y: number, k: number) {
    d.now.slerp(_q.setFromEuler(_euler.set(x, y, 0, "YXZ")), k);
  }

  private bend(d: Drive, by: Drive | null, x: number, y: number, z: number) {
    if (by) d.now.copy(by.now).multiply(_q.copy(by.was).invert().multiply(d.was));
    d.now.multiply(_r.setFromEuler(_euler.set(x, y, z, "YXZ")));
  }

  /** Where the feet go, and the hips over them; the knees follow. */
  private legs() {
    const { fade: f, pose: p, size, leg, pos, body } = this, feet = smooth(0, 1, f.feet), at = pos[body.hips.i];
    if (!p) return;
    if (feet > 0) {
      const walk = smooth(0, 1, f.walk) * (1 - f.act), act = smooth(0, 1, f.act), kneel = smooth(0, 1, f.kneel), run = smooth(0.35, 0.95, this.pace), fast = smooth(1.2, 2, this.pace), ready = Math.max(f.armed * 0.8, f.shield, f.guard);
      const t = p.t + (this.rig.group.id % 17) * 1.3, w = Math.sin(t * 0.55), lean = w * (1.5 - 0.5 * w * w) * f.still;
      // metres from one foot to the next: the stride the phase is wound by, here (Game.ts) and for others (remote.ts)
      const sprint = smooth(1.05, 1.35, this.pace), speed = (this.pace * 4.2) / lerp(1, 1.45, sprint);
      const step = p.plant === undefined ? lerp(1.15, 1.6, sprint) : speed / (gaitCadence(speed, false) + 0.35 * sprint);
      const reach = 0.92 * size, on = Math.min(0.6, reach / Math.max(0.1, 2 * step)), span = 2 * step * on, front = lerp(0.46, 0.36, run);
      const spread = smooth(0.05, 0.3, Math.abs(leg[0].rigZ - leg[1].rigZ)), firm = p.action === "gather" || p.action === "hammer" ? 1 : 0;
      for (const l of leg) {
        const s = l.side;
        // standing: a hip's width apart, one foot a little ahead, the toes out
        l.x = s * lerp(0.125, 0.15, ready) * size; l.z = (s > 0 ? lerp(0.035, 0.13, ready) : lerp(-0.03, -0.12, ready)) * size;
        l.up = 0; l.tip = 0; l.yaw = s * (s > 0 ? 0.2 : lerp(0.26, 0.5, ready));
        const own = this.stance?.feet?.[s > 0 ? 0 : 1];
        if (own) { const k = 1 - ready; l.x = lerp(l.x, own[0] * size, k); l.z = lerp(l.z, own[1] * size, k); l.yaw = lerp(l.yaw, s * own[2], k); }
        if (walk > 0) {
          const c = p.phase / TAU - (s > 0 ? 0.5 : 0) + front * on, u = c - Math.floor(c), strike = lerp(-0.32, -0.08, run), push = lerp(0.7, 0.95, run);
          let z: number, tip: number, up = 0;
          if (u < on) {
            const v = u / on;
            z = span * (front - v);
            tip = strike * (1 - smooth(0, 0.22, v)) + push * smooth(0.45, 1, v);
          } else {
            const v = (u - on) / (1 - on), v2 = v * v, v3 = v2 * v, from = -span * (1 - front), to = span * front, pull = -2 * step * (1 - on) * 0.55;
            z = (2 * v3 - 3 * v2 + 1) * from + (v3 - 2 * v2 + v) * pull + (3 * v2 - 2 * v3) * to + (v3 - v2) * pull;
            tip = lerp(push, strike, smooth(0, 0.8, v));
            up = Math.sin(Math.PI * Math.pow(v, 0.85)) * lerp(0.07, lerp(0.24, 0.36, fast), run);
          }
          l.x = lerp(l.x, s * lerp(0.085, 0.055, run) * size, walk); l.z = lerp(l.z, z, walk);
          l.up = up * walk; l.tip = tip * walk; l.yaw = lerp(l.yaw, s * 0.1, walk);
        }
        if (act > 0) {
          // blows and tools: both feet down where the rig's fall, or braced one before the other when it only stands
          const brace = lerp(1, 0, spread), z = clamp(l.rigZ, -0.4, 0.42) * size * spread + (s > 0 ? 0.17 : -0.17) * size * brace;
          l.x = lerp(l.x, s * lerp(0.14, 0.17, firm) * size, act); l.z = lerp(l.z, z, act);
          l.up *= 1 - act; l.tip = lerp(l.tip, 0.5 * smooth(-0.14, -0.4, l.z), act); l.yaw = lerp(l.yaw, s * (s > 0 ? 0.2 : 0.5), act);
        }
        if (kneel > 0) {
          l.x = lerp(l.x, s * (s > 0 ? 0.17 : 0.13) * size, kneel); l.z = lerp(l.z, (s > 0 ? 0.27 : -0.4) * size, kneel);
          l.up *= 1 - kneel; l.tip = lerp(l.tip, s > 0 ? 0 : 1.15, kneel); l.yaw = lerp(l.yaw, s * (s > 0 ? 0.35 : 0.1), kneel);
        }
      }
      // the hips: over the feet, no higher than the legs reach, down to a shin's length for a knee on the ground
      const own = 1 - act * (1 - 0.6 * firm), full = leg[0].a + leg[0].b;
      const sway = Math.cos(p.phase), bob = Math.cos(2 * p.phase) * lerp(0.012, -0.022, run) * walk;
      _a.set(lerp(0.028 * lean, -0.022 * sway * (1 - 0.5 * run), walk) * size, this.hipsRest.y - (0.012 + 0.03 * ready + walk * lerp(0.02, 0.035, run) + 0.05 * firm * act) * size + bob, 0);
      _b.copy(at);
      at.lerp(_a, own * feet);
      if (p.action === "cheer") at.y = lerp(_b.y, at.y, 0.3);
      let most = Infinity;
      for (const l of leg) {
        this.ankleOf(l);
        _v.copy(l.hip).applyQuaternion(body.hips.now);
        const x = _t.x - at.x - _v.x, z = _t.z - at.z - _v.z;
        most = Math.min(most, _t.y + Math.sqrt(Math.max(0.09, (0.988 * full) ** 2 - x * x - z * z)) - _v.y + smooth(0, 0.08, l.up));
      }
      at.y = lerp(at.y, Math.min(at.y, most), feet);
      if (kneel > 0) {
        const r = leg[1];
        _v.copy(r.hip).applyQuaternion(body.hips.now);
        // the right thigh stands nearly upright on its knee
        at.y = lerp(at.y, KNEE + r.a * 0.985 - _v.y, kneel) + this.floor;
        at.z = lerp(at.z, 0.02, kneel);
      }
      for (const l of leg) {
        const s = l.side;
        this.ankleOf(l);
        _a.copy(l.hip).applyQuaternion(body.hips.now).add(at);
        this.reach(_a, l.a, l.b, _b.set(Math.sin(l.yaw) * 0.9, 0.1, 1), 1);
        l.thigh.now.slerp(_qa, feet);
        l.shin.now.slerp(_qb, feet);
        l.foot.now.slerp(_q.setFromEuler(_euler.set(l.tip, l.yaw, 0, "YXZ")), feet);
        if (kneel > 0 && s < 0) {
          l.thigh.now.slerp(this.along(_qa, _d.set(-0.1, -1, 0.12), _e.set(1, 0, 0)), kneel);
          l.shin.now.slerp(this.along(_qa, _d.set(0.02, 0.29, -1), _e.set(1, 0, 0)), kneel);
        }
      }
    }
    if (this.over > 0) for (const l of leg) {
      // knees to the chest until the feet are under the body again
      this.lie(l.thigh, body.hips.now, l.side * 0.12, -0.15, 1, this.over, 0); this.lie(l.shin, body.hips.now, 0, -0.75, -0.65, this.over, 0); this.lie(l.foot, body.hips.now, 0, -0.9, -0.1, this.over, 0);
    }
    if (f.dead > 0) {
      // on the back: one leg out straight, the other knee fallen aside, the feet dropped outwards
      const k = smooth(0, 1, f.dead), give = Math.sin(Math.PI * f.dead), L = leg[0], R = leg[1], h = body.hips.now;
      this.lie(L.thigh, h, 0.2, -1, 0.08 + 0.5 * give, k, 0.45); this.lie(L.shin, h, 0.12, -1, -0.05 - 0.55 * give, k, 0.5); this.lie(L.foot, h, 0.2, -0.9, -0.3, k, 0.75);
      this.lie(R.thigh, h, -0.5, -1, 0.07 + 0.4 * give, k, -0.9); this.lie(R.shin, h, 0.28, -1, -0.05 - 0.65 * give, k, -0.95); this.lie(R.foot, h, 0.1, -0.9, -0.2, k, -1.1);
    }
  }

  /** The ankle for where a foot is to be, rolled over its heel or the ball of the toes, in `_t`. */
  private ankleOf(l: Leg) {
    // the sole bulges under the ball as the heel comes up, hence the last few millimetres
    const over = l.tip > 0 ? l.ball : l.heel;
    _t.copy(over).applyAxisAngle(_v.set(1, 0, 0), l.tip).negate().add(over).applyAxisAngle(UP, l.yaw);
    _t.x += l.x; _t.y += l.ankle + l.up + this.floor + Math.max(0, l.tip) * 0.008; _t.z += l.z;
  }

  /** Two bones from `from` to `to`, the joint between them towards `pole`: the way the rig would turn them, in `_qa` and `_qb`. */
  private reach(from: THREE.Vector3, a: number, b: number, pole: THREE.Vector3, knee: 1 | -1, to = _t) {
    const d = clamp(_c.copy(to).sub(from).length(), Math.abs(a - b) + 0.03, (a + b) * 0.998);
    _c.normalize();
    pole.addScaledVector(_c, -pole.dot(_c)).normalize();
    const cos = (a * a + d * d - b * b) / (2 * a * d), sin = Math.sqrt(Math.max(0, 1 - cos * cos));
    _e.crossVectors(pole, _c).multiplyScalar(knee);
    _d.copy(_c).multiplyScalar(cos).addScaledVector(pole, sin);
    _c.multiplyScalar(d).addScaledVector(_d, -a);
    this.along(_qa, _d, _e);
    this.along(_qb, _c, _e);
  }

  /** A bone hung along `d` with its own left towards `x`. Leaves both changed. */
  private along(q: THREE.Quaternion, d: THREE.Vector3, x: THREE.Vector3) {
    d.normalize().negate();
    x.addScaledVector(d, -x.dot(d)).normalize();
    return q.setFromRotationMatrix(_m.makeBasis(x, d, _s.crossVectors(x, d)));
  }

  /** Lays a bone along x, y, z as seen from `by`, rolled by `roll`. */
  private lie(d: Drive, by: THREE.Quaternion, x: number, y: number, z: number, k: number, roll: number) {
    d.now.slerp(this.along(_qa, _d.set(x, y, z), _e.set(Math.cos(roll), 0, -Math.sin(roll))).premultiply(by), k);
  }

  private arms() {
    const { fade: f, pose: p, body, pos, rot, off } = this, chest = body.chest;
    _qd.copy(chest.now).multiply(_q.copy(chest.was).invert());
    for (const a of this.arm) {
      a.upper.now.copy(_qd).multiply(a.upper.was);
      a.fore.now.copy(_qd).multiply(a.fore.was);
      a.hand.now.copy(_qd).multiply(a.hand.was);
    }
    if (!p) return;
    const walk = smooth(0, 1, f.walk), run = smooth(0.35, 1, this.pace) * walk, fast = smooth(1.2, 2, this.pace) * walk, sw = Math.sin(p.phase), dead = smooth(0, 1, f.dead);
    const t = p.t + (this.rig.group.id % 17) * 1.3, sway = Math.sin(t * 0.9) * 0.02 * f.still;
    // where the shoulders are, now that the back is bent
    rot[this.back[0]].copy(body.hips.now); rot[this.back[1]].copy(body.spine.now); rot[this.back[2]].copy(body.spine.now).slerp(chest.now, 0.5);
    for (let i = 1; i < 4; i++) pos[this.back[i]].copy(off[this.back[i]]).applyQuaternion(rot[this.back[i - 1]]).add(pos[this.back[i - 1]]);
    for (const a of this.arm) {
      const s = a.side, left = s > 0, free = smooth(0, 1, left ? f.left : f.right), full = left ? this.full(a.fore.anchor) || this.full(this.rig.sockets.gripL) : false, armed = left ? 0 : f.armed;
      if (free > 0) {
        // each arm swings with the other side's leg, shorter and bent sharper the faster the feet go
        const swing = s * sw * lerp(lerp(0.34, 0.5, run), 0.85, fast) * walk * (armed ? lerp(1, 0.45, armed) : full ? 0.4 : 1), ahead = -swing;
        const x = swing + lerp(0.04, lerp(0.02, 0.12, run), walk) + 0.04 * armed + sway, y = -s * lerp(0.12, 0.3, run), z = s * (0.13 + 0.05 * run + 0.05 * armed + this.breath * 0.01);
        const bend = -lerp(lerp(0.3, 0.32, walk), lerp(1.2, 1.5, fast), run) - Math.max(0, ahead) * 0.45;
        _qa.copy(chest.now).multiply(_q.setFromEuler(_euler.set(x, y, z, "XYZ")));
        const fore = lerp(full ? Math.min(-0.75, bend) : bend, lerp(-0.42, -0.65, run) - Math.max(0, ahead) * 0.3, armed);
        _qb.copy(_qa).multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), fore));
        // a blade is carried low, its point ahead; an empty hand hangs in line with the arm
        _qc.copy(_qb).multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), p.style === "staff" || p.style === "spear" ? 0 : armed * 0.5 + (full ? 0.2 : 0)));
        this.lay(a, free);
      }
      if (!left) this.stave(free * armed, walk, run, sw);
      if (free > 0) {
        const own = this.own(left ? 0 : 1), k = own ? smooth(0, 1, f.still) * free : 0;
        if (own && k > 0) {
          const hips = body.hips.now, see = (v: THREE.Vector3, [x, y, z]: Three) => v.set(x, y, z).applyQuaternion(hips);
          _a.copy(a.at).applyQuaternion(chest.now).add(pos[this.back[3]]);
          this.reach(_a, a.a, a.b, see(_b, own.elbow), -1, see(_t, own.at).multiplyScalar(this.size).add(pos[this.back[0]]));
          this.along(_qc, see(_d, own.fingers), see(_e, own.back).multiplyScalar(s));
          this.lay(a, k);
        }
        // the reins, just over the withers; a blade stays in the hand that carries it
        if (this.ride && (left || !this.holds("R"))) {
          const hips = body.hips.now, see = (v: THREE.Vector3, x: number, y: number, z: number) => v.set(x, y, z).applyQuaternion(hips);
          _a.copy(a.at).applyQuaternion(chest.now).add(pos[this.back[3]]);
          this.reach(_a, a.a, a.b, see(_b, s * 0.45, -1, -0.5), -1, see(_t, s * 0.07, 0.1, 0.34).multiplyScalar(this.size).add(pos[this.back[0]]));
          this.along(_qc, see(_d, -s * 0.2, -0.2, 1), see(_e, s, 0.25, 0.2).multiplyScalar(s));
          this.lay(a, free);
        }
      }
      _a.copy(a.at).applyQuaternion(chest.now).add(pos[this.back[3]]);
      if (f.shield > 0 || f.guard > 0) {
        const g = smooth(0, 1, f.shield), h = smooth(0, 1, f.guard);
        if (g > 0 && left) {
          // the board before chest and chin, the forearm across behind it; a tiring guard and a parry move it as they move the rig's arm
          this.reach(_a, a.a, a.b, _b.set(0.55, -0.55, 0.7), -1, _t.copy(_a).add(_v.set(-0.27, -0.11, 0.31).multiplyScalar(this.size)));
          _d.copy(DOWN).applyQuaternion(_qb);
          this.along(_qb, _d, _e.copy(AHEAD));
          _qd.copy(chest.was).multiply(_q.setFromEuler(_euler.set(-1.25, 0, 0.45, "XYZ"))).invert().premultiply(a.upper.was);
          _qa.premultiply(_qd); _qb.premultiply(_qd);
          _qc.copy(_qb);
          this.lay(a, g);
        } else if (g > 0) {
          _qa.copy(chest.now).multiply(_q.setFromEuler(_euler.set(0.42, 0, -0.3, "XYZ")));
          _qb.copy(_qa).multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), -1.45));
          _qc.copy(_qb).multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), 0.45));
          this.lay(a, g);
        }
        if (h > 0) {
          const held = f.armed;
          // a blade is held across the body, the other hand behind its flat; bare fists go up before the chin
          if (left) _t.set(lerp(-0.1, -0.02, held), lerp(-0.02, -0.12, held), lerp(0.33, 0.33, held));
          else _t.set(lerp(0.12, 0.1, held), lerp(-0.08, -0.36, held), lerp(0.27, 0.27, held));
          this.reach(_a, a.a, a.b, _b.set(s * 0.6, -1, -0.1), -1, _t.multiplyScalar(this.size).add(_a));
          _qc.copy(_qb);
          if (!left) {
            _d.set(0, -1, 0).applyQuaternion(_qb);
            _c.set(0.72, 0.62, 0.3).normalize();
            _d.addScaledVector(_c, -_d.dot(_c)).normalize().negate();
            _qc.slerp(_q.setFromRotationMatrix(_m.makeBasis(_e.crossVectors(_d, _c), _d, _c)), held);
          }
          this.lay(a, h);
        }
      }
      if (f.kneel > 0) {
        const c = (p.at * 2) % 1, pluck = p.action === "gather" ? smooth(0, 0.45, c) * (1 - smooth(0.45, 1, c)) : 0.5 + 0.5 * Math.sin(t * 3 + s);
        _t.set(s * 0.08 - 0.05, 0.13 + (left ? 0.03 : 0.12) * pluck, 0.5 + (left ? 0.03 : -0.05) * pluck).multiplyScalar(this.size);
        _t.y += this.floor;
        this.reach(_a, a.a, a.b, _b.set(s, 0.1, -0.5), -1);
        _qc.copy(_qb).multiply(_q.setFromAxisAngle(_v.set(1, 0, 0), -0.25));
        this.lay(a, smooth(0, 1, f.kneel));
      }
      if (dead > 0) {
        const h = body.hips.now;
        if (left) { this.lie(a.upper, h, 0.95, -0.5, -0.16, dead, Math.PI / 2 + 0.3); this.lie(a.fore, h, 0.75, 0.6, -0.04, dead, Math.PI / 2 + 0.3); this.lie(a.hand, h, 0.55, 0.8, -0.05, dead, Math.PI / 2 + 0.2); }
        else { this.lie(a.upper, h, -0.8, -0.7, -0.16, dead, -Math.PI / 2); this.lie(a.fore, h, -0.45, -0.95, -0.03, dead, -Math.PI / 2); this.lie(a.hand, h, -0.35, -1, -0.02, dead, -Math.PI / 2); }
      }
    }
  }

  /** Where an arm begins, now that the back is bent and the arm, if raised, has taken its collarbone along. */
  private shoulder(a: Arm, to: THREE.Vector3) {
    const chest = this.body.chest.now, collar = this.frame.parent[a.upper.i];
    this.shrug(collar, a.side, chest);
    return to.copy(this.off[a.upper.i]).applyQuaternion(this.local[collar]!).add(this.off[collar]).applyQuaternion(chest).add(this.pos[this.back[3]]);
  }

  /**
   * The way a hand goes round a haft at `at` that runs along `d`, thumb towards its head: the hand in `_qc`, its wrist in `_t`.
   * Answers by how much that is further from the shoulder, `_a`, than the arm is long.
   */
  private round(n: 0 | 1, at: THREE.Vector3, d: THREE.Vector3) {
    const a = this.arm[n];
    this.shoulder(a, _a);
    // it comes to it as the arm does
    _w.copy(at).sub(_a).addScaledVector(UP, -0.05);
    _w.addScaledVector(d, -_w.dot(d)).normalize().negate();
    _qc.setFromRotationMatrix(_m.makeBasis(_e.crossVectors(_w, d), _w, d));
    return _t.copy(at).sub(_v.copy(this.grips[n].at).applyQuaternion(_qc)).distanceTo(_a) - (a.a + a.b) * 0.998;
  }

  /** The arm behind that hand, too: in `_qa` and `_qb`. */
  private clasp(n: 0 | 1, at: THREE.Vector3, d: THREE.Vector3) {
    this.round(n, at, d);
    const a = this.arm[n];
    this.reach(_a, a.a, a.b, this.elbow(a, _b), -1);
    // half of what the wrist would twist is taken by the forearm; less where it could as well turn the other way
    _q.copy(_qb).invert().multiply(_qc);
    let twist = 2 * Math.atan2(_q.y, _q.w);
    if (Math.abs(twist) > Math.PI) twist -= Math.sign(twist) * 2 * Math.PI;
    _qb.multiply(_q.setFromAxisAngle(UP, (twist / 2) * (1 - smooth(2, Math.PI, Math.abs(twist)))));
  }

  /**
   * Which side of an arm that goes from its shoulder, `_a`, to a wrist at `_t` the elbow is on: behind it where the hand is low, under
   * it where that is ahead, before it overhead, and always a little outwards. Only a hand straight out behind the shoulder has no answer.
   */
  private elbow(a: Arm, to: THREE.Vector3) {
    const chest = this.body.chest.now;
    to.copy(_t).sub(_a).applyQuaternion(_q.copy(chest).invert()).normalize();
    return to.set(a.side * 0.5, -to.z - 0.4, to.y).applyQuaternion(chest);
  }

  /** Where the right fist has what it holds, in `at`, and which way that runs, in `d`. Answers where that is from the wrist. */
  private haft(held: THREE.Object3D, at: THREE.Vector3, d: THREE.Vector3) {
    const R = this.arm[1], { socket } = this.grips[1];
    this.shoulder(R, at).addScaledVector(_v.copy(DOWN).applyQuaternion(R.upper.now), R.a).addScaledVector(_v.copy(DOWN).applyQuaternion(R.fore.now), R.b);
    d.copy(UP).applyQuaternion(held.quaternion).applyQuaternion(socket.quaternion).applyQuaternion(R.hand.now);
    _wrist.copy(held.position).applyQuaternion(socket.quaternion).add(this.grips[1].at).applyQuaternion(R.hand.now);
    at.add(_wrist);
    return _wrist;
  }

  /** A staff or a spear goes upright beside its bearer, its foot on the ground while they stand, and level at their side when they run. */
  private stave(k: number, walk: number, run: number, sw: number) {
    const long = this.pose!.style === "staff" || this.pose!.style === "spear", grip = this.grips[1], held = grip?.socket.children.find((c) => c.visible) ?? null, model = held && (held.children[0] ?? held);
    if (!held || !long) k = 0;
    if (k > 0 && this.tool !== model) {
      const box = new THREE.Box3(), back = new THREE.Matrix4();
      held!.updateWorldMatrix(true, true);
      back.copy(held!.matrixWorld).invert();
      held!.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) { g.boundingBox ?? g.computeBoundingBox(); box.union(_box.copy(g.boundingBox!).applyMatrix4(_m.multiplyMatrices(back, o.matrixWorld))); } });
      // its model may still be on the way
      if (box.isEmpty()) k = 0;
      else { this.tool = model; this.butt = -box.min.y; }
    }
    // a rider rests it on the stirrup
    const hips = this.pos[this.back[0]], high = this.ride ? hips.y + 0.1 : 1.06 * this.size, down = k * (this.ride ? 0.62 - this.butt : high - this.butt - 0.09 * walk);
    // what comes to hand after it is not where that had slid to
    if (!held || !long) this.slid = 0;
    else this.slid += clamp(down - this.slid, -4 * this.since, 4 * this.since);
    if (grip && this.fade.dead <= 0) grip.socket.position.copy(grip.at).addScaledVector(_v.copy(UP).applyQuaternion(grip.socket.quaternion), -this.slid);
    if (!k) return;
    const tip = run * Math.PI * 0.47;
    _haft.set(lerp(-0.04, 0.05, run), Math.cos(tip), Math.sin(tip) + (0.05 + 0.05 * sw * walk) * (1 - run)).normalize();
    _fist.set(lerp(-0.33, -0.31, run), 0, lerp(0.17, 0.06, run) + 0.05 * sw * walk).multiplyScalar(this.size).add(hips).setY(lerp(high, hips.y - 0.03, run));
    this.clasp(1, _fist, _haft);
    this.lay(this.arm[1], k);
  }

  /** In a blow, on guard and at work, what needs two hands gets them: the left takes hold of the haft as far along it as it reaches, and the right brings it near enough. */
  private both() {
    const { fade: f, pose: p, size } = this, [L, R] = this.arm, held = this.grips[1]?.socket.children.find((c) => c.visible), k = smooth(0, 1, f.two) * (1 - smooth(0, 1, f.dead));
    if (!held || !k || !p) return;
    const all = this.sleeves, wrist = this.haft(held, _fist, _haft), thrust = smooth(0, 1, f.thrust);
    for (let i = 0; i < all.length; i++) _kept[i].copy(all[i].now);
    _own.copy(_kept[5]);
    if (thrust) {
      _d.copy(_haft);
      // the point goes straight at the foe: drawn back along the ribs, then out
      const { back, out } = f, heavy = p.action === "charge" || p.action === "windup" || p.action === "heavy";
      this.to("heavy", heavy, 6);
      this.shoulder(R, _a);
      this.shoulder(L, _hold).add(_a).multiplyScalar(0.5);
      const h = f.heavy;
      _hold.addScaledVector(_v.set(-0.2, -0.3, 0.12).lerp(_w.set(-0.26, lerp(-0.27, -0.22, h), lerp(-0.06, -0.2, h)), back).lerp(_w.set(-0.07, lerp(-0.17, -0.1, h), lerp(0.38, 0.42, h)), out), size);
      _c.set(0.1, 0.22, 1).lerp(_w.set(0.17, lerp(0.04, 0, h), 1), back).lerp(_w.set(0, lerp(-0.02, -0.1, h), 1), out).normalize();
      _fist.lerp(_hold, thrust);
      _haft.lerp(_c, thrust).normalize();
      _v.copy(_fist).sub(_a);
      if (_v.length() > R.a + R.b + 0.05) _fist.copy(_a).addScaledVector(_v.normalize(), R.a + R.b + 0.05);
      // on the way there or back the hand turns with the haft, and only its roll about that goes over by itself
      wrist.applyQuaternion(_q.setFromUnitVectors(_d, _haft));
      _own.premultiply(_q);
    }
    // the shoulders come along with the arms, so each round starts from where the last one left them
    for (let round = 0; round < 3; round++) {
      const up = this.holdAt(_fist, _haft);
      for (let i = 0; i < 3; i++) {
        const over = this.round(0, _hold.copy(_fist).addScaledVector(_haft, up), _haft);
        if (over > 0) _fist.addScaledVector(_t.sub(_a).normalize(), -over - 0.002);
      }
      if (thrust < 1) {
        // the edge stays as the blow has it, and the elbow on its side, if the arm is bent at all
        this.shoulder(R, _a);
        _t.copy(_fist).sub(wrist);
        this.elbow(R, _d).multiplyScalar(0.04).add(_b.copy(DOWN).applyQuaternion(_kept[3]).multiplyScalar(R.a)).addScaledVector(_c.copy(_t).sub(_a), -0.5);
        this.reach(_a, R.a, R.b, _b.copy(_d), -1);
        _qc.copy(_own);
        this.lay(R, 1);
      }
      if (thrust) {
        this.clasp(1, _fist, _haft);
        this.lay(R, thrust);
        R.hand.now.copy(_own).slerp(_qc, thrust);
      }
      this.clasp(0, _hold.copy(_fist).addScaledVector(_haft, this.holdAt(_fist, _haft)), _haft);
      this.lay(L, 1);
    }
    this.haft(held, _fist, _haft);
    this.clasp(0, _fist.addScaledVector(_haft, this.holdAt(_fist, _haft)), _haft);
    this.lay(L, 1);
    if (k < 1) for (let n = 0; n < 2; n++) {
      _qa.copy(_kept[n * 3]);
      _qb.copy(_kept[n * 3 + 1]);
      _qc.copy(_kept[n * 3 + 2]);
      this.lay(this.arm[n], 1 - k);
    }
  }

  /** How far along a haft the left hand takes hold: where it is meant to, or as near to that as the arm is long. */
  private holdAt(at: THREE.Vector3, d: THREE.Vector3) {
    const L = this.arm[0], far = L.a + L.b + 0.05, { hold } = this, least = Math.min(0.13, Math.abs(hold)), way = Math.sign(hold);
    _w.copy(at).sub(this.shoulder(L, _b));
    const mid = -_w.dot(d), span = Math.sqrt(Math.max(0, far * far - _w.lengthSq() + mid * mid));
    return way * clamp(way * clamp(hold, mid - span, mid + span), least, Math.abs(hold));
  }

  /**
   * Moves an arm by `k` towards the pose in `_qa`, `_qb` and `_qc`. Joint by joint: a hand's two poses can face opposite ways
   * in the world, where the shorter way round changes from one frame to the next, but never so on its own wrist.
   */
  private lay({ upper, fore, hand }: Arm, k: number) {
    _bent.copy(upper.now).invert().multiply(fore.now).slerp(_q.copy(_qa).invert().multiply(_qb), k);
    _turn.copy(fore.now).invert().multiply(hand.now).slerp(_q.copy(_qb).invert().multiply(_qc), k);
    fore.now.copy(upper.now.slerp(_qa, k)).multiply(_bent);
    hand.now.copy(fore.now).multiply(_turn);
  }

  /** What a fallen hand held turns onto its flat and sinks to the ground. */
  private drop() {
    this.dropped = this.fade.dead > 0;
    for (let n = 0; n < this.grips.length; n++) {
      const { socket, at, turn } = this.grips[n], { hand } = this.arm[n];
      const high = _v.copy(at).applyQuaternion(hand.now).y + this.pos[hand.i].y - 0.025, k = smooth(0.4, 0.12, high) * smooth(0, 0.3, this.fade.dead);
      socket.quaternion.copy(turn).multiply(_q.setFromAxisAngle(UP, (k * Math.PI) / 2));
      socket.position.copy(at).add(_v.set(0, -Math.max(0, high) * k, 0).applyQuaternion(_q.copy(hand.now).invert()));
      if (n) socket.position.addScaledVector(_v.copy(UP).applyQuaternion(turn), -this.slid);
    }
  }

  /** A raised shield stands upright on the middle of the forearm, whichever way that lies. `_v` is where the forearm's things hang: further out over thick sleeves. */
  private strap(d: Drive) {
    const k = smooth(0, 1, this.fade.shield);
    // the board's face is the forearm's outer side; its things are placed 5 cm up and 10 cm across from the elbow
    _v.addScaledVector(_e.set(1, 0, 0).applyQuaternion(d.now), lerp(this.slack[0], this.slack[1], k));
    if (!k) return;
    _d.copy(UP).addScaledVector(_e, -_e.y).normalize();
    _q.setFromRotationMatrix(_m.makeBasis(_e, _d, _s.crossVectors(_e, _d)));
    _a.set(0, -0.17, 0).applyQuaternion(d.now).addScaledVector(_d, -0.05).addScaledVector(_s, 0.1);
    _v.addScaledVector(_a, k);
    d.anchor.quaternion.slerp(_r.copy(d.was).invert().multiply(_q), k);
  }

  /** A raised arm takes the collarbone with it, or the shoulder folds in on itself. */
  private shrug(i: number, side: number, chest: THREE.Quaternion) {
    // where the upper arm points, seen from the chest
    _v.copy(DOWN).applyQuaternion(this.arm[side > 0 ? 0 : 1].upper.now).applyQuaternion(_q.copy(chest).invert());
    const up = Math.acos(THREE.MathUtils.clamp(-_v.y, -1, 1));
    this.local[i]!.setFromAxisAngle(AHEAD, side * (0.42 * smooth(1.0, 2.7, up) + this.breath * 0.035)).multiply(_q.setFromAxisAngle(UP, -side * 0.3 * smooth(0.5, 1.6, up) * Math.max(0, _v.z) * 0.8));
  }

  /** Metres to lift the body so that whatever is lowest, a sole or a rolling shoulder, touches the ground. */
  private ground() {
    const { rot, pos, frame, k, fade } = this;
    let low = Infinity;
    for (const { foot, toe } of this.leg) {
      const f = foot.i, t = toe, drop = -frame.at[f].y * k, ball = -frame.at[t].y * k;
      low = Math.min(low, _v.set(0, drop, -frame.heel * k).applyQuaternion(rot[f]).y + pos[f].y, _v.set(0, ball, 0).applyQuaternion(rot[t]).y + pos[t].y, _v.set(0, ball, frame.toe * k).applyQuaternion(rot[t]).y + pos[t].y);
    }
    if (fade.feet < 1 || fade.kneel > 0) for (const p of this.touch) low = Math.min(low, _v.copy(p.at).applyQuaternion(rot[p.i]).y + pos[p.i].y - p.r);
    // feet that were put on the ground stay there, and a run leaves it between steps: that body is only ever lifted
    return lerp(Math.max(-0.6, -low), Math.max(0, this.floor - low), smooth(0, 1, fade.feet));
  }

  /** Astride: hips on the saddle, thighs forward and round the barrel, shins hanging, toes up. */
  private saddle(hips: number) {
    const lean = this.body.hips.now;
    this.pos[hips].y = 0.3 + (this.hipsRest.y - 0.95) * 0.1;
    for (const { side: s, thigh, shin, foot } of this.leg) {
      const set = (d: Drive, x: number, y: number, z: number, roll: number) => d.now.copy(lean).multiply(_q.setFromUnitVectors(DOWN, _v.set(x * s, y, z).normalize())).multiply(_r.setFromAxisAngle(DOWN, -s * roll));
      set(thigh, 0.62, -0.5, 0.72, 0.35);
      set(shin, 0.05, -1, -0.16, 0.35);
      foot.now.copy(lean).multiply(_q.setFromAxisAngle(UP, s * 0.35)).multiply(_r.setFromAxisAngle(_v.set(1, 0, 0), -0.18));
    }
  }

  dispose() {
    this.root.removeFromParent();
    for (const d of this.drives) {
      for (const c of [...d.anchor.children]) d.bone.add(c);
      d.anchor.removeFromParent();
    }
    this.drives = [];
    for (const { socket, was, turn } of this.grips) {
      socket.position.copy(was);
      socket.quaternion.copy(turn);
    }
    this.skeleton.dispose();
    const body = this.rig.mesh;
    body.geometry.setDrawRange(0, this.drawn);
    if (this.lit) body.layers.enable(0);
    if (this.lod) this.lod.autoUpdate = true;
  }
}
