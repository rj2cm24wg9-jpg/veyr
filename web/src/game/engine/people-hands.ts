import * as THREE from "three";
import type { Look } from "../look.ts";
import type { Family } from "../data/items.ts";
import { BODY, type Cut } from "./people-cut.ts";
import type { Frame } from "./people-skin.ts";
import { fetchPerson, pointsOf, tints } from "./people.ts";
import { surface } from "./surface.ts";

/**
 * The chosen person's own hands and sleeves for first person, cut out of the files their body is already drawn from.
 *
 * engine/firstPerson.ts moves two empty groups about and hangs the weapon and the shield on them; this hangs an arm on each:
 * a hand whose fingers close on what is held, and behind it a forearm and an upper arm that leave the screen. Everything here
 * is a copy, so letting it go leaves the body in the world as it was.
 *
 * Two spaces are used. In the files the joints rest without rotation, in metres. "Hand space" has the knuckles at its origin,
 * the wrist at +z and the forefinger up, so that the right palm faces -x and the left +x: the frame the groups were made for,
 * in which a haft stands along y.
 */
type Fetched = Awaited<ReturnType<typeof fetchPerson>>;
type Points = Fetched["body"]["body"];

const FINGERS = ["Thumb", "Index", "Middle", "Ring", "Pinky"] as const;
/** the joints of one arm, in the order the small skeleton here counts them */
const JOINTS = ["Arm", "ForeArm", "Hand", ...FINGERS.flatMap((f) => [1, 2, 3].map((n) => `Hand${f}${n}`))];
const N = JOINTS.length, SIDES = ["Left", "Right"] as const;
const SKIN: number[] = [BODY.forearm, BODY.hand, BODY.sleeve, BODY.cuffed], SUIT = [BODY.sleeve, BODY.cuffed, 20, 21];

/** What shows of the arms, by the same rule as the body in the world (people-cut.ts): the person's sections, then each suit's. */
export const armCut = (plan: Pick<Cut, "body" | "suits">) => ({
  body: plan.body.filter((s) => SKIN.includes(s)),
  suits: plan.suits.map((s) => s.sections.filter((n) => SUIT.includes(n))),
});

export const TUNE = {
  /** how far the hand tips back on the haft, and turns about it */
  tip: 0.42, turn: 0.15, bowTip: 0.1, bowTurn: 0.1,
  /** how far a hand may turn about what it holds to keep the wrist straight, and the shoulder it is turned to */
  swivel: 1.6, shoulder: [0.26, -0.42, 0.1], drop: 0.2, pole: [0.6, -0.8, 0],
  /** where along the palm the haft lies */
  seat: 0.008,
  bend: 0.7,
  /** how far the second hand may be from its shoulder before it slides down the haft (any further, and its elbow comes into view), and how near the first it may come */
  span: 0.88, near: 0.1,
  close: [-0.1, 0, 0, 0.05],
  most: [1.6, 1.85, 1.35],
  open: [[0.3, 0.42, 0.25], [0.38, 0.5, 0.3], [0.45, 0.58, 0.34], [0.52, 0.62, 0.36]],
  fist: [[1.35, 1.7, 1.0], [1.42, 1.7, 1.0], [1.45, 1.7, 1.0], [1.45, 1.7, 1.0]],
  string: [[0.25, 1.3, 0.75], [0.2, 1.35, 0.75], [0.3, 1.35, 0.8], [1.2, 1.4, 0.8]],
};

type Hold = "haft" | "fist" | "open" | "string";
/**
 * A hand holding something: each finger joint turned (in hand space, not from its neighbour), the hand turned in its group, and
 * which point of it (`centre`) lies where (`place`). `free`: it can turn about what it holds, which stands along `axis`.
 */
type Pose = { q: THREE.Quaternion[]; turn: THREE.Quaternion; centre: THREE.Vector3; place: THREE.Vector3; axis: THREE.Vector3; free: number };
/** A haft where it crosses the fist: its middle, its thickness there and under the first and the last finger, and how far its top leans forward. */
/** `wide`: the broader way across, where that is known; a blade is much broader than it is thick */
export type Haft = { x: number; z: number; r: number; lean: number; wide?: number; ends?: [number, number] };

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), ONE = new THREE.Vector3(1, 1, 1);
const _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4();
const { clamp } = THREE.MathUtils;

/** One arm: its joints measured in hand space, and the ways its hand can close. */
export class Arm {
  /** +1 the right arm, -1 the left */
  readonly sign: 1 | -1;
  /** from the files to hand space; a pure turn for both hands */
  readonly bind: THREE.Quaternion;
  readonly at: THREE.Vector3[];
  /** shoulder, elbow and wrist where they rest in the files */
  private rest: THREE.Vector3[];
  readonly bones = JOINTS.map(() => new THREE.Bone());
  /** the flesh between bone and haft: of the palm, the fingers and the thumb; and how long the last joints are */
  palm = 0.024;
  flesh = 0.011;
  thumb = 0.013;
  tips = [0.031, 0.03, 0.028, 0.031, 0.023];
  /** half the breadth of the thumb just before its last joint, where it is roundest, and its middle there, seen from the bone */
  girth = 0.0115;
  private core = new THREE.Vector3();
  private middle: THREE.Vector3;
  private now: Pose | null = null;
  private poses = new Map<string, Pose>();
  private haft: Haft = { x: 0, z: 0, r: 0.023, lean: 0.32 };
  /** the thumb's middle joint, for a ring: place and turn in the group */
  readonly ring = { at: new THREE.Vector3(), turn: new THREE.Quaternion() };

  constructor(frame: Frame, S: (typeof SIDES)[number]) {
    this.sign = S === "Right" ? 1 : -1;
    const rest = JOINTS.map((n) => frame.at[frame.names.indexOf(S + n)]), k = (f: number) => rest[3 + f * 3];
    this.middle = [1, 2, 3, 4].reduce((v, f) => v.add(k(f)), new THREE.Vector3()).multiplyScalar(0.25);
    const z = rest[2].clone().sub(this.middle).normalize(), y = k(1).clone().sub(k(4));
    y.addScaledVector(z, -y.dot(z)).normalize();
    this.bind = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(y.clone().cross(z), y, z)).invert();
    this.at = rest.map((p) => this.local(p.clone()));
    this.rest = rest.slice(0, 3);
  }

  /** Draws the point at `i` of `place` (in the files' own steps of `unit` metres) in towards the bone it lies round, to `k` of its distance. */
  thin(place: Int16Array, i: number, unit: number, k: number) {
    const [shoulder, elbow, wrist] = this.rest, p = _v.fromArray(place, i).multiplyScalar(unit);
    const near = [[shoulder, elbow], [elbow, wrist]].map(([a, b]) => new THREE.Line3(a, b).closestPointToPoint(p, true, new THREE.Vector3())).sort((a, b) => a.distanceToSquared(p) - b.distanceToSquared(p))[0];
    p.sub(near).multiplyScalar(k).add(near).divideScalar(unit).round().toArray(place, i);
  }

  /** A point of the files, seen from the hand. */
  local(p: THREE.Vector3) { return p.sub(this.middle).applyQuaternion(this.bind); }

  /** Reads the thickness of palm and fingers off places spread evenly over what is drawn, so a gauntlet closes as well as a bare hand. */
  measure(points: { joint: number; p: THREE.Vector3 }[]) {
    const { at, sign } = this;
    let palm = 0;
    const flesh: number[] = [], thumb: number[] = [], round: THREE.Vector3[] = [], tips = [0, 0, 0, 0, 0];
    for (const { joint, p } of points) {
      if (joint < 2) continue;
      if (Math.abs(p.y) < 0.02 && p.z > -0.004 && p.z < 0.022 && joint > 5 && joint < 18 || joint === 2 && Math.abs(p.y) < 0.02 && p.z < 0.03) palm = Math.max(palm, -p.x * sign);
      if (joint < 6 && joint > 3) {
        const o = _w.copy(p).sub(at[4]), d = _v.copy(at[5]).sub(at[4]), t = o.dot(d) / d.lengthSq();
        if (t > 0.6 && t < 1.05) round.push(o.addScaledVector(d, -t).clone());
      }
      const f = Math.floor((joint - 3) / 3), n = (joint - 3) % 3;
      if (joint < 3 || !n) continue;
      const dir = _v.copy(at[joint]).sub(at[joint - 1]);
      if (n === 1) dir.copy(at[joint + 1]).sub(at[joint]);
      const long = dir.length(), o = _w.copy(p).sub(at[joint]), t = o.dot(dir.normalize());
      if (n === 2) tips[f] = Math.max(tips[f], t);
      if (t < long * 0.2 || t > long * 0.8) continue;
      o.addScaledVector(dir, -t);
      if (f) flesh.push(-o.x * sign);
      // the web of the hand is no part of the thumb's thickness: its last joint only
      else if (n === 2) thumb.push(o.length());
    }
    const high = (a: number[], or: number) => (a.length > 4 ? a.sort((x, y) => x - y)[Math.floor(a.length * 0.92)] : or);
    if (palm) this.palm = palm;
    this.flesh = high(flesh, this.flesh);
    this.thumb = high(thumb, this.thumb);
    if (round.length > 2) {
      this.core.set(0, 0, 0);
      for (const p of round) this.core.addScaledVector(p, 1 / round.length);
      this.girth = round.reduce((sum, p) => sum + p.distanceTo(this.core), 0) / round.length;
    }
    this.tips = tips.map((t, i) => t || this.tips[i]);
  }

  /** Something new in the hand. */
  hold(haft: Haft) {
    this.haft = haft;
    this.poses.clear();
  }

  /** The haft has moved in the fist, but is the same haft. */
  seat(x: number, z: number) {
    for (const p of [this.poses.get("hafttrue"), this.poses.get("haftfalse")]) p?.place.set(x, 0, z);
  }

  private pose(hold: Hold, bow: boolean): Pose {
    const key = hold + bow;
    let p = this.poses.get(key);
    if (!p) this.poses.set(key, (p = this.make(hold, bow)));
    return p;
  }

  /** The bend of every finger joint for a hold: angles from "straight ahead" towards the palm, finger by finger. */
  fingers(hold: Hold, centre: THREE.Vector3, haft: Haft, lean: number) {
    const { at, sign, tips, flesh } = this, out: number[][] = [];
    for (let f = 1; f < 5; f++) {
      const j = 3 + f * 3, bends = hold === "open" ? TUNE.open : hold === "fist" ? TUNE.fist : TUNE.string, line: number[] = [];
      let x = at[j].x * sign, z = at[j].z, was = 0, rest = 0;
      for (let n = 0; n < 3; n++) {
        const to = n < 2 ? _v.copy(at[j + n + 1]).sub(at[j + n]) : _v.copy(at[j + 2]).sub(at[j + 1]), own = Math.atan2(-to.x * sign, -to.z);
        const long = n < 2 ? Math.hypot(to.x, to.z) : tips[f];
        let turn = bends[f - 1][n];
        if (hold === "haft") {
          // round the haft: every joint bends until its bone lies on it, the flesh in between. The haft goes aslant through a
          // finger's plane, so what counts is how far a point is from its middle line; and a bone that points at the haft leaves the next no room
          const slant = Math.cos(lean), zc = centre.z - Math.tan(lean) * at[j].y, away = (a: number, t: number) => Math.hypot(x - Math.sin(a) * long * t - centre.x * sign, (z - Math.cos(a) * long * t - zc) * slant);
          const near = Math.min((f === 1 || f === 4 ? haft.ends?.[f >> 2] ?? haft.r : haft.r) + flesh, away(0, 0) - 0.001), clear = (a: number) => [0.3, 0.55, 0.8, 1, 1.4, 1.8].every((t) => away(a, t) >= near);
          for (turn = 0; turn < TUNE.most[n] && clear(was + own - rest + turn + 0.03); ) turn += 0.03;
        }
        const angle = was + (own - rest) + turn;
        line.push(angle);
        x -= Math.sin(angle) * long;
        z -= Math.cos(angle) * long;
        was = angle;
        rest = own;
      }
      out.push(line);
    }
    return out;
  }

  private make(hold: Hold, bow: boolean): Pose {
    const { at, sign, haft, tips } = this, T = TUNE;
    const lean = hold === "haft" ? haft.lean : bow ? 0 : 0.32, tip = bow ? T.bowTip : T.tip, yaw = bow ? T.bowTurn : T.turn, r = hold === "haft" ? haft.r : 0.023;
    // tipped back and turned about the haft, so that the forearm lies behind it and not beside it
    const along = new THREE.Vector3(0, Math.cos(lean), -Math.sin(lean));
    const turn = new THREE.Quaternion().setFromAxisAngle(along, -yaw * sign).multiply(_q.setFromAxisAngle(X, tip));
    const centre = new THREE.Vector3(-(this.palm + r) * sign, 0, T.seat);
    const bends = this.fingers(hold, centre, { ...haft, r }, lean + tip), q: THREE.Quaternion[] = [];

    // the thumb comes round the other way, over the ends of the fingers
    const thumb = this.fold(hold, centre, (hold === "haft" ? Math.max(r, haft.ends?.[0] ?? 0) : r) + 0.011, lean + tip);
    for (let n = 0; n < 3; n++) {
      const from = n < 2 ? _v.copy(at[4 + n]).sub(at[3 + n]) : _v.copy(at[5]).sub(at[4]);
      q.push(new THREE.Quaternion().setFromUnitVectors(from.normalize(), thumb[n]));
    }
    bends.forEach((line, i) => {
      const j = 6 + i * 3;
      line.forEach((angle, n) => {
        const to = n < 2 ? _v.copy(at[j + n + 1]).sub(at[j + n]) : _v.copy(at[j + 2]).sub(at[j + 1]), own = Math.atan2(-to.x * sign, -to.z), slope = Math.atan2(to.y, Math.hypot(to.x, to.z));
        // spread at rest, side by side when closed
        const want = hold === "open" ? slope * 0.6 : T.close[i];
        q.push(new THREE.Quaternion().setFromAxisAngle(Y, sign * (angle - own)).multiply(_q.setFromAxisAngle(_w.crossVectors(to, Y).normalize(), want - slope)));
      });
    });
    const place = new THREE.Vector3(hold === "haft" ? haft.x : 0, 0, hold === "haft" ? haft.z : 0);
    if (hold === "string") {
      // the string lies in the crook of the middle finger's last joint
      const p = this.chain(q, 11), inner = _v.set(-Math.sin(bends[1][1] + Math.PI / 2) * sign, 0, -Math.cos(bends[1][1] + Math.PI / 2));
      centre.copy(p).addScaledVector(inner, this.flesh * 0.9);
      place.x = -0.014;
    }
    return { q, turn, centre, place, axis: along, free: hold === "haft" || hold === "string" ? 1 : 0 };
  }

  /** Where joint `j` of a finger comes to lie with the joints turned by `q`, in hand space. */
  private chain(q: THREE.Quaternion[], j: number) {
    const f = 3 + Math.floor((j - 3) / 3) * 3, p = this.at[f].clone();
    for (let i = f; i < j; i++) p.add(_v.copy(this.at[i + 1]).sub(this.at[i]).applyQuaternion(q[i - 3]));
    return p;
  }

  /** The three directions of the thumb. */
  private fold(hold: Hold, centre: THREE.Vector3, r: number, lean: number) {
    const { at, sign, tips } = this, s = at[2].z / 0.111, out: THREE.Vector3[] = [];
    const dir = (angle: number, rise: number) => new THREE.Vector3(-Math.sin(angle) * Math.cos(rise) * sign, Math.sin(rise), -Math.cos(angle) * Math.cos(rise));
    if (hold === "open") return [dir(0.95, 0.5), dir(0.62, 0.42), dir(0.5, 0.4)];
    if (hold === "string") return [dir(1.05, 0.2), dir(0.75, 0.05), dir(0.45, 0)];
    if (hold === "fist") return [dir(1.02, 0.05), dir(0.62, -0.25), dir(-0.1, -0.3)];
    const p = at[3].clone(), first = dir(1.22, 0.05), long = [at[4].distanceTo(at[3]), at[5].distanceTo(at[4]), tips[0]];
    out.push(first);
    p.addScaledVector(first, long[0]);
    for (let n = 1; n < 3; n++) {
      const near = r + this.thumb, far = n < 2 ? Math.hypot(near, long[n] / 2) : near;
      const dx = (centre.x - p.x) * sign, dz = centre.z - Math.tan(lean) * p.y - p.z, d = Math.hypot(dx, dz);
      const angle = Math.atan2(-dx, -dz) + Math.acos(clamp((d * d + long[n] * long[n] - far * far) / (2 * d * long[n]), -1, 1));
      const rise = Math.asin(clamp((0.027 * s - p.y) / long[n], -0.4, 0.4));
      out.push(dir(angle, rise));
      p.addScaledVector(out[n], long[n]);
    }
    return out;
  }

  /** what the hand is doing, and how its finger joints are turned */
  holding: Hold = "open";
  get joints() { return this.now!; }

  /** Go some of the way to a hold; all of it the first time. */
  close(hold: Hold, bow: boolean, k: number) {
    this.holding = hold;
    const to = this.pose(hold, bow);
    const now = (this.now ??= { q: to.q.map((q) => q.clone()), turn: to.turn.clone(), centre: to.centre.clone(), place: to.place.clone(), axis: to.axis.clone(), free: to.free });
    now.q.forEach((q, i) => q.slerp(to.q[i], k));
    now.turn.slerp(to.turn, k);
    now.centre.lerp(to.centre, k);
    now.place.lerp(to.place, k);
    now.axis.lerp(to.axis, k).normalize();
    now.free += (to.free - now.free) * k;
  }

  /**
   * Lay the bones: the hand where its group is, and behind it the arm to a shoulder that is out of sight. A hand turns about
   * what it holds as far as that straightens the wrist; what is left over the wrist bends, up to its limit.
   */
  reach(group: THREE.Object3D, shoulder: THREE.Vector3) {
    const { at, bind, bones, sign } = this, { q, centre, place, axis, free } = this.now!, G = group.quaternion;
    const long = at[1].distanceTo(at[2]), upper = at[0].clone().sub(at[1]), length = upper.length();
    const turn = this.now!.turn.clone(), wrist = new THREE.Vector3(), elbow = new THREE.Vector3(), own = new THREE.Vector3(), dir = new THREE.Vector3(), hand = new THREE.Quaternion(), seat = new THREE.Vector3();
    const put = (p: THREE.Vector3) => p.applyQuaternion(turn).add(seat).applyQuaternion(G).add(group.position);
    for (let go = 0; go < 2; go++) {
      hand.copy(G).multiply(turn);
      seat.copy(centre).applyQuaternion(turn).negate().add(place);
      put(wrist.copy(at[2]));
      own.copy(at[1]).sub(at[2]).normalize().applyQuaternion(hand);
      // the elbow hangs down and outwards of the line from hand to shoulder
      const line = dir.copy(shoulder).sub(wrist), far = clamp(line.length(), Math.abs(long - length) + 0.01, long + length - 0.004), along = (long * long - length * length + far * far) / (2 * far);
      line.normalize();
      const pole = _v.set(TUNE.pole[0] * sign, TUNE.pole[1], TUNE.pole[2]).projectOnPlane(line).normalize();
      elbow.copy(wrist).addScaledVector(line, along).addScaledVector(pole, Math.sqrt(Math.max(0, long * long - along * along)));
      dir.copy(elbow).sub(wrist).normalize();
      if (go) break;
      // an empty hand goes along with its arm
      const over = own.angleTo(dir) - TUNE.bend;
      if (over > 0 && free < 1) {
        _q.identity().slerp(_r.setFromUnitVectors(own, dir), over / (over + TUNE.bend) * (1 - free));
        turn.premultiply(_r.copy(G).invert().multiply(_q).multiply(G));
      }
      const a = _v.copy(axis).applyQuaternion(G), from = _w.copy(own).projectOnPlane(a), to = seat.copy(dir).projectOnPlane(a);
      const swing = Math.atan2(_cross.crossVectors(from, to).dot(a), from.dot(to)) * free;
      turn.premultiply(_q.setFromAxisAngle(axis, clamp(swing, -TUNE.swivel, TUNE.swivel)));
    }
    // held fast, the hand cannot follow: the forearm does, but its elbow never comes above the hand and into view
    const bend = own.angleTo(dir);
    if (bend > TUNE.bend) {
      _q.identity().slerp(_r.setFromUnitVectors(own, dir), TUNE.bend / bend);
      dir.copy(own).applyQuaternion(_q);
      if (dir.y > -0.25) dir.setY(-0.25).normalize();
    }
    bones[2].matrixWorld.compose(wrist, _r.copy(hand).multiply(bind), ONE);
    for (let f = 0; f < 5; f++) {
      const j = 3 + f * 3, p = put(at[j].clone());
      for (let n = 0; n < 3; n++) {
        if (n) p.add(_v.copy(at[j + n]).sub(at[j + n - 1]).applyQuaternion(_r));
        _r.copy(hand).multiply(q[f * 3 + n]);
        bones[j + n].matrixWorld.compose(p, _q.copy(_r).multiply(bind), ONE);
      }
    }
    const turned = new THREE.Quaternion().setFromUnitVectors(own, dir).multiply(hand);
    elbow.copy(wrist).addScaledVector(dir, long);
    bones[1].matrixWorld.compose(elbow, _r.copy(turned).multiply(bind), ONE);
    // the upper arm goes on from the elbow, drawn out where the shoulder would have to be further off than an arm is long
    const line = upper.divideScalar(length), to = dir.copy(shoulder).sub(elbow), s = Math.max(1, to.length() / length) - 1;
    const arm = new THREE.Quaternion().setFromUnitVectors(_v.copy(line).applyQuaternion(turned), to.normalize()).multiply(turned);
    _m.set(1 + s * line.x * line.x, s * line.x * line.y, s * line.x * line.z, 0, s * line.y * line.x, 1 + s * line.y * line.y, s * line.y * line.z, 0, s * line.z * line.x, s * line.z * line.y, 1 + s * line.z * line.z, 0, 0, 0, 0, 1);
    bones[0].matrixWorld.makeRotationFromQuaternion(arm).multiply(_m).multiply(_n.makeRotationFromQuaternion(bind)).setPosition(elbow.addScaledVector(to, length * (1 + s)));
    // near the end of the thumb's middle bone
    const from = this.chain(q, 4), on = this.chain(q, 5), thumb = on.clone().sub(from).normalize(), out = new THREE.Vector3(-sign * 0.35, 1, 0.2).projectOnPlane(thumb).normalize();
    this.ring.at.copy(from).lerp(on, 0.82).add(_v.copy(this.core).applyQuaternion(q[1])).applyQuaternion(turn).add(seat);
    this.ring.turn.copy(turn).multiply(_r.setFromRotationMatrix(_m.makeBasis(thumb.clone().cross(out), thumb, out)));
  }
}

/** What crosses the fist: the slices of a held thing `at` these heights above its group's origin, each point looked at once. */
export function hafts(weapon: THREE.Object3D, at: number[]): (Haft | null)[] {
  weapon.updateWorldMatrix(true, true);
  const back = new THREE.Matrix4().copy(weapon.parent!.matrixWorld).invert(), box = at.map(() => new THREE.Box2()), cut = new THREE.Vector2();
  weapon.traverseVisible((o) => {
    const m = o as THREE.Mesh, p = m.isMesh ? m.geometry.getAttribute("position") : null, index = m.geometry?.index;
    if (!p) return;
    _n.multiplyMatrices(back, m.matrixWorld);
    const to = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) _v.fromBufferAttribute(p, i).applyMatrix4(_n).toArray(to, i * 3);
    for (let t = 0, n = index ? index.count : p.count; t < n; t++) {
      const next = t % 3 === 2 ? t - 2 : t + 1, a = (index ? index.getX(t) : t) * 3, b = (index ? index.getX(next) : next) * 3, y = to[a + 1], end = to[b + 1];
      if (y !== end) at.forEach((h, i) => {
        const k = (h - y) / (end - y);
        if (k > 0 && k < 1) box[i].expandByPoint(cut.set(to[a] + (to[b] - to[a]) * k, to[a + 2] + (to[b + 2] - to[a + 2]) * k));
      });
    }
  });
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(weapon.quaternion), lean = Math.atan2(-up.z, up.y), size = new THREE.Vector2();
  return box.map((b) => {
    if (b.isEmpty()) return null;
    const { x, y } = b.getSize(size), middle = b.getCenter(cut);
    return { x: middle.x, z: middle.y, r: clamp((x + y) / 4, 0.012, 0.055), wide: Math.max(x, y), lean };
  });
}
/** Where a second hand may go, nearest first; on a greatsword, whose blade is above, it goes below the first. */
const ABOVE = [0.13, 0.16, 0.2, 0.24, 0.28], BELOW = [-0.09, -0.1], TWO = ["greatsword", "spear", "staff", "pick", "axe", "mace"];

/**
 * How a thing is held: its haft in the first hand, and where a second takes hold, `h` metres above the first. No second for
 * what one hand wields: axes and maces are for two from the length of an arm and a half.
 */
export function gripsOf(weapon: THREE.Object3D, family: Family): { first: Haft | null; two: (Haft & { h: number }) | null } {
  let tries = TWO.includes(family) ? family === "greatsword" ? BELOW : ABOVE : [];
  if (family === "axe" || family === "mace") {
    const s = new THREE.Box3().setFromObject(weapon.children[0]).getSize(_v);
    if (Math.max(s.x, s.y, s.z) < 0.9) tries = [];
  }
  // each place is felt over the breadth of a hand: many a haft swells towards its end
  const at = [0, ...tries].flatMap((h) => [h, h + 0.03, h - 0.03, h + 0.07]), cut = hafts(weapon, at);
  const felt = (i: number): Haft | null => {
    const h = cut[i], end = (e: Haft | null) => clamp(e?.r ?? h!.r, h!.r * 0.8, h!.r * 1.5);
    return h && { ...h, ends: [end(cut[i + 1]), end(cut[i + 2])] };
  };
  const first = felt(0);
  let two: ReturnType<typeof gripsOf>["two"] = null;
  // as far off as there is haft all the way, for the hand slides along it, and not head
  const slim = (h: Haft | null) => !!h && h.r < Math.max(0.032, first!.r * 1.25);
  for (let i = 4; first && i < at.length && [0, 2, 3].every((n) => slim(cut[i + n])); i += 4) two = { ...felt(i)!, h: at[i] };
  return { first, two };
}
const _cross = new THREE.Vector3();

/** The first shield (MESHY-18), by the name Game.ts gives it. */
export const ROUND = "shared_shield_round_wood";
let planks: THREE.Mesh | null = null;
/**
 * The back of the first shield, for the one who carries it: its own is a torn plate, half a metre from the eye. Planks over it,
 * two battens, and between them the bar the fist is on. Hangs the shield that much further from the hand.
 */
function backed(board: THREE.Object3D) {
  // whoever changes what they wear gets new hands, and the shield stays in them
  if (board.getObjectByName("shield-back")) return;
  board.position.z -= 0.025;
  board.updateMatrix();
  if (!planks) {
    const at = _v.set(0, 0, 0).applyMatrix4(_m.copy(board.matrix).invert()), [gx, gy, gz] = [at.x, at.y, at.z], R = 0.21, BACK = -0.0525, pos: number[] = [], tint: number[] = [];
    const face = (hex: number, k: number, ...p: number[][]) => {
      const c = new THREE.Color(hex).multiplyScalar(k);
      for (let i = 2; i < p.length; i++) for (const q of [p[0], p[i - 1], p[i]]) { pos.push(q[0], q[1], q[2]); tint.push(c.r, c.g, c.b); }
    };
    // a bar along y or a batten along x, seen from behind: its back and its four sides
    const bar = (hex: number, x0: number, x1: number, y0: number, y1: number, near: number, far: number) => {
      const a = [x0, y0], b = [x0, y1], c = [x1, y1], d = [x1, y0], n = ([x, y]: number[]) => [x, y, near], f = ([x, y]: number[]) => [x, y, far];
      face(hex, 1, n(a), n(b), n(c), n(d));
      for (const [p, q] of [[a, b], [b, c], [c, d], [d, a]]) face(hex, 0.7, n(q), n(p), f(p), f(q));
    };
    const high = (x: number) => Math.sqrt(Math.max(0, R * R - x * x)), odd = (i: number) => { const s = Math.sin(i * 12.9898) * 43758.5453; return s - Math.floor(s); };
    for (let i = 0; i < 36; i++) {
      // six planks of six grains each, a dark gap after every one
      const x0 = (i / 18 - 1) * R, x1 = x0 + R / 18, gap = i % 6 === 5 ? x1 - 0.003 : x1, k = 0.8 + 0.25 * odd(Math.floor(i / 6)) + 0.22 * (odd(i + 40) - 0.5);
      face(0x7d5b39, k, [x0, -high(x0), BACK], [x0, high(x0), BACK], [gap, high(gap), BACK], [gap, -high(gap), BACK]);
      if (gap < x1) face(0x1d130b, 1, [gap, -high(gap), BACK], [gap, high(gap), BACK], [x1, high(x1), BACK], [x1, -high(x1), BACK]);
    }
    for (let i = 0; i < 28; i++) {
      const [a, b] = [i, i + 1].map((n) => (n / 28) * Math.PI * 2), p = (w: number, z: number) => [Math.cos(w) * R, Math.sin(w) * R, z];
      face(0x4a3320, 1, p(a, BACK), p(b, BACK), p(b, -0.03), p(a, -0.03));
    }
    for (const s of [-1, 1]) {
      const y = gy + s * 0.088;
      bar(0x5f4228, -high(0.13) * 0.96, high(0.13) * 0.96, y - 0.017, y + 0.017, BACK - 0.012, BACK);
      for (const x of [-0.12, 0.12]) bar(0x6d7074, x - 0.006, x + 0.006, y - 0.006, y + 0.006, BACK - 0.0145, BACK);
      bar(0x4b4e53, gx - 0.009, gx + 0.009, y - 0.012, y + 0.012, gz - 0.01, BACK);
    }
    for (let i = 0; i < 8; i++) {
      const [a, b] = [i, i + 1].map((n) => (n / 8) * Math.PI * 2), p = (w: number, y: number) => [gx + Math.cos(w) * 0.015, gy + y, gz + Math.sin(w) * 0.015];
      face(0x3a2416, 1, p(a, -0.088), p(a, 0.088), p(b, 0.088), p(b, -0.088));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(tint, 3));
    g.computeVertexNormals();
    g.userData.owner = "shared";
    planks = new THREE.Mesh(g, surface({ vertexColors: true, roughness: 0.85 }));
    planks.name = "shield-back";
  }
  board.add(planks.clone());
}

type Attr = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
/** Some of the points of an attribute, in memory of their own. */
function take(a: Attr, points: number[]) {
  const woven = a as THREE.InterleavedBufferAttribute, from = a.array, step = woven.isInterleavedBufferAttribute ? woven.data.stride : a.itemSize;
  const out = new (from.constructor as new (n: number) => typeof from)(points.length * step);
  points.forEach((p, i) => { for (let c = 0; c < step; c++) out[i * step + c] = from[p * step + c]; });
  return woven.isInterleavedBufferAttribute ? new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(out, step), a.itemSize, woven.offset, a.normalized) : new THREE.BufferAttribute(out, a.itemSize, a.normalized);
}

/** Both arms in one skeleton and two or three draws. */
export class HandKit {
  readonly root = new THREE.Group();
  /** a place for a ring on the right thumb; hangs on the right hand's group */
  readonly ring = new THREE.Group();
  readonly arms: [Arm, Arm];
  readonly skeleton: THREE.Skeleton;
  private held: THREE.Object3D | null = null;
  private board: THREE.Object3D | null = null;
  private first: Haft | null = null;
  private two: ReturnType<typeof gripsOf>["two"] = null;
  /** where the left hand is: its own group, or on the haft beside the right */
  private hand = new THREE.Object3D();
  private onHaft = 0;
  private off = new THREE.Vector3();

  constructor(all: Fetched, look: Partial<Look>) {
    const { plan, body: { frame, body }, worn } = all, lie = pointsOf(all);
    this.arms = SIDES.map((S) => new Arm(frame, S)) as [Arm, Arm];
    const old = SIDES.flatMap((S) => JOINTS.map((n) => frame.names.indexOf(S + n)));
    this.skeleton = new THREE.Skeleton(this.arms.flatMap((a) => a.bones), old.map((i) => frame.inverses[i].clone()));
    const show = armCut(plan), colours = tints(look);
    const flesh: { joint: number; p: THREE.Vector3 }[][] = [[], []], unit = Math.cbrt(Math.abs(frame.inverses[0].determinant()));
    // a shirt inside a suit's sleeve lies closer still than in the world, where no arm is stretched and bent as these are
    const inside = new Set([BODY.sleeve, BODY.cuffed].filter((n) => show.suits.some((s) => s.includes(n))) as number[]);
    const piece = (p: Points, at: Int16Array, sections: number[], tinted: boolean) => {
      const on = new Set(sections), to = new Map<number, number>(), points: number[] = [], index: number[] = [];
      for (let t = 0; t < p.index.length; t += 3) if (on.has(p.section[p.index[t]])) for (let c = 0; c < 3; c++) {
        const i = p.index[t + c];
        if (!to.has(i)) { to.set(i, points.length); points.push(i); }
        index.push(to.get(i)!);
      }
      if (!index.length) return;
      const g = new THREE.BufferGeometry(), place = new Int16Array(points.length * 4);
      points.forEach((i, n) => {
        for (let c = 0; c < 3; c++) place[n * 4 + c] = at[i * 4 + c];
        if (tinted && inside.has(p.section[i])) this.arms[place[n * 4] < 0 ? 1 : 0].thin(place, n * 4, unit, 0.75);
      });
      g.setAttribute("position", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(place, 4), 3, 0, false));
      for (const k in p.shared) g.setAttribute(k, take(p.shared[k], points));
      if (tinted) g.setAttribute("color", new THREE.BufferAttribute(Float32Array.from(points.flatMap((i) => colours[p.section[i]]?.toArray() ?? [1, 1, 1])), 3));
      // joints beyond the shoulder hold still here: what hangs on them goes with the upper arm
      const joints = g.attributes.skinIndex.array, weights = g.attributes.skinWeight.array, main: number[] = [];
      points.forEach((_, n) => {
        const side = place[n * 4] < 0 ? 1 : 0;
        let most = 0;
        for (let c = 0; c < 4; c++) {
          joints[n * 4 + c] = Math.max(side * N, old.indexOf(joints[n * 4 + c]));
          if (weights[n * 4 + c] > weights[n * 4 + most]) most = c;
        }
        main.push(joints[n * 4 + most] - side * N);
      });
      // the light hands have a dozen corners on a finger: not enough to tell how thick it is, so every triangle is dotted, 4 mm apart
      const at3 = [0, 1, 2].map(() => new THREE.Vector3());
      for (let t = 0; t < index.length; t += 3) {
        const c = [index[t], index[t + 1], index[t + 2]], of = p.section[points[c[0]]], side = place[c[0] * 4] < 0 ? 1 : 0;
        if (of !== BODY.hand && of !== 21) continue;
        const [a, b, d] = c.map((n, k) => this.arms[side].local(at3[k].fromArray(place, n * 4).multiplyScalar(unit)));
        const n = Math.max(1, Math.round(Math.sqrt(_v.copy(b).sub(a).cross(_w.copy(d).sub(a)).length() / 2) / 0.004));
        for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) {
          const k = n - i - j;
          flesh[side].push({ joint: main[c[k >= i && k >= j ? 0 : i >= j ? 1 : 2]], p: a.clone().multiplyScalar(k / n).addScaledVector(b, i / n).addScaledVector(d, j / n) });
        }
      }
      g.setIndex(index);
      // a copy of the material too: the light is another here, and one material in both scenes would be set up twice a frame
      const material = p.material.clone();
      material.onBeforeCompile = p.material.onBeforeCompile;
      material.customProgramCacheKey = p.material.customProgramCacheKey;
      const mesh = new THREE.SkinnedMesh(g, material);
      mesh.name = "own-hands:" + p.name;
      mesh.frustumCulled = false;
      mesh.boundingSphere = new THREE.Sphere();
      mesh.bind(this.skeleton, new THREE.Matrix4());
      this.root.add(mesh);
    };
    piece(body, lie.body, show.body, true);
    worn.forEach((s, i) => piece(s, lie.worn[i], show.suits[i], false));
    this.arms.forEach((a, i) => a.measure(flesh[i]));
    this.root.name = "own-hands";
  }

  /**
   * Once the groups are where they will be drawn. `drawn`: an arrow is on the string. `reach`: how far the left hand is out to
   * take something. `k`: how much of the way the fingers go this frame.
   */
  pose(left: THREE.Object3D, right: THREE.Object3D, weapon: THREE.Object3D, shield: THREE.Object3D, family: Family, drawn: boolean, reach: number, camera: THREE.PerspectiveCamera, k: number) {
    const held = weapon.children[0] ?? null, bow = !!held && weapon.parent === left, fists = family === "fists", [l, r] = this.arms;
    if (held !== this.held) {
      this.held = held;
      ({ first: this.first, two: this.two } = held ? gripsOf(weapon, family) : { first: null, two: null });
      if (this.first) (bow ? l : r).hold(this.first);
      if (this.two) l.hold(this.two);
    }
    const board = shield.children[0] ?? null;
    if (board !== this.board) {
      this.board = board;
      if (board?.name === ROUND) backed(board);
    }
    const guarded = shield.visible && !!board, two = guarded ? null : this.two;
    const [x, y, z] = TUNE.shoulder, drop = TUNE.drop * camera.position.z / 0.38, off = this.off, { hand } = this;
    this.onHaft += ((two && reach < 0.1 ? 1 : 0) - this.onHaft) * k;
    hand.position.copy(left.position);
    hand.quaternion.copy(left.quaternion);
    off.set(-x, y - drop, z);
    if (two && this.first) {
      const on = (h: number) => _w.set(0, h, 0).applyQuaternion(right.quaternion).add(right.position), far = on(two.h).distanceTo(off) - TUNE.span;
      // the front hand slides back along the haft as a blow goes out, the way a spear is thrust
      const h = two.h > 0 ? Math.max(TUNE.near, two.h - Math.max(0, far)) : two.h, t = h / two.h;
      l.seat(this.first.x + (two.x - this.first.x) * t, this.first.z + (two.z - this.first.z) * t);
      hand.position.lerp(on(h), this.onHaft);
      hand.quaternion.slerp(right.quaternion, this.onHaft);
    }
    l.close(bow || two && reach < 0.1 ? "haft" : guarded || fists ? "fist" : "open", bow, k);
    r.close(held && !bow ? "haft" : bow && drawn ? "string" : fists ? "fist" : "open", false, k);
    l.reach(hand, off);
    r.reach(right, off.setX(x));
    this.ring.position.copy(r.ring.at);
    this.ring.quaternion.copy(r.ring.turn);
    this.ring.scale.setScalar(r.girth / 0.0115);
  }

  dispose() {
    for (const m of this.root.children as THREE.SkinnedMesh<THREE.BufferGeometry, THREE.Material>[]) { m.geometry.dispose(); m.material.dispose(); }
    this.skeleton.dispose();
    this.root.clear();
    this.root.removeFromParent();
    this.ring.removeFromParent();
  }
}

/** The arms of the person `look` describes, wearing `code` (play/wardrobe.ts). Rejects if a file does not arrive. */
export const handKit = async (look: Partial<Look>, code: string, light: boolean) => new HandKit(await fetchPerson(look, code, light), look);
