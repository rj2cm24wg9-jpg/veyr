import { Object3D, Quaternion, Vector3, type Material, type SkinnedMesh } from "three";

/**
 * Men at their ease by the bandits' fire turn to it and hold out their hands. Looks only: this never asks a bandit what
 * he is doing or tells him anything. It watches the bodies in the zone, and when one has stood quietly near the fire for
 * a while it lays a pose over his own as the picture is drawn, and lifts it again before he next moves. So every player
 * sees it, whoever's machine runs the foes, and nothing is sent.
 */
const NEAR = 6.6; // hands out
const TURN = 9.5; // he only looks round
const FOE = 13.5; // a bandit notices a player at 13 m
const OUTLAWS = new Set(["ragged", "cutthroat", "packman", "bandit"]); // the bodies' own material names

interface Man {
  group: Object3D;
  outlaw: boolean;
  arms: { side: number; upper: Object3D; fore: Object3D; hand: Object3D }[];
  spine: Object3D | null;
  hips: Object3D | null;
  /** seconds he has been quiet, and how far into the pose he is */
  calm: number;
  warm: number;
  at: Vector3;
  hands: Vector3[];
  /** his own pose, put back before he next moves */
  kept: { bone: Object3D; q: Quaternion }[];
  yaw: number;
}

const _a = new Vector3(), _b = new Vector3(), _q = new Quaternion(), _p = new Quaternion(), _id = new Quaternion(), _w = new Quaternion();

const materials = (s: SkinnedMesh) => (Array.isArray(s.material) ? s.material : [s.material]) as Material[];
const isOutlaw = (s: SkinnedMesh) => materials(s).some((m) => OUTLAWS.has(m.name));

function study(group: Object3D): Man | null {
  // a foe keeps the stand-in he wore while his body loaded, hidden and with bones of its own: look past it
  const skins: SkinnedMesh[] = [];
  group.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) skins.push(o as SkinnedMesh); });
  const s = skins.find(isOutlaw) ?? skins[0];
  if (!s) return null;
  const bone = (end: string) => s.skeleton.bones.find((b) => b.name.endsWith(end)) ?? null;
  const arms: Man["arms"] = [];
  for (const [side, n] of [[1, "Left"], [-1, "Right"]] as const) {
    const upper = bone(n + "Arm"), fore = bone(n + "ForeArm"), hand = bone(n + "Hand");
    if (upper && fore && hand) arms.push({ side, upper, fore, hand });
  }
  return {
    group, arms, outlaw: arms.length === 2 && isOutlaw(s), spine: bone("Spine1"), hips: bone("Hips"),
    calm: 0, warm: 0, at: group.position.clone(), hands: arms.map(() => new Vector3()), kept: [], yaw: 0,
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

export class FireWarmth extends Object3D {
  private men = new Map<Object3D, Man>();
  private look = 0;
  private dt = 0;
  private t = 0;

  private readonly fire: Vector3;

  constructor(fire: Vector3) {
    super();
    this.fire = fire;
    this.name = "bandit-fire-warmth";
  }

  /** How many are warming themselves now, for the tests. */
  get warming() {
    return [...this.men.values()].filter((m) => m.warm > 0.5).length;
  }

  /** Before the foes move: everyone gets his own pose back. */
  tend(root: Object3D, dt: number, t: number) {
    for (const m of this.men.values()) {
      if (!m.kept.length) continue;
      for (const { bone, q } of m.kept) bone.quaternion.copy(q);
      m.group.rotation.y = m.yaw;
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
    }
    for (const g of this.men.keys()) if (!seen.has(g)) this.men.delete(g);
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
      for (const m of this.men.values()) if (m.outlaw) this.pose(m, dt);
    }
    super.updateMatrixWorld(force);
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
    let company = false;
    for (const o of this.men.values()) if (!o.outlaw && o.group.position.distanceTo(g.position) < FOE) company = true;
    const want = !company && m.calm > 0.5 ? 1 : 0;
    m.warm += (want - m.warm) * (1 - Math.exp(-dt * (want ? 2.4 : 9)));
    if (m.warm < 0.01) return;

    const k = m.warm * m.warm * (3 - 2 * m.warm);
    m.yaw = g.rotation.y;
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
const _dir = new Vector3();
