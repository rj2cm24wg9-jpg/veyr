/**
 * The ground of the land round Hearthfen as the browser game paints it, and what grows there: its colours and kinds, how
 * far each place is from the edge of a road, how thick and how tall the grass stands on every half metre, and where every
 * fern, bush, stone, log, mushroom and flower lies. All of it comes out of the browser game's own land, built whole, and is
 * turned half round onto the native map.
 */
import * as THREE from "three";
import { ChunkBatch, Scatter } from "/src/game/engine/kit.ts";
import { makeMaterials } from "/src/game/engine/materials.ts";
import { buildTerrain } from "/src/game/engine/terrain.ts";
import { readFloors } from "/src/game/look/grass-field.ts";
import { growthAt, readLawn, SOWN, SQUARE, type Growth, type Land } from "/src/game/look/ground-cover.ts";
import { GROUND_SETS, groundControl, trackMap, TRACK_STEP } from "/src/game/look/ground-field.ts";
import { Woodland } from "/src/game/look/woodland.ts";
import { BOUNDS, PATH_CAMP, PATH_EAST, PATH_MAIN, PATH_SHRINE } from "/src/game/world/layout.ts";
import { buildOverworld } from "/src/game/world/overworld.ts";

const STEP = 2;
const srgb = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
const near = (v: number, by = 100) => Math.round(v * by) / by;
/** the native map lies the other way round, so a picture of it is the same dots back to front */
const turned = (a: Uint8Array, size: number) => {
  const n = a.length / size, out = new Uint8Array(a.length);
  for (let i = 0; i < n; i++) out.set(a.subarray(i * size, (i + 1) * size), (n - 1 - i) * size);
  return out;
};

type Laid = { by: "forest" | "clutter" | "fern"; geo?: THREE.BufferGeometry; x: number; y: number; z: number; turn: number; wide: number; high: number; sway?: { from: number } };

/** Builds the land, writing down everything that is planted in it. */
function planted() {
  const laid: Laid[] = [], adds = [Woodland, ChunkBatch].map((C) => [C, C.prototype.add] as const), sow = Scatter.prototype.add;
  for (const [C, add] of adds) C.prototype.add = function (this: unknown, ...a: Parameters<typeof add>) {
    laid.push({ by: C === Woodland ? "forest" : "clutter", geo: a[2], x: a[3], y: a[4], z: a[5], turn: a[6] ?? 0, wide: a[7] ?? 1, high: a[8] ?? a[7] ?? 1, sway: a[10] as Laid["sway"] });
    return (add as (...a: unknown[]) => void).apply(this, a);
  } as typeof add;
  let ferns: unknown = null; // the first scatter of the land is its ferns; the rest are grass
  Scatter.prototype.add = function (this: Scatter, x, y, z, ry = 0, sc = 1, sy = sc, tx = 0, tz = 0) {
    ferns ??= this;
    if (this === ferns) laid.push({ by: "fern", x, y, z, turn: ry, wide: sc, high: sy });
    sow.call(this, x, y, z, ry, sc, sy, tx, tz);
  };
  try {
    return { world: buildOverworld(makeMaterials(), { gate: () => false }), laid };
  } finally {
    for (const [C, add] of adds) C.prototype.add = add;
    Scatter.prototype.add = sow;
  }
}

export async function land() {
  const { world, laid } = planted(), bare = buildTerrain(false), mesh = bare.mesh, lawn = readLawn(mesh.geometry)!, { nx, nz } = lawn;
  const at = (i: number, j: number): [number, number] => [BOUNDS.minX + i * STEP, BOUNDS.minZ + j * STEP];
  const water = Float32Array.from({ length: nx * nz }, (_, k) => bare.waterAt(...at(k % nx, Math.floor(k / nx))));
  // turf, soil and rock with their weights, then the ground as it is painted, with how much of it is turf
  const three = groundControl({ nx, nz, color: lawn.col, splat: lawn.splat, water }), own = new Uint8Array(nx * nz * 4);
  for (let k = 0; k < nx * nz; k++) own.set([byte(srgb(lawn.col[k * 3])), byte(srgb(lawn.col[k * 3 + 1])), byte(srgb(lawn.col[k * 3 + 2])), byte(lawn.splat[k * 3])], k * 4);
  const layers = [0, 1, 2].map((l) => turned(three.subarray(l * nx * nz * 4, (l + 1) * nx * nz * 4), 4)).concat(turned(own, 4));
  const ground = new Uint8Array(nx * nz * 16);
  layers.forEach((l, i) => ground.set(l, i * nx * nz * 4));

  const w = Math.ceil(((nx - 1) * STEP) / TRACK_STEP) + 1, d = Math.ceil(((nz - 1) * STEP) / TRACK_STEP) + 1;
  const tracks = [[PATH_MAIN, 2.1], [PATH_EAST, 2.1], [PATH_CAMP, 1.5], [PATH_SHRINE, 1.5]].map(([line, half]) => ({ line, half })) as Parameters<typeof trackMap>[0];
  const way = turned(trackMap(tracks, BOUNDS.minX, BOUNDS.minZ, w, d), 1);

  const full = readLawn((world.root.getObjectByName("terrain") as THREE.Mesh).geometry)!;
  const sown: Land = { id: "over", lawn: full, blocks: world.col, floors: readFloors(world.root, full), lore: { path: world.terrain.pathAt, water: world.terrain.waterAt, bare: world.covers, keepLow: world.nodes } };
  const cols = (BOUNDS.maxX - BOUNDS.minX) / SQUARE, rows = (BOUNDS.maxZ - BOUNDS.minZ) / SQUARE, g: Growth = { cover: 0, tall: 0, broad: 0, wild: 0 };
  const growth = new Uint8Array(cols * rows * 4);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    growthAt(sown, SOWN.over!, BOUNDS.minX + i * SQUARE, BOUNDS.minZ + j * SQUARE, [], g);
    growth.set([byte(g.cover), byte(g.tall), byte(g.broad), byte(g.wild)], (j * cols + i) * 4);
  }

  // what each thing is: ferns by their scatter, bushes by how they sway, the rest by how it is set into the ground
  const beds: Record<string, number[][]> = {}, h = world.terrain.heightAt, clutter = [...new Set(laid.filter((p) => p.by === "clutter").map((p) => p.geo!))];
  const tall = (q: THREE.BufferGeometry) => { q.computeBoundingBox(); return q.boundingBox!.max.y; };
  const flower = clutter.sort((a, b) => tall(b) - tall(a))[0];
  let trees = 0;
  for (const p of laid) {
    const sunk = p.y - h(p.x, p.z);
    const kind = p.by === "fern" ? "fern" : p.by === "clutter" ? (p.geo === flower ? "flower" : "mushroom")
      : p.sway ? (p.sway.from < 1 ? "bush" : null) : Math.abs(sunk - 0.3) < 0.01 ? "log" : Math.abs(sunk + 0.05) < 0.005 && p.wide === p.high ? "stump" : "rock";
    if (!kind) { trees++; continue; }
    (beds[kind] ??= []).push([near(-p.x), near(-p.z), near(((p.turn + Math.PI) % (Math.PI * 2))), near(p.wide), near(p.high)]);
  }
  // the browser game's own answers at some places of its map, for the test that reads the pictures back
  const spots: [number, number][] = [[1.5, -22], [1, 8], [0.5, -40], [8, 2], [20, 1], [50, 2], [-20, 30], [-40, 60], [24, 48], [-3, 64], [30, 90], [-60, 120], [-6, 12], [-28, 0], [5, 62], [60, 40], [-80, -50], [100, 0], [180, 60], [12, 40]];
  const golden = spots.map(([x, z]) => {
    growthAt(sown, SOWN.over!, x, z, [], g);
    const dist = Math.min(...tracks.flatMap(({ line, half }) => line.slice(1).map((b, i) => {
      const a = line[i], ux = b[0] - a[0], uz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1)));
      return Math.hypot(x - a[0] - ux * t, z - a[1] - uz * t) - half;
    })));
    return { x, z, cover: near(g.cover, 1000), tall: near(g.tall, 1000), broad: near(g.broad, 1000), wild: near(g.wild, 1000), way: near(dist, 1000), height: near(h(x, z), 1000) };
  });
  return {
    notes: { from: [-BOUNDS.maxX, -BOUNDS.maxZ], to: [-BOUNDS.minX, -BOUNDS.minZ], step: STEP, square: SQUARE, set: GROUND_SETS.over, trees, beds },
    raw: { over_ground: ground, over_way: way, over_growth: turned(growth, 4) },
    sizes: { over_ground: [nx, nz * 4], over_way: [w, d], over_growth: [cols, rows] },
    golden,
  };
}
