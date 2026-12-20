import * as THREE from "three";
import { SEAMS, mineCenter, mineWidth } from "../../data/mining";
import { ZONES } from "../../data/zones";
import { Batch, WATER, boxUV, painted } from "../../engine/kit";
import { lowTier } from "../../engine/lowTier";
import { loadModel } from "../../engine/models";
import { rng } from "../../engine/noise";
import { tag } from "../../engine/tag";
import { buildCaveShell, selfLit, type CaveLight } from "../cave";
import { CHAMBERS, HOLLOW, LAKE, LAKE_LEVEL, mineFloor, mineRock, mineHeadroom, mineInside, mineRegion, mineTight, mineWater } from "../mineLayout";
import { seamNodes } from "../mining";
import { W05_GATES, atGate, gateWidth, gateX, seamRevealed } from "../w05";
import { HOLLOW_ROUTE, hollowLanding, mineSupportFrames, protectedMineVolume } from "../w14-w06";
import { Frame, lamp, put, type Ctx } from "../props";
import type { ZoneBuild, ZoneEnv } from "../zone";

/**
 * The Lanternvein Mine: one cave shell (floor and a roof that vaults up from the walls) over the
 * walkable mask in mineLayout.ts, dressed from the cave kit made in Blender
 * (scripts/cave01/make_cave_kit.py): stalactites, stalagmites, columns, rubble, crystals, mushrooms.
 *
 * Light tells you where you are. The mouth is lamplit and warm; the galleries pick up the first
 * pale crystals; the Violet Lode glows on its own. The lake and the hollow have no lamps at all.
 * All of it is baked into the rock (cave.ts), so the whole mine draws in a handful of calls.
 */

const X = ZONES.mine.ox;
const KIT = { crystals: "/models/shared_cave_crystals_a.glb", rock: "/models/shared_cave_speleothems_a.glb" } as const;

const groundAt = (x: number, z: number) => mineFloor(x - X, z);
const seams = SEAMS.filter((s) => s.zone === "mine");
const nearSeam = (x: number, z: number, r: number) => seams.some((s) => Math.hypot(s.x - x, s.z - z) < r);

const LAMP = 0xffa55a, PALE = 0x7fb9ff, VIOLET = 0x9a5cff, MAGENTA = 0xd95cff, TEAL = 0x45d9e6, AMETHYST = 0xc77dff, ROSE = 0xff7ad9, SPORE = 0x7dffc0;

/** Walk from a point inside the cave until the rock stops you; returns a spot just short of the wall. */
function toWall(x: number, z: number, dx: number, dz: number, back = 0.3): [number, number] {
  let s = 0;
  while (s < 14 && mineInside(x + dx * (s + 0.12), z + dz * (s + 0.12))) s += 0.12;
  s = Math.max(0, s - back);
  return [x + dx * s, z + dz * s];
}

type Cluster = { x: number; z: number; color: number; scale: number; away: number };

/** Every crystal growth in the mine, in local coordinates. Fixed: they are landmarks. */
function crystalClusters(): Cluster[] {
  const r = rng(40117);
  const out: Cluster[] = [];
  const onWall = (x: number, z: number, a: number, color: number, scale: number) => {
    const [wx, wz] = toWall(x, z, Math.cos(a), Math.sin(a));
    if (!nearSeam(wx, wz, 1.5)) out.push({ x: wx, z: wz, color, scale, away: a + Math.PI });
  };
  // the galleries: the first pale growths, far apart
  for (const [z, side] of [[32.5, -1], [39, 1], [50.5, -1], [56, 1]] as const) onWall(mineCenter(z), z, side > 0 ? 0 : Math.PI, PALE, 0.7 + r() * 0.3);
  // the Violet Lode: the walls carry their own light
  for (let z = 61.5; z < 86; z += 3.4) onWall(mineCenter(z), z, (Math.round(z) % 2 ? 0 : Math.PI) + (r() - 0.5) * 0.5, r() < 0.25 ? MAGENTA : VIOLET, 0.8 + r() * 0.6);
  const ring = (c: { x: number; z: number }, angles: number[], colors: number[], lo: number, hi: number) => {
    for (const a of angles) onWall(c.x, c.z, a + (r() - 0.5) * 0.25, colors[Math.floor(r() * colors.length)], lo + r() * (hi - lo));
  };
  ring(CHAMBERS[2], [0.4, -1.1], [PALE], 0.8, 1.1);
  ring(CHAMBERS[3], [2.2, 3.3, 4.3, 1.2], [VIOLET, VIOLET, PALE], 0.9, 1.5);
  ring(CHAMBERS[4], [0.2, 1.3, -0.9, 2.1], [VIOLET, MAGENTA], 0.9, 1.4);
  // the Still Water: teal all round the rim (the squeeze comes in from the west), and three growing out of the lake
  ring(LAKE, [0, 0.75, 1.45, 2.1, -0.7, -1.4, -2.1], [TEAL, TEAL, PALE], 0.9, 1.6);
  for (const [dx, dz, s] of [[0.9, -0.6, 1.25], [-0.6, 1.3, 0.8], [1.9, 1.2, 0.7]] as const) out.push({ x: LAKE.x + dx, z: LAKE.z + dz, color: TEAL, scale: s, away: r() * 6.28 });
  // the Amethyst Hollow: crowded, and a glimmer in the crawl to give it away
  ring(HOLLOW, [0.2, 0.95, 1.7, 2.5, 3.3, 4.1, -0.6], [AMETHYST, AMETHYST, ROSE], 0.9, 1.5);
  out.push({ x: HOLLOW.x + 0.5, z: HOLLOW.z + 0.3, color: AMETHYST, scale: 1.7, away: 0 });
  onWall(-11.2, 34, Math.PI * 0.9, AMETHYST, 0.55);
  return out;
}

/** Glow-caps: the damp places. */
function mushroomSpots(): Cluster[] {
  const r = rng(9241);
  const out: Cluster[] = [];
  for (const [x, z, a] of [[5.2, 65.7, 1.4], [6.6, 66.1, -1.5], [7.4, 64.6, -2.2], [7.2, 67.6, 2.3], [8.3, 69.1, 2], [12.4, 62.6, -1.2], [13.6, 67.4, 0.3], [-11, 35.2, 0.4], [-13.6, 37.2, 3], [-3, 70, 3.1], [9.5, 49.5, 1.2], [2.5, 77, -2.6]] as const) {
    const [wx, wz] = toWall(x, z, Math.cos(a), Math.sin(a), 0.35);
    out.push({ x: wx, z: wz, color: SPORE, scale: 0.8 + r() * 0.7, away: r() * 6.28 });
  }
  return out;
}

/** Merges placed kit pieces into one mesh, with the cave's baked light on every vertex. */
class Dressing {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private bake: number[] = [];
  private v = new THREE.Vector3();
  private n = new THREE.Vector3();
  private nm = new THREE.Matrix3();
  private light = new THREE.Color();
  /** `glow` set: the piece is its own light (crystals), and `tint` is that light's colour. */
  add(geo: THREE.BufferGeometry, m: THREE.Matrix4, tint: THREE.Color, lightAt: ((x: number, y: number, z: number, out: THREE.Color) => THREE.Color) | null, glow = 0) {
    const p = geo.getAttribute("position"), nn = geo.getAttribute("normal"), c = geo.getAttribute("color");
    this.nm.getNormalMatrix(m);
    const flip = m.determinant() < 0;
    for (let t = 0; t < p.count; t += 3) {
      for (const k of flip ? [0, 2, 1] : [0, 1, 2]) {
        const i = t + k;
        this.v.fromBufferAttribute(p, i).applyMatrix4(m);
        this.n.fromBufferAttribute(nn, i).applyMatrix3(this.nm).normalize();
        const ramp = c ? c.getX(i) : 1;
        this.pos.push(this.v.x, this.v.y, this.v.z);
        this.nor.push(this.n.x, this.n.y, this.n.z);
        if (glow) {
          // facets catch differently, so a crystal reads as cut stone and not a blob of light
          const facet = 0.62 + 0.38 * Math.abs(this.n.x * 0.5 + this.n.y * 0.6 + this.n.z * 0.62);
          const g = ramp * facet * glow;
          this.col.push(tint.r * g + ramp * ramp * 0.35 * glow, tint.g * g + ramp * ramp * 0.35 * glow, tint.b * g + ramp * ramp * 0.35 * glow);
        } else {
          this.col.push(tint.r * ramp, tint.g * ramp, tint.b * ramp);
          const l = lightAt!(this.v.x, this.v.y, this.v.z, this.light);
          this.bake.push(l.r, l.g, l.b);
        }
      }
    }
  }
  mesh(mat: THREE.Material, name: string) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    if (this.bake.length) g.setAttribute("bake", new THREE.Float32BufferAttribute(this.bake, 3));
    const mesh = tag(new THREE.Mesh(g, mat), "prop");
    mesh.name = name;
    return mesh;
  }
}

/** Named pieces of a kit file, flattened so they can be merged. */
function pieces(scene: THREE.Object3D) {
  const out = new Map<string, THREE.BufferGeometry>();
  scene.updateWorldMatrix(true, true);
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const name = (m.name || m.parent?.name || "").replace(/_\d+$/, "");
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld);
    out.set(name, g);
  });
  return out;
}

/** Black water that carries the crystals' light: the baked glow, broken up by slow ripples. */
function stillWater(lightAt: (x: number, y: number, z: number, out: THREE.Color) => THREE.Color) {
  const g = new THREE.RingGeometry(0.01, LAKE.r + 1.4, 40, 9);
  g.rotateX(-Math.PI / 2);
  g.translate(X + LAKE.x, LAKE_LEVEL, LAKE.z);
  const p = g.getAttribute("position"), col: number[] = [], bake: number[] = [], l = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    col.push(0.1, 0.27, 0.31);
    lightAt(p.getX(i), LAKE_LEVEL + 0.5, p.getZ(i), l);
    bake.push(l.r * 1.6, l.g * 1.6, l.b * 1.6);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("bake", new THREE.Float32BufferAttribute(bake, 3));
  const mat = selfLit(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.84, depthWrite: false }));
  const lit = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (shader, renderer) => {
    lit.call(mat, shader, renderer);
    shader.uniforms.uWTime = WATER.uWTime;
    shader.vertexShader = shader.vertexShader
      .replace("varying vec3 vBake;", "varying vec3 vBake;\nvarying vec2 vStill;")
      .replace("vBake = bake;", "vBake = bake;\nvStill = position.xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("varying vec3 vBake;", "varying vec3 vBake;\nvarying vec2 vStill;\nuniform float uWTime;")
      .replace(
        "totalEmissiveRadiance += diffuseColor.rgb * vBake;",
        `float ripA = sin(vStill.x * 3.1 + uWTime * 0.55) * sin(vStill.y * 2.7 - uWTime * 0.43);
        float ripB = sin((vStill.x + vStill.y) * 5.3 - uWTime * 0.8);
        totalEmissiveRadiance += diffuseColor.rgb * vBake * (0.72 + 0.34 * ripA + 0.16 * ripB * ripA);`,
      );
  };
  mat.customProgramCacheKey = () => `${key.call(mat)}|still`;
  const mesh = tag(new THREE.Mesh(g, mat), "water");
  mesh.name = "still-water";
  mesh.renderOrder = 2;
  return mesh;
}

export function buildMine({ M, col, players, hurt, say, shake, cavePrep, hollowPrep, movePlayer }: ZoneEnv): ZoneBuild {
  const root = new THREE.Group();
  root.name = "mine";
  const low = lowTier();
  const batch = new Batch();
  const ctx: Ctx = { M, col, batch, h: groundAt, fires: [], lamps: [], glows: [], smoke: [] };
  const box = (key: keyof typeof M, f: Frame, w: number, h: number, d: number, x: number, y: number, color: number) =>
    put(ctx, key, boxUV(w, h, d, 2, 2), f, x, y, 0, 0, 0, 0, color, false);
  const lights: CaveLight[] = [];
  const seals = cavePrep ? W05_GATES : [];
  const sealed = (gate: typeof W05_GATES[number]) => (cavePrep?.depths()?.[gate.id] ?? 0) > 0;
  let syncSeals = () => {};

  // ---------------------------------------------------------------- the miners' work
  // Pit props stand a stride in from the wall, clear of the seams, with a lamp on the free side.
  for (const { z0, z, x: cx, w } of mineSupportFrames) {
    const f = new Frame(X + cx, mineFloor(cx, z), z, 0);
    for (const s of [-1, 1]) box("planksDark", f, 0.34, 3.6, 0.42, s * w, 1.8, 0x8c6750);
    box("planksDark", f, 2 * w + 0.7, 0.32, 0.46, 0, 3.72, 0x8c6750);
    const side = z0 % 20 < 10 ? -1 : 1;
    const lz = z + 1.4, lx = (s: number) => mineCenter(lz) + s * (mineWidth(lz) - 1.6);
    const pick = [side, -side].find((s) => !nearSeam(lx(s), lz, 2.2)) ?? side;
    lamp(ctx, X + lx(pick), lz, pick > 0 ? -Math.PI / 2 : Math.PI / 2);
  }
  // the rails run as far as the Deep Gallery; below that the miners carried it out on their backs
  for (let z = 4; z < 63; z += 1.7) {
    const yaw = Math.atan2(mineCenter(z + 1) - mineCenter(z), 1);
    const f = new Frame(X + mineCenter(z) - 1, mineFloor(mineCenter(z) - 1, z), z, yaw);
    box("planksDark", f, 1.6, 0.1, 0.22, 0, 0.06, 0x725a4d);
    for (const s of [-1, 1]) box("metal", f, 0.065, 0.08, 1.76, s * 0.52, 0.1, 0x635b5a);
  }
  // each chamber keeps one lamp, set on the side away from the rails
  CHAMBERS.forEach((c, i) => lamp(ctx, X + c.x + (i === 0 ? -1 : 1) * c.r * 0.55, c.z));
  // the way out: a timbered adit with daylight behind it
  {
    const f = new Frame(X, 0, 0.55, 0);
    for (const s of [-1, 1]) box("planksDark", f, 0.4, 3.9, 0.5, s * 1.75, 1.95, 0x8c6750);
    box("planksDark", f, 4.3, 0.4, 0.55, 0, 4.0, 0x8c6750);
    put(ctx, "window", new THREE.BoxGeometry(3.1, 3.7, 0.08), f, 0, 1.9, -0.3, 0, 0, 0, 0xdfeaff, false);
    ctx.glows.push({ x: X, y: 2.4, z: 0.5, size: 8, color: 0xcfe0ff });
    lights.push({ x: X, y: 2.6, z: 0.4, color: 0xcfe0f4, reach: 15, power: 1.5 });
  }
  for (const p of ctx.lamps) lights.push({ x: p.x, y: p.y, z: p.z, color: LAMP, reach: 13, power: 1.7 });

  // ---------------------------------------------------------------- what grows down here
  const clusters = crystalClusters();
  const spores = mushroomSpots();
  for (const c of clusters) {
    const y = mineFloor(c.x, c.z) + 0.7 * c.scale;
    lights.push({ x: X + c.x, y, z: c.z, color: c.color, reach: 5.5 + 3.5 * c.scale, power: 1.5 + 0.5 * c.scale });
    ctx.glows.push({ x: X + c.x, y: y + 0.2, z: c.z, size: 2.2 + 1.6 * c.scale, color: c.color });
  }
  for (const s of spores) {
    const y = mineFloor(s.x, s.z) + 0.3;
    lights.push({ x: X + s.x, y, z: s.z, color: SPORE, reach: 3.2, power: 0.8 });
    ctx.glows.push({ x: X + s.x, y, z: s.z, size: 1.3, color: SPORE });
  }

  // ---------------------------------------------------------------- the rock itself
  const shell = buildCaveShell({
    ox: X, bounds: ZONES.mine.bounds, step: low ? 1 : 0.75, seed: 7,
    inside: mineInside, floor: mineFloor, headroom: mineHeadroom, rock: mineRock, lights,
  });
  root.add(shell.floorMesh, shell.roofMesh, stillWater(shell.lightAt));
  const ceiling = (x: number, z: number) => {
    const f = mineFloor(x - X, z);
    return f + Math.max(2.4, shell.roofAt(x - X, z) - f - 0.5);
  };

  // Columns hold the big rooms up; you walk round them.
  const columns: [number, number, number][] = [];
  for (const [x, z, s] of [[-3.4, 12.2, 1], [-9.8, 24.6, 1.15], [9.7, 47.5, 1.1], [-8.9, 61.3, 1.25], [-9.2, 66.8, 1], [7.5, 82.8, 1.05], [12.7, 63.5, 0.9]] as const) {
    if (nearSeam(x, z, 1.8) || shell.wallDist(x, z) < 0.9) continue;
    columns.push([x, z, s]);
    col.circle(X + x, z, 0.5 * s);
  }

  void Promise.all([loadModel(KIT.rock), loadModel(KIT.crystals)]).then(([rockKit, crystalKit]) => {
    const rock = pieces(rockKit.scene), gem = pieces(crystalKit.scene);
    const need = (m: Map<string, THREE.BufferGeometry>, k: string) => {
      const g = m.get(k);
      if (!g) throw new Error(`cave kit: missing piece ${k}`);
      return g;
    };
    const r = rng(73121);
    const stone = new Dressing(), glow = new Dressing();
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), at = new THREE.Vector3();
    const tintOf = new THREE.Color();
    const set = (x: number, y: number, z: number, yaw: number, sx: number, sy = sx, tiltX = 0, tiltZ = 0) =>
      m.compose(at.set(X + x, y, z), q.setFromEuler(e.set(tiltX, yaw, tiltZ, "YXZ")), s.set(sx, sy, sx));
    const stoneTint = (x: number, z: number, k: number) => tintOf.copy(mineRock(x, z)).multiplyScalar(k);
    const B = ZONES.mine.bounds;
    const scatter = (want: number, tries: number, ok: (x: number, z: number, d: number) => boolean, place: (x: number, z: number, d: number) => void) => {
      for (let i = 0, n = 0; i < tries && n < want; i++) {
        const x = B.minX + r() * (B.maxX - B.minX), z = B.minZ + r() * (B.maxZ - B.minZ);
        const d = shell.wallDist(x, z);
        if (d > 0 && ok(x, z, d)) { place(x, z, d); n++; }
      }
    };

    for (const [x, z, sc] of columns) {
      const f = mineFloor(x, z), h = shell.roofAt(x, z) - f + 0.5;
      stone.add(need(rock, "column_a"), set(x, f - 0.1, z, r() * 6.28, sc, h / 5.2), stoneTint(x, z, 1.25), shell.lightAt);
    }
    // stalactites: anywhere the roof is high enough to keep them over your head
    scatter(low ? 60 : 130, 4000, (x, z, d) => d > 0.7 && shell.roofAt(x, z) - mineFloor(x, z) > 3.5, (x, z) => {
      const room = shell.roofAt(x, z) - mineFloor(x, z) - 2.7;
      const long = r() < 0.45 && room > 1.2;
      const sc = Math.min((long ? 0.55 : 0.6) + r() * 0.9, room / (long ? 2.1 : 1.05));
      stone.add(need(rock, long ? "stalactite_a" : "stalactite_b"), set(x, shell.roofAt(x, z) + 0.3 - (long ? 2.1 : 1.05) * sc, z, r() * 6.28, sc * (0.8 + r() * 0.5), sc), stoneTint(x, z, 1.15), shell.lightAt);
    });
    // stalagmites keep to the foot of the walls, off the seams and out of the squeezes
    const clear = (x: number, z: number) => !mineTight(x, z) && !nearSeam(x, z, 1.7) && Math.hypot(x, z - 3) > 4 && !ctx.lamps.some((l) => Math.hypot(l.x - X - x, l.z - z) < 1.1);
    scatter(low ? 45 : 95, 6000, (x, z, d) => d > 0.25 && d < 1.3 && clear(x, z), (x, z, d) => {
      const tall = r() < 0.4, sc = 0.55 + r() * 0.85;
      stone.add(need(rock, tall ? "stalagmite_a" : "stalagmite_b"), set(x, mineFloor(x, z) - 0.08, z, r() * 6.28, sc), stoneTint(x, z, 1.15), shell.lightAt);
      if (d > 0.7 && sc > 0.95) col.circle(X + x, z, 0.24 * sc);
    });
    // two stand across the mouth of the crawl: you have to mean to go behind them
    for (const [x, z, sc] of [[-9.0, 30.9, 1.25], [-9.9, 31.3, 0.95], [-8.5, 31.9, 0.7]] as const)
      stone.add(need(rock, "stalagmite_a"), set(x, mineFloor(x, z) - 0.08, z, r() * 6.28, sc), stoneTint(x, z, 1.15), shell.lightAt);
    // fallen rock: along the walls everywhere, and all over the floor where the deep roof is coming down
    let rubbleCount = 0;
    scatter(low ? 25 : 60, 4000, (x, z, d) => d > 0.2 && d < 1.7 && clear(x, z), (x, z) => {
      const transform = set(x, mineFloor(x, z) - 0.03, z, r() * 6.28, 0.7 + r() * 1.1);
      if (rubbleCount++ >= seals.length * 10)
        stone.add(need(rock, "rubble_a"), transform, stoneTint(x, z, 1.2), shell.lightAt);
    });
    scatter(low ? 8 : 18, 3000, (x, z, d) => d > 0.4 && z > 71 && Math.abs(x - 5) < 5 && !nearSeam(x, z, 1.5), (x, z) =>
      stone.add(need(rock, "rubble_a"), set(x, mineFloor(x, z) - 0.03, z, r() * 6.28, 0.9 + r() * 1.3), stoneTint(x, z, 1.2), shell.lightAt));

    const gemTint = new THREE.Color();
    for (const c of clusters) {
      const f = mineFloor(c.x, c.z) - 0.05, lean = 0.2 + r() * 0.25;
      gemTint.setHex(c.color);
      // the big shard leans out from the wall; small ones crowd its foot
      const tx = Math.sin(c.away) * lean, tz = -Math.cos(c.away) * lean;
      glow.add(need(gem, c.scale > 1.05 ? "crystal_b" : "crystal_a"), set(c.x, f - 0.06 * c.scale, c.z, r() * 6.28, c.scale, c.scale, tz, tx), gemTint, null, 1.25);
      for (let i = 0, n = c.scale > 1 ? 3 : 2; i < n; i++) {
        const a = r() * 6.28, d = (0.35 + r() * 0.5) * c.scale, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
        if (shell.wallDist(x, z) < -0.5) continue;
        glow.add(need(gem, i ? "crystal_c" : "crystal_a"), set(x, mineFloor(x, z) - 0.04, z, r() * 6.28, c.scale * (0.5 + r() * 0.4)), gemTint, null, 1.05);
      }
    }
    for (const sp of spores) {
      gemTint.setHex(SPORE);
      glow.add(need(gem, "mushroom_a"), set(sp.x, mineFloor(sp.x, sp.z) - 0.02, sp.z, sp.away, sp.scale), gemTint, null, 0.95);
    }

    const rubble = need(rock, "rubble_a");
    const gateVerts = rubble.getAttribute("position").count * 10;
    for (const gate of [...seals].reverse()) {
      const w = gateWidth(gate), z = gate.z, center = gateX(gate);
      for (let i = 0; i < 10; i++) {
        const x = center + (i % 5 - 2) * w / 5;
        const y = mineFloor(x, z) - 0.08 + Math.floor(i / 5) * 1.5;
        m.compose(at.set(X + x, y, z + (i % 2 ? 0.16 : 0)), q.setFromEuler(e.set(0, (i % 3 - 1) * 0.18, 0)), s.set(w / 4.1, 5.4, 1.3));
        stone.add(rubble, m, stoneTint(x, z, 0.65), shell.lightAt);
      }
    }
    const stoneMesh = stone.mesh(selfLit(painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.7)), "cave-dressing");
    const ordinaryVerts = stoneMesh.geometry.getAttribute("position").count - seals.length * gateVerts;
    if (seals.length) {
      syncSeals = () => {
        const count = Number(sealed(W05_GATES[0])) + Number(sealed(W05_GATES[1]));
        const end = ordinaryVerts + count * gateVerts;
        if (stoneMesh.geometry.drawRange.count !== end) stoneMesh.geometry.setDrawRange(0, end);
      };
      syncSeals();
    }
    stoneMesh.castShadow = stoneMesh.receiveShadow = true;
    // crystals are light, not lit: unlit colour, bright enough to bloom
    root.add(stoneMesh, glow.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }), "cave-crystals"));
    for (const g of [...rock.values(), ...gem.values()]) g.dispose();
  }, (err) => console.warn("mine: cave kit failed to load", err));

  // Collapse warning at the deepest chamber: crossing it is survivable only if the player moves on.
  let collapseCooldown = 0;
  const nodes = seamNodes(root, "mine", groundAt, undefined, cavePrep && ((id) => seamRevealed(id, cavePrep.depths())));
  batch.build(root);
  return {
    root, groundAt, ceiling, nodes, anchors: {},
    blocked: (x, z) => !mineInside(x - X, z) || seals.some((g) => atGate(g, z) && sealed(g)),
    waterAt: (x, z) => mineWater(x - X, z),
    surfaceAt: () => "stone",
    regionAt: (x, z) => mineRegion(x - X, z),
    regions: {
      mouth: ["Lanternvein Mine", "Copper in the old cut"],
      galleries: ["The Lower Galleries", "Coal and iron below the quarry"],
      deep: ["The Violet Lode", "Black iron and grave iron"],
      lake: ["The Still Water", "No lamp was ever carried this far"],
      hollow: ["The Amethyst Hollow", "The miners never found it"],
    },
    fires: ctx.lamps, lamps: [], glows: ctx.glows,
    interacts: [
      ...(cavePrep ? seals.flatMap((gate) => [-0.29, 0, 0.29].map((side) => ({
        x: X + gateX(gate) + side * gateWidth(gate), z: gate.z, r: 3,
        label: () => cavePrep.label(gate), act: () => cavePrep.mine(gate),
      }))) : []),
      ...(hollowPrep ? HOLLOW_ROUTE.map(({ x, z, label }, i) => {
        const target = HOLLOW_ROUTE[1 - i];
        const landing = () => {
          if (!hollowPrep()) return null;
          const depths = cavePrep?.depths();
          return hollowLanding(x, z, depths, protectedMineVolume)
            && hollowLanding(target.x, target.z, depths, protectedMineVolume);
        };
        return {
          x: X + x, z, r: 1.8, height: 2.1,
          label: () => landing() ? label : null,
          act: async () => {
            const at = landing();
            if (!at) return;
            const result = await movePlayer(at);
            if (!result.ok) say(result.reason === "save-failed" ? "Couldn't save the route. Try again." : "The route is not clear.");
          },
        };
      }) : []),
    ],
    fog: { color: 0x1c1a26, density: 0.026 },
    update: (dt) => {
      if (cavePrep) syncSeals();
      const player = players().find((p) => !p.dead);
      collapseCooldown = Math.max(0, collapseCooldown - dt);
      if (!player) return;
      // A loose roof at the bottom gives the deep route a readable danger beat.
      if (collapseCooldown <= 0 && player.z > 70 && Math.abs(player.x - X - 5) < 4.8) {
        collapseCooldown = 8;
        hurt(10, player.x, player.z - 1);
        shake(0.32);
        say("The deep roof comes down around you. Move before the next crack.");
      }
    },
  };
}
