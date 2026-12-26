/**
 * The ground of the land round Hearthfen as the browser game paints it, and what grows there: its colours and kinds, how
 * far each place is from the edge of a road, how thick and how tall the grass stands on every half metre, and every tree,
 * fern, bush, stone, log, mushroom and flower with its own shape, size and tint. All of it comes out of the browser game's own
 * land, built whole, and is turned half round onto the native map.
 */
import * as THREE from "three";
import { ChunkBatch, Scatter } from "/src/game/engine/kit.ts";
import { makeMaterials } from "/src/game/engine/materials.ts";
import { buildTerrain } from "/src/game/engine/terrain.ts";
import { readFloors } from "/src/game/look/grass-field.ts";
import { growthAt, readLawn, SOWN, SQUARE, type Growth, type Land } from "/src/game/look/ground-cover.ts";
import { bouldersOf, bushesOf, kinOf, logsOf, stumpsOf } from "/src/game/look/grove.ts";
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

type Laid = { shape: string; x: number; y: number; z: number; turn: number; wide: number; high: number; tone: number[] };
type Plants = { plants: { lods: THREE.BufferGeometry[]; matrix: THREE.Matrix4; tone: THREE.Vector4 }[] };

/** Builds the land, writing down everything that is planted in it. */
function planted() {
  // the shapes by the names tools/look/shapes.ts gives them
  const names = new Map<THREE.BufferGeometry, [string, number]>(), call = (name: string, kin: readonly (readonly THREE.BufferGeometry[])[], size = 1) => [...new Set(kin)].forEach((lods, i) => names.set(lods[0], [`${name}_${i}`, size]));
  const oak = [...new Set(kinOf("oak"))];
  call("oak", oak.slice(0, -1)); call("snag", oak.slice(-1));
  for (const k of ["beech", "pine", "young", "giant"] as const) call(k, kinOf(k));
  call("bush", bushesOf()); call("boulder", bouldersOf()); call("log", logsOf(5, 0.42)); call("stump", stumpsOf(0.5, 0.6)); call("bush", bushesOf(1.2), 1.2); // the castle's hedge is the same bush, larger
  const laid: Laid[] = [], small: { geo: THREE.BufferGeometry; at: Laid }[] = [], wood = Woodland.prototype.add, chunk = ChunkBatch.prototype.add, sow = Scatter.prototype.add;
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  Woodland.prototype.add = function (this: Woodland, ...a: Parameters<typeof wood>) {
    wood.apply(this, a);
    const one = (this as unknown as Plants).plants.at(-1)!, known = names.get(one.lods[0]);
    if (!known) throw new Error("a plant of no known shape at " + a[3] + ", " + a[5]);
    one.matrix.decompose(p, q, s);
    laid.push({ shape: known[0], x: p.x, y: p.y, z: p.z, turn: a[6] ?? 0, wide: s.x * known[1], high: s.y * known[1], tone: one.tone.toArray() });
  } as typeof wood;
  ChunkBatch.prototype.add = function (this: ChunkBatch, ...a: Parameters<typeof chunk>) {
    small.push({ geo: a[2], at: { shape: "", x: a[3], y: a[4], z: a[5], turn: a[6] ?? 0, wide: a[7] ?? 1, high: a[8] ?? a[7] ?? 1, tone: [1, 1, 1, 1] } });
    chunk.apply(this, a);
  } as typeof chunk;
  let ferns: unknown = null; // the first scatter of the land is its ferns; the rest are grass
  Scatter.prototype.add = function (this: Scatter, x, y, z, ry = 0, sc = 1, sy = sc, tx = 0, tz = 0) {
    ferns ??= this;
    if (this === ferns) laid.push({ shape: "fern_0", x, y, z, turn: ry, wide: sc, high: sy, tone: [1, 1, 1, 1] });
    sow.call(this, x, y, z, ry, sc, sy, tx, tz);
  };
  try {
    const world = buildOverworld(makeMaterials(), { gate: () => false });
    // of the small things the flower is the taller one
    const tall = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.max.y; };
    const flower = [...new Set(small.map((o) => o.geo))].sort((a, b) => tall(b) - tall(a))[0];
    for (const o of small) laid.push({ ...o.at, shape: o.geo === flower ? "flower_0" : "mushroom_0" });
    return { world, laid };
  } finally {
    Woodland.prototype.add = wood; ChunkBatch.prototype.add = chunk; Scatter.prototype.add = sow;
  }
}

/** The dice of the browser game's sward (look/grass-field.ts, gfRand): three numbers for a whole metre and a count. */
function dice(x: number, z: number, n: number) {
  let v = [x + 32768, z + 32768, n].map((k) => (Math.imul(k, 1664525) + 1013904223) >>> 0);
  const stir = ([a, b, c]: number[]) => { a = (a + Math.imul(b, c)) >>> 0; b = (b + Math.imul(c, a)) >>> 0; c = (c + Math.imul(a, b)) >>> 0; return [a, b, c]; };
  v = stir(v).map((k) => (k ^ (k >>> 16)) >>> 0);
  return stir(v).map((k) => k / 4294967295);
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

  // what stands and lies there, shape by shape: place, how far it is set into the ground, turn, width, height, tint and wood
  const h = world.terrain.heightAt, round = (turn: number) => (turn + Math.PI) % (Math.PI * 2), laidOut: Record<string, number[][]> = {};
  for (const p of laid) (laidOut[p.shape] ??= []).push([near(-p.x), near(-p.z), near(p.y - h(p.x, p.z)), near(round(p.turn)), near(p.wide), near(p.high), ...(p.tone.some((v) => v !== 1) ? p.tone.map((v) => near(v)) : [])]);
  // the leafy plants of the sward, one place for each to a square metre: which (0 dock, 1 fern, 2 reed), turn and size
  const cover = (x: number, z: number) => {
    const s = [(x - BOUNDS.minX) / SQUARE, (z - BOUNDS.minZ) / SQUARE], get = (i: number, j: number, c: number) => (i < 0 || j < 0 || i >= cols || j >= rows ? 0 : growth[(j * cols + i) * 4 + c] / 255);
    if (get(Math.floor(s[0]), Math.floor(s[1]), 0) <= 0) return [0, 0, 0, 0];
    const i = Math.floor(s[0] - 0.5), j = Math.floor(s[1] - 0.5), u = s[0] - 0.5 - i, v = s[1] - 0.5 - j;
    return [0, 1, 2, 3].map((c) => (get(i, j, c) * (1 - u) + get(i + 1, j, c) * u) * (1 - v) + (get(i, j + 1, c) * (1 - u) + get(i + 1, j + 1, c) * u) * v);
  };
  const plants: number[][] = [];
  for (let z = BOUNDS.minZ; z < BOUNDS.maxZ; z++) for (let x = BOUNDS.minX; x < BOUNDS.maxX; x++) {
    const a = dice(x, z, 5001), b = dice(x, z, 5002), at = [x + a[0], z + a[1]], g = cover(at[0], at[1]), reed = g[1] >= 0.56 ? 1 : 0, t = Math.min(1, Math.max(0, (g[2] - 0.25) / 0.5));
    if (g[0] * Math.max(0.62 * t * t * (3 - 2 * t), 0.5 * reed) >= a[2] && g[0] > 0) plants.push([near(-at[0]), near(-at[1]), reed ? 2 : b[0] <= 0.62 ? 1 : 0, near(round((b[2] * Math.PI * 2) / 7)), near(b[1])]);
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
    notes: { from: [-BOUNDS.maxX, -BOUNDS.maxZ], to: [-BOUNDS.minX, -BOUNDS.minZ], step: STEP, square: SQUARE, set: GROUND_SETS.over, laid: laidOut, plants },
    raw: { over_ground: ground, over_way: way, over_growth: turned(growth, 4) },
    sizes: { over_ground: [nx, nz * 4], over_way: [w, d], over_growth: [cols, rows] },
    golden,
  };
}
