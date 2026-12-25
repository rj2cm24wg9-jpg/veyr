import { Object3D, Quaternion, Vector3, type Bone, type Material, type SkinnedMesh } from "three";

/**
 * Men at their ease by the bandits' fire turn to it and hold out their hands. Looks only: this never asks a bandit what
 * he is doing or tells him anything. It watches the bodies in the zone, and when one has stood quietly near the fire for
 * a while it lays a pose over his own as the picture is drawn, and lifts it again before he next moves. So every player
 * sees it, whoever's machine runs the foes, and nothing is sent.
 *
 * One of them has the spit to turn. He strolls about like the rest, as far as the game knows; but while nobody is near
 * enough to loose an arrow at him or lock on to him he is drawn on the log at the crank. When somebody comes within RISE
 * he gets up and is back where he truly stands long before a blow could be aimed at the wrong place.
 */
const NEAR = 6.6; // hands out
const TURN = 9.5; // he only looks round
const FOE = 13.5; // a bandit notices a player at 13 m
/** Further than any bow or bolt carries (17 m) and than a lock holds (20 m). */
export const RISE = 24;
const HAUNT = 4.4; // a man at his ease stays within 4 m of where he belongs, and nobody else in the camp comes so near it
const OUTLAWS = new Set(["ragged", "cutthroat", "packman", "bandit"]); // the bodies' own material names

/** The turner's place: on the ground at `at`, facing `yaw`, right hand on `hand` (which moves), for the man who belongs at `home`. */
export interface Seat { at: Vector3; yaw: number; hand: Vector3; home: Vector3 }

/** A place for a player: a body on exactly this spot, turned exactly this way, is drawn sitting there (bandit-rest.ts). */
export interface Place { at: Vector3; yaw: number }

interface Man {
  group: Object3D;
  outlaw: boolean;
  arms: { side: number; upper: Object3D; fore: Object3D; hand: Object3D }[];
  spine: Object3D | null;
  hips: Object3D | null;
  legs: { side: number; thigh: Object3D; shin: Object3D; foot: Object3D }[];
  /** what he carries, laid by while he sits */
  held: Object3D[];
  /** seconds he has been quiet, and how far into the pose he is */
  calm: number;
  warm: number;
  /** a player on the log: how far down, and what is out of his hands while he sits */
  sat: number;
  /** called by the bell: how far he has turned out to it, and how much of that is his feet's to give */
  heed: number;
  turn: number;
  laid: Object3D[];
  at: Vector3;
  hands: Vector3[];
  /** his own pose, and the one he was drawn in */
  kept: { bone: Object3D; q: Quaternion; p?: Vector3; drawn?: { q: Quaternion; p: Vector3 } }[];
  drawn: { yaw: number; at: Vector3 };
  yaw: number;
  truly: Vector3;
}

const _a = new Vector3(), _b = new Vector3(), _q = new Quaternion(), _p = new Quaternion(), _id = new Quaternion(), _w = new Quaternion();

const materials = (s: SkinnedMesh) => (Array.isArray(s.material) ? s.material : [s.material]) as Material[];
const isOutlaw = (s: SkinnedMesh) => materials(s).some((m) => OUTLAWS.has(m.name));

function study(group: Object3D): Man | null {
  // a foe keeps the stand-in he wore while his body loaded, hidden and with bones of its own: look past it
  const skins: SkinnedMesh[] = [];
  group.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) skins.push(o as SkinnedMesh); });
  const s = skins.find(isOutlaw) ?? skins.find((k) => k.skeleton.bones.some((b) => b.name.endsWith("LeftUpLeg"))) ?? skins[0];
  if (!s) return null;
  const bone = (end: string) => s.skeleton.bones.find((b) => b.name.endsWith(end)) ?? null;
  const arms: Man["arms"] = [];
  for (const [side, n] of [[1, "Left"], [-1, "Right"]] as const) {
    const upper = bone(n + "Arm"), fore = bone(n + "ForeArm"), hand = bone(n + "Hand");
    if (upper && fore && hand) arms.push({ side, upper, fore, hand });
  }
  const legs: Man["legs"] = [];
  for (const [side, n] of [[1, "Left"], [-1, "Right"]] as const) {
    const thigh = bone(n + "UpLeg"), shin = bone(n + "Leg"), foot = bone(n + "Foot");
    if (thigh && shin && foot) legs.push({ side, thigh, shin, foot });
  }
  const held: Object3D[] = [];
  for (const { hand } of arms) hand.traverse((o) => { if ((o as SkinnedMesh).isMesh && !(o as SkinnedMesh).isSkinnedMesh && o.visible) held.push(o); });
  return {
    legs, held, truly: new Vector3(), group, arms, outlaw: arms.length === 2 && isOutlaw(s), spine: bone("Spine1"), hips: bone("Hips"),
    calm: 0, warm: 0, sat: 0, heed: 0, turn: 0, laid: [], at: group.position.clone(), hands: arms.map(() => new Vector3()), kept: [], drawn: { yaw: 0, at: new Vector3() }, yaw: 0,
  };
}

/** Swings `bone` so that `tip` lies along `dir` (world), `k` of the way there. World matrices must be up to date. */
function aim(bone: Object3D, tip: Object3D, dir: Vector3, k: number) {
  _a.setFromMatrixPosition(tip.matrixWorld).sub(_b.setFromMatrixPosition(bone.matrixWorld)).normalize();
  _q.setFromUnitVectors(_a, dir);
  _q.copy(_w.copy(_id).slerp(_q, k));
  bone.parent!.getWorldQuaternion(_p);
  bone.quaternion.premultiply(_p).premultiply(_q).premultiply(_p.invert());
  bone.updateWorldMatrix(false, true);
}

/** Puts a hand on `to`, or as near as the arm will go, the elbow falling towards `bend`. */
function reach({ upper, fore, hand }: Man["arms"][number], to: Vector3, bend: Vector3, k: number) {
  const s = new Vector3().setFromMatrixPosition(upper.matrixWorld), e = new Vector3().setFromMatrixPosition(fore.matrixWorld);
  const a = s.distanceTo(e), b = e.distanceTo(_a.setFromMatrixPosition(hand.matrixWorld)), along = new Vector3().copy(to).sub(s);
  const d = Math.min(Math.max(along.length(), Math.abs(a - b) + 0.01), (a + b) * 0.995);
  along.normalize();
  const x = (a * a - b * b + d * d) / (2 * d), off = Math.sqrt(Math.max(0, a * a - x * x));
  const side = bend.clone().addScaledVector(along, -bend.dot(along)).normalize();
  const elbow = s.clone().addScaledVector(along, x).addScaledVector(side, off);
  aim(upper, fore, elbow.sub(s).normalize(), k);
  aim(fore, hand, _to.copy(s).addScaledVector(along, d).sub(_b.setFromMatrixPosition(fore.matrixWorld)).normalize().clone(), k);
}

export class FireWarmth extends Object3D {
  private men = new Map<Object3D, Man>();
  /** every bandit whose own body has been seen here, up or fallen, near or since led away */
  private met = new Set<Object3D>();
  private look = 0;
  private dt = 0;
  private t = 0;
  private readonly fire: Vector3;
  private readonly seat: Seat | null;
  private readonly places: Place[];
  /** whose turn at the spit it is, how far he is from his true place to the log, and how far down on it */
  private cook: Object3D | null = null;
  private over = 0;
  /** a bell somebody rang, how long ago, and for how long it is heeded */
  private heard: Vector3 | null = null;
  private call: { at: Vector3; ago: number; last: number } | null = null;
  private down = 0;

  constructor(fire: Vector3, seat: Seat | null = null, places: Place[] = []) {
    super();
    this.fire = fire;
    this.seat = seat;
    this.places = places;
    this.name = "bandit-fire-warmth";
  }

  /** How many stand looking out to the bell, for the tests. */
  get heeding() {
    return [...this.men.values()].filter((m) => m.heed > 0.5).length;
  }

  /** How many are warming themselves now, for the tests. */
  get warming() {
    return [...this.men.values()].filter((m) => m.warm > 0.5).length;
  }

  /** Whether somebody is on the log, for the tests. */
  get seated() {
    return this.down > 0.95;
  }

  /** How many of the camp's bandits are known by their own bodies. Until a body loads its owner cannot be told from anybody else. */
  get known() {
    for (const g of this.met) if (g.parent !== this.parent) this.met.delete(g);
    return this.met.size;
  }

  /** Whether a bandit is on his feet within `r` of a place. Ask between `tend` and the drawing, while they stand where they truly are. */
  foe(at: Vector3, r: number) {
    for (const m of this.men.values()) {
      if (!m.outlaw || !m.hips || Math.hypot(m.group.position.x - at.x, m.group.position.z - at.z) > r) continue;
      m.group.updateWorldMatrix(true, true);
      if (m.group.worldToLocal(_a.setFromMatrixPosition(m.hips.matrixWorld)).y > 0.55) return true;
    }
    return false;
  }

  /**
   * Everyone gets his own pose back. The foes have moved already this frame, so only what is still as it was drawn goes
   * back: an animation writes a bone only when its value changes, and what it did write (a fall, say) stands.
   */
  tend(root: Object3D, dt: number, t: number) {
    for (const m of this.men.values()) {
      for (const o of m.laid) o.visible = true;
      m.laid.length = 0;
      if (!m.kept.length) continue;
      for (const { bone, q, p, drawn } of m.kept) {
        if (!drawn || bone.quaternion.equals(drawn.q)) bone.quaternion.copy(q);
        if (p && (!drawn || bone.position.equals(drawn.p))) bone.position.copy(p);
      }
      // a player's body is only ever posed, never moved, and has already been put where it goes this frame
      if (m.outlaw) {
        if (m.group.rotation.y === m.drawn.yaw) m.group.rotation.y = m.yaw;
        if (m.group.position.equals(m.drawn.at)) m.group.position.copy(m.truly);
      }
      m.kept.length = 0;
    }
    this.dt = dt;
    this.t = t;
    if ((this.look -= dt) > 0) return;
    this.look = 0.5;
    // who is about: a body may load, or be swapped, long after its foe came into the world
    const seen = new Set<Object3D>();
    for (const g of root.children) {
      if (g === this || Math.hypot(g.position.x - this.fire.x, g.position.z - this.fire.z) > 40) continue;
      const known = this.men.get(g);
      const man = known?.arms[0]?.upper.parent && this.holds(g, known.arms[0].upper) ? known : study(g);
      if (!man) continue;
      this.men.set(g, man);
      seen.add(g);
      if (man.outlaw) this.met.add(g);
    }
    for (const g of this.men.keys()) if (!seen.has(g)) this.men.delete(g);
    if (this.cook && this.men.has(this.cook)) return;
    this.cook = null;
    this.over = this.down = 0;
    // always the same man, and so the same for every player: not whoever's body happens to load first
    if (this.seat) for (const m of this.men.values()) if (m.outlaw && m.legs.length === 2 && this.athome(m.group.position)) this.cook = m.group;
  }

  /** The toll bell has gone at `at`: for `last` seconds whoever is not already busy looks out that way, his blade up. */
  hear(at: Vector3, last: number) {
    this.call = { at: at.clone(), ago: 0, last };
  }

  /** Whoever rang has gone: they need look no longer. */
  hush() {
    this.call = null;
  }

  private athome(p: Vector3) {
    return Math.hypot(p.x - this.seat!.home.x, p.z - this.seat!.home.z) < HAUNT;
  }

  private holds(g: Object3D, o: Object3D | null) {
    while (o && o !== g) o = o.parent;
    return o === g;
  }

  /** As the picture is drawn: after every foe has moved and posed. Once a frame, however many times it is drawn. */
  override updateMatrixWorld(force?: boolean) {
    if (this.dt > 0) {
      const dt = this.dt;
      this.dt = 0;
      if (this.call && (this.call.ago += dt) > this.call.last) this.call = null;
      for (const m of this.men.values()) {
        if (!m.outlaw) this.rest(m, dt);
        else if (!(m.group === this.cook && this.tendSpit(m, dt)) && !this.heeds(m, dt)) this.pose(m, dt);
        for (const k of m.kept) k.drawn = { q: k.bone.quaternion.clone(), p: k.bone.position.clone() };
        m.drawn.yaw = m.group.rotation.y;
        m.drawn.at.copy(m.group.position);
      }
    }
    super.updateMatrixWorld(force);
  }

  /** The cook: true while he is at the spit or on his way there or back, so that nothing else poses him. */
  private tendSpit(m: Man, dt: number): boolean {
    const g = m.group, seat = this.seat!, far = g.position.distanceTo(seat.at);
    if (!m.hips) return false;
    g.updateWorldMatrix(true, true);
    const fell = g.worldToLocal(_a.setFromMatrixPosition(m.hips.matrixWorld)).y < 0.55;
    let watched = false, near = false;
    for (const o of this.men.values()) if (!o.outlaw) {
      watched = true;
      if (Math.min(o.group.position.distanceTo(g.position), o.group.position.distanceTo(seat.at)) < RISE) near = true;
    }
    const sit = !near && !fell && !this.call && this.athome(g.position);
    if (fell) this.over = this.down = 0; // where he falls is where he is
    else if (!watched) this.over = this.down = sit ? 1 : 0; // nobody to see him get there
    else if (sit) {
      if (this.over < 1) this.over = Math.min(1, this.over + (dt * 1.5) / Math.max(0.5, far));
      else this.down = Math.min(1, this.down + dt * 1.3);
    } else if (this.down > 0) this.down = Math.max(0, this.down - dt * 2.6);
    else this.over = Math.max(0, this.over - (dt * 7) / Math.max(0.5, far));
    for (const o of m.held) o.visible = this.down < 0.5;
    if (this.over <= 0) return false;

    m.warm = m.calm = 0;
    m.at.copy(g.position);
    m.truly.copy(g.position);
    m.yaw = g.rotation.y;
    for (const bone of [m.hips, m.spine, ...m.arms.flatMap((a) => [a.upper, a.fore]), ...m.legs.flatMap((l) => [l.thigh, l.shin])])
      if (bone) m.kept.push({ bone, q: bone.quaternion.clone(), p: bone === m.hips ? bone.position.clone() : undefined });

    const low = this.down * this.down * (3 - 2 * this.down), walking = this.over < 1;
    g.position.lerp(seat.at, this.over);
    // on his way he faces where he is going; there, along the pole
    const going = sit ? Math.atan2(seat.at.x - m.truly.x, seat.at.z - m.truly.z) : Math.atan2(m.truly.x - seat.at.x, m.truly.z - seat.at.z);
    g.rotation.y = walking ? going : seat.yaw;
    g.updateWorldMatrix(false, true);
    const fx = Math.sin(g.rotation.y), fz = Math.cos(g.rotation.y);
    const world = (x: number, y: number, z: number) => _dir.set(x * fz + z * fx, y, -x * fx + z * fz).normalize();
    if (low > 0) {
      // his seat on the log, whatever his height
      _a.setFromMatrixPosition(m.hips.matrixWorld);
      _a.y += (seat.at.y + 0.47 - _a.y) * low;
      m.hips.position.copy(m.hips.parent!.worldToLocal(_a));
      m.hips.updateWorldMatrix(false, true);
    }
    const stride = Math.sin(this.t * (sit ? 6 : 11)) * (sit ? 0.45 : 0.75);
    for (const { side, thigh, shin, foot } of m.legs) {
      if (walking) {
        aim(thigh, shin, world(side * 0.05, -1, side * stride), 1);
        aim(shin, foot, world(0, -1, Math.min(0, side * stride) - 0.1), 1);
      } else if (low > 0) {
        aim(thigh, shin, world(side * 0.3, 0.02, 1), low);
        aim(shin, foot, world(side * 0.06, -1, side * 0.16), low);
      }
    }
    if (low > 0) {
      const [left, right] = m.arms;
      if (m.spine) aim(m.spine, left.upper.parent!.parent ?? m.spine, world(0, 1, 0.02), low);
      // the right hand on the crank, the left at rest on his knee
      reach(right, seat.hand, world(-0.75, -0.6, -0.1), low);
      aim(left.upper, left.fore, world(0.25, -0.85, 0.4), low);
      aim(left.fore, left.hand, world(-0.1, -0.35, 1), low);
    }
    g.updateMatrixWorld(true);
    return true;
  }

  /** A player on one of the log's places: hips down on it, knees up, hands out to the fire. */
  private rest(m: Man, dt: number) {
    const g = m.group;
    const place = this.places.find(({ at, yaw }) => Math.hypot(g.position.x - at.x, g.position.z - at.z) < 0.04 && Math.abs(Math.sin((g.rotation.y - yaw) / 2)) < 0.02);
    m.calm = place ? m.calm + dt : 0;
    m.sat = m.calm > 0.1 ? Math.min(1, m.sat + dt * 2) : Math.max(0, m.sat - dt * 5);
    if (m.sat <= 0 || !m.hips || m.arms.length < 2 || m.legs.length < 2 || !g.visible) return;
    const low = m.sat * m.sat * (3 - 2 * m.sat), fx = Math.sin(g.rotation.y), fz = Math.cos(g.rotation.y);
    const world = (x: number, y: number, z: number) => _dir.set(x * fz + z * fx, y, -x * fx + z * fz).normalize();
    g.updateWorldMatrix(true, true);
    const keep = (bone: Object3D | null) => { if (bone) m.kept.push({ bone, q: bone.quaternion.clone(), p: bone.position.clone() }); };
    for (const b of [m.hips, m.spine, ...m.arms.flatMap((a) => [a.upper, a.fore]), ...m.legs.flatMap((l) => [l.thigh, l.shin])]) keep(b);

    _a.setFromMatrixPosition(m.hips.matrixWorld);
    const drop = ((place?.at.y ?? g.position.y) + 0.47 - _a.y) * low;
    _a.y += drop;
    m.hips.position.copy(m.hips.parent!.worldToLocal(_a));
    m.hips.updateWorldMatrix(false, true);
    for (const { side, thigh, shin, foot } of m.legs) {
      aim(thigh, shin, world(side * 0.2, 0.04, 1), low);
      aim(shin, foot, world(side * 0.04, -1, side * 0.14), low);
    }
    if (m.spine) aim(m.spine, m.arms[0].upper.parent!.parent ?? m.spine, world(0, 0.97, 0.2), low);
    for (const { side, upper, fore, hand } of m.arms) {
      const sway = Math.sin(this.t * 0.9 + side) * 0.07;
      aim(upper, fore, world(side * 0.22, -0.75, 0.65), low);
      aim(fore, hand, world(side * -0.12, 0.2 + sway, 1), low);
    }
    // what he carries hangs from other bones than the ones drawn, on the local player: his hands' is laid by, the rest comes down with him
    const lay = (o: Object3D) => { if (low > 0.5) for (const c of o.children) if (c.visible && !(c as Bone).isBone) { c.visible = false; m.laid.push(c); } };
    for (const { hand } of m.arms) lay(hand);
    g.traverse((o) => {
      if (!o.name.startsWith("skin-anchor:") || !o.children.length) return;
      if (o.name.startsWith("skin-anchor:hand")) return lay(o);
      keep(o);
      _a.setFromMatrixPosition(o.matrixWorld);
      _a.y += drop;
      o.position.copy(o.parent!.worldToLocal(_a));
    });
    g.updateMatrixWorld(true);
  }

  private company(g: Object3D) {
    for (const o of this.men.values()) if (!o.outlaw && o.group.position.distanceTo(g.position) < FOE) return true;
    return false;
  }

  /** The bell: true while he stands looking out to it, or is turning back, so that nothing else poses him. */
  private heeds(m: Man, dt: number): boolean {
    const g = m.group, call = this.call;
    // the fire lets go of him first; and not everybody is as quick
    if (m.heed <= 0 && (!call || m.warm >= 0.01 || call.ago < 0.25 + (g.id % 5) * 0.14)) return false;
    if (!m.hips || !g.visible) {
      m.heed = 0;
      return false;
    }
    g.updateWorldMatrix(true, true);
    const up = g.worldToLocal(_a.setFromMatrixPosition(m.hips.matrixWorld)).y > 0.55, busy = this.company(g);
    const still = g.position.distanceTo(m.at) / dt < 0.25;
    m.at.copy(g.position);
    m.calm = m.warm = 0;
    m.heed = up ? Math.min(1, Math.max(0, m.heed + dt * (busy ? -6 : call ? 2.2 : -1.6))) : 0;
    if (m.heed <= 0) return false;
    m.turn = Math.min(1, Math.max(0, m.turn + dt * (still ? 2.4 : -4))); // walking, he goes on the way he was going
    const k = m.heed * m.heed * (3 - 2 * m.heed), at = (this.heard ??= new Vector3());
    if (call) at.copy(call.at);
    m.yaw = g.rotation.y;
    m.truly.copy(g.position);
    for (const bone of [m.spine, m.arms[1].upper, m.arms[1].fore]) if (bone) m.kept.push({ bone, q: bone.quaternion.clone() });
    const to = Math.atan2(at.x - g.position.x, at.z - g.position.z);
    g.rotation.y = m.yaw + Math.atan2(Math.sin(to - m.yaw), Math.cos(to - m.yaw)) * k * m.turn;
    g.updateWorldMatrix(false, true);
    const fx = Math.sin(g.rotation.y), fz = Math.cos(g.rotation.y), shake = Math.sin(this.t * 5 + g.id) * 0.12;
    const world = (x: number, y: number, z: number) => _dir.set(x * fz + z * fx, y, -x * fx + z * fz).normalize();
    // his right arm up, and what is in it over his head
    const { upper, fore, hand } = m.arms[1];
    aim(upper, fore, world(-0.4, 0.9, 0.2), k);
    aim(fore, hand, world(-0.1 + shake, 1, 0.12), k);
    g.updateMatrixWorld(true);
    return true;
  }

  private pose(m: Man, dt: number) {
    const g = m.group, away = Math.hypot(this.fire.x - g.position.x, this.fire.z - g.position.z);
    if (away > TURN || !m.hips) m.warm = m.calm = 0;
    // out of the picture he keeps his place in it, so nobody is caught starting as you look round
    if (away > TURN || !m.hips || !g.visible) return void m.at.copy(g.position);
    g.updateWorldMatrix(true, true);
    // quiet: his feet are still, his hands are still, and he is on them
    let fast = g.position.distanceTo(m.at) / dt / 0.25;
    m.at.copy(g.position);
    m.arms.forEach(({ hand }, i) => {
      g.worldToLocal(_a.setFromMatrixPosition(hand.matrixWorld));
      fast = Math.max(fast, _a.distanceTo(m.hands[i]) / dt / 0.9);
      m.hands[i].copy(_a);
    });
    const up = g.worldToLocal(_a.setFromMatrixPosition(m.hips.matrixWorld)).y > 0.55;
    m.calm = fast < 1 && up ? m.calm + dt : 0;
    // with a player in reach he has other things on his mind (their body may be hidden from their own eyes: count it)
    const want = !this.company(g) && !this.call && m.calm > 0.5 ? 1 : 0;
    m.warm += (want - m.warm) * (1 - Math.exp(-dt * (want ? 2.4 : 9)));
    if (m.warm < 0.01) return;

    const k = m.warm * m.warm * (3 - 2 * m.warm);
    m.yaw = g.rotation.y;
    m.truly.copy(g.position);
    const keep = (bone: Object3D | null) => { if (bone) m.kept.push({ bone, q: bone.quaternion.clone() }); };
    keep(m.spine);
    for (const { upper, fore } of m.arms) { keep(upper); keep(fore); }
    const to = Math.atan2(this.fire.x - g.position.x, this.fire.z - g.position.z), turn = Math.atan2(Math.sin(to - m.yaw), Math.cos(to - m.yaw));
    g.rotation.y = m.yaw + turn * k;
    g.updateWorldMatrix(false, true);
    const out = k * Math.min(1, Math.max(0, (TURN - away) / (TURN - NEAR)));
    if (out < 0.02) return g.updateMatrixWorld(true);
    const fx = Math.sin(g.rotation.y), fz = Math.cos(g.rotation.y);
    // (across to his left, up, ahead) in the world
    const world = (x: number, y: number, z: number) => _dir.set(x * fz + z * fx, y, -x * fx + z * fz).normalize();
    if (m.spine) aim(m.spine, m.arms[0].upper.parent!.parent ?? m.spine, world(0, 0.97, 0.22), out * 0.7);
    const slow = this.t * 0.9 + g.id;
    for (const { side, upper, fore, hand } of m.arms) {
      const sway = Math.sin(slow + side) * 0.09; // one hand and then the other nearer the heat
      aim(upper, fore, world(side * 0.2, -0.42 + sway * 0.5, 0.88), out);
      aim(fore, hand, world(side * -0.08, 0.3 + sway, 1), out);
    }
    g.updateMatrixWorld(true); // the skin follows its body's own matrix as well as the bones
  }
}
const _dir = new Vector3(), _to = new Vector3();
