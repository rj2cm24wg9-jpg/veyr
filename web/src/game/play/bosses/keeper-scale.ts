import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { DisposeLater } from "../../engine/dispose.ts";
import type { Colliders } from "../../world/collide.ts";
import { weaponModel } from "../weapons.ts";

/**
 * The bricked-up customs yard and its great scale: everything in the Keeper of Tolls' arena that is not the Keeper.
 * West pan (side -1) carries a sword, east pan (side 1) a mace. All of it is code-built (no download), and the floor
 * and every warning are draped over the ground, so a yard on a slight slope never hides a warning.
 */
export type Side = -1 | 1;

/** Metres from the yard's centre: the post stands at the north edge, a pan hangs either side of it. */
export const SCALE_Z = 8;
export const PAN_X = 5.5;
export const SQUARE_HALF = 1.6;

const BRICK = [0x7a6152, 0x71594b, 0x84695a, 0x695345];
const BEAM_Y = 5.4;
const TILT = 0.29;
const ROPE = 3.35;

type Ground = (x: number, z: number) => number;

const tinted = (g: THREE.BufferGeometry, hex: number) => {
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  out.deleteAttribute("uv");
  const c = new THREE.Color(hex);
  const n = out.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  out.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return out;
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number, ry = 0, rz = 0) =>
  tinted(new THREE.BoxGeometry(w, h, d).rotateZ(rz).rotateY(ry).translate(x, y, z), hex);
/** A walling block: a box without the top and bottom nobody sees between its courses. */
const block = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number, ry: number) => {
  const g = new THREE.BoxGeometry(w, h, d);
  const all = [...g.index!.array];
  g.setIndex([...all.slice(0, 12), ...all.slice(24)]);
  return tinted(g.rotateY(ry).translate(x, y, z), hex);
};
const cyl = (r0: number, r1: number, h: number, seg: number, x: number, y: number, z: number, hex: number) =>
  tinted(new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z), hex);
const merged = (parts: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
};
/** A repeatable 0..1 for a paving cell, so every client lays the same yard. */
const cell = (i: number, j: number) => {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Flat quads on the ground, in the order given: [x0, x1, z0, z1, lift, colour]. */
function quads(list: [number, number, number, number, number, number][]) {
  const pos: number[] = [], col: number[] = [], nor: number[] = [];
  const c = new THREE.Color();
  for (const [x0, x1, z0, z1, y, hex] of list) {
    c.setHex(hex);
    for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]]) {
      pos.push(x, y, z);
      col.push(c.r, c.g, c.b);
      nor.push(0, 1, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

export class TollScale {
  readonly root = new THREE.Group();
  private beam = new THREE.Group();
  private pans: Record<Side, THREE.Group>;
  private loads: Record<Side, THREE.Mesh>;
  private arms: Record<Side, THREE.Group>;
  private halves: Record<Side, { rim: THREE.Mesh; fill: THREE.Mesh }>;
  private square: THREE.Mesh;
  private solid = new THREE.MeshLambertMaterial({ vertexColors: true });
  private gold = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xc07a18, emissiveIntensity: 0.35 });
  private warn = new THREE.MeshBasicMaterial({ color: 0xe0562a, transparent: true, opacity: 0.2, depthWrite: false });
  private warnFill = new THREE.MeshBasicMaterial({ color: 0xff7a3a, transparent: true, opacity: 0.4, depthWrite: false });
  private safe = new THREE.MeshBasicMaterial({ color: 0xbfe6ff, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide });
  private draped: THREE.Mesh[] = [];
  private walls: [number, number, number][] = [];
  private laid = false;
  private tilt = -1;
  private cx: number;
  private cz: number;
  private col: Colliders | null = null;
  private dead = false;

  constructor(parent: THREE.Object3D, cx: number, cz: number, r: number) {
    this.cx = cx;
    this.cz = cz;
    this.root.position.set(cx, 0, cz);
    this.root.name = "keeper-yard";

    // the floor: worn flags laid in courses, no two joints in line, over dark joints
    const flags: [number, number, number, number, number, number][] = [];
    const D = 1.15, J = 0.02, tones = [0x827868, 0x8a7f6c, 0x7d7466, 0x857d69, 0x776d5f];
    for (let j = -Math.ceil(r / D); j < r / D; j++) {
      const z0 = j * D, z1 = z0 + D, far = Math.max(Math.abs(z0), Math.abs(z1));
      const half = Math.sqrt(Math.max(0, r * r - far * far));
      if (half < 1) continue;
      for (let x = -half, k = 0; x < half - 0.2; k++) {
        const x1 = Math.min(half, x + 1.05 + cell(j, k) * 0.95);
        flags.push([x, x1, z0, z1, 0.03, 0x3d372f]);
        flags.push([x + J, x1 - J, z0 + J, z1 - J, 0.05, tones[Math.floor(cell(k, j) * 5)]]);
        x = x1;
      }
    }
    this.lay(quads(flags), this.solid).receiveShadow = true;

    // the wall that bricked the yard up, broken open on the road side (south)
    const wall: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 30; k++) {
      const a = (k / 30) * Math.PI * 2;
      const x = Math.sin(a) * (r + 0.7), z = Math.cos(a) * (r + 0.7);
      if (z < -r * 0.55) continue;
      const h = 1.1 + cell(k, 3) * 1.7;
      this.walls.push([x, z, a]);
      // big blocks in staggered courses, weathered toward soot at the foot
      const rows = Math.max(2, Math.round(h / 0.42)), tall = h / rows, ax = Math.cos(a), az = -Math.sin(a);
      for (let i = 0; i < rows; i++) {
        const cut = (i % 2 ? 0.42 : -0.42) + (cell(k, i) - 0.5) * 0.3;
        for (const [u0, u1] of [[-1.275, cut], [cut, 1.275]]) {
          const u = (u0 + u1) / 2;
          wall.push(block(u1 - u0 - 0.05, tall - 0.04, 0.56 + cell(i, k + u0) * 0.08, x + ax * u, (i + 0.5) * tall - 0.3, z + az * u, i ? BRICK[Math.floor(cell(i, k + u1) * 4)] : 0x4a4239, a));
        }
      }
      wall.push(box(2.6, 0.16, 0.75, x, h - 0.26, z, cell(k, 9) > 0.6 ? 0x5f624a : 0x756d60, a));
    }
    for (const s of [-1, 1]) wall.push(box(1.1, 3.4, 1.1, s * 9.6, 1.4, -r * 0.62, 0x6f675b), box(1.4, 0.3, 1.4, s * 9.6, 3.2, -r * 0.62, 0x8a8172));

    // the post, its braces and the weighing block
    wall.push(
      box(0.55, BEAM_Y + 0.6, 0.55, 0, BEAM_Y / 2, SCALE_Z + 1.2, 0x4a3a2a),
      box(0.24, 3.2, 0.24, -1.1, 1.3, SCALE_Z + 1.2, 0x3e3124, 0, -0.62), box(0.24, 3.2, 0.24, 1.1, 1.3, SCALE_Z + 1.2, 0x3e3124, 0, 0.62),
      box(3.4, 0.5, 1.7, 0, 0.2, SCALE_Z + 1.2, 0x5d564c),
      cyl(0.5, 0.5, 0.75, 12, 0, 0.8, SCALE_Z + 0.7, 0x6e5630),
    );
    this.lay(merged(wall), this.solid).castShadow = true;

    this.beam.position.set(0, BEAM_Y, SCALE_Z + 0.75);
    const bar = new THREE.Mesh(merged([
      box(PAN_X * 2 + 0.5, 0.34, 0.3, 0, 0, 0, 0x5a4632), box(0.5, 0.75, 0.42, 0, 0, 0, 0x86683a),
      box(0.3, 0.46, 0.4, -PAN_X, 0, 0, 0x86683a), box(0.3, 0.46, 0.4, PAN_X, 0, 0, 0x86683a), box(0.1, 1.1, 0.12, 0, 0.75, 0, 0xc79a48),
    ]), this.solid);
    bar.castShadow = true;
    this.beam.add(bar);
    this.root.add(this.beam);

    const pan = (side: Side) => {
      const g = new THREE.Group();
      const parts = [cyl(1.25, 0.8, 0.26, 14, 0, -ROPE, 0, 0x5e4726), cyl(1.32, 1.32, 0.09, 14, 0, -ROPE + 0.15, 0, 0x7d6032)];
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2 + 0.5;
        const len = Math.hypot(1.2, ROPE);
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-Math.sin(a) * 1.2, ROPE, -Math.cos(a) * 1.2).normalize());
        parts.push(tinted(new THREE.CylinderGeometry(0.035, 0.035, len, 4).applyQuaternion(q).translate(Math.sin(a) * 0.6, -ROPE / 2 + 0.1, Math.cos(a) * 0.6), 0x2e2a26));
      }
      const m = new THREE.Mesh(merged(parts), this.solid);
      m.castShadow = true;
      g.add(m);
      this.root.add(g);
      const held = weaponModel(side < 0 ? "wpn_steel_sword" : "wpn_iron_mace");
      held.scale.setScalar(2.3);
      held.position.y = -ROPE + 0.75;
      g.add(held);
      const coins: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 26; k++) {
        const a = cell(k, side + 5) * Math.PI * 2, d = Math.sqrt(cell(side + 9, k)) * 0.95;
        coins.push(cyl(0.2, 0.2, 0.14, 7, Math.sin(a) * d, -ROPE + 0.24 + (1 - d) * 0.45 * cell(k, 2), Math.cos(a) * d, k % 4 ? 0xe0b04a : 0xb8832c));
      }
      const load = new THREE.Mesh(merged(coins), this.gold);
      load.visible = false;
      g.add(load);
      return { g, held, load };
    };
    const w = pan(-1), e = pan(1);
    this.pans = { [-1]: w.g, 1: e.g } as Record<Side, THREE.Group>;
    this.arms = { [-1]: w.held, 1: e.held } as Record<Side, THREE.Group>;
    this.loads = { [-1]: w.load, 1: e.load } as Record<Side, THREE.Mesh>;

    // the warnings: each half of the yard in strips, outer edge first, so the fill runs in toward the middle
    const half = (side: Side) => {
      const strips: [number, number, number, number, number, number][] = [];
      for (let x = r - 1; x >= 0; x--) {
        const zz = Math.sqrt(Math.max(0, r * r - (x + 0.5) * (x + 0.5)));
        for (let k = 0; k < 8; k++) {
          const a = -zz + (k / 8) * zz * 2, b = a + zz / 4;
          strips.push(side > 0 ? [x, x + 1, a, b, 0.13, 0xffffff] : [-x - 1, -x, a, b, 0.13, 0xffffff]);
        }
      }
      const g = quads(strips);
      const rim = this.lay(g, this.warn);
      const fill = this.lay(g.clone(), this.warnFill);
      rim.renderOrder = 3;
      fill.renderOrder = 4;
      rim.visible = fill.visible = false;
      return { rim, fill };
    };
    this.halves = { [-1]: half(-1), 1: half(1) } as Record<Side, { rim: THREE.Mesh; fill: THREE.Mesh }>;

    // the passenger square: a pale plate inside four low walls of light that fade upward
    const H = SQUARE_HALF;
    const at: number[] = [], glow: number[] = [];
    const quad = (c: [number, number, number, number][]) => {
      for (const k of [0, 1, 2, 0, 2, 3]) {
        at.push(c[k][0], c[k][1], c[k][2]);
        glow.push(1, 1, 1, c[k][3]);
      }
    };
    quad([[-H, 0.18, -H, 0.45], [-H, 0.18, H, 0.45], [H, 0.18, H, 0.45], [H, 0.18, -H, 0.45]]);
    for (const [x0, z0, x1, z1] of [[-H, -H, H, -H], [H, -H, H, H], [H, H, -H, H], [-H, H, -H, -H]])
      quad([[x0, 0.18, z0, 0.9], [x1, 0.18, z1, 0.9], [x1, 1.2, z1, 0], [x0, 1.2, z0, 0]]);
    const light = new THREE.BufferGeometry();
    light.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    light.setAttribute("color", new THREE.Float32BufferAttribute(glow, 4));
    this.square = new THREE.Mesh(light, this.safe);
    this.square.renderOrder = 5;
    this.square.visible = false;
    this.root.add(this.square);

    parent.add(this.root);
    this.hang();
  }

  private lay(g: THREE.BufferGeometry, m: THREE.Material) {
    const mesh = new THREE.Mesh(g, m);
    this.draped.push(mesh);
    this.root.add(mesh);
    return mesh;
  }

  /** Settles the yard on the land (once, when the zone's ground is known) and makes its walls solid. */
  settle(ground: Ground, col?: Colliders) {
    if (this.laid || this.dead) return;
    this.laid = true;
    const base = ground(this.cx, this.cz);
    this.root.position.y = base;
    for (const mesh of this.draped) {
      const p = mesh.geometry.getAttribute("position");
      for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + ground(this.cx + p.getX(i), this.cz + p.getZ(i)) - base);
      p.needsUpdate = true;
      mesh.geometry.computeBoundingSphere();
    }
    if (col?.scoped) {
      this.col = col;
      const mine = col.scoped("keeper-yard");
      mine.circle(this.cx, this.cz + SCALE_Z + 1.2, 1);
      for (const [x, z, a] of this.walls) mine.box(this.cx + x, this.cz + z, 2.55, 0.6, a);
    }
  }

  /** `at` -1 (west pan down) .. 1 (east pan down). */
  tip(at: number) {
    if (at === this.tilt) return;
    this.tilt = at;
    this.hang();
  }
  private hang() {
    const a = -this.tilt * TILT;
    this.beam.rotation.z = a;
    for (const s of [-1, 1] as Side[])
      this.pans[s].position.set(Math.cos(a) * PAN_X * s, BEAM_Y + Math.sin(a) * PAN_X * s, SCALE_Z + 0.75);
  }

  /** Shows what is still in the pans. A broken pan hangs empty and askew. */
  stock(side: Side, loaded: boolean, broken: boolean) {
    this.loads[side].visible = loaded;
    this.arms[side].visible = !broken;
    this.pans[side].rotation.z = broken ? 0.42 * side : 0;
  }

  /** The half of the yard the beam will crush (0: neither, 2: the whole yard), and how close it is. */
  warnHalf(which: Side | 0 | 2, k: number) {
    for (const s of [-1, 1] as Side[]) {
      const on = which === s || which === 2;
      const { rim, fill } = this.halves[s];
      rim.visible = fill.visible = on;
      if (!on) continue;
      const strips = fill.geometry.getAttribute("position").count / 48;
      fill.geometry.setDrawRange(0, Math.ceil(strips * Math.min(1, k)) * 48);
      this.warn.opacity = 0.2 + 0.1 * k;
    }
  }

  showSquare(at: { x: number; z: number } | null, y = 0, pulse = 1) {
    this.square.visible = !!at;
    if (!at) return;
    this.square.position.set(at.x - this.cx, y - this.root.position.y, at.z - this.cz);
    this.safe.opacity = 0.7 + 0.3 * pulse;
  }

  dispose(defer?: DisposeLater) {
    if (this.dead) return;
    this.dead = true;
    this.col?.drop("keeper-yard");
    this.root.removeFromParent();
    const gone = new Set<{ dispose: () => void }>([this.solid, this.gold, this.warn, this.warnFill, this.safe]);
    this.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) gone.add((o as THREE.Mesh).geometry); });
    for (const g of gone) if (defer) defer(g); else g.dispose();
  }
}
