/**
 * FIGURES-01: what the foes swing. The smith's blade is one flat plank of new steel, and beside a lamp the whole plank whitens at once.
 * A foe's has a fuller, two flats and a ground edge, so that a light runs along it, and its iron is old: dark in the fuller, brown by the
 * guard, bright only where it was ground. Same reach and same grip as the smith's: nothing about a fight moves. One mesh, one draw.
 */
import * as THREE from "three";
import { weaponModel } from "./weapons.ts";

type Look = { c: THREE.Color; rough: number; metal: number };
type Paint = (ring: number, side: number, at: THREE.Vector3, corner: number) => Look;

const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Soft blotches along the iron, 0 to 1. */
function blotch(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), f = (t: number) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(i, j), hash(i + 1, j), u), THREE.MathUtils.lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}

const RUST = new THREE.Color(0x4e2f1e);
/** Iron with `rust` (0 to 1) over it: brown is rough and mirrors nothing. */
function iron(base: THREE.Color, rough: number, rust: number): Look {
  const k = THREE.MathUtils.clamp(rust, 0, 0.85);
  return { c: base.clone().lerp(RUST, k), rough: THREE.MathUtils.lerp(rough, 0.92, k), metal: 0.62 * (1 - 0.8 * k) };
}
const dull = (hex: number): Look => ({ c: new THREE.Color(hex), rough: 0.88, metal: 0 });

/** Closed solids through rings of corners, faceted, painted corner by corner. */
class Forge {
  private pos: number[] = [];
  private col: number[] = [];
  private pbr: number[] = [];
  private tri(p: THREE.Vector3[], look: Look[]) {
    if (p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).lengthSq() < 1e-16) return;
    p.forEach((q, i) => { this.pos.push(q.x, q.y, q.z); this.col.push(...look[i].c.toArray()); this.pbr.push(look[i].rough, look[i].metal); });
  }
  loft(rings: THREE.Vector3[][], paint: Paint) {
    const n = rings[0].length, last = rings.length - 1;
    for (let r = 0; r < last; r++) for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, [a, b, c, d] = [rings[r][i], rings[r + 1][i], rings[r + 1][j], rings[r][j]], look = (ring: number, p: THREE.Vector3, corner: number) => paint(ring, i, p, corner);
      this.tri([a, b, c], [look(r, a, i), look(r + 1, b, i), look(r + 1, c, j)]);
      this.tri([a, c, d], [look(r, a, i), look(r + 1, c, j), look(r, d, j)]);
    }
    for (let i = 1; i < n - 1; i++) {
      const foot = rings[0], top = rings[last], at = (r: number, p: THREE.Vector3[], c: number[]) => this.tri(p, p.map((q, k) => paint(r, c[k], q, c[k])));
      at(0, [foot[0], foot[i], foot[i + 1]], [0, i, i + 1]);
      at(last, [top[0], top[i + 1], top[i]], [0, i + 1, i]);
    }
    return this;
  }
  /** A turned or drawn-out piece: rings of `sides` corners round `at`, along y (`x` false) or along x. */
  turned(rings: { at: [number, number, number]; r: [number, number] }[], sides: number, x: boolean, paint: Paint) {
    return this.loft(rings.map(({ at, r }) => Array.from({ length: sides }, (_, i) => {
      const a = ((i + 0.5) / sides) * Math.PI * 2, u = Math.cos(a) * r[0], v = Math.sin(a) * r[1];
      return x ? new THREE.Vector3(at[0], at[1] - u, at[2] + v) : new THREE.Vector3(at[0] + u, at[1], at[2] + v);
    })), paint);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("pbr", new THREE.Float32BufferAttribute(this.pbr, 2));
    g.computeVertexNormals();
    return g;
  }
}

/** Metres, from the hand up: a two-hander for the knights, an arming sword for the rest. `rust`: how far it has gone. */
const SWORDS: Record<string, { tip: number; wide: number; thick: number; hilt: [number, number]; guard: number; pommel: number; steel: number; fittings: number; hide: number; rust: number }> = {
  wpn_steel_greatsword: { tip: 1.3, wide: 0.047, thick: 0.0105, hilt: [-0.205, 0.125], guard: 0.165, pommel: 0.044, steel: 0x7d776d, fittings: 0x4d453c, hide: 0x33241a, rust: 0.34 },
  wpn_blackiron_sword: { tip: 1.03, wide: 0.036, thick: 0.0095, hilt: [-0.085, 0.125], guard: 0.12, pommel: 0.036, steel: 0x5d5a58, fittings: 0x6a5226, hide: 0x241c18, rust: 0.16 },
  wpn_iron_sword: { tip: 1.0, wide: 0.036, thick: 0.0095, hilt: [-0.085, 0.125], guard: 0.12, pommel: 0.036, steel: 0x746d63, fittings: 0x48423b, hide: 0x3a2a1c, rust: 0.58 },
};
const BASE = 0.135;
/** Along the blade: how far up, how wide, how deep the fuller still is. */
const BLADE: ReadonlyArray<readonly [number, number, number]> = [[0, 1, 1], [0.14, 0.98, 1], [0.3, 0.95, 1], [0.46, 0.92, 1], [0.62, 0.87, 0.8], [0.77, 0.8, 0], [0.9, 0.62, 0], [0.965, 0.32, 0], [1, 0, 0]];

function sword(id: string): THREE.BufferGeometry {
  const s = SWORDS[id], steel = new THREE.Color(s.steel), ground = steel.clone().multiplyScalar(1.75), dark = steel.clone().multiplyScalar(0.3), forge = new Forge();
  const rings = BLADE.map(([t, w, f], r) => {
    const y = BASE + (s.tip - BASE) * t, worn = (side: number) => (r > 0 && r < 7 ? 1 - 0.07 * hash(r * 3.1 + side, s.tip) : 1), W = s.wide * w, T = s.thick * (t < 0.77 ? 1 - 0.25 * t : 0.81 * w), z = [0.8 * T, T, T - 0.0042 * f];
    const half = (d: number): [number, number][] => [[W * worn(d > 0 ? 0 : 1) * d, 0], [0.62 * W * d, z[0] * d], [0.2 * W * d, z[1] * d], [0, z[2] * d], [-0.2 * W * d, z[1] * d], [-0.62 * W * d, z[0] * d]];
    return [...half(1), ...half(-1)].map(([x, zz]) => new THREE.Vector3(x, y, zz));
  });
  forge.loft(rings, (_, side, at, corner) => {
    const facet = side % 6, t = (at.y - BASE) / (s.tip - BASE), brown = s.rust * (1.5 * blotch(at.y * 9, corner * 0.8 + s.tip) - 0.45 + 0.7 * Math.max(0, 0.2 - t) * 5);
    if (facet === 0 || facet === 5) return iron(corner % 6 === 0 ? ground : steel, 0.4, brown * 0.45); // ground
    if (facet === 2 || facet === 3) return iron(corner % 6 === 3 && t < 0.76 ? dark : steel, 0.7, brown); // the fuller
    return iron(steel.clone().multiplyScalar(0.72 + 0.5 * blotch(at.y * 23, corner)), 0.5, brown);
  });
  const fit = new THREE.Color(s.fittings), bar = (_: number, side: number, at: THREE.Vector3) => iron(fit.clone().multiplyScalar(0.75 + 0.5 * blotch(at.x * 40 + side, at.y * 40)), 0.6, s.rust * 0.7 * blotch(at.x * 30, 3));
  const y = s.hilt[1] + 0.005, g = s.guard;
  forge.turned([{ at: [-g, y - 0.022, 0], r: [0.012, 0.011] }, { at: [-g * 0.55, y - 0.003, 0], r: [0.013, 0.012] }, { at: [0, y, 0], r: [0.019, 0.02] }, { at: [g * 0.55, y - 0.003, 0], r: [0.013, 0.012] }, { at: [g, y - 0.022, 0], r: [0.012, 0.011] }], 5, true, bar);
  const [low, high] = s.hilt, wound = 7;
  forge.turned(Array.from({ length: wound }, (_, i) => ({ at: [0, low + ((high - low) * i) / (wound - 1), 0] as [number, number, number], r: (i % 2 ? [0.0185, 0.0165] : [0.022, 0.0195]) as [number, number] })), 6, false, (ring) => { const l = dull(s.hide); l.c.multiplyScalar(ring % 2 ? 0.55 : 1.25); return l; });
  const p = s.pommel;
  forge.turned([{ at: [0, low - 1.36 * p, 0], r: [0.4 * p, 0.35 * p] }, { at: [0, low - 1.0 * p, 0], r: [p, 0.7 * p] }, { at: [0, low - 0.4 * p, 0], r: [p, 0.7 * p] }, { at: [0, low + 0.06, 0], r: [0.014, 0.013] }], 6, false, bar);
  return forge.geometry();
}

const drawn = new Map<string, THREE.BufferGeometry>();

/** The weapon `id` as a foe has it. What is not a sword keeps the smith's shape and loses the shine of the shop. */
export function foeArm(id: string): THREE.Group {
  const out = weaponModel(id), held = out.children[0] as THREE.Mesh | undefined;
  if (!held) return out;
  if (SWORDS[id]) {
    let g = drawn.get(id);
    if (!g) drawn.set(id, (g = sword(id)));
    held.geometry.dispose();
    held.geometry = g.clone(); // each foe gives its own back when it goes
    return out;
  }
  const { color, pbr, position } = held.geometry.attributes as Record<string, THREE.BufferAttribute>;
  if (!pbr || !color) return out;
  for (let i = 0; i < pbr.count; i++) {
    if (pbr.getY(i) <= 0.5) continue;
    const look = iron(new THREE.Color().fromBufferAttribute(color, i).multiplyScalar(0.42), Math.max(0.5, pbr.getX(i)), 0.5 * blotch(position.getY(i) * 11, position.getX(i) * 30 + position.getZ(i) * 30));
    color.setXYZ(i, look.c.r, look.c.g, look.c.b);
    pbr.setXY(i, look.rough, look.metal);
  }
  return out;
}
