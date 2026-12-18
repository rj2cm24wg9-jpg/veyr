import * as THREE from "three";
import { DEEP, deepInside, spineDist, type DeepLayout, type DeepZone } from "../../data/deep";
import { SEAMS } from "../../data/mining";
import { ZONES } from "../../data/zones";
import { Batch, painted } from "../../engine/kit";
import { lowTier } from "../../engine/lowTier";
import { loadModel } from "../../engine/models";
import { fbm, rng } from "../../engine/noise";
import { tag } from "../../engine/tag";
import { buildCaveShell, selfLit, type CaveLight } from "../cave";
import { seamNodes } from "../mining";
import { lamp, type Ctx } from "../props";
import type { ZoneBuild, ZoneEnv } from "../zone";

/**
 * PROG-02: the Deep, below the Violet Lode. Three caves on one plan (data/deep.ts): a stair down, a
 * first hall with a shrine and a fire, a winding gallery with two ore pockets, the boss's round
 * chamber, and a stair on down. Each has its own rock, its own light and its own danger:
 *
 *  the Drowned Forge   black water over cold anvils; the pockets are flooded to the knee
 *  the Wyrmgate Halls  warm red stone; vents in the gallery floor breathe fire every few seconds
 *  the Heart of Veyr   violet veyrite in the walls; the whole cave beats, and the beat hurts
 *
 * Same cave shell and kit as the Lanternvein Mine, so it draws in a handful of calls.
 */

type Palette = {
  rock: [number, number];
  crystal: number[];
  lamp: number;
  fog: number;
  density: number;
  regions: Record<string, [string, string]>;
};

const PALETTES: Record<DeepZone, Palette> = {
  sump: {
    rock: [0x3a4448, 0x23302f], crystal: [0x5ad0c0, 0x7fd8ff, 0x5ad0a0], lamp: 0xffa55a, fog: 0x0e1c1e, density: 0.03,
    regions: {
      stair: ["The Drowned Stair", "Water runs down it, and you with it"],
      hall: ["The Cold Forge", "Anvils under black water"],
      gallery: ["The Flooded Gallery", "Moonsilver in the walls"],
      pocket: ["A Flooded Pocket", "Knee-deep. Something moves in it."],
      arena: ["The Sump", "The water is deepest here"],
    },
  },
  wyrm: {
    rock: [0x4a3630, 0x3a2420], crystal: [0xff7a3a, 0xffb05a, 0xff5a2a], lamp: 0xffb070, fog: 0x1e100c, density: 0.026,
    regions: {
      stair: ["The Wyrmgate Stair", "The stone is warm under your hand"],
      hall: ["The Bell Hall", "Someone once rang for the wyrm"],
      gallery: ["The Vent Gallery", "The floor breathes"],
      pocket: ["An Ashsteel Pocket", "Ore that was forged where it lay"],
      arena: ["The Wyrm's Nest", "Bones, and the heat that cracked them"],
    },
  },
  heart: {
    rock: [0x3a3048, 0x281e38], crystal: [0xa47aff, 0xd95cff, 0x7a5cff], lamp: 0xc8a0ff, fog: 0x140e20, density: 0.028,
    regions: {
      stair: ["The Last Stair", "The light below has a pulse"],
      hall: ["The Root Hall", "The roots of Veyr come down this far"],
      gallery: ["The Beating Gallery", "Keep moving when it beats"],
      pocket: ["A Veyrite Pocket", "The deepest ore there is"],
      arena: ["The Heart of Veyr", "It has teeth"],
    },
  },
};

/** Headroom: tunnels are close, the hall and the pockets open up, the boss's chamber is a cathedral. */
function headroom(l: DeepLayout, x: number, z: number) {
  const inC = (c: { x: number; z: number; r: number }, k: number) => Math.max(0, 1 - Math.hypot(x - c.x, z - c.z) / c.r) * k;
  return 4.2 + Math.max(inC(l.hall, 6), inC(l.arena, 11), inC(l.pockets[0], 3), inC(l.pockets[1], 3));
}

/** The floor: a gentle tilt and some unevenness; the hall and the arena are worked flat. */
function floorOf(l: DeepLayout, seed: number) {
  return (x: number, z: number) => {
    const flat = Math.max(0, 1 - Math.hypot(x - l.hall.x, z - l.hall.z) / l.hall.r, 1 - Math.hypot(x - l.arena.x, z - l.arena.z) / l.arena.r);
    return (fbm(x * 0.12 + seed, z * 0.12, 3) - 0.5) * 0.9 * (1 - Math.min(1, flat * 1.6));
  };
}

function regionOf(l: DeepLayout, x: number, z: number) {
  if (Math.hypot(x - l.arena.x, z - l.arena.z) < l.arena.r) return "arena";
  if (Math.hypot(x - l.hall.x, z - l.hall.z) < l.hall.r) return "hall";
  if (l.pockets.some((p) => Math.hypot(x - p.x, z - p.z) < p.r)) return "pocket";
  return z < 16 || z > 140 ? "stair" : "gallery";
}

/** Merges placed kit pieces into one mesh with the cave's baked light (as in the mine). */
class Dressing {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private bake: number[] = [];
  private v = new THREE.Vector3();
  private n = new THREE.Vector3();
  private nm = new THREE.Matrix3();
  private light = new THREE.Color();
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
  get empty() {
    return !this.pos.length;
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

function pieces(scene: THREE.Object3D) {
  const out = new Map<string, THREE.BufferGeometry>();
  scene.updateWorldMatrix(true, true);
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const name = (m.name || m.parent?.name || "").replace(/_\d+$/, "");
    out.set(name, (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld));
  });
  return out;
}

const KIT = { crystals: "/models/shared_cave_crystals_a.glb", rock: "/models/shared_cave_speleothems_a.glb" } as const;

export function buildDeep(zone: DeepZone) {
  return ({ M, col, players, hurt, say, shake }: ZoneEnv): ZoneBuild => {
    const l = DEEP[zone];
    const pal = PALETTES[zone];
    const X = ZONES[zone].ox;
    const B = ZONES[zone].bounds;
    const seed = zone === "sump" ? 11 : zone === "wyrm" ? 23 : 37;
    const low = lowTier();
    const root = new THREE.Group();
    root.name = zone;
    const floor = floorOf(l, seed);
    const groundAt = (x: number, z: number) => floor(x - X, z);
    const inside = (x: number, z: number) => deepInside(l, x, z);
    const seams = SEAMS.filter((s) => s.zone === zone);
    const nearSeam = (x: number, z: number, r: number) => seams.some((s) => Math.hypot(s.x - x, s.z - z) < r);
    const batch = new Batch();
    const ctx: Ctx = { M, col, batch, h: groundAt, fires: [], lamps: [], glows: [], smoke: [] };
    const lights: CaveLight[] = [];
    const r = rng(seed * 101);

    // ---------------------------------------------------------------- light
    // the hall keeps a fire and four lamps; the gallery a lamp every so often; the arena a ring of braziers
    for (const a of [0.6, 2.2, 3.8, 5.4]) lamp(ctx, X + l.hall.x + Math.cos(a) * (l.hall.r - 1.6), l.hall.z + Math.sin(a) * (l.hall.r - 1.6), a + Math.PI);
    for (let i = 0; i < l.path.length - 1; i++) {
      const [ax, az] = l.path[i];
      const [bx, bz] = l.path[i + 1];
      const mz = (az + bz) / 2;
      if (mz < l.hall.z + l.hall.r || mz > l.arena.z - l.arena.r - 2) continue;
      const mx = (ax + bx) / 2;
      const nx = bz - az, nzv = -(bx - ax), nl = Math.hypot(nx, nzv) || 1;
      const side = i % 2 ? 1 : -1;
      const px = mx + (nx / nl) * side * (l.width - 1.2), pz = mz + (nzv / nl) * side * (l.width - 1.2);
      if (!nearSeam(px, pz, 2) && inside(px, pz)) lamp(ctx, X + px, pz, Math.atan2(-nx * side, -nzv * side));
    }
    for (const p of ctx.lamps) lights.push({ x: p.x, y: p.y, z: p.z, color: pal.lamp, reach: 12, power: 1.6 });
    const braziers: THREE.Vector3[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const x = l.arena.x + Math.cos(a) * (l.arena.r - 1.2), z = l.arena.z + Math.sin(a) * (l.arena.r - 1.2);
      if (Math.abs(x) < 3.5 && (z < l.arena.z - l.arena.r + 3 || z > l.arena.z + l.arena.r - 3)) continue; // keep the ways in and out clear
      braziers.push(new THREE.Vector3(X + x, groundAt(X + x, z) + 1.1, z));
      lights.push({ x: X + x, y: groundAt(X + x, z) + 1.4, z, color: pal.crystal[0], reach: 11, power: 1.8 });
      col.circle(X + x, z, 0.45);
    }
    // the stairs: a faint light from above at the top, from below at the bottom
    lights.push({ x: X, y: 2.6, z: 0.5, color: 0xcfe0f4, reach: 12, power: 1.2 });
    lights.push({ x: X, y: 1.5, z: 148, color: pal.crystal[1], reach: 12, power: 1.4 });
    ctx.glows.push({ x: X, y: 2.4, z: 0.6, size: 6, color: 0xcfe0ff }, { x: X, y: 1.6, z: 148, size: 6, color: pal.crystal[1] });
    // crystals: round the pockets (that is where the ore is) and a few along the gallery
    type Cl = { x: number; z: number; color: number; scale: number };
    const clusters: Cl[] = [];
    const onWall = (cx: number, cz: number, a: number, scale: number) => {
      let s = 0;
      while (s < 20 && inside(cx + Math.cos(a) * (s + 0.15), cz + Math.sin(a) * (s + 0.15))) s += 0.15;
      const x = cx + Math.cos(a) * Math.max(0, s - 0.4), z = cz + Math.sin(a) * Math.max(0, s - 0.4);
      if (!nearSeam(x, z, 1.6)) clusters.push({ x, z, color: pal.crystal[Math.floor(r() * pal.crystal.length)], scale });
    };
    for (const p of l.pockets) for (let i = 0; i < 5; i++) onWall(p.x, p.z, i * 1.25 + r() * 0.4, 0.8 + r() * 0.7);
    for (let i = 0; i < 6; i++) onWall(l.arena.x, l.arena.z, i * 1.05 + 0.5, 1.1 + r() * 0.6);
    for (let i = 2; i < l.path.length - 2; i++) onWall(l.path[i][0], l.path[i][1], r() * 6.28, 0.6 + r() * 0.4);
    for (const c of clusters) {
      const y = floor(c.x, c.z) + 0.7 * c.scale;
      lights.push({ x: X + c.x, y, z: c.z, color: c.color, reach: 5 + 3.5 * c.scale, power: 1.5 + 0.5 * c.scale });
      ctx.glows.push({ x: X + c.x, y: y + 0.2, z: c.z, size: 2 + 1.6 * c.scale, color: c.color });
    }

    // ---------------------------------------------------------------- the rock
    const rockA = new THREE.Color(pal.rock[0]), rockB = new THREE.Color(pal.rock[1]), rc = new THREE.Color();
    const rock = (x: number, z: number) => rc.copy(rockA).lerp(rockB, Math.min(1, Math.max(0, z / 150 + (fbm(x * 0.2, z * 0.2, 2) - 0.5) * 0.5)));
    const shell = buildCaveShell({
      ox: X, bounds: B, step: low ? 1.1 : 0.8, seed,
      inside, floor, headroom: (x, z) => headroom(l, x, z), rock, lights,
    });
    root.add(shell.floorMesh, shell.roofMesh);
    const ceiling = (x: number, z: number) => {
      const f = floor(x - X, z);
      return f + Math.max(2.4, shell.roofAt(x - X, z) - f - 0.5);
    };

    // ---------------------------------------------------------------- water, vents, the pulse
    const pools: { x: number; z: number; r: number }[] = zone === "sump" ? [...l.pockets, { x: l.arena.x, z: l.arena.z, r: l.arena.r * 0.55 }] : [];
    if (pools.length) {
      const mat = selfLit(new THREE.MeshLambertMaterial({ color: 0x163a3c, transparent: true, opacity: 0.8, depthWrite: false }));
      for (const p of pools) {
        const g = new THREE.CircleGeometry(p.r + 0.6, 32);
        g.rotateX(-Math.PI / 2);
        const bake: number[] = [];
        const pos = g.getAttribute("position");
        const lc = new THREE.Color();
        for (let i = 0; i < pos.count; i++) {
          shell.lightAt(X + p.x + pos.getX(i), 0.6, p.z + pos.getZ(i), lc);
          bake.push(lc.r * 1.4, lc.g * 1.4, lc.b * 1.4);
        }
        g.setAttribute("bake", new THREE.Float32BufferAttribute(bake, 3));
        g.translate(X + p.x, 0.18, p.z);
        const m = tag(new THREE.Mesh(g, mat), "water");
        m.name = "deep-water";
        m.renderOrder = 2;
        root.add(m);
      }
    }
    // the wyrm's vents: on the gallery's spine, clear of the seams and the lamps
    const vents: { x: number; z: number; t: number }[] = [];
    if (zone === "wyrm") {
      for (let i = 2; i < l.path.length - 2; i++) {
        const [x, z] = l.path[i];
        if (Math.hypot(x - l.hall.x, z - l.hall.z) < l.hall.r + 2 || Math.hypot(x - l.arena.x, z - l.arena.z) < l.arena.r + 2) continue;
        vents.push({ x, z, t: i * 1.3 });
      }
      const ventMat = new THREE.MeshBasicMaterial({ color: 0xff5a1a });
      for (const v of vents) {
        const g = new THREE.RingGeometry(0.35, 0.9, 16);
        g.rotateX(-Math.PI / 2);
        g.translate(X + v.x, floor(v.x, v.z) + 0.05, v.z);
        const m = tag(new THREE.Mesh(g, ventMat), "prop");
        m.name = "wyrm-vent";
        root.add(m);
        ctx.glows.push({ x: X + v.x, y: floor(v.x, v.z) + 0.3, z: v.z, size: 2.4, color: 0xff6a2a });
      }
    }

    // ---------------------------------------------------------------- the kit: columns, stalactites, stalagmites, crystals
    const columns: [number, number, number][] = [];
    for (const a of [0.2, 1.7, 3.3, 4.8]) {
      const x = l.hall.x + Math.cos(a) * (l.hall.r * 0.55), z = l.hall.z + Math.sin(a) * (l.hall.r * 0.55);
      if (Math.abs(x) < 3) continue;
      columns.push([x, z, 1.2]);
      col.circle(X + x, z, 0.6);
    }
    for (const a of [0.9, 2.5, 4.1, 5.6]) {
      const x = l.arena.x + Math.cos(a) * (l.arena.r * 0.78), z = l.arena.z + Math.sin(a) * (l.arena.r * 0.78);
      columns.push([x, z, 1.45]);
      col.circle(X + x, z, 0.75);
    }
    void Promise.all([loadModel(KIT.rock), loadModel(KIT.crystals)]).then(([rockKit, crystalKit]) => {
      const rk = pieces(rockKit.scene), gem = pieces(crystalKit.scene);
      const need = (mm: Map<string, THREE.BufferGeometry>, k: string) => {
        const g = mm.get(k);
        if (!g) throw new Error(`cave kit: missing piece ${k}`);
        return g;
      };
      const stone = new Dressing(), glow = new Dressing();
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), at = new THREE.Vector3();
      const tint = new THREE.Color();
      const set = (x: number, y: number, z: number, yaw: number, sx: number, sy = sx) => m.compose(at.set(X + x, y, z), q.setFromEuler(e.set(0, yaw, 0)), s.set(sx, sy, sx));
      const stoneTint = (x: number, z: number, k: number) => tint.copy(rock(x, z)).multiplyScalar(k);
      const scatter = (want: number, tries: number, ok: (x: number, z: number, d: number) => boolean, place: (x: number, z: number, d: number) => void) => {
        for (let i = 0, n = 0; i < tries && n < want; i++) {
          const x = B.minX + r() * (B.maxX - B.minX), z = B.minZ + r() * (B.maxZ - B.minZ);
          const d = shell.wallDist(x, z);
          if (d > 0 && ok(x, z, d)) {
            place(x, z, d);
            n++;
          }
        }
      };
      for (const [x, z, sc] of columns) {
        const f = floor(x, z), h = shell.roofAt(x, z) - f + 0.5;
        stone.add(need(rk, "column_a"), set(x, f - 0.1, z, r() * 6.28, sc, h / 5.2), stoneTint(x, z, 1.25), shell.lightAt);
      }
      scatter(low ? 70 : 150, 5000, (x, z, d) => d > 0.7 && shell.roofAt(x, z) - floor(x, z) > 3.6, (x, z) => {
        const room = shell.roofAt(x, z) - floor(x, z) - 2.8;
        const long = r() < 0.45 && room > 1.2;
        const sc = Math.min((long ? 0.55 : 0.6) + r() * 0.9, room / (long ? 2.1 : 1.05));
        stone.add(need(rk, long ? "stalactite_a" : "stalactite_b"), set(x, shell.roofAt(x, z) + 0.3 - (long ? 2.1 : 1.05) * sc, z, r() * 6.28, sc * (0.8 + r() * 0.5), sc), stoneTint(x, z, 1.15), shell.lightAt);
      });
      const clear = (x: number, z: number) => !nearSeam(x, z, 1.7) && spineDist(l, x, z) > 1.6 && !ctx.lamps.some((p) => Math.hypot(p.x - X - x, p.z - z) < 1.1) && Math.hypot(x - l.arena.x, z - l.arena.z) > l.arena.r - 2.5;
      scatter(low ? 50 : 110, 7000, (x, z, d) => d > 0.25 && d < 1.3 && clear(x, z), (x, z, d) => {
        const tall = r() < 0.4, sc = 0.55 + r() * 0.85;
        stone.add(need(rk, tall ? "stalagmite_a" : "stalagmite_b"), set(x, floor(x, z) - 0.08, z, r() * 6.28, sc), stoneTint(x, z, 1.15), shell.lightAt);
        if (d > 0.7 && sc > 0.95) col.circle(X + x, z, 0.24 * sc);
      });
      scatter(low ? 25 : 60, 4000, (x, z, d) => d > 0.2 && d < 1.7 && clear(x, z), (x, z) =>
        stone.add(need(rk, "rubble_a"), set(x, floor(x, z) - 0.03, z, r() * 6.28, 0.7 + r() * 1.1), stoneTint(x, z, 1.2), shell.lightAt));
      for (const c of clusters) {
        tint.setHex(c.color);
        glow.add(need(gem, c.scale > 1.05 ? "crystal_b" : "crystal_a"), set(c.x, floor(c.x, c.z) - 0.06 * c.scale, c.z, r() * 6.28, c.scale), tint, null, 1.25);
        for (let i = 0; i < 2; i++) {
          const a = r() * 6.28, d = (0.35 + r() * 0.5) * c.scale, x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
          if (shell.wallDist(x, z) < -0.5) continue;
          glow.add(need(gem, i ? "crystal_c" : "crystal_a"), set(x, floor(x, z) - 0.04, z, r() * 6.28, c.scale * (0.5 + r() * 0.4)), tint, null, 1.05);
        }
      }
      // the braziers round the arena: a crystal in a ring of rubble
      for (const b of braziers) {
        const x = b.x - X, z = b.z;
        stone.add(need(rk, "rubble_a"), set(x, floor(x, z) - 0.05, z, r() * 6.28, 1.1), stoneTint(x, z, 1.3), shell.lightAt);
        tint.setHex(pal.crystal[0]);
        glow.add(need(gem, "crystal_a"), set(x, floor(x, z) + 0.2, z, r() * 6.28, 0.9), tint, null, 1.3);
      }
      if (!stone.empty) {
        const sm = stone.mesh(selfLit(painted(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.7)), "cave-dressing");
        sm.castShadow = sm.receiveShadow = true;
        root.add(sm);
      }
      if (!glow.empty) root.add(glow.mesh(new THREE.MeshBasicMaterial({ vertexColors: true }), "cave-crystals"));
      for (const g of [...rk.values(), ...gem.values()]) g.dispose();
    }, (err) => console.warn(`${zone}: cave kit failed to load`, err));

    const nodes = seamNodes(root, zone, groundAt);
    batch.build(root);

    // ---------------------------------------------------------------- the danger of each cave
    let clock = 0;
    let beatCd = 10;
    /** how far the local player moved in the last second (the beat punishes standing still) */
    let lastX = 0, lastZ = 0, moved = 0;
    const said = new Set<string>();
    const tell = (k: string, line: string) => {
      if (said.has(k)) return;
      said.add(k);
      say(line);
    };
    return {
      root, groundAt, ceiling, nodes, anchors: {},
      blocked: (x, z) => !inside(x - X, z),
      waterAt: (x, z) => (pools.some((p) => Math.hypot(x - X - p.x, z - p.z) < p.r) ? 0.6 : 0),
      surfaceAt: () => "stone",
      regionAt: (x, z) => regionOf(l, x - X, z),
      regions: pal.regions,
      fires: [...ctx.lamps, ...braziers], lamps: [], glows: ctx.glows,
      fog: { color: pal.fog, density: pal.density },
      update: (dt) => {
        clock += dt;
        // traps hurt the local player only (players()[0]); each client judges its own
        const p = players()[0];
        if (!p || p.dead || p.zone !== zone) return;
        moved = moved * Math.exp(-dt) + Math.hypot(p.x - lastX, p.z - lastZ);
        lastX = p.x;
        lastZ = p.z;
        const lx = p.x - X, lz = p.z;
        if (zone === "wyrm") {
          // each vent breathes for a second in every six, offset along the gallery
          for (const v of vents) {
            const ph = (clock + v.t) % 6;
            if (ph > 5 && Math.hypot(lx - v.x, lz - v.z) < 1.4) {
              v.t += 1.2; // one burn per breath
              hurt(18, X + v.x, v.z);
              tell("vent", "The vent breathes fire. Watch the floor's glow.");
            }
          }
        } else if (zone === "heart" && regionOf(l, lx, lz) === "gallery") {
          // the cave beats; standing still on the beat hurts
          beatCd -= dt;
          if (beatCd <= 1.2 && beatCd + dt > 1.2) tell("beat", "The walls tighten. Keep moving when it beats.");
          if (beatCd <= 0) {
            beatCd = 9;
            shake(0.25);
            if (moved < 1.2) hurt(24, p.x, p.z - 1);
          }
        } else if (zone === "sump" && regionOf(l, lx, lz) === "pocket") tell("water", "Knee-deep and cold. It slows you.");
      },
    };
  };
}

export const buildSump = buildDeep("sump");
export const buildWyrm = buildDeep("wyrm");
export const buildHeart = buildDeep("heart");
