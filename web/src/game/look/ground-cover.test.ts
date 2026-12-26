import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { BOUNDS, PATH_MAIN, VILLAGE } from "../world/layout.ts";
import { builtOn, CoverWindow, emptyFloors, groundOf, growthAt, layFloor, readLawn, SOWN, SQUARE, TILE_METRES, type Ground, type Growth, type Land } from "./ground-cover.ts";
import { registerHooks } from "node:module";
import type * as Terrain from "../engine/terrain.ts";

registerHooks({ resolve: (s, c, next) => { try { return next(s, c); } catch (e) { if (s.startsWith(".")) return next(s + ".ts", c); throw e; } } });
const { buildTerrain } = await import("../engine/terrain" + ".ts") as typeof Terrain;

const terrain = buildTerrain();
const lawn = readLawn((terrain.mesh as THREE.Mesh).geometry)!;
const bare = { hit: () => false };
const land = (over: Partial<Land> = {}): Land => ({ id: "over", lawn, blocks: bare, floors: null, lore: { path: terrain.pathAt, water: terrain.waterAt }, ...over });
const none = (): Growth => ({ cover: 0, tall: 0, broad: 0, wild: 0 });
const grow = (l: Land, x: number, z: number) => growthAt(l, SOWN.over!, x, z, [], none());
/** a few squares of real meadow, found rather than assumed */
const green: [number, number][] = [];
for (let z = 60; z < 110 && green.length < 40; z += 3.5) for (let x = -50; x < 50; x += 3.5) if (grow(land(), x, z).cover > 0.8) green.push([x, z]);

test("the overworld's ground is read back as its own grid, on the triangle that is drawn", () => {
  assert.equal(lawn.step, 2);
  assert.equal(lawn.x0, BOUNDS.minX);
  const g: Ground = { y: 0, up: 0, turf: 0, r: 0, g: 0, b: 0 }, i = 40 * lawn.nx + 60;
  groundOf(lawn, lawn.pos[i * 3], lawn.pos[i * 3 + 2], g);
  assert.ok(Math.abs(g.y - lawn.pos[i * 3 + 1]) < 1e-3);
  // the middle of a cell lies on the diagonal both triangles share
  groundOf(lawn, lawn.pos[i * 3] + 1, lawn.pos[i * 3 + 2] + 1, g);
  assert.ok(Math.abs(g.y - (lawn.pos[(i + 1) * 3 + 1] + lawn.pos[(i + lawn.nx) * 3 + 1]) / 2) < 1e-3);
  assert.equal(readLawn(new THREE.BoxGeometry()), null);
});

test("grass grows on turf and nowhere on the road, in water, off the map or inside a wall", () => {
  assert.ok(green.length > 20, "meadows are green");
  for (const [x, z] of PATH_MAIN) if (terrain.pathAt(x, z) > 0.8 && Math.hypot(x - VILLAGE.x, z - VILLAGE.z) > 12) assert.equal(grow(land(), x, z).cover, 0, `road at ${x}, ${z}`);
  let wet = 0;
  for (let z = -60; z < 200; z += 9) for (let x = 70; x < 95; x += 3) if (terrain.waterAt(x, z) > 0.6) { wet++; assert.equal(grow(land(), x, z).cover, 0); }
  assert.ok(wet > 10);
  assert.equal(grow(land(), BOUNDS.minX - 5, 0).cover, 0);
  for (const [x, z] of green) assert.equal(grow(land({ blocks: { hit: () => true } }), x, z).cover, 0);
});

test("a dug square, a paved one and one the player has built on are bare; the ground beside them is not", () => {
  const [x, z] = green[0], i = Math.floor((x + SQUARE / 2) / 2), j = Math.floor((z + SQUARE / 2) / 2);
  assert.equal(grow(land({ lore: { dug: (a, b) => a === i && b === j } }), x, z).cover, 0);
  assert.ok(grow(land({ lore: { dug: (a, b) => a === i + 9 && b === j } }), x, z).cover > 0);
  assert.equal(grow(land({ lore: { bare: () => true } }), x, z).cover, 0);
  const floor = { i: 0, j: 0, turn: 0, kind: "floor", x, z }, wall = { ...floor, kind: "wall" };
  assert.ok(builtOn([floor], x + 0.9, z - 0.9));
  assert.ok(!builtOn([floor], x + 1.3, z));
  assert.ok(!builtOn([wall], x, z));
});

test("slabs lying on the ground are bare, a roof over it is not a floor", () => {
  const [x, z] = green[0], floors = emptyFloors(lawn), g: Ground = { y: 0, up: 0, turf: 0, r: 0, g: 0, b: 0 };
  const slab = (h: number) => {
    const y = (a: number, b: number) => groundOf(lawn, a, b, g).y + h;
    layFloor(floors, lawn, x - 2, y(x - 2, z - 2), z - 2, x - 2, y(x - 2, z + 2), z + 2, x + 2, y(x + 2, z - 2), z - 2);
    layFloor(floors, lawn, x + 2, y(x + 2, z - 2), z - 2, x - 2, y(x - 2, z + 2), z + 2, x + 2, y(x + 2, z + 2), z + 2);
  };
  slab(8);
  assert.ok(grow(land({ floors }), x, z).cover > 0.5);
  slab(0.12);
  assert.equal(grow(land({ floors }), x, z).cover, 0);
});

test("the window fills near ground first, is the same every time, and mends only what changed", () => {
  const [x, z] = green[0];
  let dug = false;
  const l = land({ lore: { path: terrain.pathAt, water: terrain.waterAt, dug: (i, j) => dug && i === Math.floor((x + 0.25) / 2) && j === Math.floor((z + 0.25) / 2) } });
  const w = new CoverWindow(256), again = new CoverWindow(256);
  w.enter(l);
  again.enter(l);
  const first = w.step(x, z, 26, 0);
  assert.ok(first > 20 && first < 80);
  assert.ok(w.has(Math.floor(x / TILE_METRES), Math.floor(z / TILE_METRES)));
  for (let i = 0; i < 400; i++) w.step(x, z, 26, 2);
  assert.equal(w.step(x, z, 26, 2), 0, "settles");
  for (let i = 0; i < 400; i++) again.step(x, z, 0, 3);
  assert.deepEqual(again.bytes, w.bytes);
  const at = ((Math.floor(z / SQUARE) & 255) * 256 + (Math.floor(x / SQUARE) & 255)) * 4, before = w.bytes[at];
  assert.ok(before > 100);
  assert.equal(w.most[0][w.cell(0, Math.floor(x / SQUARE), Math.floor(z / SQUARE))] >= before, true);
  dug = true;
  w.forget(x - 1, z - 1, x + 1, z + 1);
  assert.ok(w.step(x, z, 26, 0) <= 4);
  assert.equal(w.bytes[at], 0, "dug ground is bare");
  dug = false;
  w.forget(x - 1, z - 1, x + 1, z + 1);
  w.step(x, z, 26, 0);
  assert.equal(w.bytes[at], before, "and green again when it is filled");
  let sent = 0;
  w.take((_s, n) => { sent += n; });
  assert.ok(sent > 0);
  w.take(() => assert.fail("handed over once"));
});
