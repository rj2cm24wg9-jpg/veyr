import * as THREE from "three";
import { CAVE_TIERS, CAVES, type CaveBiome, type CaveDef } from "../data/caves";
import { ZONES, type ZoneId } from "../data/zones";
import { Batch, boxUV, rockGeo } from "../engine/kit";
import type { Mats } from "../engine/materials";
import { rng } from "../engine/noise";
import { tag } from "../engine/tag";
import type { Colliders } from "./collide";
import { Frame, put, type Ctx, type Glow } from "./props";

/**
 * The mouths of the caves (data/caves.ts) in the outdoor lands: a ring of boulders round a dark
 * opening, dressed for what lies inside. Timber for a working, roots for a burrow, columns for a
 * ruin, ice, smoke and ember-light, crystal. A small cairn with a stone in the cave's danger colour
 * stands by every mouth that is not hidden; the closer the danger, the more stones on the cairn.
 */

const ROCK_TONE: Record<CaveBiome, number> = {
  earth: 0x8a7e70, root: 0x7c7462, mine: 0x8a7e70, crystal: 0x7a7c8e, blight: 0x5e6656, ruin: 0x8e8880, frost: 0xa8b4c2, ember: 0x6a4e42, heart: 0x7a6680,
};

export function buildCaveMouths(zone: ZoneId, groundAt: (x: number, z: number) => number, M: Mats, col: Colliders, glows: Glow[]): THREE.Group {
  const root = new THREE.Group();
  root.name = "cave-mouths";
  const caves = (CAVES as readonly CaveDef[]).filter((c) => c.host === zone);
  if (!caves.length) return root;
  const X = ZONES[zone].ox;
  const batch = new Batch();
  const ctx: Ctx = { M, col, batch, h: groundAt, fires: [], lamps: [], glows, smoke: [] };
  for (const c of caves) mouth(ctx, root, c, X, groundAt);
  batch.build(root);
  return root;
}

function mouth(ctx: Ctx, root: THREE.Group, c: CaveDef, X: number, groundAt: (x: number, z: number) => number) {
  const r = rng(c.seed * 3 + 1);
  const wx = X + c.x, wz = c.z;
  const y = groundAt(wx, wz);
  // the mouth faces out of the hill: forward is the way in
  const fwd = new THREE.Vector2(Math.sin(c.yaw), Math.cos(c.yaw));
  const side = new THREE.Vector2(fwd.y, -fwd.x);
  const f = new Frame(wx, y, wz, c.yaw);
  const tone = ROCK_TONE[c.biome];
  const scale = c.hidden ? 0.72 : c.size === "large" ? 1.25 : c.size === "medium" ? 1.05 : 0.9;
  const boulder = (lx: number, ly: number, lz: number, s: number, sy = s, seed = 0) => {
    const g = rockGeo(c.seed + seed, c.biome === "root" || c.biome === "blight", tone, 1);
    g.scale(s, sy, s);
    put(ctx, "flat", g, f, lx, ly, lz, 0, r() * 6.28, 0, tone);
  };
  // two shoulders, a back wall of the hill and a lintel over the dark
  for (const s of [-1, 1]) {
    boulder(s * 2.6 * scale, 1.1 * scale, 0.6 * scale, 1.7 * scale, 1.9 * scale, s > 0 ? 1 : 2);
    boulder(s * 3.6 * scale, 0.6 * scale, -0.6 * scale, 1.3 * scale, 1.1 * scale, s > 0 ? 3 : 4);
    const p = f.at(s * 2.6 * scale, 0, 0.6 * scale);
    ctx.col.circle(p.x, p.z, 1.5 * scale);
  }
  boulder(0, 3.3 * scale, 0.9 * scale, 2.4 * scale, 1.1 * scale, 5);
  boulder(0, 1.6 * scale, 3.2 * scale, 3.2 * scale, 2.4 * scale, 6);
  {
    const p = f.at(0, 0, 3.4 * scale);
    ctx.col.circle(p.x, p.z, 2.6 * scale);
  }
  // the dark: a black throat you can walk into
  const throat = new THREE.Mesh(new THREE.CircleGeometry(1.75 * scale, 20, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x050407, side: THREE.DoubleSide }));
  throat.position.copy(f.at(0, 0.02, 1.4 * scale));
  throat.rotation.y = c.yaw;
  throat.scale.y = 1.25;
  tag(throat, "prop");
  throat.name = `cave-throat-${c.id}`;
  root.add(throat);
  const floorDark = new THREE.Mesh(new THREE.CircleGeometry(1.9 * scale, 18), new THREE.MeshBasicMaterial({ color: 0x0b0a0c, transparent: true, opacity: 0.85, depthWrite: false }));
  floorDark.rotation.x = -Math.PI / 2;
  floorDark.position.copy(f.at(0, 0.04, 1.2 * scale));
  floorDark.renderOrder = 1;
  tag(floorDark, "prop");
  root.add(floorDark);

  const glowAt = (lx: number, ly: number, lz: number, size: number, color: number) => {
    const p = f.at(lx, ly, lz);
    ctx.glows.push({ x: p.x, y: p.y, z: p.z, size, color });
  };
  /** a thing that is its own light (crystal, the cairn's stone): unlit, in its colour */
  const lit = (g: THREE.BufferGeometry, lx: number, ly: number, lz: number, color: number, rz = 0) => {
    const m = tag(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color })), "prop");
    m.position.copy(f.at(lx, ly, lz));
    m.rotation.set(0, c.yaw, rz);
    root.add(m);
  };
  const box = (key: keyof Mats, w: number, h: number, d: number, lx: number, ly: number, lz: number, color: number, rz = 0) =>
    put(ctx, key, boxUV(w, h, d, 2, 2), f, lx, ly, lz, 0, 0, rz, color, true);
  switch (c.biome) {
    case "mine": case "earth":
      // a timbered adit
      for (const s of [-1, 1]) box("planksDark", 0.32, 3.1 * scale, 0.36, s * 1.55 * scale, 1.55 * scale, 1.0 * scale, 0x7c5c46);
      box("planksDark", 3.5 * scale, 0.32, 0.4, 0, 3.15 * scale, 1.0 * scale, 0x7c5c46);
      if (!c.hidden) glowAt(1.9 * scale, 2.4, 0.2, 1.2, 0xffa55a);
      break;
    case "root": case "blight":
      // roots hang over the lip; spores glow in the damp
      for (let i = 0; i < 6; i++) {
        const lx = (r() - 0.5) * 3.4 * scale;
        box("bark", 0.16, 1.4 + r() * 1.2, 0.16, lx, 2.6 * scale - 0.4, 0.4 * scale, c.biome === "blight" ? 0x4a4a38 : 0x5a4a36, (r() - 0.5) * 0.5);
      }
      for (let i = 0; i < 3; i++) glowAt((r() - 0.5) * 4 * scale, 0.3, (r() - 0.2) * 1.5, 0.9, c.biome === "blight" ? 0x9bff5a : 0x7dffc0);
      break;
    case "ruin":
      for (const s of [-1, 1]) {
        box("stoneGrey", 0.6, 3.4 * scale, 0.6, s * 1.6 * scale, 1.7 * scale, 0.8 * scale, 0x9a948c);
        box("stoneGrey", 0.8, 0.3, 0.8, s * 1.6 * scale, 0.15, 0.8 * scale, 0x8a847c);
      }
      box("stoneGrey", 4 * scale, 0.5, 0.7, 0.3, 3.5 * scale, 0.8 * scale, 0x9a948c, 0.12);
      glowAt(0, 1.4, 1.6, 1.6, 0x9bff5a);
      break;
    case "frost":
      for (let i = 0; i < 7; i++) {
        const lx = (r() - 0.5) * 3.6 * scale;
        const g = new THREE.ConeGeometry(0.12 + r() * 0.1, 0.7 + r() * 0.9, 5);
        g.rotateX(Math.PI);
        put(ctx, "flat", g, f, lx, 2.85 * scale - 0.4, 0.3 * scale, 0, 0, 0, 0xd8eeff, false);
      }
      glowAt(0, 1.2, 1.8, 2.6, 0x9fe6ff);
      break;
    case "ember":
      glowAt(0, 0.8, 1.6, 3.2, 0xff6a20);
      glowAt(0, 2.6, 1.9, 2.2, 0xff9a40);
      break;
    case "crystal": case "heart": {
      const color = c.biome === "heart" ? 0xff5fd2 : 0x7fb9ff;
      if (!c.hidden) glowAt(0, 1, 1.6, 2.4, color);
      for (let i = 0; i < 4; i++) {
        const g = new THREE.OctahedronGeometry(0.22 + r() * 0.2, 0);
        g.scale(0.7, 2.2, 0.7);
        const s = i % 2 ? 1 : -1;
        lit(g, s * (1.7 + r() * 0.6) * scale, 0.45, 0.2 + r() * 0.6, color, s * 0.3);
        glowAt(s * 2 * scale, 0.7, 0.4, 1.2, color);
      }
      break;
    }
  }
  if (c.hidden) return;
  // the danger cairn: stacked stones, one per skull, and a lamp of the danger colour on top
  const t = CAVE_TIERS[c.tier];
  const cl = 3.9 * scale;
  for (let i = 0; i < t.skulls; i++) {
    const g = rockGeo(c.seed + 40 + i, false, 0x8e8a84, 1);
    const s = 0.34 - i * 0.04;
    g.scale(s, s * 0.6, s);
    put(ctx, "flat", g, f, -cl - 0.1 + (i % 2) * 0.12, 0.18 + i * 0.3, -1.2, 0, r() * 6.28, 0, 0x8e8a84);
  }
  const top = 0.18 + t.skulls * 0.3 + 0.12;
  lit(new THREE.OctahedronGeometry(0.14, 0), -cl, top, -1.2, t.hex);
  glowAt(-cl, top, -1.2, 1.4, t.hex);
  const cp = f.at(-cl, 0, -1.2);
  ctx.col.circle(cp.x, cp.z, 0.45);
  void side;
}
