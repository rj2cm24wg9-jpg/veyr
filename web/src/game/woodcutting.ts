import * as THREE from "three";
import { stepBrush } from "./engine/brush.ts";
import { FibreStands, flaxGeo, type FibreNode } from "./fibre.ts";
import { HerbPatches, isHerb, type HerbNode } from "./herbs.ts";
import { windyBatch } from "./engine/kit.ts";
import { lowTier } from "./engine/lowTier.ts";
import { rng } from "./engine/noise.ts";
import { Shape, type Rgb } from "./shape.ts";
import { LIMBS, Windfall, limbGeo } from "./windfall.ts";
import { isPine } from "./world/pine.ts";
import { surface } from "./engine/surface.ts";
import { tag } from "./engine/tag.ts";
import { FallingTree, LogPile, clearFall, newLog, type Ground, type LogBody, type Solid } from "./systems/timber.ts";

/** What this layer needs to know of a choppable tree: the same node the realm counts. */
export type ChopTree = { id: string; tier: number; x: number; y: number; z: number; max: number; mesh: THREE.InstancedMesh };
export type ChopFx = {
  /** a puff of chips, leaves or dust */
  burst(n: number, x: number, y: number, z: number, speed: number, color: number, life: number, size: number, o?: { up?: number; grav?: number; drag?: number; spread?: number }): void;
  /** the crown hits the ground here */
  landed(at: { x: number; y: number; z: number }): void;
  /** the butt drops off the stump here */
  dropped?(at: { x: number; y: number; z: number }): void;
  rustle?(at: { x: number; y: number; z: number }, loud: number): void;
  /** the lie of the land, and what stands on it; without them the wood falls on flat, empty ground */
  ground?: Ground;
  solid?: Solid;
};

/** Marks show from this far off; past it the wood reads as woods. */
export const MARK_RANGE = 38;
/**
 * Low: a rock or plant to gather shows out to this many times its own size (a flint patch 40 m, a boulder 60 m, an iron
 * seam 90 m), where it is a few pixels tall. It grows in over the last fifth of the way, so it never appears at full size.
 */
export const GATHER_SIGHT = 45;
/** a stand of flax, as gatherSize measures it: gone by 54 m */
const FIBRE_RADIUS = 1.2;
/** a patch of herbs: gone by 40 m */
const HERB_RADIUS = 0.9;
/** a fallen limb: gone by 45 m, where the log it replaces was */
const LIMB_RADIUS = 1;
type Patch = { x: number; z: number; body: THREE.Mesh; radius: number };
export const gatherSize = (away: number, radius: number) => Math.min(1, Math.max(0, (1 - away / (radius * GATHER_SIGHT)) * 5));
/** The realm's own wait before a cut tree stands again (vm_gather). */
export const REGROW_SECONDS = 75;
export const FALL_SECONDS = 1.7;
const CRACK = 0.35, LIE = 2.9, SINK = 1.2, SHUDDER = 0.45, RISE = 2.6;
const MAX_TREES = 16, MAX_LOGS = 9;
/**
 * The player's own logs lie where they land, in one heap, until the chopping stops: this long after the last cut, or
 * this long once the tree is down and the heap can be seen to settle. Then the top one comes to hand, and the next.
 */
const REST = 2.6, HEAPED = 3, HOP = 0.38, NEXT = 0.16;
/** Walking this far off from the stump brings them along at once. */
const LEAVE = 4.5;

/** The size and turn world/nodes.ts gives tree `i` of its instanced mesh. */
export const treeSize = (tier: number) => (tier >= 4 ? 1.9 : tier >= 2 ? 1.5 : 1);
export const treeTurn = (i: number) => rng(i + 33)() * Math.PI * 2;

/** How far a felled tree has tipped, in radians: it cracks and leans, then goes over, and rocks once as it lands. */
export function fallAngle(t: number) {
  if (t < CRACK) return 0.05 * (t / CRACK);
  const k = Math.min(1, (t - CRACK) / (FALL_SECONDS - CRACK));
  const after = Math.max(0, t - FALL_SECONDS);
  return 0.05 + 1.45 * k ** 2.6 - 0.07 * Math.exp(-after * 5) * Math.abs(Math.sin(after * 9));
}

const BARK: Rgb = [0.2, 0.13, 0.075], PALE: Rgb = [0.72, 0.5, 0.27], HEART: Rgb = [0.42, 0.24, 0.1], CUT: Rgb = [0.12, 0.06, 0.025];
const BONE: Rgb = [0.9, 0.82, 0.64], COPPER: Rgb = [0.72, 0.2, 0.05], GOLD: Rgb = [0.8, 0.52, 0.1];
/** Forester's marks, a broad band of paint and a cloth tied over it: bone and copper on pine, the reverse on oak, old gold on ironwood. */
const PAINT: readonly (readonly [Rgb, Rgb])[] = [[BONE, COPPER], [COPPER, BONE], [GOLD, BONE]];

/** The young tree's trunk: its radius and lean at height y (engine/kit.ts treeGeo("young", 47)). */
const trunkR = (y: number) => 0.178 - y * 0.0185;
const leanX = (y: number) => -0.0125 * y, leanZ = (y: number) => 0.0155 * y;

/** A broad brushed band, readable from across a clearing on a phone, with a cloth knotted round it whose tails hang down the paint. */
export function markGeo(paint: Rgb, cloth: Rgb = paint) {
  const s = new Shape();
  const ring = (n: number, y0: number, h: number, out: number, rough: number, c: Rgb) => {
    let first = 0;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, wob = Math.sin(i % n * 2.4 + y0 * 9) * rough;
      for (const y of [y0 + wob * 0.6, y0 + h + wob]) {
        const r = trunkR(y) + out, k = y > y0 + h / 2 ? 1 : 0.8;
        const id = s.v(leanX(y) + Math.sin(a) * r, y, leanZ(y) + Math.cos(a) * r, [c[0] * k, c[1] * k, c[2] * k]);
        if (!i && y < y0 + h / 2) first = id;
      }
      if (i) { const b = first + i * 2; s.quad(b - 2, b, b + 1, b - 1); }
    }
  };
  ring(8, 1.2, 0.56, 0.02, 0.035, paint);
  ring(8, 1.68, 0.11, 0.027, 0.012, cloth);
  // a pair of tails on each side, parting as they hang, so the knot shows from most ways round
  for (const [a, lean, y1] of [[0.5, -0.5, 1.42], [0.6, 0.35, 1.31], [3.6, -0.4, 1.33], [3.7, 0.5, 1.45]]) {
    const at = (da: number, y: number, k: number) => { const r = trunkR(y) + 0.033; return s.v(leanX(y) + Math.sin(a + da) * r, y, leanZ(y) + Math.cos(a + da) * r, [cloth[0] * k, cloth[1] * k, cloth[2] * k], y < 1.7 ? -1 : 0); };
    s.quad(at(-0.12, 1.72, 1), at(lean - 0.2, y1, 0.75), at(lean + 0.2, y1 + 0.05, 0.85), at(0.12, 1.72, 1));
  }
  return s.done();
}

/** How high the axe bites: just over the stump, so the trunk parts there. */
const CUT_Y = 0.5;

/** An axe cut on the +z side of the trunk: a pale upper face and a paler lower one meeting in a dark line. */
export function notchGeo() {
  const s = new Shape(), n = 8, y0 = CUT_Y;
  for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * 2.5, open = Math.cos((i / n - 0.5) * Math.PI) * 0.13;
    for (const [dy, c, out] of [[open * 1.25, HEART, 0.02], [0.012, PALE, 0.016], [0, CUT, 0.014], [-0.012, PALE, 0.016], [-open * 0.7, PALE, 0.02]] as const) {
      const r = trunkR(y0) + out;
      s.v(leanX(y0) + Math.sin(a) * r, y0 + dy, leanZ(y0) + Math.cos(a) * r, c);
    }
    if (i) for (let k = 0; k < 4; k++) { const b = i * 5 + k; s.quad(b - 5, b - 4, b + 1, b); }
  }
  const g = s.done(), nor = g.getAttribute("normal");
  // light it as a hollow: the upper face looks down into the cut, the lower one up at the sky
  for (let i = 0; i < nor.count; i++) {
    const a = (Math.floor(i / 5) / n - 0.5) * 2.5, up = i % 5 < 2 ? -0.85 : 0.85;
    nor.setXYZ(i, Math.sin(a) * 0.53, up, Math.cos(a) * 0.53);
  }
  return g;
}

/** A cut length of wood lying along x: bark round it, rings on its ends. */
export function logGeometry() {
  const s = new Shape(), n = 8, r = 0.12, half = 0.3;
  for (const e of [-1, 1]) {
    const mid = s.v(e * half, 0, 0, HEART);
    let was = -1;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, id = s.v(e * half, Math.sin(a) * r, Math.cos(a) * r, PALE);
      if (i) e > 0 ? s.tri(mid, id, was) : s.tri(mid, was, id);
      was = id;
    }
  }
  const base = 2 * (n + 2);
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, k = 0.75 + 0.4 * (i % 2);
    for (const e of [-1, 1]) s.v(e * half, Math.sin(a) * r * 1.03, Math.cos(a) * r * 1.03, [BARK[0] * k, BARK[1] * k, BARK[2] * k]);
    if (i) { const b = base + i * 2; s.quad(b - 2, b - 1, b + 1, b); }
  }
  return s.done();
}

/** New growth from the stump: a few leaning stems with leaves, one unit tall. */
export function shootGeo() {
  const s = new Shape(), r = rng(71);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + r(), lean = 0.18 + r() * 0.22, h = 0.65 + r() * 0.35;
    const dx = Math.sin(a), dz = Math.cos(a), at = (t: number, side = 0, up = 0): [number, number, number] =>
      [dx * (0.13 + lean * t) + dz * side, h * t + up, dz * (0.13 + lean * t) - dx * side];
    s.tri(s.v(...at(0, -0.018), BARK), s.v(...at(0, 0.018), BARK), s.v(...at(1), [0.2, 0.24, 0.07], h));
    for (let l = 1; l <= 4; l++) {
      const t = l / 4.2, w = 0.17 * (1.15 - t * 0.5) * (l % 2 ? 1 : -1), k = 0.75 + r() * 0.5;
      const c: Rgb = [0.2 * k, 0.29 * k, 0.07 * k];
      const root = s.v(...at(t), c, h * t), low = s.v(...at(t, w * 0.55, -0.03), c, h * t), tip = s.v(...at(t, w, 0.08), [0.34 * k, 0.38 * k, 0.1 * k], h * t), top = s.v(...at(t, w * 0.4, 0.1), c, h * t);
      s.quad(root, low, tip, top);
    }
  }
  return s.done();
}

/** A pine seedling, one unit tall: a stem with three skirts of new needles, pale at the tips so it reads against the grass. */
export function seedlingGeo() {
  const s = new Shape(), dark: Rgb = [0.07, 0.15, 0.06], tip: Rgb = [0.34, 0.47, 0.17];
  s.quad(s.v(-0.025, 0, 0, BARK), s.v(0.025, 0, 0, BARK), s.v(0.012, 0.5, 0, BARK, 0.5), s.v(-0.012, 0.5, 0, BARK, 0.5));
  for (let t = 0; t < 3; t++) {
    const top = s.v(0, 0.5 + t * 0.25, 0, tip, 0.5 + t * 0.25), r = 0.3 - t * 0.08, y = 0.14 + t * 0.24;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + t * 0.5, p = (da: number, k: number, dy: number, c: Rgb) => s.v(Math.sin(a + da) * r * k, y + dy, Math.cos(a + da) * r * k, c, y + dy);
      s.quad(top, p(-0.42, 0.72, 0.07, dark), p(0, 1, 0, tip), p(0.42, 0.72, 0.07, dark));
    }
  }
  return s.done();
}

/** How far out from the middle of the stump a seedling stands, clear of the cut face, and how tall it gets. */
const BESIDE = 0.6, SEEDLING = 1.7;

/**
 * How big the new growth is, 0 to 1. It comes up once the felled tree has gone, gains height for as long as the realm keeps
 * the tree away, and gives way when the tree is back and has outgrown it.
 */
export function newGrowth(standing: boolean, fell: number, rise: number, regrow: number) {
  if (standing) return 1 - smooth((rise / RISE - 0.4) / 0.35);
  return smooth((fell - FALL_SECONDS - LIE - SINK) / 1.2) * (0.3 + 0.7 * Math.min(1, Math.max(0, 1 - regrow / REGROW_SECONDS)));
}

type Tree = {
  node: ChopTree; i: number; slot: number; size: number; turn: number; left: number;
  /** seconds since the last cut, since it was felled, since it stood again */
  cut: number; fell: number; rise: number;
  /** which way the axe came from, and which way it goes over */
  dx: number; dz: number; landed: boolean; moved: boolean;
  body: FallingTree | null;
};
/** `hop`: seconds since it left the ground for the player's hand, or -1 while it lies there. */
type Log = { t: number; mine: boolean; hop: number; tree: Tree; body: LogBody };

type Left = (n: unknown) => number;
const NONE: readonly object[] = [];
const UP = new THREE.Vector3(0, 1, 0);
const pos = new THREE.Vector3(), scale = new THREE.Vector3(), axis = new THREE.Vector3();
const quat = new THREE.Quaternion(), yaw = new THREE.Quaternion();
const m4 = new THREE.Matrix4(), local = new THREE.Matrix4(), band = new THREE.Matrix4();
const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/**
 * WOODCUT-01: the part of woodcutting the player can see. The realm owns every tree's count, the wood it gives and
 * when it stands again (vm_gather); this reads that count each frame and shows it: painted trees to look for, a cut
 * that deepens, a log that comes to hand, a real fall, and new growth on the stump. It never grants anything.
 * One batched draw for all of it, and none when no such tree is near.
 */
export class Woodcutting {
  readonly root: THREE.BatchedMesh;
  private readonly fx: ChopFx;
  private readonly marks: number[] = [];
  private readonly notches: number[] = [];
  private readonly shoots: number[] = [];
  private readonly logIds: number[] = [];
  private readonly paint: number[];
  /** what grows back: leafy shoots, or a seedling where a pine stood */
  private readonly shoot: number[];
  private readonly fibre = new FibreStands(flaxGeo());
  private readonly herbs = new HerbPatches();
  private readonly windfall: Windfall;
  private readonly limbIds: number[] = [];
  private readonly logs: (Log | null)[] = Array(MAX_LOGS).fill(null);
  private from: readonly unknown[] | null = null;
  private trees: Tree[] = [];
  private patches: Patch[] = [];
  private mine = 9;
  /** how many things the zone held when its harvest trees were last cleared of props */
  private dressed = -1;
  /** seconds since a log last left for the player's hand */
  private gave = 9;
  /** the ground height used when the world gives none */
  private level = 0;
  private readonly pile: LogPile;
  private readonly ground: Ground;

  constructor(fx: ChopFx) {
    this.fx = fx;
    this.ground = (x, z) => (fx.ground ? fx.ground(x, z) : this.level);
    this.pile = new LogPile(this.ground, fx.solid);
    const parts = [...PAINT.map(([band, cloth]) => markGeo(band, cloth)), notchGeo(), logGeometry(), shootGeo(), seedlingGeo(), limbGeo()];
    const verts = parts.reduce((n, g) => n + g.getAttribute("position").count, 0), index = parts.reduce((n, g) => n + g.index!.count, 0);
    const mat = windyBatch(surface({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.92 }));
    this.root = tag(new THREE.BatchedMesh(MAX_TREES * 3 + MAX_LOGS + LIMBS, verts, index, mat), "prop", "shared");
    this.root.name = "woodcutting";
    this.root.receiveShadow = true;
    this.root.sortObjects = false;
    this.root.frustumCulled = false;
    const ids = parts.map((g) => { const id = this.root.addGeometry(g); g.dispose(); return id; });
    this.paint = ids.slice(0, 3);
    this.shoot = [ids[5], ids[6]];
    const add = (geo: number) => { const id = this.root.addInstance(geo); this.root.setVisibleAt(id, false); return id; };
    for (let i = 0; i < MAX_TREES; i++) { this.marks.push(add(ids[0])); this.notches.push(add(ids[3])); this.shoots.push(add(ids[5])); }
    for (let i = 0; i < MAX_LOGS; i++) this.logIds.push(add(ids[4]));
    for (let i = 0; i < LIMBS; i++) this.limbIds.push(add(ids[7]));
    this.windfall = new Windfall(this.ground, fx);
    this.root.visible = false;
  }

  /** `chopping`: this player's own cut is with the realm, so the next log that comes off nearby is theirs. */
  update<N extends object>(dt: number, nodes: readonly N[] = NONE as readonly N[], left: (n: N) => number, regrow: (id: string) => number, hero: { x: number; y: number; z: number }, chopping: boolean) {
    stepBrush(dt, hero); // the undergrowth parts round the woodcutter as they walk
    if (nodes !== this.from) this.enter(nodes, left as unknown as Left);
    if (this.fibre.mesh.parent !== this.root.parent) this.root.parent?.add(this.fibre.mesh, this.herbs.root);
    this.mine = chopping ? 0 : this.mine + dt;
    const low = lowTier();
    for (const p of this.patches) {
      const k = low ? gatherSize(Math.hypot(p.x - hero.x, p.z - hero.z), p.radius) : 1;
      p.body.visible = k > 0;
      if (k > 0) p.body.scale.setScalar(k);
    }
    this.fibre.update(dt, left as unknown as Left, regrow, REGROW_SECONDS, hero, (away) => (low ? gatherSize(away, FIBRE_RADIUS) : away < 140 ? 1 : 0));
    this.herbs.update(dt, left as unknown as (n: HerbNode) => number, regrow, REGROW_SECONDS, hero, (away) => (low ? gatherSize(away, HERB_RADIUS) : away < 140 ? 1 : 0));
    this.clear();
    let any = false;
    for (const t of this.trees) any = this.tree(t, dt, (left as unknown as Left)(t.node), regrow(t.node.id), hero) || any;
    if (this.logs.some(Boolean)) {
      this.gather(dt, hero);
      const loose = this.logs.flatMap((l) => (l && l.hop < 0 ? [l.body] : [])); // what lay on one that has left comes down
      this.pile.update(dt, loose, this.trees.flatMap((t) => (t.body ? [t.body] : [])), hero);
      for (let i = 0; i < MAX_LOGS; i++) any = this.log(i, dt, hero) || any;
    }
    any = this.windfall.update(dt, left as unknown as Left, regrow, hero, (away) => (low ? gatherSize(away, LIMB_RADIUS) : away < 90 ? 1 : 0),
      (i, at) => { this.root.setVisibleAt(this.limbIds[i], !!at); if (at) this.root.setMatrixAt(this.limbIds[i], at); }) || any;
    this.root.visible = any;
  }

  /**
   * A tree that can be felled stands alone on its spot. The world dresses wood nodes with models nobody can cut, which hid
   * the paint and were still standing once the tree was down. They load late, so look again whenever something is added.
   */
  private clear() {
    const home = this.trees[0]?.node.mesh.parent;
    if (!home || home.children.length === this.dressed) return;
    this.dressed = home.children.length;
    for (const o of home.children) {
      if ((o as THREE.InstancedMesh).isInstancedMesh) continue; // the trees themselves, and everything planted in bulk
      const { x, z } = o.position;
      if (this.trees.some(({ node: n }) => Math.abs(n.x - x) < 0.01 && Math.abs(n.z - z) < 0.01)) o.visible = false;
    }
  }

  /** Another zone's trees: leave the old ones as their own builder had them. */
  private enter(nodes: readonly object[], left: Left) {
    for (const t of this.trees) if (t.moved) this.stand(t, t.left > 0 ? 1 : 0);
    this.logs.fill(null);
    for (const id of [...this.marks, ...this.notches, ...this.shoots, ...this.logIds, ...this.limbIds]) this.root.setVisibleAt(id, false);
    this.from = nodes;
    this.dressed = -1;
    const seen = new Map<THREE.Object3D, number>();
    this.trees = [];
    this.patches = [];
    const fibre: FibreNode[] = [], herbs: HerbNode[] = [];
    let fallen: ChopTree | null = null;
    for (const n of nodes as readonly (ChopTree & { growTree?: unknown })[]) {
      if (!n.growTree) {
        // the node's own holder shrinks as it is spent, so this sizes the one mesh inside it
        const body = n.mesh?.children[0] as THREE.Mesh | undefined;
        if (isHerb((n as { kind?: string }).kind)) {
          if (body) body.visible = false; // the plants stand in its place
          herbs.push(n as unknown as HerbNode);
          continue;
        }
        if (!body?.isMesh) continue;
        if ((n as { kind?: string }).kind === "fibre") {
          body.visible = false; // the flax stands in its place
          fibre.push(n);
          continue;
        }
        if ((n as { kind?: string }).kind === "wood" && !fallen) {
          body.visible = false; // limbs from the tree above it lie there instead of a log
          fallen = n;
          continue;
        }
        if (!body.geometry.boundingSphere) body.geometry.computeBoundingSphere();
        this.patches.push({ x: n.x, z: n.z, body, radius: body.geometry.boundingSphere!.radius });
        continue;
      }
      const i = seen.get(n.mesh) ?? 0;
      seen.set(n.mesh, i + 1);
      const slot = this.trees.length;
      if (slot >= MAX_TREES) break;
      this.trees.push({ node: n, i, slot, size: treeSize(n.tier), turn: treeTurn(i), left: left(n), cut: 9, fell: 99, rise: 99, dx: 0, dz: 1, landed: true, moved: false, body: null });
      this.root.setGeometryIdAt(this.marks[slot], this.paint[n.tier >= 4 ? 2 : n.tier >= 2 ? 1 : 0]);
      this.root.setGeometryIdAt(this.shoots[slot], this.shoot[isPine(n) ? 1 : 0]);
    }
    this.fibre.enter(fibre, left);
    this.herbs.enter(herbs, left as unknown as (n: HerbNode) => number, this.fx.ground);
    this.windfall.enter(fallen, left);
  }

  private tree(t: Tree, dt: number, left: number, regrow: number, hero: { x: number; y: number; z: number }) {
    const n = t.node, away = Math.hypot(hero.x - n.x, hero.z - n.z), near = away < MARK_RANGE;
    if (left < t.left) {
      t.cut = 0;
      t.dx = away > 0.05 ? (hero.x - n.x) / away : 0;
      t.dz = away > 0.05 ? (hero.z - n.z) / away : 1;
      if (near) {
        const y = n.y + CUT_Y * t.size, r = 0.2 * t.size;
        this.fx.burst(9, n.x + t.dx * r, y, n.z + t.dz * r, 2.6, 0xc99a5c, 0.75, 0.09, { up: 1.7, grav: 9 });
        this.drop(t, away < 3.4 && this.mine < 0.4);
      }
      if (left <= 0) {
        t.fell = 0; t.landed = false;
        this.level = n.y;
        const [fx, fz] = clearFall(n.x, n.z, t.size, -t.dx, -t.dz, this.fx.solid);
        t.body = new FallingTree({ x: n.x, y: n.y, z: n.z, size: t.size, fx, fz, side: t.i % 2 ? 1 : -1 }, this.ground, fallAngle, FALL_SECONDS, () => this.trees.flatMap((o) => (o.body && o.fell < FALL_SECONDS + LIE ? [o.body] : [])));
      }
    } else if (left > 0 && t.left <= 0) { t.rise = 0; t.body = null; }
    t.left = left;
    t.cut += dt; t.fell += dt; t.rise += dt;

    let tilt = 0, size = 1, busy = true;
    if (left <= 0) {
      const b = t.body;
      if (b && t.fell < FALL_SECONDS + LIE + SINK) {
        const dropped = b.buttHit;
        b.update(dt);
        size = 1 - smooth((t.fell - FALL_SECONDS - LIE) / SINK);
        if (!t.landed && b.crownHit) {
          t.landed = true;
          if (near) {
            for (const [k, c] of [[0.55, 0x7d7a35], [0.8, 0xa07a34], [1, 0x6b7038]] as const)
              this.fx.burst(9, b.a.x + (b.b.x - b.a.x) * k, b.a.y + (b.b.y - b.a.y) * k, b.a.z + (b.b.z - b.a.z) * k, 3.2, c, 1.3, 0.17, { up: 2, grav: 3.2, drag: 2 });
            this.fx.landed(n);
          }
        }
        if (!dropped && b.buttHit && near) {
          this.fx.burst(7, b.a.x, b.a.y, b.a.z, 1.6, 0x8a7a5c, 0.7, 0.14, { up: 0.9, grav: 4, drag: 2 });
          this.fx.dropped?.(b.a);
        }
      } else busy = false;
      if (!busy && t.moved) this.stand(t, 0);
    } else if (t.rise < RISE) size = 0.12 + 0.88 * smooth(t.rise / RISE);
    else if (t.cut < SHUDDER) tilt = 0.035 * Math.sin(t.cut * 34) * (1 - t.cut / SHUDDER);
    else busy = false;
    if (left <= 0 && busy) this.lying(t, size);
    else this.pose(t, tilt, size);
    if (busy) { t.moved = true; n.mesh.setMatrixAt(t.i, m4); n.mesh.instanceMatrix.needsUpdate = true; }
    else if (left > 0 && t.moved) this.stand(t, 1);

    const alive = left > 0 || (busy && size > 0.98);
    const mark = near && alive, notch = mark && left < n.max, grown = near ? newGrowth(left > 0, t.fell, t.rise, regrow) : 0, shoot = grown > 0;
    if (mark) { // the paint comes up through the bark as the player nears, so it never blinks on
      const k = 0.78 + 0.22 * smooth((MARK_RANGE - away) / 6);
      band.multiplyMatrices(m4, local.makeScale(k, 1, k));
      this.root.setMatrixAt(this.marks[t.slot], band);
    }
    this.root.setVisibleAt(this.marks[t.slot], mark);
    if (notch) {
      const deep = Math.min(1, (n.max - left) / Math.max(1, n.max - 1));
      const open = 0.35 + 1.0 * deep;
      // the cut faces the axe: turn it from the tree's own +z, and open it about its own height
      local.makeRotationY(Math.atan2(t.dx, t.dz) - t.turn);
      local.scale(scale.set(1, open, 1));
      local.setPosition(0, CUT_Y * (1 - open), 0);
      m4.multiply(local);
    }
    this.put(this.notches[t.slot], notch);
    if (shoot) {
      if (isPine(n)) { // off to one side of whoever cut it, so neither hides the other
        const x = n.x + (t.dx * 0.25 + t.dz * 0.97) * BESIDE, z = n.z + (t.dz * 0.25 - t.dx * 0.97) * BESIDE;
        m4.compose(pos.set(x, this.fx.ground ? this.fx.ground(x, z) : n.y, z), yaw.setFromAxisAngle(UP, t.turn), scale.setScalar(grown * SEEDLING));
      } else m4.compose(pos.set(n.x, n.y + 0.3 * t.size, n.z), yaw.setFromAxisAngle(UP, t.turn), scale.setScalar(grown * 1.25 * t.size));
    }
    this.put(this.shoots[t.slot], shoot);
    return mark || shoot;
  }

  /** Writes the instance at its matrix (left in m4) when shown. */
  private put(id: number, show: boolean) {
    this.root.setVisibleAt(id, show);
    if (show) this.root.setMatrixAt(id, m4);
  }

  /** The tree's own matrix, tipped `tilt` radians away from the axe, into m4. */
  private pose(t: Tree, tilt: number, size: number) {
    quat.setFromAxisAngle(axis.set(-t.dz, 0, t.dx), tilt).multiply(yaw.setFromAxisAngle(UP, t.turn));
    m4.compose(pos.set(t.node.x, t.node.y, t.node.z), quat, scale.setScalar(t.size * size));
  }

  /** The felled tree where its body has it, into m4. As it goes it settles down into the ground where it lies. */
  private lying(t: Tree, size: number) {
    const { a, b, roll } = t.body!;
    axis.set(b.x - a.x, b.y - a.y, b.z - a.z).normalize();
    quat.setFromUnitVectors(UP, axis).premultiply(yaw.setFromAxisAngle(axis, roll)).multiply(yaw.setFromAxisAngle(UP, t.turn));
    // it goes down nearly whole and only dwindles once most of it is under
    const gone = 1 - size, full = 1 - gone * gone * gone, k = (1 - full) * 0.9;
    pos.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - gone * 2.4 * t.size, a.z + (b.z - a.z) * k);
    m4.compose(pos, quat, scale.setScalar(t.size * full));
  }

  private stand(t: Tree, size: number) {
    t.body = null;
    this.pose(t, 0, size);
    t.node.mesh.setMatrixAt(t.i, m4);
    t.node.mesh.instanceMatrix.needsUpdate = true;
    t.moved = false;
  }

  private drop(tree: Tree, mine: boolean) {
    let i = this.logs.indexOf(null);
    // none to spare: the oldest gives way, another player's before one of this player's own
    const age = (l: Log | null) => l!.t - (l!.mine && l!.hop < 0 ? 100 : 0);
    if (i < 0) i = this.logs.reduce((a, l, k) => (age(l) > age(this.logs[a]) ? k : a), 0);
    this.level = tree.node.y;
    const n = tree.node, side = tree.i % 2 ? 1 : -1, big = tree.size > 1 ? 1.25 : 1;
    // beside the tree and a little past it, in view of whoever is looking at the cut, turned so that it rolls on the way it was thrown
    const sx = tree.dz * side - tree.dx * 0.3, sz = -tree.dx * side - tree.dz * 0.3;
    this.logs[i] = { t: 0, mine, hop: -1, tree, body: newLog(n.x + sx * 0.25, n.y + 0.85 * tree.size, n.z + sz * 0.25, sx * 1.85, 2.4, sz * 1.85, Math.atan2(sx, sz) + side * 0.25, side * 1.6, big) };
  }

  /** Sends the player's own logs to hand, one after another from the top of the heap, once they are done with the tree. */
  private gather(dt: number, hero: { x: number; z: number }) {
    this.gave += dt;
    if (this.gave < NEXT) return;
    let top: Log | null = null;
    for (const l of this.logs) {
      if (!l?.mine || l.hop >= 0 || (top && top.body.y >= l.body.y)) continue;
      const { node, left, cut } = l.tree, away = Math.hypot(hero.x - node.x, hero.z - node.z) > LEAVE;
      if (away || (this.mine > 0 && cut > (left > 0 ? REST : HEAPED))) top = l;
    }
    if (top) { top.hop = 0; this.gave = 0; }
  }

  private log(i: number, dt: number, hero: { x: number; y: number; z: number }) {
    const l = this.logs[i], id = this.logIds[i];
    if (!l) return false;
    l.t += dt;
    if (l.hop >= 0) l.hop += dt;
    const b = l.body;
    if (l.mine ? l.hop >= HOP : l.t >= 5) { this.logs[i] = null; this.root.setVisibleAt(id, false); return false; }
    const hop = l.mine ? smooth(l.hop / HOP) : 0;
    pos.set(b.x + (hero.x - b.x) * hop, b.y + (hero.y + 1.05 - b.y) * hop + Math.sin(hop * Math.PI) * 0.5, b.z + (hero.z - b.z) * hop);
    quat.setFromAxisAngle(UP, b.yaw).multiply(yaw.setFromAxisAngle(axis.set(0, 0, 1), b.pitch)).multiply(yaw.setFromAxisAngle(axis.set(1, 0, 0), b.roll));
    const size = l.mine ? 1 - hop * 0.6 : (b.fade = 1 - smooth((l.t - 4) / 1));
    m4.compose(pos, quat, scale.setScalar(size * b.size));
    this.put(id, true);
    return true;
  }
}
