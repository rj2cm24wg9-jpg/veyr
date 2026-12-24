import assert from "node:assert/strict";
import { test } from "node:test";
import { blowsFor, isOre, LAYERS, layerAt, MATTER, type Matter } from "../data/strata.ts";
import { CAVES } from "../data/caves.ts";
import { ORES } from "../data/mining.ts";
import { type Cell, cellKey, DigField, keyCell, regionOf } from "./digField.ts";

const bounds = { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };
const flat = (refuse?: (c: Cell) => string | null) => new DigField(() => 0, bounds, refuse);
const slope = () => new DigField((x, z) => x * 0.3 - z * 0.2 + 2, bounds);
const TALL = 1.75;

test("block numbers survive the round trip, below zero and at the edges", () => {
  for (const c of [[0, 0, 0], [-112, -48, -72], [235, 30, 211], [-1, -1, -1]] as Cell[]) assert.deepEqual(keyCell(cellKey(...c)), c);
});

test("a shaft goes straight down, and a level tunnel leaves the grass above it standing", () => {
  const f = flat();
  for (let n = 1; n <= 4; n++) {
    const hit = f.aim([0.5, 1.6, 0.5], [0, -1, 0], 8)!;
    assert.deepEqual(hit.cell, [0, -n, 0]);
    assert.ok(f.dig(hit.cell));
  }
  assert.equal(f.floor(0.5, 0, 0.5) <= -4, true);
  for (let i = 1; i < 6; i++) for (const j of [-4, -3]) assert.ok(f.solid(i, j, 0) ? f.dig([i, j, 0]) : true);
  assert.equal(f.floor(3.5, -4, 0.5), -4, "standing in the tunnel");
  assert.equal(f.floor(3.5, 0, 0.5), 0, "standing on the grass over it");
  assert.equal(f.roof(3.5, -4, 0.5), -2);
  assert.equal(f.roof(3.5, 0, 0.5), Infinity);
});

test("a body walks a tunnel two blocks high, steps up one, and is stopped by two and by a low roof", () => {
  const f = flat();
  for (let j = -1; j >= -4; j--) f.dig([0, j, 0]);
  for (const j of [-3, -4]) f.dig([1, j, 0]);
  assert.deepEqual(f.walk(0.5, 0.5, 1.3, 0.5, -4, TALL), { x: 1.3, z: 0.5 });
  assert.deepEqual(f.walk(1.5, 0.5, 1.9, 0.5, -4, TALL), { x: 1.5, z: 0.5 }, "uncut rock");
  f.dig([2, -3, 0]);
  assert.deepEqual(f.walk(1.5, 0.5, 1.8, 0.5, -4, TALL), { x: 1.5, z: 0.5 }, "one block of headroom is not enough");
  f.dig([2, -2, 0]);
  assert.deepEqual(f.walk(1.5, 0.5, 1.8, 0.5, -4, TALL), { x: 1.5, z: 0.5 }, "no room above the head to step up");
  f.dig([1, -2, 0]);
  assert.deepEqual(f.walk(1.5, 0.5, 1.8, 0.5, -4, TALL), { x: 1.8, z: 0.5 }, "a one-block stair");
  assert.equal(f.floor(2.5, -4, 0.5), -3);
  assert.deepEqual(f.walk(0.5, 0.5, 0.5, 0.9, -4, TALL), { x: 0.5, z: 0.5 }, "the shaft's own wall");
});

test("untouched ground is walked at its exact height, on a slope too", () => {
  const f = slope();
  f.dig([0, Math.floor(f.height(0.5, 0.5) - 0.5), 0]);
  for (const [x, z] of [[20.3, 4.4], [1.6, 0.4], [0.5, 1.7]]) assert.equal(f.floor(x, f.height(x, z), z), f.height(x, z));
  assert.deepEqual(f.walk(20, 4, 20.1, 4.1, f.height(20, 4), TALL), { x: 20.1, z: 4.1 });
});

test("ground is put back against something, never into it or into the air", () => {
  const f = flat();
  assert.match(f.placeIssue([0, 3, 0])!, /rest against/);
  assert.match(f.placeIssue([0, -1, 0])!, /already/);
  assert.ok(f.place([0, 0, 0], "clay"));
  assert.ok(f.place([0, 1, 0], "stone"));
  assert.equal(f.floor(0.5, 2, 0.5), 2);
  assert.equal(f.matter(0, 1, 0), "stone");
  assert.equal(f.dig([0, 0, 0]), "clay", "what was put down comes back up");
  assert.ok(f.solid(0, 1, 0), "ground with nothing under it stays where it is");
});

test("a refusal gives its reason and changes nothing", () => {
  const f = flat(([i]) => (i >= 5 ? "The road is needed." : null));
  assert.equal(f.digIssue([5, -1, 0]), "The road is needed.");
  assert.equal(f.dig([5, -1, 0]), null);
  assert.equal(f.size, 0);
  assert.match(f.digIssue([0, -47, 0])!, /never been broken/);
  assert.match(f.digIssue([-101, -1, 0])!, /ends/);
});

test("a save keeps every block, by region too; damage costs only what it covers and protection costs nothing", () => {
  const f = slope();
  for (let i = -8; i < 8; i++) for (let l = 0; l < 6; l++) { const t = Math.floor(f.height(i + 0.5, l + 0.5) - 0.5); f.dig([i, t, l]); f.dig([i, t - 1, l]); }
  f.place([0, Math.floor(f.height(0.5, 0.5) - 0.5), 0], "sand");
  const raw = JSON.parse(JSON.stringify(f.save()));
  const g = slope();
  assert.equal(g.load(raw), 0);
  assert.deepEqual(g.cells(), f.cells());
  assert.ok(JSON.stringify(raw).length < f.size * 7 + 60);
  const guarded = new DigField(f.height, bounds, ([i]) => (i < 0 ? "no" : null));
  assert.equal(guarded.load(raw), 0);
  assert.deepEqual(guarded.cells(), f.cells(), "holes are permanent, even where digging is no longer allowed");
  const parts = slope();
  for (const r of new Set(f.cells().map(([k]) => regionOf(keyCell(k))))) parts.load(f.save(r));
  assert.deepEqual(parts.cells(), f.cells());
  for (const bad of [null, 4, "x", [], { v: 1 }, { v: 2 }, { v: 2, blocks: { 0: "!!", 99: "a", 5: 3 } }]) { g.clear(); g.load(bad); assert.equal(g.size, 0); }
});

test("holes from the first starter cut are still holes", () => {
  const f = flat();
  f.loadStarterCut([[0, 0, 0], [0, 0, 1], [0, 0, 2], [0, 0, 3], [1, 0, 0], "bad", [1, 2]]);
  for (const c of [[0, -1, 0], [1, -2, 1]] as Cell[]) assert.equal(f.solid(...c), false);
  assert.equal(f.solid(0, -3, 0), true);
});

test("deeper is harder, every ore can be found, and each layer's ore matches the picks that reach it", () => {
  const seen = LAYERS.map(() => new Map<Matter, number>()), f = flat();
  for (let i = 0; i < 60; i++) for (let l = 0; l < 60; l++) for (let d = 0; d < 45; d++) {
    const m = f.matter(i, -d - 1, l), s = seen[layerAt(d + 0.5)];
    if (m) s.set(m, (s.get(m) ?? 0) + 1);
  }
  const all = new Set(seen.flatMap((s) => [...s.keys()]));
  // an ore is dug out of the open ground, or grows in one of the caves and only there
  const grown = new Set(CAVES.flatMap((c) => c.ores.map(([o]) => o as string)));
  for (const o of Object.keys(ORES)) {
    if (o in MATTER) assert.ok(all.has(o as Matter), o + " exists somewhere");
    else assert.ok(grown.has(o), o + " is in a cave");
  }
  assert.equal(Object.keys(ORES).filter((o) => o in MATTER).length, 12);
  seen.forEach((s, n) => {
    const total = [...s.values()].reduce((a, b) => a + b, 0), ores = [...s].filter(([m]) => isOre(m)).reduce((a, [, c]) => a + c, 0);
    assert.ok(ores / total > 0.02 && ores / total < 0.12, `layer ${n + 1} is ${(ores / total * 100).toFixed(1)}% ore`);
  });
  assert.ok([...seen[0].keys()].every((m) => MATTER[m].tier <= 4));
  assert.equal(f.matter(3, -1, 3), "soil", "hands can always start a hole");
});

test("no pick is needed to make the first pick's ore reachable, and a better pick is quicker", () => {
  assert.equal(blowsFor("stone", 0), Infinity);
  assert.ok(blowsFor("soil", 0) < Infinity);
  assert.ok(blowsFor("stone", 4) < blowsFor("stone", 2));
  for (const m of Object.keys(MATTER) as Matter[]) assert.ok(blowsFor(m, 7) >= 1);
});

test("hidden hollows exist, join up, and never break the grass", () => {
  const f = flat();
  let open = 0;
  for (let i = -40; i < 40; i++) for (let l = -40; l < 40; l++) {
    for (let j = -5; j < 0; j++) assert.ok(f.solid(i, j, l));
    for (let j = -43; j < -5; j++) if (!f.solid(i, j, l)) open++;
  }
  const share = open / (80 * 80 * 38);
  assert.ok(share > 0.01 && share < 0.12, `hollow share ${share.toFixed(3)}`);
});

test("a change that could not be saved is taken back exactly", () => {
  const f = flat();
  f.dig([0, -1, 0]);
  f.dig([0, -2, 0]);
  f.revert([0, -2, 0], undefined);
  assert.ok(f.solid(0, -2, 0));
  f.place([0, -1, 0], "sand");
  f.revert([0, -1, 0], 0);
  assert.equal(f.solid(0, -1, 0), false);
  f.revert([0, -1, 0], undefined);
  assert.equal(f.size, 0);
  assert.equal(f.near(0.5, 0.5), false);
});

test("a lamp hangs in the open, lets a body through, and survives a save", () => {
  const f = flat();
  f.dig([0, -1, 0]);
  assert.ok(f.hang([0, -1, 0]));
  assert.equal(f.solid(0, -1, 0), false);
  assert.match(f.lampIssue([0, -1, 0])!, /already/);
  const g = flat();
  g.load(f.save());
  assert.deepEqual(g.lamps(), [[0, -1, 0]]);
  assert.ok(g.unhang([0, -1, 0]));
  assert.deepEqual(g.lamps(), []);
});

test("a save leaves out blows that are not paid for yet, and the ground in play keeps them", () => {
  const f = flat();
  f.dig([0, -1, 0]);
  const paid = f.save();
  f.dig([0, -2, 0]);
  f.dig([0, -3, 0]);
  f.place([0, -3, 0], "sand");
  const now = f.cells();
  assert.deepEqual(f.saveWithout("0,0", [{ c: [0, -2, 0], was: undefined }, { c: [0, -3, 0], was: undefined }, { c: [0, -3, 0], was: 0 }]), paid);
  assert.deepEqual(f.cells(), now);
});

test("rock yields a little ore again each season without filling a hole", () => {
  const f = flat();
  f.dig([5, -8, 5]);
  const count = () => { let n = 0; for (let i = 0; i < 40; i++) for (let l = 0; l < 40; l++) { const m = f.matter(i, -8, l); if (m && isOre(m)) n++; } return n; };
  const before = count();
  f.season = 9;
  assert.ok(count() > before && count() < before + 40);
  assert.equal(f.solid(5, -8, 5), false);
});

test("a body that drops into a shaft while leaning over its edge is not left wedged in the wall", () => {
  const f = flat();
  for (let j = -1; j > -5; j--) f.dig([0, j, 0]);
  for (const [x, z] of [[0.01, 0.5], [0.99, 0.01], [0.5, 0.5]]) {
    const at = f.clearOf(x, -4, z, 1.8) ?? { x, z };
    assert.ok(f.fits(at.x, -4, at.z, 1.8), `${x}, ${z}`);
    assert.ok(Math.floor(at.x) === 0 && Math.floor(at.z) === 0);
  }
});

test("the day reaches all of a pit, and little of a deep narrow shaft", () => {
  const f = new DigField(() => 10, bounds), shaft = (wide: number, deep: number, x: number) => { for (let i = 0; i < wide; i++) for (let l = 0; l < wide; l++) for (let j = 9; j >= 10 - deep; j--) f.dig([x + i, j, 20 + l]); };
  shaft(2, 9, 10); shaft(9, 4, 40);
  const down = Array.from({ length: 9 }, (_, n) => f.daylit(10, 9 - n, 20));
  assert.ok(down.every((v, n) => !n || v <= down[n - 1]), "never brighter further down: " + down.map((v) => v.toFixed(2)));
  assert.ok(down[1] > 0.9 && down[8] < 0.35, down.map((v) => v.toFixed(2)).join());
  assert.ok(f.daylit(44, 6, 24) > 0.95, "the middle of a quarry is in full day");
  assert.equal(f.daylit(70, 11, 70), 1);
});
