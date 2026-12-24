import * as THREE from "three";
import { leafLit, painted, windy } from "./engine/kit.ts";
import { plantHash } from "./engine/wind.ts";
import { tag } from "./engine/tag.ts";
import { rng } from "./engine/noise.ts";

/** What this layer needs of a fibre node: the same one the realm counts. */
export type FibreNode = { id: string; x: number; y: number; z: number; max: number; mesh: THREE.Object3D };

const MAX_BUNDLES = 60;
/** a stand has one bundle for each cut it gives, up to this many */
const PER_STAND = 5;
const STUBBLE = 0.13;
/** as tall as it gets before it can be cut again */
const SHOOTS = 0.55;
/** Metres from the middle of a stand to each bundle: far enough apart to count from across a yard. */
const SPREAD = 0.52;
/** Seconds the plant shudders for when the player takes hold of it. */
const TUG = 0.4;

/** One bundle of flax a metre tall: thin stems that part toward the top, narrow leaves, and blue flowers the player can look for. */
export function flaxGeo() {
  const pos: number[] = [], petal: number[] = [], col: number[] = [], idx: number[] = [], r = rng(0x1f1a);
  const v = (x: number, y: number, z: number, c: readonly number[], k = 1) => (pos.push(x, y, z), petal.push(0, 0, 0), col.push(c[0] * k, c[1] * k, c[2] * k), pos.length / 3 - 1);
  const FOOT = [0.1, 0.12, 0.03], STEM = [0.32, 0.42, 0.1], LEAF = [0.2, 0.33, 0.08], PETAL = [0.1, 0.13, 0.72], HEART = [0.3, 0.3, 0.7];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + r() * 0.5, d = 0.02 + r() * 0.08, h = 0.8 + r() * 0.24, out = 0.05 + r() * 0.12, turn = r() * Math.PI, wx = Math.cos(turn) * 0.022, wz = Math.sin(turn) * 0.022;
    const at = (t: number): [number, number, number] => [Math.sin(a) * (d + out * t * t), h * t, Math.cos(a) * (d + out * t * t)];
    const [bx, , bz] = at(0), [jx, jy, jz] = at(0.55), [tx, ty, tz] = at(1);
    // jointed part way up, so that the wind can curve it
    const s = [v(bx - wx, 0, bz - wz, FOOT), v(bx + wx, 0, bz + wz, FOOT), v(jx + wx * 0.8, jy, jz + wz * 0.8, STEM), v(jx - wx * 0.8, jy, jz - wz * 0.8, STEM), v(tx + wx * 0.6, ty, tz + wz * 0.6, STEM), v(tx - wx * 0.6, ty, tz - wz * 0.6, STEM)];
    idx.push(s[0], s[1], s[2], s[0], s[2], s[3], s[3], s[2], s[4], s[3], s[4], s[5]);
    for (let l = 0; l < 2; l++) {
      const [x, y, z] = at(0.28 + l * 0.28 + r() * 0.08), b = a + l * 2.3 + r(), len = 0.17 - l * 0.03, k = 0.8 + r() * 0.45, lx = Math.sin(b), lz = Math.cos(b);
      idx.push(v(x - lz * 0.034, y, z + lx * 0.034, LEAF, k), v(x + lz * 0.034, y, z - lx * 0.034, LEAF, k), v(x + lx * len, y + 0.13, z + lz * len, STEM, k * 1.15));
    }
    if (i % 3 === 2) continue;
    const mid = v(tx, ty - 0.012, tz, HEART), R = 0.085 + r() * 0.025, n = 5, rim: number[] = [];
    for (let p = 0; p < n; p++) {
      const b = (p / n) * Math.PI * 2 + a;
      rim.push(v(tx + Math.sin(b) * R, ty + 0.035, tz + Math.cos(b) * R, PETAL, 0.85 + (p % 2) * 0.3));
      petal.splice(rim[p] * 3, 3, Math.sin(b) * R, 0.047, Math.cos(b) * R);
    }
    for (let p = 0; p < n; p++) idx.push(mid, rim[p], rim[(p + 1) % n]);
  }
  const g = new THREE.BufferGeometry(), nor: number[] = [];
  for (let i = 0; i < pos.length; i += 3) {
    const n = new THREE.Vector3(pos[i] * 1.6, 1, pos[i + 2] * 1.6).normalize();
    nor.push(n.x, n.y, n.z);
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("aPetal", new THREE.Float32BufferAttribute(petal, 3)); // from the heart of its flower
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** Where bundle `i` of a stand grows, from the middle of the stand; no two alike in height, so one behind another still shows. */
export function bundleAt(n: { x: number; z: number; max: number }, i: number) {
  const of = Math.min(n.max, PER_STAND), a = (i / of) * Math.PI * 2 + plantHash(n.x, n.z, 7) * 6.3, d = of > 1 ? SPREAD : 0;
  return { x: n.x + Math.sin(a) * d, z: n.z + Math.cos(a) * d, turn: plantHash(n.x + i, n.z, 8) * 6.3, size: 1.22 + ((i % 3) - 1) * 0.2 + plantHash(n.x, n.z + i, 9) * 0.08 };
}

/** How tall a cut bundle stands with `regrow` of `of` seconds still to go: stubble, then shoots, soonest at first, never quite ready to cut. */
export const regrown = (regrow: number, of: number) => STUBBLE + (SHOOTS - STUBBLE) * Math.min(1, Math.max(0, 1 - regrow / of)) ** 0.75;

/** Only a grown bundle flowers: the petals are folded to nothing on stubble and young shoots, show as closed buds on
 * shoots that are nearly there, and open as the bundle comes to its full height. */
function flowering<T extends THREE.Material>(mat: T): T {
  const prev = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    prev.call(mat, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aPetal;").replace(
      "#include <project_vertex>",
      `#ifdef USE_INSTANCING
        float grown = length(instanceMatrix[1].xyz) / max(1e-4, length(instanceMatrix[0].xyz));
        transformed -= aPetal * (1.0 - 0.6 * smoothstep(0.44, 0.52, grown) - 0.4 * smoothstep(0.6, 0.98, grown));
      #endif
      #include <project_vertex>`,
    );
  };
  mat.customProgramCacheKey = () => `${key.call(mat)}|flax`;
  return mat;
}

type Stand = { node: FibreNode; left: number; tug: number; scale: number; tall: number[] };

/** A cut bundle on its way: it tips off its stubble, and comes to hand if the hero is the one standing over it. */
type Sheaf = { t: number; floor: number; mine: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; spin: number; turn: number; size: number };

/** Seconds a bundle lies before it comes to hand, takes to get there, and lies for when someone else cut it. */
const LIE = 0.6, HOP = 0.38, LEFT = 5;
const ease = (v: number) => { const x = Math.min(1, Math.max(0, v)); return x * x * (3 - 2 * x); };

/** Over the plant's own greens: dry gold where it was just cut, the fresh green of new shoots, and the plant as it is. */
const STRAW = new THREE.Color(2.7, 1.5, 0.8), FRESH = new THREE.Color(1.1, 1.65, 1.1), GREEN = new THREE.Color(1, 1, 1);
const tint = (c: THREE.Color, ripe: number) => (ripe < 0.4 ? c.lerpColors(STRAW, FRESH, ripe / 0.4) : c.lerpColors(FRESH, GREEN, (ripe - 0.4) / 0.6));
const UP = new THREE.Vector3(0, 1, 0);
const m = new THREE.Matrix4(), q = new THREE.Quaternion(), twist = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), e = new THREE.Euler(), c = new THREE.Color();

/**
 * Stands of flax in place of the plain tufts at fibre nodes. The realm owns the count, the fibre it gives and when it
 * returns; this reads them and shows them: one bundle fewer for each cut, stubble, and new growth. It sways and parts
 * like any other plant, and every stand in sight is one draw.
 */
export class FibreStands {
  readonly mesh: THREE.InstancedMesh;
  private stands: Stand[] = [];
  readonly falling: Sheaf[] = [];

  constructor(geo: THREE.BufferGeometry) {
    const mat = flowering(leafLit(painted(windy(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 }), 0.1, 0.04, 1, 0, 1), 0.4)));
    this.mesh = tag(new THREE.InstancedMesh(geo, mat, MAX_BUNDLES), "foliage", "shared");
    this.mesh.name = "fibre-stands";
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, GREEN); // so the material is built with instance colours from the start
    this.mesh.instanceColor!.setUsage(THREE.DynamicDrawUsage);
    this.mesh.receiveShadow = true;
    this.mesh.boundingSphere = new THREE.Sphere();
    this.mesh.visible = false;
  }

  enter(nodes: readonly FibreNode[], left: (n: FibreNode) => number) {
    this.falling.length = 0;
    this.stands = nodes.map((node) => {
      const have = left(node);
      return { node, left: have, tug: 9, scale: 1, tall: Array.from({ length: Math.min(node.max, PER_STAND) }, (_, i) => (i < have ? 1 : STUBBLE)) };
    });
  }

  /** `size`: how large a stand that far from the hero shows, 0 for not at all. */
  update(dt: number, left: (n: FibreNode) => number, regrow: (id: string) => number, regrowOf: number, hero: { x: number; y: number; z: number }, size: (away: number) => number) {
    let k = 0;
    const ball = this.mesh.boundingSphere!.makeEmpty();
    for (const t of this.stands) {
      const n = t.node, have = left(n), away = Math.hypot(n.x - hero.x, n.z - hero.z), show = size(away);
      // the game nudges the node the moment it is taken hold of; the realm's answer, and the cut, come after
      if (have > 0 && n.mesh.scale.x < t.scale - 0.03) t.tug = 0;
      t.scale = n.mesh.scale.x;
      t.tug += dt;
      t.tall.forEach((was, i) => {
        if (i < have) t.tall[i] = Math.min(1, was + dt * 0.7);
        else if (i < t.left) {
          t.tall[i] = STUBBLE;
          if (show > 0.99) this.fall(bundleAt(n, i), n.y, hero);
        } else if (have <= 0) t.tall[i] = Math.max(was, regrown(regrow(n.id), regrowOf));
      });
      t.left = have;
      if (show <= 0) continue;
      const shake = t.tug < TUG ? Math.sin(t.tug * 42) * 0.16 * (1 - t.tug / TUG) : 0;
      for (let i = 0; i < t.tall.length && k < MAX_BUNDLES; i++) {
        const b = bundleAt(n, i), tall = t.tall[i], ripe = Math.min(1, (tall - STUBBLE) / (SHOOTS - STUBBLE)), wide = b.size * (0.8 + 0.2 * ripe) * show;
        m.compose(p.set(b.x, n.y - 0.02, b.z), q.setFromEuler(e.set(shake, b.turn, shake * 0.6, "XYZ")), s.set(wide, b.size * tall * show, wide));
        this.mesh.setMatrixAt(k, m);
        this.mesh.setColorAt(k++, tint(c, ripe));
      }
      if (ball.isEmpty()) ball.set(p.set(n.x, n.y + 0.6, n.z), 0);
      else ball.expandByPoint(p.set(n.x, n.y + 0.6, n.z));
    }
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      f.t += dt;
      if (f.t >= (f.mine ? LIE + HOP : LEFT) || k >= MAX_BUNDLES) { this.falling.splice(i, 1); continue; }
      f.vy -= 11 * dt;
      f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
      if (f.vy < 0 && f.y < f.floor) { f.y = f.floor; f.vy = 0; f.vx *= 0.45; f.vz *= 0.45; }
      const hop = f.mine ? ease((f.t - LIE) / HOP) : 0, big = (f.size + (0.85 - f.size) * ease(f.t / 0.35)) * (f.mine ? 1 - hop * 0.6 : 1 - ease(f.t - LEFT + 1));
      p.set(f.x + (hero.x - f.x) * hop, f.y + (hero.y + 1.05 - f.y) * hop + Math.sin(hop * Math.PI) * 0.5, f.z + (hero.z - f.z) * hop);
      // it starts as the bundle that stood there, the same way round and the same size
      m.compose(p, q.setFromEuler(e.set(Math.min(1.45, f.t * 5), f.spin, 0, "YXZ")).multiply(twist.setFromAxisAngle(UP, f.turn - f.spin)), s.setScalar(big));
      this.mesh.setMatrixAt(k, m);
      this.mesh.setColorAt(k++, GREEN);
      if (ball.isEmpty()) ball.set(p, 0);
      else ball.expandByPoint(p);
    }
    this.mesh.count = k;
    this.mesh.visible = k > 0;
    if (!k) return;
    ball.radius += 2.5;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }

  private fall(at: { x: number; z: number; turn: number; size: number }, ground: number, hero: { x: number; z: number }) {
    const dx = at.x - hero.x, dz = at.z - hero.z, d = Math.hypot(dx, dz) || 1, vx = (dz / d) * 0.9, vz = (-dx / d) * 0.9;
    this.falling.push({ t: 0, floor: ground + 0.16, mine: d < 2.8, x: at.x, y: ground - 0.02, z: at.z, vx, vy: 1.9, vz, spin: Math.atan2(vx, vz), turn: at.turn, size: at.size });
  }
}
