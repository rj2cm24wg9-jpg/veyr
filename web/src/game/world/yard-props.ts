import * as THREE from "three";
import { PLAY_ITEMS } from "../data/items.ts";
import { boxUV } from "../engine/kit.ts";
import { PUSH, Tumble, axes, type Body, type Kind, type Pusher, type Q, type V } from "../systems/tumble.ts";
import type { Box, Circle, Colliders } from "./collide.ts";
import type { Ctx } from "./props.ts";

/**
 * The loose crates and barrels in the smithy's yard: lean on one and it slides, tips or rolls (systems/tumble.ts).
 *
 * They are corners of the village's own merged meshes, moved in place, so they add no draw. Nothing is saved: the yard
 * is tidy again when a world is next entered. Online, each has a keeper, whoever last put a shoulder to it or knocked
 * something into it: they work out where it goes and everybody else follows. The later `turn` wins, then the lower id,
 * so all end up with the same yard, and two players can each push their own at once.
 *
 * Keep shoving a crate or a barrel against another crate and it is heaved up on top, a barrel set on its end. It is left
 * alone there until whoever put it up lets go or steps back: the next shove brings it down.
 *
 * Dodge into one and it is climbed instead: a crate, a barrel on its end, or a stack of the two. From the top of a barrel
 * on a crate, and from nothing lower, the smith's fuel loft is in reach, with a crate up there to be shoved down.
 *
 * Strike one and it takes the blow where it lands: a crate skids and turns, a barrel goes over and rolls, a stack loses its
 * top. A mace sends it further than a knife does, a heavy blow further than a light one. Whoever struck it is its keeper.
 *
 * The yard says so itself: somebody has chalked a crate, a barrel and an arrow on the loft's boards, beside a ladder whose
 * foot has gone and whose rungs begin where that stack leaves off. Barrels are chalked with which way is up, and worn pale
 * where hands and boots go.
 */
export const YARD_PROPS = { x: 12.4, z: 1.2, r: 7 } as const;
const CRATE: Kind = { shape: "crate", half: 0.325, mass: 22 };
const BARREL: Kind = { shape: "barrel", half: 0.45, r: 0.36, rim: 0.31, mass: 30 };
const spin = (a: number): Q => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const lying = (a: number): Q => { const s = Math.SQRT1_2; return [s * Math.cos(a / 2), s * Math.sin(a / 2), -s * Math.sin(a / 2), s * Math.cos(a / 2)]; };
/** `b`, then `a` about the world's own directions. */
const turned = ([x, y, z, w]: Q, [a, b, c, d]: Q): Q => [w * a + x * d + y * c - z * b, w * b - x * c + y * d + z * a, w * c + x * b - y * a + z * d, w * d - x * a - y * b - z * c];
/** x, height above the ground, z */
const TIDY: readonly [Kind, V, Q][] = [
  [CRATE, [13.8, 0.325, 2.6], spin(0.06)], [CRATE, [14.52, 0.325, 2.66], spin(-0.05)], [CRATE, [14.14, 0.975, 2.62], spin(0.3)],
  [CRATE, [12.7, 0.325, 2.9], spin(0.7)], [BARREL, [9.7, 0.45, 1.95], spin(0)], [BARREL, [11.4, 0.36, 1.75], lying(1.45)],
  [CRATE, [14.62, 0.325, 5.4], spin(0.04)],
];
/** The one that starts up on the loft. */
const PRIZE = 6;
/** The fuel loft against the smithy's outer wall: boarded in, with a floor on top this far above the yard. */
export const LOFT = { x0: 13.2, x1: 15.2, z0: 4.3, z1: 6.9, up: 2.95 };
/** How far up a climb goes, and how far off a prop or the loft may be; how long somebody leans over an edge before stepping off, longer on the walk that took them up. */
const CLIMB = { least: 0.25, most: 1.6, near: 0.4, loft: 0.75, lean: 0.35, fresh: 1.4 };
/** What props come up against that a walker does not: the smithy's stone floor, and the sack beside it. */
const FLOOR = { x0: 7.8, x1: 13.2, z0: 3.8, z1: 11.2 }, SACK = { x: 9.4, z: 2.7, r: 0.28 };
/** How far a walker sinks in before being stopped: that is the push. */
const GIVE = 0.07;
/** How long one is shoved against a crate before it goes up, how long that takes, how high it is carried over, and how near counts as against. */
const HEAVE = { after: 0.25, takes: 0.95, over: 0.12, near: 0.28 };
/** How far one reaches from its middle in a direction. */
const reach = (b: Body, x: number, y: number, z: number) => {
  const a = axes(b.q).map((v) => Math.abs(v[0] * x + v[1] * y + v[2] * z)), k = b.kind;
  return k.shape === "crate" ? (a[0] + a[1] + a[2]) * k.half : a[1] * k.half + Math.sqrt(Math.max(0, 1 - a[1] * a[1])) * k.r;
};
const ease = (k: number) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };
/** A blow, in newton seconds: how hard for each kind of weapon, how far past its own length it lands on wood, how wide, and how high above the feet; and the most speed it can lend. */
const BLOW = { push: 62, heavy: 1.75, far: 0.35, arc: 0.95, wide: 1.4, high: 1.1, most: 5 };
const WEIGHT: Record<string, number> = { fists: 0.5, dagger: 0.6, pick: 1, sword: 1, spear: 1, staff: 0.85, axe: 1.25, mace: 1.5, greatsword: 1.6 };
/** How long one leans on a stack before it starts to go. */
const PRESS = 0.3;
/** The fastest somebody is carried along by what they stand on: anything quicker goes from under them. */
const CARRY = 4;
/** Nobody can see the yard's edge, so nothing is let fly against it: from this far inside it, going out is ever slower. */
const EDGE = { from: 1.8, stop: 0.65 };
const BEAT = 4, ORPHAN = 1.3, TICK = 0.1;

export type YardEv = { k: "yd"; [key: string]: unknown };
/** `chalk` is drawn the right way up whichever end a barrel is stood on. */
type Part = { key: string; geo: THREE.BufferGeometry; chalk?: boolean };
type Piece = { body: number; pos: THREE.BufferAttribute; nor: THREE.BufferAttribute; from: number; p: Float32Array; n: Float32Array; chalk: boolean };

/** One bar of a crate's frame, laid flat on the boards. */
const bar = (w: number, h: number, x: number, y: number, side: number) => ({ key: "flat", geo: new THREE.PlaneGeometry(w, h).rotateY(side < 0 ? Math.PI : 0).toNonIndexed().translate(x, y, side * 0.337) });
const paint = (geo: THREE.BufferGeometry, hex: number) => {
  const c = new THREE.Color(hex).toArray(), n = geo.getAttribute("position").count;
  geo.setAttribute("color", new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => c[i % 3]), 3));
  return geo;
};
const CHALK = 0xe2d6bc, RUBBED = 0x94795a, WORN = 0xe2cfa8;
/** Strokes of chalk, a triangle each, three corners at a time, the second where it was lifted off, `end` being the colour left there. */
const strokes = (at: number[], end = CHALK) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((at.length / 3) * 2), 2)); g.computeVertexNormals(); paint(g, CHALK); const c = g.getAttribute("color"), thin = new THREE.Color(end); for (let i = 1; i < c.count; i += 3) c.setXYZ(i, thin.r, thin.g, thin.b); return g; };
/** An arrowhead on each of a barrel's four sides, two quick strokes that do not quite meet, each on a stave of its own. */
const upward = (k: Kind & { shape: "barrel" }) => strokes([0, 3, 6, 9].flatMap((n) => {
  const on = (part: number, y: number) => {
    // on the flat of the stave, which narrows towards the rim
    const r = k.r + ((k.rim - k.r) * y) / k.half + 0.012, a = (n * Math.PI) / 6, b = a + Math.sign(part) * (Math.PI / 6), t = Math.abs(part);
    return [r * (Math.sin(a) * (1 - t) + Math.sin(b) * t), y, r * (Math.cos(a) * (1 - t) + Math.cos(b) * t)];
  };
  return [...on(-0.04, 0.25), ...on(-0.98, 0.02), ...on(-0.08, 0.16), ...on(0.12, 0.14), ...on(0.9, 0.06), ...on(0.06, 0.225)];
}), RUBBED);
const shapeOf = (k: Kind, trim = 0x8a7252, wide = 0.07): Part[] => {
  const at = 0.325 - wide / 2;
  if (k.shape === "crate") return [
    { key: "planks", geo: paint(boxUV(0.65, 0.65, 0.65, 0.8, 0.8), 0xffffff) },
    ...[-1, 1].flatMap((s) => [bar(0.66, wide, 0, at, s), bar(0.66, wide, 0, -at, s), bar(wide, 0.66 - 2 * wide, at, 0, s), bar(wide, 0.66 - 2 * wide, -at, 0, s)]).map((b) => ({ ...b, geo: paint(b.geo, trim) })),
  ];
  const staves = new THREE.CylinderGeometry(k.rim, k.rim, k.half * 2, 12, 2), p = staves.getAttribute("position");
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i)) < 0.01) { p.setX(i, (p.getX(i) * k.r) / k.rim); p.setZ(i, (p.getZ(i) * k.r) / k.rim); }
  staves.computeVertexNormals();
  paint(staves, 0xd0c0a8);
  const worn = new THREE.Color(WORN), tint = staves.getAttribute("color");
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getY(i)) > 0.01) {
    const pale = Math.abs(staves.getAttribute("normal").getY(i)) > 0.9 ? 1.9 : 1.25; // the heads most of all, where one stands
    tint.setXYZ(i, worn.r * pale, worn.g * pale, worn.b * pale);
  }
  return [
    { key: "planks", geo: staves },
    { key: "flat", geo: upward(k), chalk: true },
    ...[-0.29, 0.29].map((y) => ({ key: "metal", geo: paint(new THREE.CylinderGeometry(0.337, 0.337, 0.055, 12, 1, true).translate(0, y, 0), 0x55595e) })),
  ];
};

/** Boards, posts, rails and braces, as corners of the village's meshes like the rest, without the sides nobody sees. `y` is the height of its floor. */
const loftParts = (y: number): Part[] => {
  const { x0, x1, z0, z1, up } = LOFT, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, tall = up + 0.3, out: Part[] = [];
  /** Keeps the faces that look one of these ways: up, down the yard (-z), out (+x), in (-x), back (+z). */
  const add = (key: string, box: THREE.BufferGeometry, x: number, at: number, z: number, hex: number, ways: string) => {
    const g = box.index ? box.toNonIndexed() : box, n = g.getAttribute("normal"), keep: number[] = [];
    for (let i = 0; i < n.count; i += 3) if ((n.getY(i) > 0.5 && ways.includes("u")) || (n.getZ(i) < -0.5 && ways.includes("f")) || (n.getX(i) > 0.5 && ways.includes("o")) || (n.getX(i) < -0.5 && ways.includes("i")) || (n.getZ(i) > 0.5 && ways.includes("b"))) keep.push(i, i + 1, i + 2);
    g.setIndex(keep);
    out.push({ key, geo: paint(g.toNonIndexed(), hex).translate(x, y + at, z) });
  };
  const wood = 0x6a4c34, post = () => new THREE.BoxGeometry(0.15, tall, 0.15);
  add("planks", boxUV(w - 0.08, tall, d - 0.08, 1, 1), cx, -0.1 - tall / 2, cz, 0x9c988c, "fob");
  add("planks", boxUV(w + 0.14, 0.1, d + 0.14, 1, 1), cx + 0.03, -0.05, cz, 0xd0c0a8, "ufob");
  add("flat", post(), x0 + 0.08, -0.1 - tall / 2, z0 + 0.06, wood, "f");
  for (const z of [z0 + 0.06, cz, z1 - 0.06]) add("flat", post(), x1 - 0.06, -0.1 - tall / 2, z, wood, z === cz ? "o" : z < cz ? "fo" : "ob");
  for (const at of [-0.2, -1.5]) {
    add("flat", new THREE.BoxGeometry(w - 0.2, 0.13, 0.08), cx, at, z0, at > -1 ? 0xc8b08a : wood, "fu"); // the upper one is worn pale by hands and boots
    add("flat", new THREE.BoxGeometry(0.08, 0.13, d - 0.2), x1, at, cz, wood, "ou");
  }
  add("planks", boxUV(w, 0.34, 0.05, 1, 1), cx, 0.17, z1 - 0.03, 0x9c988c, "fub");
  // the ladder: what is left of it hangs from the floor's edge, and stops above the head of a barrel on a crate
  const lx = x0 + 0.5;
  for (const [side, foot] of [[-0.24, -1.37], [0.24, -1.31]]) add("flat", new THREE.BoxGeometry(0.08, -0.01 - foot, 0.09), lx + side, (foot - 0.01) / 2, z0 - 0.04, 0x9a7a52, "foi");
  for (const at of [-0.36, -0.76, -1.16]) add("flat", new THREE.BoxGeometry(0.44, 0.09, 0.08), lx, at, z0 - 0.05, WORN, "f");
  // and the chalk: a crate, a barrel on it, and up. (A looker-on has +x on their left.)
  const line = (ax: number, ay: number, bx: number, by: number, wide = 0.045) => {
    const l = Math.hypot(bx - ax, by - ay), nx = (-(by - ay) / l) * wide, ny = ((bx - ax) / l) * wide, z = z0 + 0.026;
    return [cx + 0.42 + ax + nx, y + ay + ny, z, cx + 0.42 + bx, y + by, z, cx + 0.42 + ax - nx, y + ay - ny, z];
  };
  out.push({ key: "flat", geo: strokes([
    line(-0.2, -1.32, 0.23, -1.34), line(0.2, -1.36, 0.19, -0.92), line(0.22, -0.95, -0.22, -0.94), line(-0.2, -0.92, -0.21, -1.35),
    line(0.13, -0.92, 0.23, -0.66), line(0.23, -0.7, 0.13, -0.4), line(0.15, -0.42, -0.16, -0.43), line(-0.14, -0.4, -0.23, -0.68), line(-0.23, -0.64, -0.13, -0.93),
    line(0, -0.52, 0.12, -0.7, 0.04), line(0, -0.52, -0.12, -0.71, 0.04),
    line(-0.3, -0.85, -0.52, -0.38, 0.05), line(-0.54, -0.34, -0.55, -0.62, 0.05), line(-0.54, -0.34, -0.31, -0.5, 0.05),
  ].flat()) });
  for (const s of [-1, 1]) add("flat", new THREE.BoxGeometry(0.06, 1.62, 0.11).rotateX(s * 0.74), x1, -0.86, cz + (s * d) / 4, 0x74563c, "o");
  return out;
};

type Pose = { p: V; q: Q };
/** This player as the game keeps them: `y` is theirs to be stood on things by, a dodge into something is a climb, and `hitDone` turns true as a swing of `main` lands. */
export type Walker = { x: number; y: number; z: number; vx?: number; vz?: number; action?: string; dodgeX?: number; dodgeZ?: number; yaw?: number; main?: string; hitDone?: boolean };
/** Something that can be stood on: a prop's number, or -1 for the loft. */
type Top = { on: number; x: number; z: number; y: number; hx: number; hz: number; c: number; s: number; round: boolean };
/** Who works one of them out, and how fresh that is. `goal` is where its keeper last said it was, `left` how long since they had a shoulder to it. */
type Claim = { turn: number; keeper: string; moving: boolean; heard: number; sent: number; left: number; tell: boolean; again: boolean; goal: Pose | null };
const unclaimed = (): Claim => ({ turn: 0, keeper: "", moving: false, heard: 99, sent: 99, left: 0, tell: false, again: false, goal: null });
/** Turns run round and round, so that no message can use them up. */
const later = (a: number, b: number) => b === 0 || ((a - b) | 0) > 0;

export class YardProps {
  readonly tumble: Tumble;
  private col: Colliders;
  private ground: (x: number, z: number) => number;
  private base: number;
  private pieces: Piece[] = [];
  private parts: { body: number; key: string; pos: Float32Array; nor: Float32Array; chalk: boolean }[] = [];
  /** Which end of each is up, or was last: the chalk on it points that way. */
  private ends: number[] = TIDY.map(() => 1);
  private stops: { c: Circle; b: Box; lies: boolean }[];
  private asking = false;
  private was = new Map<string, { x: number; z: number }>();
  readonly claims: Claim[] = TIDY.map(unclaimed);
  private room: unknown;
  /** What this player is heaving up, the crate it goes on, and where it was. */
  private lift: { i: number; on: number; t: number; p: V; q: Q; to: { x: number; z: number } } | null = null;
  private strain = 0;
  private begun: { i: number; on: number } | null = null;
  private spare = new Set<number>();
  /** Those who are up on something: it is not heaved about with them on it. */
  private busy: { x: number; y: number; z: number }[] = [];
  private eased = 0;
  /** Has knocked something off with this walk: nothing goes up again until they let go. */
  private spent = false;
  /** This player, where they stand if not on the ground, and what they are climbing. */
  private self: Walker | null = null;
  private aloft = false;
  private climb: { on: number; t: number; takes: number; from: V; to: { x: number; z: number }; y: number; next: { x: number; z: number } | null } | null = null;
  private stood: { on: number; x: number; z: number; p: V | null } | null = null;
  /** What they came down into the side of, -1 for the loft: it lets them out gently, not all at once. */
  private ghosts = new Set<number>();
  /** How long this player has leant on a stack: it is not shoved until they have for a moment, so that one can walk up and climb. */
  private press = 0;
  private wait = new Set<number>();
  private at = { x: 0, z: 0 };
  private fall = 0;
  private lean = 0;
  /** Has not let go of the stick since they got up. */
  private fresh = false;
  /** Was brought to a stand last frame, so that what speed they have is only the start of what they mean. */
  private stopped = false;
  private dt = 0;
  /** Whether a swing is on its way. */
  private swung = false;
  private loft: number;
  private loud = 0;
  private lastHit = 0;
  /** Something knocked, at this loudness (0 to 1). */
  knocked: (at: { x: number; y: number; z: number }, vol: number) => void = () => {};

  constructor(ctx: Pick<Ctx, "col" | "h"> & Partial<Ctx>) {
    this.col = ctx.col;
    this.ground = ctx.h;
    this.base = ctx.h(YARD_PROPS.x, YARD_PROPS.z);
    this.loft = ctx.h((LOFT.x0 + LOFT.x1) / 2, LOFT.z0) + LOFT.up;
    const bodies = this.tidy();
    this.tumble = new Tumble(bodies, { ground: (x, z, y) => this.floor(x, z, y), solid: (x, z, r, y) => this.solid(x, z, r, y), hit: (at, v) => this.hit(at, v) });
    bodies.forEach((b, body) => {
      if (!ctx.batch || !ctx.M) return;
      for (const { key, geo, chalk } of body === PRIZE ? shapeOf(b.kind, 0xa87044, 0.12) : shapeOf(b.kind)) {
        this.parts.push({ body, key, pos: Float32Array.from(geo.getAttribute("position").array), nor: Float32Array.from(geo.getAttribute("normal").array), chalk: !!chalk });
        const [x, y, z] = axes(b.q);
        geo.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...y), new THREE.Vector3(...z)).setPosition(...b.p));
        ctx.batch.add(key, ctx.M[key as keyof typeof ctx.M], geo);
        this.first.push(Array.from(geo.getAttribute("position").array.slice(0, 9)));
      }
    });
    if (ctx.batch && ctx.M) for (const { key, geo } of loftParts(this.loft)) ctx.batch.add(key, ctx.M[key as keyof typeof ctx.M], geo);
    ctx.col.box((LOFT.x0 + LOFT.x1) / 2, (LOFT.z0 + LOFT.z1) / 2, LOFT.x1 - LOFT.x0, LOFT.z1 - LOFT.z0, 0, () => !this.asking && !!this.self && !this.ghosts.has(-1) && !this.lofty, undefined, this.loft - 0.06);
    // registered over the whole yard once, then moved about inside it
    const all = YARD_PROPS.r * 2;
    this.stops = bodies.map((_, i) => {
      const s = { lies: false } as { c: Circle; b: Box; lies: boolean };
      s.c = ctx.col.circle(YARD_PROPS.x, YARD_PROPS.z, YARD_PROPS.r + 1, () => !this.asking && !s.lies && !this.ghosts.has(i));
      s.b = ctx.col.box(YARD_PROPS.x, YARD_PROPS.z, all, all, 0, () => !this.asking && s.lies && !this.ghosts.has(i));
      return s;
    });
    this.block();
  }
  private first: number[][] = [];
  /** What holds up something at height y: the loft's floor, if it is over it, or the ground. */
  private floor(x: number, z: number, y: number) {
    return y > this.loft - 0.3 && x > LOFT.x0 && x < LOFT.x1 && z > LOFT.z0 && z < LOFT.z1 ? this.loft : this.ground(x, z);
  }
  private tidy() {
    return TIDY.map(([kind, p, q], i): Body => ({ kind, p: [p[0], this.floor(p[0], p[2], i === PRIZE ? Infinity : 0) + p[1], p[2]], q: [...q], v: [0, 0, 0], w: [0, 0, 0] }));
  }
  /** Another world, or this one entered afresh, starts with a tidy yard. */
  enter(room: unknown) {
    if (room === this.room) return;
    this.room = room;
    if (this.climb) this.aloft = true;
    this.climb = this.stood = null;
    if (!this.claims.some((c) => c.turn)) return;
    this.tidy().forEach((b, i) => { Object.assign(this.tumble.bodies[i], b); this.claims[i] = unclaimed(); });
    this.tumble.sleep();
    this.tumble.met.clear();
    this.lift = null;
    this.strain = 0;
    this.begun = null;
    this.spent = false;
    this.spare.clear();
    this.was.clear();
    this.block();
    this.draw();
  }

  /** Finds its corners again in the meshes they were merged into. */
  bind(meshes: readonly THREE.Mesh[]) {
    const after = new Map<THREE.Mesh, number>();
    this.parts.forEach((part, i) => {
      const f = this.first[i];
      for (const m of meshes) {
        if (m.name !== part.key) continue;
        const pos = m.geometry.getAttribute("position") as THREE.BufferAttribute, a = pos.array;
        let from = -1;
        for (let k = after.get(m) ?? 0; k + 9 <= a.length && from < 0; k += 3) if (f.every((v, j) => a[k + j] === v)) from = k;
        if (from < 0) continue;
        after.set(m, from + part.pos.length);
        const nor = m.geometry.getAttribute("normal") as THREE.BufferAttribute;
        pos.setUsage(THREE.DynamicDrawUsage);
        nor.setUsage(THREE.DynamicDrawUsage);
        this.pieces.push({ body: part.body, pos, nor, from, p: part.pos, n: part.nor, chalk: part.chalk });
        m.geometry.computeBoundingSphere();
        const s = m.geometry.boundingSphere!, need = s.center.distanceTo(new THREE.Vector3(YARD_PROPS.x, this.base, YARD_PROPS.z)) + YARD_PROPS.r + 1;
        s.radius = Math.max(s.radius, need);
        break;
      }
    });
    if (this.pieces.length !== this.parts.length) throw new Error("yard props: not in the village's meshes");
  }

  private solid(x: number, z: number, r: number, y: number) {
    this.asking = true;
    const p = this.col.resolve(x, z, r);
    this.asking = false;
    for (const { x0, x1, z0, z1 } of y > this.loft - 0.1 ? [FLOOR] : [FLOOR, LOFT]) {
      if (p.x <= x0 - r || p.x >= x1 + r || p.z <= z0 - r || p.z >= z1 + r) continue;
      const out = [p.x - x0 + r, x1 + r - p.x, p.z - z0 + r, z1 + r - p.z], i = out.indexOf(Math.min(...out));
      if (i < 2) p.x += i ? out[1] : -out[0]; else p.z += i > 2 ? out[3] : -out[2];
    }
    // a board along the back of the loft keeps what is up there from going down behind it
    if (y > this.loft - 0.1 && x > LOFT.x0 && x < LOFT.x1 && z > LOFT.z0 && p.z > LOFT.z1 - 0.05 - r) p.z = LOFT.z1 - 0.05 - r;
    const sx = p.x - SACK.x, sz = p.z - SACK.z, sd = Math.hypot(sx, sz) || 1;
    if (sd < SACK.r + r) { p.x += (sx / sd) * (SACK.r + r - sd); p.z += (sz / sd) * (SACK.r + r - sd); }
    const dx = p.x - YARD_PROPS.x, dz = p.z - YARD_PROPS.z, d = Math.hypot(dx, dz), far = YARD_PROPS.r - r;
    if (d > far) { p.x = YARD_PROPS.x + (dx / d) * far; p.z = YARD_PROPS.z + (dz / d) * far; }
    return p;
  }
  private hit(at: V, speed: number) {
    const vol = Math.min(1, speed / 4);
    if (this.lastHit > 0) return;
    this.lastHit = 0.14;
    this.loud = Math.max(this.loud, vol);
    this.knocked({ x: at[0], y: at[1], z: at[2] }, vol);
  }

  /** What stops a walker, as they stand now: a little inside each, so that leaning on one presses it. */
  private block() {
    this.tumble.bodies.forEach((b, i) => {
      const s = this.stops[i], a = axes(b.q), k = b.kind;
      const top = this.top(i);
      s.b.top = top ? top.y - 0.06 : undefined;
      // a circle has no top to it, so a drum is squared off while there is somebody up to walk over it
      s.lies = k.shape === "crate" || Math.abs(a[1][1]) < 0.8 || (!!top && (this.aloft || !!this.climb));
      s.c.x = s.b.x = b.p[0];
      s.c.z = s.b.z = b.p[2];
      if (k.shape === "barrel") s.c.r = k.r - GIVE;
      const long = k.shape === "barrel" ? a[1] : a.reduce((m, v) => (Math.abs(v[1]) < Math.abs(m[1]) ? v : m)), l = Math.hypot(long[0], long[2]) || 1;
      s.b.c = long[0] / l;
      s.b.s = -long[2] / l;
      const wide = (x: number, z: number) => {
        if (k.shape === "crate") return a.reduce((m, v) => m + Math.abs(v[0] * x + v[2] * z) * k.half, 0);
        const on = Math.abs(a[1][0] * x + a[1][2] * z);
        return on * k.half + Math.sqrt(Math.max(0, 1 - on * on)) * k.r;
      };
      s.b.hx = wide(s.b.c, -s.b.s) - GIVE;
      s.b.hz = wide(s.b.s, s.b.c) - GIVE;
      if (k.shape === "barrel" && top) { s.b.c = 1; s.b.s = 0; s.b.hx = s.b.hz = k.r - GIVE; }
    });
  }
  private draw() {
    const at = this.tumble.bodies.map((b) => axes(b.q));
    for (const p of this.pieces) { p.pos.clearUpdateRanges(); p.nor.clearUpdateRanges(); } // not drawn since: all of it is written again
    at.forEach(([, y], i) => { if (Math.abs(y[1]) > 0.3) this.ends[i] = Math.sign(y[1]); });
    for (const { body, pos, nor, from, p, n, chalk } of this.pieces) {
      let [x, y, z] = at[body];
      if (chalk && this.ends[body] < 0) { y = y.map((v) => -v) as V; z = z.map((v) => -v) as V; }
      const c = this.tumble.bodies[body].p, P = pos.array, N = nor.array;
      for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) {
        P[from + i + k] = c[k] + x[k] * p[i] + y[k] * p[i + 1] + z[k] * p[i + 2];
        N[from + i + k] = x[k] * n[i] + y[k] * n[i + 1] + z[k] * n[i + 2];
      }
      pos.addUpdateRange(from, p.length);
      nor.addUpdateRange(from, p.length);
      pos.needsUpdate = nor.needsUpdate = true;
    }
  }

  /** Makes one this player's to work out, from where its last keeper had it. */
  private take(i: number, id: string) {
    const c = this.claims[i], t = this.tumble;
    if (c.turn === 0 || c.keeper !== id) {
      if (c.goal) Object.assign(t.bodies[i], { p: [...c.goal.p], q: [...c.goal.q] });
      Object.assign(c, { turn: (c.turn + 1) | 0 || 1, keeper: id, goal: null, sent: 99 });
    }
    t.held[i] = false;
    t.wake(i);
  }
  /** On the ground with nothing on it, `but` aside. */
  private loose(i: number, but = -1) {
    const { bodies } = this.tumble, b = bodies[i];
    return b.p[1] - this.floor(b.p[0], b.p[2], b.p[1]) < reach(b, 0, 1, 0) + 0.12 && !bodies.some((o, k) => k !== but && o.p[1] > b.p[1] + 0.35 && Math.hypot(o.p[0] - b.p[0], o.p[2] - b.p[2]) < 0.75);
  }
  /** A crate standing square on the ground. */
  private table(i: number, but = -1) {
    const b = this.tumble.bodies[i];
    return b.kind.shape === "crate" && axes(b.q).some((a) => Math.abs(a[1]) > 0.97) && this.loose(i, but);
  }
  /** Where a prop could be stood on: the flat of a crate, or the head of a barrel on its end. */
  private top(i: number): Top | null {
    const b = this.tumble.bodies[i], a = axes(b.q), k = b.kind, up = k.shape === "barrel" ? 1 : a.findIndex((v) => Math.abs(v[1]) > 0.97);
    if (up < 0 || Math.abs(a[up][1]) <= 0.97) return null;
    const side = a[(up + 1) % 3], l = Math.hypot(side[0], side[2]) || 1, half = k.shape === "barrel" ? k.r : k.half;
    return { on: i, x: b.p[0], z: b.p[2], y: b.p[1] + k.half, hx: half, hz: half, c: side[0] / l, s: -side[2] / l, round: k.shape === "barrel" };
  }
  private loftTop(): Top {
    const { x0, x1, z0, z1 } = LOFT;
    return { on: -1, x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: this.loft, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, c: 1, s: 0, round: false };
  }
  private tops() { return [...this.tumble.bodies.map((_, i) => this.top(i)).filter((t) => t !== null), this.loftTop()]; }
  /** The nearest point of a top to (x, z), kept `inset` from its edge. */
  private nearest(t: Top, x: number, z: number, inset = 0) {
    const dx = x - t.x, dz = z - t.z;
    if (t.round) { const d = Math.hypot(dx, dz) || 1, k = Math.min(1, Math.max(0, t.hx - inset) / d); return { x: t.x + dx * k, z: t.z + dz * k }; }
    const lx = dx * t.c - dz * t.s, lz = dx * t.s + dz * t.c, cx = Math.max(inset - t.hx, Math.min(t.hx - inset, lx)), cz = Math.max(inset - t.hz, Math.min(t.hz - inset, lz));
    return { x: t.x + cx * t.c + cz * t.s, z: t.z - cx * t.s + cz * t.c };
  }
  /** What somebody at (x, z) with their feet at y has under them, if it is not the ground. */
  private under(x: number, z: number, y: number) {
    let best: Top | null = null;
    for (const t of this.tops()) {
      if (t.y > y + 0.25 || (best && t.y <= best.y)) continue;
      const n = this.nearest(t, x, z);
      if (Math.hypot(n.x - x, n.z - z) < (t.on < 0 ? 0.02 : 0.12)) best = t;
    }
    return best;
  }
  /** The game sets this player's height to the ground's once a frame; it is raised here to whatever else they stand on. */
  private hold(me: Walker) {
    if (this.self === me) return;
    this.self = me;
    let y = me.y;
    this.at = { x: me.x, z: me.z };
    if (this.inLoft(me.x, me.z) && y < this.loft) { y = this.loft; this.aloft = true; }
    Object.defineProperty(me, "y", { configurable: true, enumerable: true, get: () => y, set: (v: number) => { y = this.feet(me, v, y); } });
  }
  private get lofty() { return this.aloft && !!this.self && this.self.y > this.loft - 0.1; }
  private feet(me: Walker, ground: number, was: number) {
    const leapt = Math.hypot(me.x - this.at.x, me.z - this.at.z) > 2;
    if (this.self !== me) return ground;
    if (leapt) {
      // put down somewhere else; if that is where the loft stands, then on it, as they were when they left
      const { x, z } = me;
      this.climb = this.stood = null;
      this.ghosts.clear();
      this.at = { x, z };
      this.fall = 0;
      this.aloft = this.inLoft(x, z);
      return this.aloft ? this.loft : ground;
    }
    if (this.climb) return this.climb.y;
    if (!this.aloft) return ground;
    const on = this.under(me.x, me.z, was), to = Math.max(ground, on?.y ?? -Infinity);
    this.fall = was > to + 0.02 ? this.fall + 9.81 * this.dt : 0;
    const y = Math.max(to, was - this.fall * this.dt);
    if (y <= ground + 0.02) this.aloft = false;
    return y;
  }
  private inLoft(x: number, z: number) { return x > LOFT.x0 && x < LOFT.x1 && z > LOFT.z0 && z < LOFT.z1; }
  /** The ground a prop takes up, or the loft, as what stops a walker. */
  private plot(i: number): Top {
    if (i < 0) return this.loftTop();
    const { b, c, lies } = this.stops[i];
    return lies ? { on: i, x: b.x, z: b.z, y: 0, hx: b.hx, hz: b.hz, c: b.c, s: b.s, round: false } : { on: i, x: c.x, z: c.z, y: 0, hx: c.r, hz: c.r, c: 1, s: 0, round: true };
  }
  /** After everything has moved: what this player, up in the air, is now too far into to be put out of at once. */
  private haunt(me: Walker) {
    if (!this.aloft && !this.climb && !this.ghosts.size) return;
    for (let i = -1; i < this.stops.length; i++) {
      const t = this.plot(i), n = this.nearest(t, me.x, me.z), deep = PUSH.r - Math.hypot(n.x - me.x, n.z - me.z);
      if (deep < (this.ghosts.has(i) ? 0.01 : 0.06)) this.ghosts.delete(i); else if (this.aloft || this.climb) this.ghosts.add(i);
    }
  }
  private easeOut(me: Walker, dt: number) {
    if (this.climb) return;
    for (const i of this.ghosts) {
      const t = this.plot(i), n = this.nearest(t, me.x, me.z), top = i < 0 ? this.loft : this.top(i)?.y;
      if (top !== undefined && me.y > top - 0.06) continue; // stood on it
      let x = me.x - n.x, z = me.z - n.z, d = Math.hypot(x, z);
      const go = Math.min(3 * dt, PUSH.r - d);
      if (d < 1e-3) {
        // in the middle of it: the shortest way out, but never into the smithy's wall
        const dx = me.x - t.x, dz = me.z - t.z;
        if (i < 0) { x = t.x + t.hx - me.x < Math.min(t.hz - dz, t.hz + dz) ? 1 : 0; z = x ? 0 : Math.sign(dz) || -1; } else { x = dx; z = dz || 1e-3; }
        d = Math.hypot(x, z);
      }
      if (go > 0) { me.x += (x / d) * go; me.z += (z / d) * go; }
    }
  }
  /** Finds what a dodge is aimed at, if it is something to be climbed. */
  private reachFor(me: Walker) {
    const ux = me.dodgeX ?? 0, uz = me.dodgeZ ?? 0, { bodies } = this.tumble;
    if (Math.hypot(ux, uz) < 0.5) return null;
    let best: Top | null = null, most = 0.5;
    for (const t of this.tops()) {
      const up = t.y - me.y, n = this.nearest(t, me.x, me.z), d = Math.hypot(n.x - me.x, n.z - me.z), to = t.on < 0 && d > 0.05 ? n : t, l = Math.hypot(to.x - me.x, to.z - me.z) || 1;
      const aim = ((to.x - me.x) * ux + (to.z - me.z) * uz) / l;
      if (up < CLIMB.least || up > CLIMB.most || d > PUSH.r + (t.on < 0 ? CLIMB.loft : CLIMB.near) || aim <= most) continue;
      if (t.on >= 0 && (this.lift?.i === t.on || Math.hypot(...bodies[t.on].v) > 3 || Math.abs((t.x - me.x) * uz - (t.z - me.z) * ux) > t.hx - GIVE + PUSH.r || bodies.some((o, k) => k !== t.on && o.p[1] > t.y && o.p[1] < t.y + 1.6 && Math.hypot(o.p[0] - t.x, o.p[2] - t.z) < 0.55))) continue;
      best = t;
      most = aim;
    }
    return best;
  }
  /** Moves this player up, over, or along with what is under them. */
  private stand(me: Walker, dt: number, id: string) {
    const now = (on: number) => (on < 0 ? this.loftTop() : this.top(on));
    if (dt <= 0) return; // the world held still for a moment
    const was = this.aloft || !!this.climb;
    this.easeOut(me, dt);
    const start = (t: Top) => {
      this.climb = { on: t.on, t: 0, takes: 0.32 + 0.25 * (t.y - me.y), from: [me.x, me.y, me.z], to: this.nearest(t, me.x, me.z, t.on < 0 ? 0.4 : 0.22), y: me.y, next: null };
      this.stood = null;
      this.fresh = true;
      this.lean = this.fall = 0;
      this.hit([me.x, me.y, me.z], 0.8);
      // hands on it stop it sliding
      const { bodies } = this.tumble;
      if (t.on >= 0) bodies.forEach((b, i) => { if (this.claims[i].keeper === id && Math.hypot(b.p[0] - t.x, b.p[2] - t.z) < 0.5) { b.v = [0, 0, 0]; b.w = [0, 0, 0]; } });
    };
    if (!this.climb && me.action === "dodge") { const t = this.reachFor(me); if (t) start(t); }
    if (this.climb) {
      const c = this.climb, t = now(c.on);
      // pressed again on the way up: that is for when they get there
      if (c.t > 0 && Math.hypot(me.dodgeX ?? 0, me.dodgeZ ?? 0) > 0.5) c.next = { x: me.dodgeX!, z: me.dodgeZ! };
      c.t += dt / c.takes;
      me.dodgeX = me.dodgeZ = me.vx = me.vz = 0;
      this.stopped = true;
      const at = t && this.nearest(t, c.to.x, c.to.z, c.on < 0 ? 0.4 : 0.22);
      if (!t || !at || Math.hypot(at.x - c.to.x, at.z - c.to.z) > 0.5 || Math.abs(t.y - c.from[1]) > CLIMB.most + 0.3) { this.climb = null; this.aloft = true; } // knocked out from under their hands
      else {
        c.to = at;
        const up = ease(c.t / 0.7), go = ease((c.t - 0.55) / 0.45);
        c.y = c.from[1] + (t.y - c.from[1]) * up;
        me.x = c.from[0] + (c.to.x - c.from[0]) * go;
        me.z = c.from[2] + (c.to.z - c.from[2]) * go;
        me.y = c.y;
        if (c.t >= 1) {
          this.climb = null;
          this.aloft = true;
          this.stood = { on: c.on, ...c.to, p: null };
          if (c.next) {
            me.dodgeX = c.next.x; me.dodgeZ = c.next.z;
            const on = this.reachFor(me);
            me.dodgeX = me.dodgeZ = 0;
            if (on) start(on);
          }
        }
      }
    } else if (this.aloft) {
      const s = this.stood, b = s && s.on >= 0 ? this.tumble.bodies[s.on] : null;
      // carried along by a stack that slides
      if (s && b) {
        if (s.p) { const dx = b.p[0] - s.p[0], dz = b.p[2] - s.p[2], k = Math.min(1, (CARRY * dt) / (Math.hypot(dx, dz) || 1)); me.x += dx * k; me.z += dz * k; s.x += dx * k; s.z += dz * k; }
        s.p = [...b.p];
      }
      const found = this.under(me.x, me.z, me.y), on = found && found.y > me.y - 0.3 ? found : null, pace = Math.hypot(me.vx ?? 0, me.vz ?? 0) / (this.stopped ? 1 - Math.exp(-10 * Math.max(dt, 1e-3)) : 1);
      this.stopped = false;
      if (pace < 0.3) this.fresh = false;
      if (on) {
        if (pace < 0.3) this.lean = 0;
        this.stood = { on: on.on, x: me.x, z: me.z, p: on.on >= 0 ? [...this.tumble.bodies[on.on].p] : null };
      } else if (s && now(s.on) && me.action !== "dodge" && this.lean < (this.fresh ? CLIMB.fresh : CLIMB.lean)) {
        // one stops at the edge, and steps off by meaning it
        this.lean += dt;
        me.x = s.x;
        me.z = s.z;
        me.vx = me.vz = 0;
        this.stopped = true;
        me.y = this.ground(s.x, s.z);
      } else this.stood = null;
    }
    this.at.x = me.x;
    this.at.z = me.z;
    if (was !== (this.aloft || !!this.climb)) this.block();
  }
  /** As this player's swing lands: what it lands on is sent off. */
  private strike(me: Walker, id: string) {
    const act = me.action ?? "", heavy = act === "heavy", due = this.swung;
    this.swung = (heavy || act.startsWith("light")) && me.hitDone === false;
    if (!due || this.swung || !me.hitDone || !(heavy || act.startsWith("light")) || this.climb) return;
    const arm = PLAY_ITEMS[me.main ?? "wpn_fists"] ?? PLAY_ITEMS.wpn_fists, weight = WEIGHT[arm.family ?? "fists"];
    if (!weight) return; // a bow's arrow is not in the hand
    const { bodies } = this.tumble, yaw = me.yaw ?? 0, fx = Math.sin(yaw), fz = Math.cos(yaw), level = me.y + BLOW.high, on = this.aloft && this.stood && this.stood.on >= 0 ? bodies[this.stood.on] : null;
    const found: { i: number; score: number; ux: number; uz: number; y: number }[] = [];
    bodies.forEach((b, i) => {
      const tall = reach(b, 0, 1, 0), dx = b.p[0] - me.x, dz = b.p[2] - me.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
      if (this.lift?.i === i || b.p[1] + tall < me.y + 0.1 || b.p[1] - tall > me.y + 1.9) return;
      if (on && b.p[1] <= on.p[1] + 0.05 && Math.hypot(b.p[0] - on.p[0], b.p[2] - on.p[2]) < 0.6) return; // what they stand on
      const gap = d - reach(b, ux, 0, uz), off = Math.acos(Math.max(-1, Math.min(1, ux * fx + uz * fz)));
      if (gap > (arm.range ?? 1.2) + BLOW.far || (off > (heavy ? BLOW.wide : BLOW.arc) && gap > 0.15) || off > 1.8) return;
      // not through the loft
      if (level < this.loft && [0.25, 0.5, 0.75].some((k) => this.inLoft(me.x + dx * k, me.z + dz * k))) return;
      const y = Math.min(b.p[1] + tall * 0.8, Math.max(b.p[1] - tall * 0.6, level));
      found.push({ i, score: Math.max(0, gap) + off * 0.8 + Math.abs(level - y) * 1.5, ux, uz, y });
    });
    found.sort((a, b) => a.score - b.score);
    // a light blow is spent on the first thing it meets, a heavy one goes on through
    found.slice(0, heavy ? 3 : 1).forEach(({ i, ux, uz, y }, k) => {
      this.take(i, id);
      const b = bodies[i], kind = b.kind, m = kind.mass, side = act === "light2" ? -0.3 : 0.3;
      const j = Math.min(BLOW.push * weight * (heavy ? BLOW.heavy : act === "light3" ? 1.25 : 1) * (k ? 0.5 : 1), BLOW.most * m);
      // mostly the way they face, somewhat away from them, and a little across with the swing
      let x = fx * 0.7 + ux * 0.5 + fz * side, z = fz * 0.7 + uz * 0.5 - fx * side;
      const l = Math.hypot(x, z) || 1;
      x /= l; z /= l;
      const J: V = [x * j, 0.16 * j, z * j], out = reach(b, ux, 0, uz) * 0.8, r: V = [-ux * out + fz * side * -0.4, y - b.p[1], -uz * out - fx * side * -0.4];
      const T: V = [r[1] * J[2] - r[2] * J[1], r[2] * J[0] - r[0] * J[2], r[0] * J[1] - r[1] * J[0]];
      const [tip, turn] = kind.shape === "crate" ? [(m * kind.half ** 2) / 1.5, (m * kind.half ** 2) / 1.5] : [m * (kind.r ** 2 * 0.35 + kind.half ** 2 / 3), 0.7 * m * kind.r ** 2];
      axes(b.q).forEach((a, n) => { const w = (a[0] * T[0] + a[1] * T[1] + a[2] * T[2]) / (n === 1 ? turn : tip); for (let c = 0; c < 3; c++) b.w[c] += a[c] * w; });
      const fast = Math.hypot(...b.w), slow = Math.min(1, 9 / (fast || 1));
      b.w = b.w.map((v) => v * slow) as V;
      b.v = b.v.map((v, c) => v + J[c] / m) as V;
      if (k) return;
      this.lastHit = 0;
      this.hit([b.p[0] - ux * out, y, b.p[2] - uz * out], 1.6 + (j / m) * 0.5);
    });
  }
  /** What this player is shoving, and the crate ahead that it is up against. Once begun on, slipping round the side of it is no matter. */
  private against(mine: Pusher, to: { x: number; z: number }, ours: (i: number) => boolean) {
    const { bodies } = this.tumble;
    let best: { i: number; on: number } | null = null, least = Infinity;
    bodies.forEach((b, i) => {
      const dx = b.p[0] - mine.x, dz = b.p[2] - mine.z, d = Math.hypot(dx, dz) || 1, ahead = (dx * to.x + dz * to.z) / d;
      const begun = this.begun?.i === i;
      if (!ours(i) || ahead < (begun ? -0.2 : 0.6) || d - reach(b, dx / d, 0, dz / d) - PUSH.r > HEAVE.near * (begun ? 2 : 1) || !this.loose(i) || this.busy.some((h) => h.y > b.p[1] && Math.hypot(h.x - b.p[0], h.z - b.p[2]) < 0.6)) return;
      bodies.forEach((o, j) => {
        const ox = o.p[0] - b.p[0], oz = o.p[2] - b.p[2], e = Math.hypot(ox, oz) || 1, on = (ox * to.x + oz * to.z) / e;
        const gap = e - reach(b, ox / e, 0, oz / e) - reach(o, ox / e, 0, oz / e), same = begun && this.begun?.on === j, miss = 2 - ahead - on + Math.max(0, gap) - (same ? 9 : 0);
        if (j === i || Math.abs(o.p[1] - b.p[1]) > 0.4 || on < (same ? 0 : 0.45) || gap > HEAVE.near || miss >= least || !(ours(j) || !this.claims[j].moving) || !this.table(j)) return;
        least = miss;
        best = { i, on: j };
      });
    });
    return best as { i: number; on: number } | null;
  }
  private heave(dt: number, id: string, mine: Pusher | undefined, wish: { x: number; z: number }) {
    const t = this.tumble, { bodies } = t, claims = this.claims, ours = (i: number) => claims[i].turn !== 0 && claims[i].keeper === id, pace = Math.hypot(wish.x, wish.z);
    if (!this.lift) {
      if (this.spare.size) {
        // done with it once they let go, turn away, or are well clear of it
        const [x, , z] = bodies[[...this.spare][1]].p, dx = x - (mine?.x ?? x), dz = z - (mine?.z ?? z);
        this.eased = pace < 0.3 || dx * wish.x + dz * wish.z < 0 ? this.eased + dt : 0;
        if (!mine || this.eased > 0.2 || Math.hypot(dx, dz) > 1.7) { this.spare.clear(); this.eased = 0; }
        this.strain = 0;
        return;
      }
      const to = { x: wish.x / (pace || 1), z: wish.z / (pace || 1) };
      this.eased = pace < 0.3 ? this.eased + dt : 0;
      if (this.eased > 0.15) this.spent = false;
      if (mine?.arms && bodies.some((b, i) => b.p[1] - this.floor(b.p[0], b.p[2], b.p[1]) > reach(b, 0, 1, 0) + 0.3 && t.touches(i, mine))) this.spent = true;
      const found = mine && pace >= 0.8 && !this.spent ? this.against(mine, to, ours) : null;
      this.strain = found ? this.strain + dt : Math.max(0, this.strain - dt);
      if (found) this.begun = found; else if (this.strain === 0) this.begun = null;
      if (!found || this.strain < HEAVE.after) return;
      const { i, on } = found;
      this.take(i, id);
      this.take(on, id);
      this.begun = null;
      this.strain = 0;
      this.spare = new Set([i, on]);
      this.lift = { i, on, t: 0, p: [...bodies[i].p], q: [...bodies[i].q], to };
    }
    const l = this.lift, b = bodies[l.i], under = bodies[l.on].p, drum = b.kind.shape === "barrel";
    l.t += dt / (HEAVE.takes * (drum ? 1.25 : 1));
    // let go of before it had the swing to get there, or somebody else's now: it drops from where it is
    const lost = !mine || (l.t < 0.35 && Math.hypot(mine.x - under[0], mine.z - under[2]) > 2.6) || !ours(l.i) || !ours(l.on) || !this.table(l.on, l.i);
    if (lost || l.t >= 1) {
      this.lift = null;
      b.v = [0, 0, 0]; b.w = [0, 0, 0];
      if (ours(l.i)) { t.held[l.i] = false; t.wake(l.i); }
      if (!lost) this.hit(b.p, 1.8);
      return;
    }
    const up = ease(l.t / 0.55), go = ease((l.t - 0.35) / 0.5), down = ease((l.t - 0.8) / 0.2), was = b.p;
    // its near edge comes up first
    const a = 0.11 * Math.sin(Math.PI * Math.min(1, l.t / 0.85));
    b.q = turned([l.to.z * Math.sin(a), 0, -l.to.x * Math.sin(a), Math.cos(a)], l.q);
    if (drum) {
      // set on whichever end is the nearer to being under it
      const y = axes(l.q)[1], end = y[1] < 0 ? -1 : 1, l1 = Math.hypot(y[0], y[2]) || 1, half = (Math.acos(Math.min(1, Math.abs(y[1]))) * ease((l.t - 0.1) / 0.7)) / 2, k = (Math.sin(half) * end) / l1;
      b.q = turned([-y[2] * k, 0, y[0] * k, Math.cos(half)], b.q);
    }
    const top = under[1] + reach(bodies[l.on], 0, 1, 0) + reach(b, 0, 1, 0) + 0.015;
    b.p = [l.p[0] + (under[0] - l.to.x * 0.04 - l.p[0]) * go, l.p[1] + (top + HEAVE.over * (1 - down) - l.p[1]) * up, l.p[2] + (under[2] - l.to.z * 0.04 - l.p[2]) * go];
    b.v = b.p.map((v, k) => (dt > 0 ? (v - was[k]) / dt : 0)) as V;
  }

  /**
   * One frame. `me` is this player where they may push (null when they cannot) and how they mean to walk, `others` the players seen here, by id;
   * `send` puts a message in this player's next bundle, and is absent when nobody else is in the world.
   */
  update(dt: number, id: string, me: Walker | null, others: readonly { id: string; x: number; y: number; z: number }[] = [], send?: (ev: YardEv) => void) {
    const t = this.tumble, { bodies } = t, claims = this.claims;
    this.lastHit -= dt;
    if (dt > 0) this.dt = dt;
    // walking into it, not only standing by it
    const wish = { x: me?.vx ?? 0, z: me?.vz ?? 0 }, meant = me?.vx !== undefined;
    if (!me) { if (this.climb) { this.climb = null; this.aloft = true; } } // down, but where they were
    else if (Math.hypot(me.x - YARD_PROPS.x, me.z - YARD_PROPS.z) < YARD_PROPS.r + 3) { this.hold(me); this.stand(me, dt, id); }
    else { this.aloft = false; this.climb = this.stood = null; this.ghosts.clear(); this.at = { x: me.x, z: me.z }; }
    if (me) this.strike(me, id); else this.swung = false;
    const who: Pusher[] = [];
    let mine: Pusher | undefined;
    const by = new Map<string, Pusher>();
    for (const h of me ? [{ id, x: me.x, y: me.y, z: me.z }, ...others] : others) {
      const o = this.was.get(h.id), k = dt > 0 ? 1 / Math.max(dt, 1 / 144) : 0;
      this.was.set(h.id, { x: h.x, z: h.z });
      if ((h.id === id && this.climb) || Math.abs(h.y - this.floor(h.x, h.z, h.y)) > 0.6 || Math.hypot(h.x - YARD_PROPS.x, h.z - YARD_PROPS.z) > YARD_PROPS.r + 1.5) continue;
      const vx = o ? (h.x - o.x) * k : 0, vz = o ? (h.z - o.z) * k : 0, far = Math.hypot(vx, vz) > 12;
      who.push({ x: h.x, y: h.y, z: h.z, vx: far ? 0 : vx, vz: far ? 0 : vz });
      by.set(h.id, who[who.length - 1]);
      if (h.id === id) mine = who[who.length - 1];
    }
    if (this.was.size > 16) this.was.clear();
    if (!meant) { wish.x = mine?.vx ?? 0; wish.z = mine?.vz ?? 0; }
    const pace = Math.hypot(wish.x, wish.z);
    if (mine && pace > 0.8) mine.arms = { x: wish.x / pace, z: wish.z / pace };
    // a stack gives way to a shove that is meant, not to somebody walking up to climb it
    const heap = mine && pace > 0.8 ? bodies.flatMap((b, i) => (bodies.some((o, k) => k !== i && Math.abs(o.p[1] - b.p[1]) > 0.35 && Math.hypot(o.p[0] - b.p[0], o.p[2] - b.p[2]) < 0.6) && Math.hypot(b.p[0] - mine!.x, b.p[2] - mine!.z) < 1.5 ? [i] : [])) : [];
    const leaning = heap.some((i) => t.touches(i, mine!));
    this.press = leaning ? this.press + dt : pace > 0.8 && this.press > PRESS ? this.press : 0;
    this.wait = new Set(this.press < PRESS ? heap : []);
    const into = (i: number) => !!mine && !this.spare.has(i) && !this.wait.has(i) && (bodies[i].p[0] - mine.x) * wish.x + (bodies[i].p[2] - mine.z) * wish.z > 0.12 && t.touches(i, mine);
    let stir = false;
    claims.forEach((c, i) => {
      c.heard += dt;
      c.sent += dt;
      const ours = c.turn !== 0 && c.keeper === id, busy = !ours && c.moving && c.heard < ORPHAN;
      // a shoulder to it, or something of ours against it; or whoever had it has gone and left it in the air
      const them = busy ? by.get(c.keeper) : undefined;
      c.left = them && t.touches(i, them) ? 0 : c.left + dt;
      const shoulder = (!busy || c.left > 0.3) && (!ours || t.rest[i]) && into(i), struck = !ours && !busy && t.met.has(i), orphan = !ours && c.moving && c.heard > (others.some((o) => o.id === c.keeper) ? BEAT * 1.5 : ORPHAN * 1.5);
      if (!shoulder && !struck && !orphan) return;
      stir = true;
      this.take(i, id);
    });
    this.busy = [...others, ...(me ? [me] : [])].filter((h) => h.y - this.ground(h.x, h.z) > 0.4);
    this.heave(dt, id, mine, wish);
    if (mine) mine.spare = this.wait.size ? new Set([...this.spare, ...this.wait]) : this.spare;
    const follows = claims.map((c, i) => c.goal !== null && this.follow(i, c, dt));
    claims.forEach((c, i) => (t.held[i] = c.turn === 0 || c.keeper !== id || this.lift?.i === i));
    bodies.forEach((b, i) => {
      if (t.held[i] || t.rest[i]) return;
      const x = b.p[0] - YARD_PROPS.x, z = b.p[2] - YARD_PROPS.z, d = Math.hypot(x, z) || 1, out = (b.v[0] * x + b.v[2] * z) / d, most = Math.max(0, YARD_PROPS.r - EDGE.stop - d) * 5;
      if (d < YARD_PROPS.r - EDGE.from || out <= most) return;
      b.v[0] -= (x / d) * (out - most);
      b.v[2] -= (z / d) * (out - most);
    });
    t.update(dt, who);
    if (stir || t.awake || follows.includes(true) || claims.some((c) => c.keeper === id && c.moving)) { this.block(); this.draw(); }
    if (me && this.self === me) this.haunt(me);
    const due: number[] = [];
    claims.forEach((c, i) => {
      if (c.turn === 0) return;
      if (c.keeper !== id) { if ((c.tell && c.sent > 0.5) || Math.min(c.heard, c.sent) > BEAT * 2.5) due.push(i); return; }
      const live = !t.rest[i];
      if (c.moving && !live) c.again = true;
      if ((c.moving && !live) || c.sent > (live ? TICK : BEAT) || (c.tell && c.sent > 0.5)) due.push(i);
      c.moving = live;
    });
    if (!due.length || !send) return;
    claims.forEach((c, i) => { if (c.turn && c.keeper === id && c.sent > BEAT / 2 && !due.includes(i) && !c.again) due.push(i); }); // the quiet ones go together
    send({ k: "yd", h: Math.round(this.loud * 100) / 100, b: due.map((i) => {
      const c = claims[i], { p, q } = c.goal ?? bodies[i];
      // that it has stopped is said twice, in case the first is lost
      c.sent = c.again && !c.moving ? BEAT - 0.6 : 0;
      if (!c.moving) c.again = false;
      c.tell = false;
      return [i, c.turn, c.keeper, c.moving && c.keeper === id ? 1 : 0, ...[p[0] - YARD_PROPS.x, p[1] - this.base, p[2] - YARD_PROPS.z].map((v) => Math.round(v * 1000)), ...q.map((v) => Math.round(v * 10000))];
    }) });
    this.loud = 0;
  }
  /** Eases one towards where its keeper has it. */
  private follow(i: number, c: Claim, dt: number) {
    const b = this.tumble.bodies[i], g = c.goal!, k = 1 - Math.exp(-dt * 14), on = b.q.reduce((n, v, j) => n + v * g.q[j], 0), from = b.p;
    if (!c.moving && Math.hypot(...b.p.map((v, j) => g.p[j] - v)) < 1e-4 && Math.abs(on) > 0.99999) {
      Object.assign(b, { p: g.p, q: g.q, v: [0, 0, 0], w: [0, 0, 0] });
      c.goal = null;
      return true;
    }
    b.p = b.p.map((v, j) => v + (g.p[j] - v) * k) as V;
    b.v = b.p.map((v, j) => (dt > 0 ? (v - from[j]) / dt : 0)) as V;
    const q = b.q.map((v, j) => v + (g.q[j] * (on < 0 ? -1 : 1) - v) * k), l = Math.hypot(...q);
    b.q = q.map((v) => v / l) as Q;
    return true;
  }

  /** What another player's client says of the yard. Anything malformed, or out of reach or of the yard, is dropped. */
  receive(ev: { [key: string]: unknown }, id: string) {
    if (!Array.isArray(ev.b) || ev.b.length > TIDY.length) return;
    let went = 0.02, at: V | null = null;
    for (const row of ev.b as unknown[]) {
      if (!Array.isArray(row) || row.length !== 11) continue;
      const [i, turn, keeper, m, ...n] = row as [number, number, string, number, ...number[]];
      const c = Number.isInteger(i) ? this.claims[i] : undefined;
      if (!c || !Number.isInteger(turn) || turn === 0 || (turn | 0) !== turn || typeof keeper !== "string" || !keeper || keeper.length > 64 || !n.every((v) => typeof v === "number" && Number.isFinite(v))) continue;
      const p: V = [YARD_PROPS.x + n[0] / 1000, this.base + n[1] / 1000, YARD_PROPS.z + n[2] / 1000], l = Math.hypot(...n.slice(3)), up = p[1] - this.ground(p[0], p[2]), off = Math.hypot(Math.max(LOFT.x0 - p[0], 0, p[0] - LOFT.x1), Math.max(LOFT.z0 - p[2], 0, p[2] - LOFT.z1)), high = Math.max(1.8, LOFT.up + 1.4 - Math.max(0, off - 1.5) * 0.7); // one struck off the loft comes down some way out
      if (l < 1000 || Math.hypot(n[0], n[2]) > (YARD_PROPS.r + 0.5) * 1000 || up < 0.15 || up > high) continue;
      if (turn === c.turn ? keeper > c.keeper : !later(turn, c.turn)) { c.tell = true; continue; } // behind the times
      if (keeper === id && c.keeper === id && turn === c.turn) continue;
      const b = this.tumble.bodies[i], far = Math.hypot(...p.map((v, j) => v - b.p[j]));
      if (far > went) { went = far; at = p; }
      if (keeper !== c.keeper) c.left = 0;
      Object.assign(c, { turn, keeper, goal: { p, q: n.slice(3).map((v) => v / l) as Q }, heard: 0, moving: m === 1 && keeper !== id, tell: false });
    }
    if (at && typeof ev.h === "number" && ev.h > 0.05) this.knocked({ x: at[0], y: at[1], z: at[2] }, Math.min(1, ev.h));
  }
}
