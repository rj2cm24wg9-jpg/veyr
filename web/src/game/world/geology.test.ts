import assert from "node:assert/strict";
import { test } from "node:test";
import { BASE_STATIONS } from "../data/base-stations.ts";
import { BASE_RECIPES, ITEMS, RECIPES } from "../data/items.ts";
import { digStep } from "../systems/dig.ts";
import { placementIssue, emptyHomestead, snapPiece } from "../systems/homestead.ts";
import { cutSurface } from "./cutSurface.ts";
import { type Block, builtOver, Excavation, MAX_EDITS, MAX_LAYERS } from "./excavation.ts";
import { STARTER_PATCH, starterProtection } from "./excavationProtection.ts";
import { breaksRock, OUTCROPS, rockAt, rockYield } from "./geology.ts";

const height = (x: number, z: number) => x / 20 + z / 40;
const field = () => new Excavation(height, STARTER_PATCH, starterProtection(height));
const diggable = () => {
  const f = field(), out: Block[] = [];
  for (let i = -38; i < -30; i++) for (let j = 6; j < 14; j++) for (let k = 0; k < MAX_LAYERS; k++)
    if (!f.issue([i, j, k])) out.push([i, j, k]);
  return out;
};
const need = (id: string) => [...RECIPES, ...BASE_RECIPES].find((r) => r.out === id)!;

test("every ore block can be dug, copper and tin yield to a Stone Pick, and coal waits for the Copper Pick", () => {
  const open = diggable();
  const by = (rock: string) => open.filter((b) => rockAt(b) === rock);
  assert.deepEqual([by("copper").length, by("tin").length, by("coal").length], [14, 4, 6], "no ore sits under protected ground");
  const stone = ITEMS.wpn_stone_pick.tier, copper = ITEMS.wpn_copper_pick.tier;
  for (const rock of ["stone", "copper", "tin"] as const) assert.ok(breaksRock(rock, stone));
  assert.equal(breaksRock("coal", stone), false);
  assert.ok(breaksRock("coal", copper));
  assert.equal(breaksRock("stone", 0), false, "bare hands dig nothing");
  assert.equal(OUTCROPS.filter((o) => o.rock === "copper").length, 1, "one copper outcrop shows the way in");
});

test("the seam alone pays for the whole ladder inside the edit limit: Copper Pick, furnace, bronze pick", () => {
  // the open pit that reaches every ore block: all the rock above it, column by column
  const pit = new Set<string>();
  const open = diggable();
  for (const [i, j, k] of open.filter((b) => rockAt(b) !== "stone" && b[1] <= 9)) for (let d = 0; d <= k; d++) pit.add([i, j, d].join());
  assert.ok(pit.size <= MAX_EDITS / 2, `${pit.size} blocks`);
  const got: Record<string, number> = {};
  for (const id of pit) for (const [item, n] of rockYield(rockAt(id.split(",").map(Number) as Block))) got[item] = (got[item] ?? 0) + n;
  const cost: Record<string, number> = {};
  const pay = (id: string, n: number) => { cost[id] = (cost[id] ?? 0) + n; };
  for (const i of need("wpn_copper_pick").inputs) pay(i.id, i.n);
  for (const s of ["base_furnace", "base_workbench", "base_sawmill"] as const) for (const [id, n] of BASE_STATIONS[s].cost) pay(id, n);
  for (const i of need("mat_bronze_bar").inputs) pay(i.id, i.n * 2);
  for (const id of ["mat_stone", "mat_copper", "mat_tin", "mat_coal"]) assert.ok(got[id] >= cost[id], `${id}: ${got[id]} of ${cost[id]}`);
});

test("the opened ground is finite, faces the void and shows ore only where the standing rock holds it", () => {
  const f = field();
  const plain = cutSurface(f, 0);
  assert.ok(plain.index.length > 0, "the outcrop shows before the first cut");
  f.cut([-33, 8, 0]);
  const lumps = (s: ReturnType<typeof cutSurface>) => s.index.length / 3;
  const s = cutSurface(f, 100);
  assert.equal(Math.min(...s.index), 100);
  assert.equal(Math.max(...s.index), 99 + s.position.length / 3);
  assert.equal(s.position.length, s.normal.length);
  assert.equal(s.color.length, s.splat.length);
  assert.ok([...s.position, ...s.normal, ...s.color, ...s.splat, ...s.uv].every(Number.isFinite));
  assert.equal(lumps(s), 5 * 8 + 25, "five faces of eight triangles, and one copper floor with five lumps of five");
  for (let i = 0; i < 9; i++) assert.ok(s.normal[4 * 9 * 3 + i * 3 + 1] > 0.5, "the floor looks up");
  const g = field();
  for (const b of diggable().slice(0, MAX_EDITS)) g.cut(b);
  assert.ok(cutSurface(g, 0).index.length / 3 < 6000, "a full cut stays small on Low");
});

test("the ground cannot be dug from under a homestead, nor a homestead built on the cut", () => {
  const plot = emptyHomestead();
  assert.match(placementIssue(plot, snapPiece("bench", -68, 20, 0))!, /Old Cut/);
  assert.equal(placementIssue(plot, snapPiece("bench", -50, 20, 0)), null);
  assert.equal(builtOver([-35, 10, 0], [{ x: -69, z: 21 }]), true);
  assert.equal(builtOver([-35, 10, 0], [{ x: -65, z: 21 }]), false);
});

test("the guidance climbs the ladder in order and ends at bronze", () => {
  const step = (bag: Record<string, number>, pickTier: number, built: string[] = [], level = 3) =>
    digStep({ count: (id) => bag[id] ?? 0, pickTier, level, built: (k) => built.includes(k) });
  assert.equal(step({}, 0)?.id, "stone");
  assert.equal(step({ mat_copper: 3 }, 2)?.id, "copper");
  assert.equal(step({ mat_copper: 4, mat_wood: 2 }, 2)?.id, "forge");
  assert.match(step({ mat_copper: 4 }, 2, [], 1)!.sub, /level 2/);
  assert.equal(step({ mat_copper: 6 }, 3)?.id, "coal");
  const ore = { mat_stone: 12, mat_coal: 3, mat_copper: 6, mat_tin: 2 };
  assert.equal(step(ore, 3)?.id, "furnace");
  assert.equal(step(ore, 3, ["base_furnace"])?.id, "smelt");
  assert.equal(step({ mat_bronze_bar: 4 }, 3, ["base_furnace"])?.id, "bench");
  assert.equal(step({ wpn_home_bronze_pick: 1 }, 3), null);
  assert.equal(step({}, 4), null, "an Iron Pick has outgrown the cut");
});
