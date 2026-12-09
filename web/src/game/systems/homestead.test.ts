import assert from "node:assert/strict";
import { test } from "node:test";
import { BASE_RECIPES } from "../data/items.ts";
import { BASE_SOLO_ONLY, baseCraftLock, storedCount } from "./base-craft.ts";
import { BUILD, emptyHomestead, pieceKey, pieceKinds, piecePoint, piecesNear, pieceTier, placementIssue, PLOT, price, readHomestead, removalIssue, snapPiece, storageOf } from "./homestead.ts";

test("cell centres and rotated edges snap independently; opposing edges share a slot", () => {
  const { x, z } = PLOT;
  assert.deepEqual(piecePoint(snapPiece("floor", x + 0.3, z + 3.8, 0)), { x: x + 1, z: z + 3 });
  const edge = snapPiece("doorway", x + 1.9, z + 3.8, -1);
  assert.deepEqual(piecePoint(edge), { x: x + 2, z: z + 3 });
  assert.equal(pieceKey(edge), pieceKey(snapPiece("wall", x + 1.9, z + 3.8, 1)));
});

test("base recipes need the matching personal station, tier, level and reach", () => {
  const blade = BASE_RECIPES.find((r) => r.id === "recipe_home_blade")!;
  const spear = BASE_RECIPES.find((r) => r.id === "recipe_home_ember_spear")!;
  const actor = { x: PLOT.x + 1, z: PLOT.z + 1, zone: "over", level: 8 };
  const bench = snapPiece("bench", actor.x, actor.z, 0);
  const plot = { ...emptyHomestead(), pieces: [bench] };
  assert.equal(pieceTier(readHomestead(plot).pieces[0]), 1);
  assert.match(baseCraftLock(blade, plot, actor, true)!, /Home Forge · Tier 1/);
  plot.pieces = [snapPiece("base_forge", actor.x, actor.z, 0)];
  assert.equal(baseCraftLock(blade, plot, actor, true), null);
  assert.equal(baseCraftLock(blade, plot, actor, false), BASE_SOLO_ONLY);
  assert.match(baseCraftLock(blade, plot, { ...actor, zone: "castle" }, true)!, /Requires/);
  assert.match(baseCraftLock(blade, plot, { ...actor, x: actor.x + 3 }, true)!, /Requires/);
  assert.match(baseCraftLock(spear, plot, actor, true)!, /Tier 2/);
  plot.pieces[0].tier = 2;
  assert.match(baseCraftLock(spear, plot, { ...actor, level: 7 }, true)!, /Unlocks at level 8/);
  assert.equal(baseCraftLock(spear, plot, actor, true), null);
  const chests = { "prop:0:1": [{ id: "mat_copper", n: 2 }], "prop:0:2": [{ id: "mat_copper", n: 3 }, { id: "mat_coal", n: 4 }] };
  assert.equal(storedCount({ ...plot, chests }, "mat_copper"), 5);
});

test("plots reject out-of-bounds, occupied slots, unfunded pieces, and unsupported roofs", () => {
  const { x, z } = PLOT;
  const plot = emptyHomestead();
  const wall = snapPiece("wall", x + 1, z, 0);
  const roof = snapPiece("roof", x + 1, z + 1, 0);
  assert.match(placementIssue(plot, snapPiece("floor", x - 0.1, z, 0))!, /inside/);
  assert.match(placementIssue(plot, roof)!, /needs a wall/);
  assert.match(placementIssue(plot, wall, () => 0)!, /materials/);
  assert.equal(placementIssue(plot, wall, () => 4), null);
  plot.pieces.push(wall);
  assert.match(placementIssue(plot, { ...wall, kind: "fence" })!, /occupied/);
  assert.equal(placementIssue(plot, roof), null);
  plot.pieces.push(roof);
  assert.match(removalIssue(plot, wall)!, /Remove the supported roof/);
  assert.deepEqual(price("doorway"), [{ id: "mat_wood", n: 3 }, { id: "mat_stone", n: 2 }]);
  assert.deepEqual(price("chest", true), [{ id: "mat_wood", n: 2 }]);
  assert.deepEqual(readHomestead(JSON.parse(JSON.stringify(plot))), plot);
});

test("the hub query returns only the matching nearby pieces and old pieces keep tier 1", () => {
  const { x, z } = PLOT;
  const bench = snapPiece("bench", x + 1, z + 1, 0);
  const upgraded = { ...snapPiece("bench", x + 3, z + 1, 0), tier: 2 };
  const chest = snapPiece("chest", x + 1, z + 3, 0);
  const plot = readHomestead({ pieces: [bench, upgraded, chest] });
  assert.deepEqual(piecesNear(plot, "bench", piecePoint(bench), 2.8).map(pieceTier), [1, 2]);
  assert.deepEqual(piecesNear(plot, null, piecePoint(bench), 1), [bench]);
});

test("stone walls and window walls hold up a roof like timber walls", () => {
  for (const kind of ["stone_wall", "window"]) {
    const plot = emptyHomestead();
    const roof = { kind: "roof", i: 2, j: 2, turn: 0 };
    assert.match(placementIssue(plot, roof)!, /roof needs a wall/);
    plot.pieces.push({ kind, i: 2, j: 2, turn: 0 });
    assert.equal(placementIssue(plot, roof), null, kind);
  }
});

test("barrels and strongboxes keep their stock through a reload, with their own capacity", () => {
  assert.equal(storageOf("chest"), 16);
  assert.ok(storageOf("barrel") > 0 && storageOf("strongbox") > storageOf("chest"));
  assert.equal(storageOf("table"), 0);
  const barrel = { kind: "barrel", i: 1, j: 1, turn: 0 };
  const table = { kind: "table", i: 3, j: 1, turn: 0 };
  const raw = { pieces: [barrel, table], chests: { [pieceKey(barrel)]: [{ id: "mat_tin", n: 5 }], [pieceKey(table)]: [{ id: "mat_wood", n: 1 }] }, bed: null };
  const plot = readHomestead(JSON.parse(JSON.stringify(raw)));
  assert.deepEqual(plot.chests[pieceKey(barrel)], [{ id: "mat_tin", n: 5 }]);
  assert.equal(plot.chests[pieceKey(table)], undefined);
});

test("every new piece and station builds a coloured mesh", () => {
  for (const kind of pieceKinds()) {
    const make = BUILD[kind].geometry;
    if (!make) continue;
    const g = make();
    assert.ok(g.getAttribute("position").count > 0, kind);
    assert.ok(g.getAttribute("color"), kind + " has vertex colours");
    g.dispose();
  }
});
