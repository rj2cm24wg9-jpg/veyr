import * as THREE from "three";
import { leafLit, painted, windy } from "./engine/kit.ts";
import { rng } from "./engine/noise.ts";
import { tag } from "./engine/tag.ts";
import { plantHash } from "./engine/wind.ts";

const KINDS = ["marigold", "widowsveil", "wheat", "rotcap"] as const;
export type HerbKind = (typeof KINDS)[number];
export const isHerb = (kind: string | undefined): kind is HerbKind => (KINDS as readonly (string | undefined)[]).includes(kind);
/** What this layer needs of a herb node: the same one the realm counts. */
export type HerbNode = { id: string; kind: HerbKind; x: number; y: number; z: number; max: number; mesh: THREE.Object3D };

const MAX_PLANTS = 48;
/** a patch has one plant for each time it can be picked, up to this many */
const PER_PATCH = 5;
/** how tall a plant stands, of its full height: just picked, and as far as it gets before it can be picked again */
const CROPPED = 0.28, SHOOTS = 0.64;
/** Metres from the middle of a patch to each plant: far enough apart to count. */
const SPREAD = 0.4;
/** Metres to the top of a wheat patch's wand: the field round it grows to 1.6, and an eye is at about that too. */
const WAND = 2.3, KNOT = WAND - 0.12;
/** Seconds what was picked takes to come to hand. */
const HOP = 0.45, SHEAF = 0.75;

type V3 = readonly [number, number, number];

/** A plant's triangles, by hand. `aPetal` is how far a corner lies from the heart of its flower, which is what folds. */
class Plant {
  private pos: number[] = [];
  private nor: number[] = [];
  private petal: number[] = [];
  private col: number[] = [];
  private idx: number[] = [];
  private wand: number[] = [];
  private up = new THREE.Vector3();
  /** 1 while building what belongs to the wand and not to the plant, 2 for the sprig on it, which hangs when it is dead */
  onWand = 0;

  private v(x: number, y: number, z: number, c: V3, k = 1, off: V3 = [0, 0, 0]) {
    this.up.set(x * 1.6 + off[0] * 6, 1, z * 1.6 + off[2] * 6).normalize();
    this.pos.push(x, y, z);
    this.nor.push(this.up.x, this.up.y, this.up.z);
    this.petal.push(...off);
    this.wand.push(this.onWand);
    this.col.push(c[0] * k, c[1] * k, c[2] * k);
    return this.pos.length / 3 - 1;
  }

  /** a flat stem along `at`, jointed so that the wind can curve it */
  stem(at: (t: number) => V3, wide: number, turn: number, foot: V3, top: V3, joints: readonly number[] = [0, 0.5, 0.82, 1]) {
    const wx = Math.cos(turn) * wide, wz = Math.sin(turn) * wide;
    let was: number[] = [];
    for (const t of joints) {
      const [x, y, z] = at(t), k = 1 - t * 0.4, c = t ? top : foot;
      const now = [this.v(x - wx * k, y, z - wz * k, c), this.v(x + wx * k, y, z + wz * k, c)];
      if (t) this.idx.push(was[0], was[1], now[1], was[0], now[1], now[0]);
      was = now;
    }
  }

  leaf([x, y, z]: V3, a: number, len: number, rise: number, wide: number, c: V3) {
    const s = Math.sin(a), o = Math.cos(a), mx = x + s * len * 0.5, mz = z + o * len * 0.5;
    const foot = this.v(x, y, z, c, 0.6), l = this.v(mx - o * wide, y + rise, mz + s * wide, c), r = this.v(mx + o * wide, y + rise, mz - s * wide, c), tip = this.v(x + s * len, y + rise * 0.7, z + o * len, c, 1.25);
    this.idx.push(foot, r, l, l, r, tip);
  }

  /** rings of petals out from the heart, each `r` across and `y` above it */
  flower([x, y, z]: V3, turn: number, n: number, heart: V3, rings: readonly { r: number; y: number; c: V3 }[]) {
    let was = [this.v(x, y, z, heart)];
    for (const g of rings) {
      const now = Array.from({ length: n }, (_, i) => {
        const b = (i / n) * Math.PI * 2 + turn, far = g.r * (i % 2 ? 1 : 0.84), off: V3 = [Math.sin(b) * far, g.y, Math.cos(b) * far];
        return this.v(x + off[0], y + off[1], z + off[2], g.c, i % 2 ? 1.15 : 0.85, off);
      });
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        if (was.length === 1) this.idx.push(was[0], now[i], now[j]);
        else this.idx.push(was[i], now[i], now[j], was[i], now[j], was[j]);
      }
      was = now;
    }
  }

  /** a pennant from its knot, `wide` deep, out through `mid` to a point at `end` */
  cloth([x, y, z]: V3, wide: number, mid: V3, end: V3, c: V3) {
    const low: V3 = [mid[0], mid[1] - wide, mid[2]], at = (o: V3, k: number) => this.v(x + o[0], y + o[1], z + o[2], c, k, o);
    const knot = this.v(x, y, z, c), hem = this.v(x, y - wide * 0.4, z, c, 0.8), over = at(mid, 1.15), under = at(low, 0.85), tip = at(end, 1);
    this.idx.push(knot, hem, under, knot, under, over, over, under, tip);
  }

  done() {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of [["position", this.pos], ["normal", this.nor], ["aPetal", this.petal], ["color", this.col]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, 3));
    g.setAttribute("aOnWand", new THREE.Float32BufferAttribute(this.wand, 1));
    g.setIndex(this.idx);
    return g;
  }
}

const FOOT: V3 = [0.09, 0.12, 0.04], STEM: V3 = [0.27, 0.36, 0.11], LEAF: V3 = [0.17, 0.3, 0.08];

/** A marigold: a low bush of leaves, and full heads, deep orange at the rim and gold at the heart, each on its own stem. */
export function marigoldGeo() {
  const g = new Plant(), r = rng(0x3a21);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.62 + r() * 0.4, out = i ? 0.13 + r() * 0.05 : 0.02, h = 0.5 + r() * 0.12;
    const at = (t: number): V3 => [Math.sin(a) * (0.02 + out * t), h * t, Math.cos(a) * (0.02 + out * t)];
    g.stem(at, 0.013, r() * 3, FOOT, STEM);
    for (let l = 0; l < 2; l++) g.leaf(at(0.35 + l * 0.27), a + 1.3 + l * 2.6, 0.16, 0.05, 0.024, LEAF);
    const [x, y, z] = at(1);
    g.flower([x, y + 0.035, z], a, 6, [0.95, 0.4, 0.05], [{ r: 0.055, y: 0.004, c: [0.9, 0.26, 0.02] }, { r: 0.095, y: -0.04, c: [0.68, 0.13, 0.01] }]);
  }
  for (let i = 0; i < 7; i++) g.leaf([0, 0.02, 0], i * 0.9 + r() * 0.3, 0.22 + r() * 0.05, 0.1, 0.034, LEAF);
  return g.done();
}

/** Widowsveil: dark stems that bow over, and from the end of each a pale veil hanging. */
export function widowsveilGeo() {
  const g = new Plant(), r = rng(0x77e1), PALE: V3 = [0.66, 0.74, 0.7], HEM: V3 = [0.86, 0.9, 0.88], DARK: V3 = [0.2, 0.27, 0.16], FROND: V3 = [0.24, 0.34, 0.22];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + r() * 0.4, out = 0.17 + r() * 0.05, h = 0.6 + r() * 0.18;
    const at = (t: number): V3 => [Math.sin(a) * out * t * t, h * Math.sin(t * 1.95) / Math.sin(1.571), Math.cos(a) * out * t * t];
    g.stem(at, 0.013, a, FOOT, DARK);
    g.flower(at(1), a, 6, PALE, [{ r: 0.035, y: -0.03, c: PALE }, { r: 0.07, y: -0.17, c: HEM }]);
  }
  for (let i = 0; i < 6; i++) g.leaf([0, 0.02, 0], i * 1.05 + r() * 0.3, 0.26 + r() * 0.08, 0.13, 0.026, FROND);
  return g.done();
}

/**
 * A handful of wheat: broad blades, each up to a long ear. With it comes the reaper's wand, which one plant of a patch shows:
 * a hazel pole that stands clear of the field, with a sprig of what grows at its foot tied to the top. The sprig is dead while
 * the patch is cut and green as it grows; its ears and the red cloth are out only when there is wheat to cut.
 */
export function wheatGeo() {
  const g = new Plant(), r = rng(0x5b07), BASE: V3 = [0.26, 0.15, 0.03], STALK: V3 = [0.44, 0.26, 0.05], EAR: V3 = [0.62, 0.3, 0.035], BEARD: V3 = [0.8, 0.46, 0.09];
  for (let i = 0; i < 4; i++) {
    const a = i * 2.4 + r() * 0.5, d = 0.03 + r() * 0.06, out = 0.08 + r() * 0.1, h = 0.98 + r() * 0.3;
    const at = (t: number): V3 => [Math.sin(a) * (d + out * t), h * t, Math.cos(a) * (d + out * t)];
    g.stem(at, 0.05, r() * 3, BASE, STALK, [0, 1]);
    g.flower(at(1), a, 3, STALK, [{ r: 0.075, y: 0.1, c: EAR }, { r: 0.016, y: 0.3, c: BEARD }]);
  }
  g.onWand = 1;
  const top: V3 = [0.05, WAND, 0.04], pole = (t: number): V3 => [top[0] * t, WAND * t, top[2] * t];
  for (const turn of [0.4, 1.97]) g.stem(pole, 0.03, turn, [0.13, 0.08, 0.04], [0.24, 0.15, 0.08], [0, 1]);
  g.onWand = 2;
  for (let i = 0; i < 3; i++) g.leaf([top[0], KNOT, top[2]], i * 2.094, 0.56, 0.6, 0.17, [0.95, 0.76, 0.15]);
  g.onWand = 1;
  g.flower([top[0], WAND, top[2]], 0.5, 3, STALK, [{ r: 0.15, y: 0.16, c: EAR }, { r: 0.04, y: 0.5, c: BEARD }]);
  g.cloth([top[0], WAND - 0.06, top[2]], 0.24, [0.26, -0.04, 0.1], [0.6, -0.22, 0.04], [0.3, 0.03, 0.022]);
  return g.done();
}

/** Rotcap: a huddle of wet, plum-dark caps on pale stalks, out of a little moss. */
export function rotcapGeo() {
  const g = new Plant(), r = rng(0x2d4f), ROOT: V3 = [0.24, 0.19, 0.13], STALK: V3 = [0.6, 0.5, 0.36];
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + r() * 0.5, d = i ? 0.12 + r() * 0.05 : 0.01, h = i ? 0.2 + r() * 0.12 : 0.4, R = i ? 0.09 + r() * 0.03 : 0.15;
    const at = (t: number): V3 => [Math.sin(a) * (d + 0.05 * t), h * t, Math.cos(a) * (d + 0.05 * t)];
    for (const turn of [a, a + 1.57]) g.stem(at, 0.034, turn, ROOT, STALK, [0, 1]);
    const [x, y, z] = at(1);
    g.flower([x, y + 0.03, z], a, 7, [0.4, 0.22, 0.11], [{ r: R * 0.55, y: -0.012, c: [0.25, 0.11, 0.07] }, { r: R, y: -0.075, c: [0.1, 0.035, 0.045] }]);
  }
  for (let i = 0; i < 5; i++) g.leaf([0, 0.01, 0], i * 1.26 + r() * 0.4, 0.2 + r() * 0.07, 0.04, 0.045, [0.11, 0.17, 0.05]);
  return g.done();
}

/** Where plant `i` of a patch grows, from the middle of it. */
export function plantAt(n: { x: number; z: number; max: number }, i: number) {
  const of = Math.min(n.max, PER_PATCH), a = (i / of) * Math.PI * 2 + plantHash(n.x, n.z, 11) * 6.3, d = of > 1 ? SPREAD : 0;
  return { x: n.x + Math.sin(a) * d, z: n.z + Math.cos(a) * d, turn: plantHash(n.x + i, n.z, 12) * 6.3, size: 1.1 + ((i % 3) - 1) * 0.12 };
}

/** How tall a picked plant stands with `regrow` of `of` seconds still to go: soonest at first, never quite ready to pick. */
export const herbRegrown = (regrow: number, of: number) => CROPPED + (SHOOTS - CROPPED) * Math.min(1, Math.max(0, 1 - regrow / of)) ** 0.75;

/** Petals, ears and caps are folded to nothing on a picked plant, show as buds once it is nearly there, and open as it comes to its full height. */
function flowering<T extends THREE.Material>(mat: T): T {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aPetal; attribute float aOnWand; attribute float aWand;").replace(
      "#include <project_vertex>",
      `#ifdef USE_INSTANCING
        float grown = length(instanceMatrix[1].xyz) / max(1e-4, length(instanceMatrix[0].xyz));
        if (aOnWand > 0.5) transformed = mix(position, transformed, 0.22); // a pole gives less to the wind than a stem
        transformed -= aPetal * (1.0 - 0.55 * smoothstep(0.52, 0.6, grown) - 0.45 * smoothstep(0.7, 0.98, grown));
        if (aOnWand > 1.5) transformed.y = mix(transformed.y, ${KNOT.toFixed(2)} - 0.6 * (transformed.y - ${KNOT.toFixed(2)}), 1.0 - smoothstep(0.3, 0.36, grown));
        // the wand is as tall over cut wheat as over ripe, and only where a plant has one
        if (aOnWand > 0.5) transformed *= vec3(aWand, aWand / max(0.1, grown), aWand);
      #endif
      #include <project_vertex>`,
    );
  };
  mat.customProgramCacheKey = () => `${key.call(mat)}|herb`;
  return mat;
}

/** Over a plant's own colours: `cut` where it was just picked, `fresh` on new shoots, `late` until it is ripe, and then the plant as it is. */
type Tints = Record<"cut" | "fresh" | "late", THREE.Color>;
const RIPE = new THREE.Color(1, 1, 1);
const LEAFY: Tints = { cut: new THREE.Color(2.9, 1.6, 0.9), fresh: new THREE.Color(1.3, 1.9, 1.2), late: RIPE }; // dry gold, among greens
const TINTS: Record<HerbKind, Tints> = {
  marigold: LEAFY,
  widowsveil: LEAFY,
  wheat: { cut: new THREE.Color(0.42, 0.36, 0.5), fresh: new THREE.Color(0.42, 1.25, 1.2), late: new THREE.Color(0.52, 1.15, 1) }, // its field is gold, so it is gold last
  rotcap: { cut: new THREE.Color(1.6, 1.6, 1.5), fresh: new THREE.Color(1.25, 1.2, 1.1), late: RIPE },
};
const tint = (c: THREE.Color, { cut, fresh, late }: Tints, tall: number) => {
  const k = (tall - CROPPED) / (SHOOTS - CROPPED);
  return k < 0.4 ? c.lerpColors(cut, fresh, k / 0.4) : k < 1 ? c.lerpColors(fresh, late, (k - 0.4) / 0.6) : c.lerpColors(late, RIPE, (tall - SHOOTS) / (1 - SHOOTS));
};
const UP = new THREE.Vector3(0, 1, 0);
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();

type Patch = { node: HerbNode; left: number; tall: number[]; y: number[] };
type Picked = { kind: HerbKind; t: number; x: number; y: number; z: number; turn: number; size: number };

/**
 * Marigold, widowsveil, wheat and rotcap as plants, in place of the plain tufts at their nodes. The realm owns the count, the herb it
 * gives and when it returns; this reads them and shows them: one plant fewer that is ripe for each picked, cropped stems,
 * and new growth. All of a kind in sight are one draw.
 */
export class HerbPatches {
  readonly root = new THREE.Group();
  readonly picked: Picked[] = [];
  readonly meshes: Record<HerbKind, THREE.InstancedMesh>;
  private patches: Patch[] = [];

  constructor() {
    const mat = flowering(leafLit(painted(windy(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 }), 0.08, 0.04, 1, 0, 1), 0.4)));
    const make = (kind: HerbKind, geo: THREE.BufferGeometry) => {
      const mesh = tag(new THREE.InstancedMesh(geo, mat, MAX_PLANTS), "foliage", "shared");
      mesh.name = kind;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, RIPE); // so the material is built with instance colours from the start
      mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
      mesh.receiveShadow = true;
      mesh.boundingSphere = new THREE.Sphere();
      mesh.visible = false;
      mesh.count = 0;
      geo.setAttribute("aWand", new THREE.InstancedBufferAttribute(new Float32Array(MAX_PLANTS), 1).setUsage(THREE.DynamicDrawUsage));
      this.root.add(mesh);
      return mesh;
    };
    this.meshes = { marigold: make("marigold", marigoldGeo()), widowsveil: make("widowsveil", widowsveilGeo()), wheat: make("wheat", wheatGeo()), rotcap: make("rotcap", rotcapGeo()) };
    this.root.name = "herb-patches";
  }

  enter(nodes: readonly HerbNode[], left: (n: HerbNode) => number, ground?: (x: number, z: number) => number) {
    this.picked.length = 0;
    this.patches = nodes.map((node) => {
      const have = left(node), each = Array.from({ length: Math.min(node.max, PER_PATCH) }, (_, i) => i);
      return { node, left: have, tall: each.map((i) => (i < have ? 1 : CROPPED)), y: each.map((i) => { const at = plantAt(node, i); return ground ? ground(at.x, at.z) : node.y; }) };
    });
  }

  /** `size`: how large a patch that far from the hero shows, 0 for not at all. */
  update(dt: number, left: (n: HerbNode) => number, regrow: (id: string) => number, regrowOf: number, hero: { x: number; y: number; z: number }, size: (away: number) => number) {
    for (const mesh of Object.values(this.meshes)) { mesh.count = 0; mesh.boundingSphere!.makeEmpty(); }
    for (const t of this.patches) {
      const n = t.node, have = left(n), away = Math.hypot(n.x - hero.x, n.z - hero.z), show = size(away);
      // a tuft that has been joined to others in one mesh is drawn at its node's size, and the game sizes that every frame
      if (!n.mesh.children.length) n.mesh.scale.setScalar(1e-3);
      t.tall.forEach((was, i) => {
        if (i < have) t.tall[i] = Math.min(1, was + dt * 0.6);
        else if (i < t.left) {
          t.tall[i] = CROPPED;
          const at = plantAt(n, i);
          if (Math.hypot(at.x - hero.x, at.z - hero.z) < 2.8) this.picked.push({ kind: n.kind, t: 0, y: t.y[i], ...at });
        } else if (have <= 0) t.tall[i] = Math.max(was, herbRegrown(regrow(n.id), regrowOf));
      });
      t.left = have;
      if (show <= 0) continue;
      t.tall.forEach((tall, i) => {
        const at = plantAt(n, i), k = at.size * show;
        m.compose(p.set(at.x, t.y[i] - 0.02, at.z), q.setFromAxisAngle(UP, at.turn), s.set(k, k * tall, k));
        this.put(n.kind, tint(c, TINTS[n.kind], tall), n.kind === "wheat" && i === 0); // the first plant is the last to be picked
      });
    }
    for (let i = this.picked.length - 1; i >= 0; i--) {
      const f = this.picked[i];
      f.t += dt;
      const sheaf = f.kind === "wheat", hopFor = sheaf ? SHEAF : HOP;
      if (f.t >= hopFor) { this.picked.splice(i, 1); continue; }
      const k = f.t / hopFor, hop = k * k * (3 - 2 * k);
      p.set(f.x + (hero.x - f.x) * hop, f.y + (hero.y + 1.05 - f.y) * hop + Math.sin(hop * Math.PI) * 0.35, f.z + (hero.z - f.z) * hop);
      m.compose(p, q.setFromAxisAngle(UP, f.turn), s.setScalar(f.size * (1 - hop * 0.7)));
      if (sheaf) m.scale(s.set(1 - Math.min(1, k * 3) * 0.55, 1, 1 - Math.min(1, k * 3) * 0.55)); // the stalks are drawn together as they are cut
      this.put(f.kind, RIPE);
    }
    for (const mesh of Object.values(this.meshes)) {
      mesh.visible = mesh.count > 0;
      if (!mesh.count) continue;
      mesh.boundingSphere!.radius += mesh === this.meshes.wheat ? WAND + 0.8 : 1;
      mesh.geometry.attributes.aWand.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
  }

  /** One more of this kind, as `m` has it, with a wand or without. */
  private put(kind: HerbKind, colour: THREE.Color, wand = false) {
    const mesh = this.meshes[kind], ball = mesh.boundingSphere!;
    if (mesh.count >= MAX_PLANTS) return;
    mesh.setMatrixAt(mesh.count, m);
    mesh.geometry.attributes.aWand.setX(mesh.count, wand ? 1 : 0);
    mesh.setColorAt(mesh.count++, colour);
    if (ball.isEmpty()) ball.set(p, 0);
    else ball.expandByPoint(p);
  }
}
