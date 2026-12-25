import * as THREE from "three";
import { shared } from "./engine/kit.ts";
import { rng } from "./engine/noise.ts";
import { WIND_DIR, gustFront } from "./engine/wind.ts";
import { Shape, type Rgb } from "./shape.ts";
import type { ChopFx, ChopTree } from "./woodcutting.ts";

/** Limbs under the one tree that sheds them: as many as the realm lets its node give. */
export const LIMBS = 3;
/** A gust this strong brings a loose limb down. */
export const SNAP = 0.45;
/** New limbs have their full size with this many seconds left on the realm's wait. */
const RIPE = 8;
/** How high in the crown they hang, and how long one takes to reach the ground and to lie still. */
const HIGH = 3.3, SETTLE = 0.9;
export const DROP = 0.95;
/** The first lands this long after the realm's wait is over: the prompt is redrawn ten times a second, so it is up as the limb touches down. */
export const PROMPT = 0.2;
/** They come down one after another, and a first one is left hanging for whoever walks up this close. */
const APART = 0.55, NEAR = 15;
/** Whoever is within sight has watched the wood this long before a gust brings a limb down, so its coming can be seen: it crosses about 10 m a second. */
export const LEAD = 3;
const SIGHT = 40;
/** The crowns upwind that shed leaves as a gust reaches them: how far out, how far to each side, and how far apart. */
const REACH_UP = 38, ASIDE = 11, CELL = 4, SHED = 0.25;
const TURNED = [0xcf8420, 0xa9501c, 0xb8682a, 0xdca23c] as const;
/** The same leaves seen from an arm's length, in the shade of the tree. */
const LITTER = [0x8a5a22, 0xa87428, 0x74401c] as const;
const HOP = 0.38, REACH = 2.8;
/** Leaves over a spent patch, as the new limbs ripen: straw, old gold, copper. */
const RIPENING = [0xa58c48, 0xc8821f, 0xa9481a] as const;
/** The realm's whole wait (woodcutting.ts REGROW_SECONDS), and how long the last one taken shakes the crown. */
const WAIT = 75, SHOWER = 1.6;
/** New limbs are this much of their size as soon as they show. */
const BUD = 0.32;
/** The heap shakes down for this long when one is pulled out of it. */
const STIR = 0.7;

const BARK: Rgb = [0.72, 0.64, 0.5], SOOT: Rgb = [0.1, 0.075, 0.06], TWIG: Rgb = [0.2, 0.12, 0.075], TORN: Rgb = [0.78, 0.5, 0.24];
const LEAF: readonly Rgb[] = [[0.62, 0.36, 0.06], [0.46, 0.33, 0.07], [0.6, 0.23, 0.05]];

/** A birch limb about 1.7 m long, lying along x: pale banded bark, a torn end, forks, and the last amber leaves, which the wind still stirs. */
export function limbGeo() {
  const s = new Shape(), r = rng(29);
  type P = readonly [number, number, number];
  const tube = (path: readonly P[], from: number, to: number, sides: number, tone: (k: number) => Rgb) => {
    let was = 0;
    path.forEach(([x, y, z], j) => {
      const a = path[Math.max(0, j - 1)], b = path[Math.min(path.length - 1, j + 1)], dx = b[0] - a[0], dz = b[2] - a[2], d = Math.hypot(dx, dz) || 1;
      const w = from + (to - from) * (j / (path.length - 1)), c = tone(j);
      let first = 0;
      for (let i = 0; i < sides; i++) {
        const t = (i / sides) * Math.PI * 2, out = Math.sin(t) * w, k = 0.72 + 0.28 * Math.cos(t);
        const id = s.v(x - (dz / d) * out, y + Math.cos(t) * w, z + (dx / d) * out, [c[0] * k, c[1] * k, c[2] * k]);
        if (!i) first = id;
      }
      if (j) for (let i = 0; i < sides; i++) { const n = (i + 1) % sides; s.quad(was + i, was + n, first + n, first + i); }
      was = first;
    });
  };
  const stem: P[] = [[-0.82, 0, 0], [-0.5, 0.03, 0.03], [-0.44, 0.03, 0.035], [-0.1, 0.07, 0.02], [-0.04, 0.07, 0.015], [0.32, 0.06, -0.06], [0.85, 0.02, -0.02]];
  tube(stem, 0.062, 0.014, 5, (j) => (j === 1 || j === 4 ? SOOT : j > 5 ? TWIG : BARK));
  // the end it tore from
  const mid = s.v(-0.93, 0.03, 0.01, TORN);
  for (let i = 0; i < 5; i++) {
    const at = (n: number) => { const t = (n / 5) * Math.PI * 2; return s.v(-0.82, Math.cos(t) * 0.062, Math.sin(t) * 0.062, [TORN[0] * 0.8, TORN[1] * 0.8, TORN[2] * 0.8]); };
    s.tri(mid, at(i), at(i + 1));
  }
  const forks: readonly (readonly P[])[] = [
    [[-0.3, 0.05, 0.03], [0, 0.12, 0.26], [0.3, 0.1, 0.46]],
    [[0.05, 0.07, 0], [0.28, 0.17, -0.26], [0.62, 0.12, -0.44]],
    [[0.34, 0.06, -0.06], [0.58, 0.2, 0.1], [0.86, 0.24, 0.24]],
  ];
  for (const f of forks) tube(f, 0.028, 0.009, 3, (j) => (j ? TWIG : BARK));
  for (const [end, n] of [[forks[0][2], 5], [forks[1][2], 5], [forks[2][2], 4], [stem[6], 4]] as const)
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, l = 0.13 + r() * 0.07, w = l * 0.42, x = end[0] - r() * 0.2, y = end[1] + r() * 0.05, z = end[2] + (r() - 0.5) * 0.14;
      const c = LEAF[Math.floor(r() * LEAF.length)], dx = Math.cos(a), dz = Math.sin(a), lift = 0.03 + r() * 0.07;
      s.quad(s.v(x, y, z, c), s.v(x + dx * l * 0.5 - dz * w, y + lift, z + dz * l * 0.5 + dx * w, c, 0.16), s.v(x + dx * l, y + lift * 0.5, z + dz * l, [c[0] * 1.25, c[1] * 1.25, c[2]], 0.24), s.v(x + dx * l * 0.5 + dz * w, y + lift, z + dz * l * 0.5 - dx * w, c, 0.16));
    }
  return s.done();
}

type Crown = { x: number; y: number; z: number; was: number; tone: number };

/**
 * Leaves in the crowns upwind of (x, z), one for each patch of canopy a few metres across, taken from the wood as it was
 * built: on Low world/overworld.ts bakes its trees into a few meshes, whose leaves sample the atlas off its corner; above
 * Low they are one batch of whole plants (look/woodland.ts), and each tall one stands for its own crown.
 */
export function crownsUpwind(wood: THREE.Object3D, x: number, z: number, floor: number): { x: number; y: number; z: number }[] {
  const best = new Map<string, { x: number; y: number; z: number }>(), [wx, wz] = WIND_DIR;
  const take = (px: number, py: number, pz: number) => {
    const dx = px - x, dz = pz - z, up = -(dx * wx + dz * wz), side = dx * wz - dz * wx;
    if (up < 2 || up > REACH_UP || Math.abs(side) > ASIDE || py < floor + 3) return;
    const cell = `${Math.floor(up / CELL)},${Math.floor(side / CELL)}`, was = best.get(cell);
    // the lowest boughs, where they show under the rest and leaves have least to fall through
    if (!was || py < was.y) best.set(cell, { x: px, y: py, z: pz });
  };
  wood.updateWorldMatrix(true, true);
  wood.traverse((o) => {
    const batch = o as THREE.BatchedMesh;
    if (batch.isBatchedMesh) {
      for (let i = 0; i < batch.instanceCount; i++) {
        if (!batch.getBoundingBoxAt(batch.getGeometryIdAt(i), box)) continue;
        batch.getMatrixAt(i, m).premultiply(o.matrixWorld);
        box.applyMatrix4(m);
        const tall = box.max.y - box.min.y;
        if (tall > 6) take(p.setFromMatrixPosition(m).x, box.min.y + tall * 0.45, p.z); // not the bushes and rocks among them
      }
      return;
    }
    const g = (o as THREE.Mesh).isMesh && !(o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.Mesh).geometry : null, uv = g?.getAttribute("uv"), at = g?.getAttribute("position");
    if (!uv || !at || !g!.getAttribute("aSway")) return;
    for (let i = 0; i < at.count; i += 4) { // a leaf card has four corners
      if (uv.getX(i) < 0.03) continue;
      p.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld);
      take(p.x, p.y, p.z);
    }
  });
  return [...best.values()];
}

/** How far on the new limbs are, 0 to 1, with this much of the realm's wait to go. */
const ripeness = (wait: number) => Math.min(1, Math.max(0, 1 - (wait - RIPE) / (WAIT - RIPE)));

/** The tree's own model stands on the node's spot, among everything else in the zone; it loads late, and may never. */
const treeAt = (n: ChopTree) => n.mesh?.parent?.children.find((o) => o !== n.mesh && !(o as THREE.InstancedMesh).isInstancedMesh && Math.abs(o.position.x - n.x) < 0.01 && Math.abs(o.position.z - n.z) < 0.01);

type State = "crown" | "falling" | "lying" | "hand" | "taken";
/** `t`: seconds in this state; `grown`: how far on it is while it hangs. */
type Limb = { state: State; t: number; grown: number; /** how far it has torn loose, 0 to 1 */ slip: number; landed: boolean; timed: boolean; x: number; y: number; z: number; yaw: number; size: number; rest: THREE.Quaternion; hang: THREE.Quaternion };

/** `rustle`: leaves shaken at a place, this loud (0 to 1). */
export type WindfallFx = Pick<ChopFx, "burst" | "dropped" | "rustle">;

const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const box = new THREE.Box3(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), tip = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), way = new THREE.Vector3();
const ease = (v: number) => { const x = Math.min(1, Math.max(0, v)); return x * x * (3 - 2 * x); };

/**
 * Dead limbs that gusts bring down from a tree at the wood's edge. The realm owns how many can be taken, the wood they
 * give and when there are more; this shows it. While the node is spent new limbs hang loose in the crown. The first comes
 * down on the last of the wait and lands just as it is over; the rest are there for the taking, and wait for a gust. So nothing
 * lies on the ground that cannot be gathered, and there is something there whenever it can.
 *
 * A gust is seen before it gets here: as it crosses the wood each crown in turn lets a few leaves go, downwind, until it
 * reaches this tree. The limb it will bring down tells how long there is: it tears loose a little further, and drops a few
 * leaves, on each of the last three seconds. Taking the last one
 * shakes the crown, and new limbs bud there; until they are ripe leaves drift down over the bare ground, straw, then gold,
 * then copper, and ever oftener.
 */
export class Windfall {
  private node: ChopTree | null = null;
  readonly limbs: Limb[] = [];
  private left = 0;
  private since = 9;
  private crowns: Crown[] = [];
  /** seconds someone has had this tree in sight, the gust on it a moment ago, and whether that one was seen to come */
  private watched = 0;
  private front = 1;
  private seen = false;
  /** seconds until the next limb falls, and since one was last pulled out of the heap */
  private due = Infinity;
  private stir = 9;
  /** seconds until the next leaf drifts down over bare ground */
  private drift = 0;
  /** seconds since the last limb was taken in front of someone */
  private bare = 9;
  private turn = 0;
  /** the tree itself: how it was planted, how far over it leans (radians) and how fast it is going */
  private tree: { model: THREE.Object3D; stood: THREE.Quaternion } | null = null;
  private among = -1;
  private lean = 0;
  private swing = 0;
  private readonly ground: (x: number, z: number) => number;
  private readonly fx: WindfallFx;

  constructor(ground: (x: number, z: number) => number, fx: WindfallFx) {
    this.ground = ground;
    this.fx = fx;
  }

  enter(node: ChopTree | null, left: (n: ChopTree) => number) {
    this.tree?.model.quaternion.copy(this.tree.stood);
    this.tree = null;
    this.among = -1;
    this.lean = this.swing = 0;
    this.node = node;
    this.limbs.length = 0;
    this.crowns = [];
    this.watched = 0;
    this.front = 1;
    this.seen = false;
    this.due = Infinity;
    this.stir = this.bare = 9;
    this.drift = 0;
    if (!node) return;
    const wood = node.mesh?.parent;
    const own = [0, 1, 2].map((i) => ({ x: node.x + Math.sin(i * 2.1) * 0.9, y: node.y + HIGH + 0.4 * i, z: node.z + Math.cos(i * 2.1) * 0.9 }));
    this.crowns = [...(wood ? crownsUpwind(wood, node.x, node.z, node.y) : []), ...own].map((c, i) => ({ ...c, was: 1, tone: TURNED[i % TURNED.length] }));
    this.left = Math.min(LIMBS, left(node));
    this.since = 9;
    // heaped about the foot of the tree, where a look finds the node, on the sides the undergrowth leaves open
    // all there: one is still up, for the first gust to bring down in front of whoever comes
    const down = this.left === LIMBS ? LIMBS - 1 : this.left;
    for (let i = 0; i < LIMBS; i++) {
      const a = [-1.45, 0.75, -0.3][i], out = [0.58, 0.62, 0.78][i], x = node.x + Math.sin(a) * out, z = node.z + Math.cos(a) * out;
      const yaw = a + [0.12, -0.2, 0.28][i], size = 1.08 - i * 0.1, dx = Math.cos(yaw) * 0.7, dz = -Math.sin(yaw) * 0.7;
      const slope = Math.atan2(this.ground(x + dx, z + dz) - this.ground(x - dx, z - dz), 1.4);
      const turn = new THREE.Quaternion().setFromAxisAngle(UP, yaw);
      this.limbs.push({
        state: i < down ? "lying" : "crown", t: 9, grown: i < this.left ? 1 : 0, slip: 0, landed: true, timed: false, x, y: this.ground(x, z) + 0.05 + i * 0.045, z, yaw, size,
        rest: turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), slope)),
        hang: turn.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.75)),
      });
    }
  }

  /** `size`: how large they show that far from the hero, 0 for not at all. `put`: draws limb i there, or not. Returns whether any shows. */
  update(dt: number, leftOf: (n: ChopTree) => number, regrow: (id: string) => number, hero: { x: number; y: number; z: number }, size: (away: number) => number, put: (i: number, at: THREE.Matrix4 | null) => void) {
    const n = this.node;
    if (!n) return false;
    const left = Math.min(LIMBS, leftOf(n)), wait = regrow(n.id), away = Math.hypot(n.x - hero.x, n.z - hero.z), near = away < SIGHT;
    this.stir += dt;
    this.bare = this.left > 0 && left <= 0 ? 0 : this.bare + dt;
    for (let k = this.left; k > left; k--) this.take(hero, near);
    this.left = left;
    this.since += dt;
    this.gust(dt, near, hero);
    this.tell(dt, left, wait, away, near);
    this.ripen(dt, left, wait, away, hero);
    this.shed(left, wait, away, near);
    this.keepTime(left, wait, dt);
    this.bend(dt, near);
    const show = size(away);
    let any = false;
    this.limbs.forEach((l, i) => {
      l.t += dt;
      if (l.state === "crown") l.grown = Math.max(l.grown, Math.min(left > 0 && wait <= 0 ? 1 : BUD + (1 - BUD) * ripeness(wait), l.grown + dt));
      if (l.state === "falling") {
        if (!l.landed && l.t >= DROP) {
          l.landed = true;
          if (near) {
            this.fx.burst(6, l.x, l.y, l.z, 1.5, 0x8a7a5c, 0.6, 0.12, { up: 0.8, grav: 4, drag: 2 });
            this.fx.dropped?.(l);
          }
        }
        if (l.t >= DROP + SETTLE) l.state = "lying";
      }
      if ((l.state === "hand" && l.t >= HOP) || (l.state === "taken" && l.t >= 0.5)) { l.state = "crown"; l.grown = l.slip = 0; l.t = 0; }
      const big = show * this.place(l, n, hero);
      if (big <= 0.01) return put(i, null);
      put(i, m.compose(p, q, s.setScalar(big * l.size)));
      any = true;
    });
    return any;
  }

  /** Follows the gust over the wood: leaves off each crown as it gets there, and whether the one on this tree was seen to come. */
  private gust(dt: number, near: boolean, hero: { x: number; z: number }) {
    const n = this.node!, now = shared.time.value, front = gustFront(n.x, n.z, now);
    this.watched = near ? this.watched + dt : 0;
    if (front < SNAP) this.seen = false;
    else if (this.front < SNAP) this.seen = this.watched >= LEAD;
    this.front = front;
    const wind = Math.min(1.6, shared.wind.value), blow = { up: 0.3, grav: 0.9, drag: 0.35, vx: WIND_DIR[0] * 6 * wind, vz: WIND_DIR[1] * 6 * wind };
    for (const c of this.crowns) {
      const here = gustFront(c.x, c.z, now);
      // specks close to, and no smaller than can be made out across the wood
      if (near && wind > 0.3 && here >= SHED && c.was < SHED) this.fx.burst(7, c.x, c.y, c.z, 1.6, c.tone, 3, 0.06 + Math.min(40, Math.hypot(c.x - hero.x, c.z - hero.z)) * 0.0085, blow);
      c.was = here;
    }
  }

  private down() {
    return this.limbs.filter((l) => l.state === "falling" || l.state === "lying").length;
  }

  /** Seconds until the next limb falls, if that is less than LEAD: the end of the realm's wait, or the gust that is on its way. */
  private until(left: number, wait: number, away: number) {
    const n = this.node!, now = shared.time.value, down = this.down();
    if (left <= 0) return down || wait <= 0 ? Infinity : wait - (DROP - PROMPT);
    if (!down || down >= left || away > NEAR || this.front >= SNAP) return Infinity;
    for (let t = 0.05; t < LEAD; t += 0.05) if (gustFront(n.x, n.z, now + t) >= SNAP) return this.watched + t >= LEAD ? t : Infinity;
    return Infinity;
  }

  /** The limb that is next tears loose by degrees, and lets some leaves go on each of the last three seconds. */
  private tell(dt: number, left: number, wait: number, away: number, near: boolean) {
    const was = this.due, due = (this.due = near ? this.until(left, wait, away) : Infinity), next = this.limbs.find((l) => l.state === "crown");
    for (const l of this.limbs) if (l.state === "crown") {
      const to = l === next && due < LEAD ? 1 - Math.max(0, due) / LEAD : 0;
      l.slip += Math.max(-dt * 1.5, Math.min(dt * 1.5, to - l.slip));
    }
    const count = Math.ceil(due);
    if (!next || due <= 0 || count > LEAD || Math.ceil(was) <= count) return;
    const n = this.node!, k = (LEAD + 1 - count) / LEAD, at = { x: n.x + (next.x - n.x) * 0.7, y: n.y + HIGH - 0.4, z: n.z + (next.z - n.z) * 0.7 };
    this.fx.burst(3 + Math.round(5 * k), at.x, at.y, at.z, 0.7, LITTER[count % LITTER.length], 1.9, 0.06, { up: 0.1, grav: 2.4, drag: 0.9 });
    this.fx.rustle?.(at, 0.4 + 0.6 * k);
  }

  /** What a spent patch has to say: a shower as the last one goes, then leaves over the bare ground that tell how far on it is. */
  private ripen(dt: number, left: number, wait: number, away: number, hero: { x: number; z: number }) {
    this.drift -= dt;
    if (left > 0 || wait <= LEAD + 1 || away > NEAR) { this.drift = Math.min(this.drift, 0.5); return; }
    if (this.drift > 0) return;
    const n = this.node!, k = ripeness(wait), shower = this.bare < SHOWER, turn = this.turn++;
    this.drift = shower ? 0.2 : 1.1 - 0.7 * k;
    // on the side of whoever is there, where the last was taken: in sight at the waist, gone at the grass
    const to = Math.atan2(hero.x - n.x, hero.z - n.z) + [0.15, -0.65, 0.8][turn % 3], out = [0.75, 0.6, 0.5][turn % 3], x = n.x + Math.sin(to) * out, z = n.z + Math.cos(to) * out;
    this.fx.burst(shower ? 7 : 4, x, n.y + 1.1, z, shower ? 0.9 : 0.5, RIPENING[Math.min(2, Math.floor(k * 3))], 2.4, 0.05, { up: 0, grav: shower ? 1 : 0.6, drag: 0.8 });
  }

  /** The tree gives with the wind that its neighbours stand in, a whole trunk at a time, and springs back when a limb goes. */
  private bend(dt: number, near: boolean) {
    const n = this.node!, among = n.mesh?.parent?.children.length ?? 0;
    if (!this.tree && among !== this.among) {
      this.among = among;
      const model = treeAt(n);
      if (model) this.tree = { model, stood: model.quaternion.clone() };
    }
    if (!near) return;
    const step = Math.min(dt, 0.05), push = Math.min(1.6, shared.wind.value) * (0.008 + 0.05 * this.front);
    this.swing += ((push - this.lean) * 16 - this.swing * 2.6) * step;
    this.lean += this.swing * step;
    if (!this.tree) return;
    // over the way the wind goes: about the level line across it
    this.tree.model.quaternion.setFromAxisAngle(way.set(WIND_DIR[1], 0, -WIND_DIR[0]), this.lean).multiply(this.tree.stood);
  }

  /** Lets go of the next limb, if it is time. */
  private shed(left: number, wait: number, away: number, near: boolean) {
    const n = this.node!, down = this.down();
    const spent = left <= 0;
    if (spent ? down > 0 || wait <= 0 || wait > DROP - PROMPT : down >= left) return;
    // the wait is all but over, or there is wood to take and none on the ground: it comes down, gust or no gust
    const must = spent || down === 0;
    if (!must && (this.since < APART || away > NEAR || !this.seen)) return;
    const l = this.limbs.find((o) => o.state === "crown");
    if (!l) return;
    Object.assign(l, { state: "falling", t: 0, grown: 1, landed: false, timed: false });
    this.since = 0;
    this.swing -= 0.11;
    if (near) this.fx.burst(9, n.x + (l.x - n.x) * 0.6, n.y + HIGH, n.z + (l.z - n.z) * 0.6, 1.4, 0xb9862e, 1.9, 0.13, { up: 0.3, grav: 1.5, drag: 1.6 });
  }

  /** The limb that comes down while there is still a wait falls by that wait, so that it is still in the air when that ends and lands with the prompt. */
  private keepTime(left: number, wait: number, dt: number) {
    for (const l of this.limbs) {
      if (l.state !== "falling" || l.landed) continue;
      if (left <= 0) {
        l.timed = true;
        l.t = DROP - PROMPT - wait - dt;
        if (wait > DROP - PROMPT) Object.assign(l, { state: "crown", timed: false }); // the realm says longer after all
      } else if (l.timed) {
        l.timed = false;
        l.t = DROP - PROMPT - dt;
      }
    }
  }

  /** One fewer to take: the one lying nearest whoever stands there, into their hands if that is this player. */
  private take(hero: { x: number; z: number }, near: boolean) {
    const n = this.node!, order: State[] = ["lying", "falling", "crown"], far = (l: Limb) => Math.hypot(l.x - hero.x, l.z - hero.z);
    const l = this.limbs.filter((o) => order.includes(o.state)).sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || far(a) - far(b))[0];
    if (!l) return;
    if (l.state === "crown") { l.grown = l.slip = 0; return; }
    this.stir = 0;
    if (near) {
      // its last leaves shake off along the length of it
      for (const e of [-0.4, 0.15, 0.7]) this.fx.burst(6, l.x + Math.cos(l.yaw) * e, l.y + 0.12, l.z - Math.sin(l.yaw) * e, 1.5, LITTER[e > 0.5 ? 2 : e > 0 ? 1 : 0], 1.1, 0.055, { up: 1.5, grav: 3.2, drag: 1.2 });
      this.fx.rustle?.(l, 1);
    }
    l.state = Math.hypot(n.x - hero.x, n.z - hero.z) < REACH ? "hand" : "taken";
    l.t = 0;
  }

  /** Where a limb is now, into p and q; returns its size. */
  private place(l: Limb, n: ChopTree, hero: { x: number; y: number; z: number }) {
    q.copy(l.rest);
    p.set(l.x, l.y, l.z);
    if (l.state === "hand") {
      const k = ease(l.t / HOP);
      p.set(l.x + (hero.x - l.x) * k, l.y + (hero.y + 1.05 - l.y) * k + Math.sin(k * Math.PI) * 0.5, l.z + (hero.z - l.z) * k);
      return 1 - k * 0.7;
    }
    if (l.state === "taken") return 1 - ease(l.t / 0.5);
    if (l.state === "lying" && this.stir < STIR) q.multiply(tip.setFromAxisAngle(X, Math.sin(this.stir * 22 + l.yaw) * 0.16 * (1 - this.stir / STIR) ** 2));
    if (l.state === "crown" || (l.state === "falling" && l.t < DROP)) {
      const k = l.state === "crown" ? 0 : l.t / DROP, sway = gustFront(n.x, n.z, shared.time.value) * Math.sin(shared.time.value * 6.3 + l.yaw) * 0.12;
      const over = this.lean * HIGH * (1 - k); // it hangs from a tree that is leaning
      p.set(n.x + (l.x - n.x) * (0.55 + 0.45 * k) + WIND_DIR[0] * over, l.y + (n.y + HIGH - l.slip * 0.28 - l.y) * (1 - k * k), n.z + (l.z - n.z) * (0.55 + 0.45 * k) + WIND_DIR[1] * over);
      // it swings level as it falls and rolls once on the way
      // torn part of the way, it hangs steeper and shivers
      q.copy(l.hang).multiply(tip.setFromAxisAngle(Z, l.slip * (-0.5 + 0.07 * Math.sin(shared.time.value * 34))));
      q.slerp(l.rest, ease(k)).multiply(tip.setFromAxisAngle(X, k * Math.PI * 2 + (k ? 0 : sway)));
      return l.state === "crown" ? ease(l.grown) : 1;
    }
    if (l.state === "falling") { // it bounces once and rocks to rest
      const e = l.t - DROP, die = Math.exp(-e * 5.5) * (1 - ease(e / SETTLE));
      p.y += Math.abs(Math.sin(e * 9)) * 0.24 * die;
      q.multiply(tip.setFromAxisAngle(way.set(0, 0, 1), Math.sin(e * 15) * 0.26 * die));
    }
    return 1;
  }
}
