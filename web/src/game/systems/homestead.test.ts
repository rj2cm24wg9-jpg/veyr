import assert from "node:assert/strict";
import { test } from "node:test";
import { BASE_RECIPES } from "../data/items.ts";
import { BASE_SOLO_ONLY, baseCraftLock, storedCount } from "./base-craft.ts";
import { BUILD, emptyHomestead, freeFloorAt, legacyPiecePoint, pieceKey, pieceKinds, piecePoint, piecesNear, pieceTier, placementIssue, PLOT, price, readHomestead, removalIssue, snapPiece, storageOf, terrainIssue, terrainSamples, validateTerrainSamples, WOOD_DECK_BOTTOM, WOOD_DECK_TOP, woodDeckFit } from "./homestead.ts";

test("cell centres and rotated edges snap independently; opposing edges share a slot", () => {
  assert.deepEqual(piecePoint(snapPiece("floor", 0.3, 3.8, 0)), { x: 1, z: 4 });
  const edge = snapPiece("doorway", 1.9, 3.8, -1);
  assert.deepEqual(piecePoint(edge), { x: 2, z: 4 });
  assert.equal(pieceKey(edge), pieceKey(snapPiece("wall", 1.9, 3.8, 1)));
});

test("base recipes need the matching personal station, tier, level and reach", () => {
  const blade = BASE_RECIPES.find((r) => r.id === "recipe_home_blade")!;
  const spear = BASE_RECIPES.find((r) => r.id === "recipe_home_ember_spear")!;
  const actor = { x: 7, z: -52, zone: "over", level: 8 };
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

test("pieces reject out-of-bounds, occupied slots, unfunded pieces, and unsupported roofs", () => {
  const plot = emptyHomestead();
  const wall = snapPiece("wall", 1, 0, 0);
  const roof = snapPiece("roof", 1, 1, 0);
  assert.match(placementIssue(plot, snapPiece("floor", 9999, 0, 0))!, /edge of the world/);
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

test("building works anywhere in the world, far from the old plot", () => {
  const plot = emptyHomestead();
  const floor = snapPiece("floor", 40, 60, 0);
  assert.deepEqual(piecePoint(floor), { x: 41, z: 60 });
  assert.equal(placementIssue(plot, floor, () => 99), null);
  plot.pieces.push(floor);
  assert.match(placementIssue(plot, snapPiece("floor", 40, 60, 0))!, /occupied/);
  assert.match(placementIssue(plot, snapPiece("floor", 40.2, 60.4, 0))!, /occupied/);
  const farWall = snapPiece("wall", -80, 150, 0);
  assert.equal(placementIssue(plot, farWall, () => 99), null);
});

test("free floors retain off-grid aim and rotation, then snap side by side with existing floors", () => {
  const plot = emptyHomestead();
  const first = freeFloorAt(plot, 40.352, 60.784, -1);
  assert.deepEqual(piecePoint(first), { x: 40.35, z: 60.78 });
  assert.equal(first.turn, 3);
  plot.pieces.push(first);
  const second = freeFloorAt(plot, 42.2, 60.9, 1);
  assert.deepEqual(piecePoint(second), { x: 42.35, z: 60.78 });
  assert.equal(placementIssue(plot, second, () => 2), null);
  assert.deepEqual(piecePoint(freeFloorAt(plot, 42.35, 61.3, 0)), { x: 42.35, z: 61.3 });
  const grid = { ...emptyHomestead(), pieces: [snapPiece("floor", 40, 60, 0)] };
  assert.deepEqual(piecePoint(freeFloorAt(grid, 40.92, 57.8, 0)), { x: 41, z: 58 });
});

test("free floors reject shared footprints and retain their keys and costs after reloading", () => {
  const plot = emptyHomestead();
  const free = freeFloorAt(plot, 40.35, 60.78, 1);
  assert.equal(placementIssue(plot, free, () => 1), "Not enough materials.");
  assert.equal(placementIssue(plot, freeFloorAt(plot, PLOT.x, -72, 0)), "That is beyond the edge of the world.");
  plot.pieces.push(free);
  assert.equal(placementIssue(plot, free), "That snap point is occupied.");
  assert.equal(placementIssue(plot, snapPiece("floor", 40, 61, 0)), "That snap point is occupied.");
  assert.equal(placementIssue(plot, snapPiece("bed", 40, 60, 0)), null);
  assert.deepEqual(price(free.kind), [{ id: "mat_wood", n: 2 }]);
  assert.deepEqual(readHomestead(JSON.parse(JSON.stringify(plot))), plot);
});

test("uneven ground rejects a piece and roofs skip the terrain check", () => {
  const flat = () => 3;
  const steep = (x: number, z: number) => (x >= 41.5 ? 5 : 3);
  const at = { x: 41, z: 61 };
  assert.equal(terrainIssue("floor", at, 0, flat), null);
  assert.match(terrainIssue("floor", at, 0, steep)!, /uneven/);
  assert.match(terrainIssue("chest", at, 0, steep)!, /uneven/);
  assert.equal(terrainIssue("roof", at, 0, steep), null);
  assert.equal(terrainIssue("floor", at, 0, () => NaN), "Ground is too uneven here.");
});

test("wood deck fit stays level above its high side and reaches its low side", () => {
  const flat = woodDeckFit([3, 3, 3, 3, 3]);
  assert.deepEqual(flat, { origin: 3, top: 3.16, scale: 1 });
  const onSlope = woodDeckFit([3, 2.7, 2.85, 3.2, 3.4]);
  assert.ok(Math.abs(onSlope.top - 3.56) < 1e-9);
  assert.ok(Math.abs(onSlope.origin + WOOD_DECK_TOP * onSlope.scale - onSlope.top) < 1e-9);
  assert.ok(Math.abs(onSlope.origin + WOOD_DECK_BOTTOM * onSlope.scale - (2.7 + WOOD_DECK_BOTTOM)) < 1e-9);
  const rejected = woodDeckFit([3, 2, 3, 3, 8]);
  assert.equal(rejected.top, 3 + .8 + WOOD_DECK_TOP);
  assert.ok(rejected.scale < 5);
});

test("terrain samples are the centre plus rotated corners, and the server guard re-checks them", () => {
  const at = { x: 41, z: 61 };
  assert.deepEqual(terrainSamples("floor", at, 0, (x, z) => x + z), [102, 100, 102, 102, 104]);
  assert.deepEqual(terrainSamples("roof", at, 0, (x, z) => x + z), []);
  // The server-side guard: flat passes, steep fails, and it never trusts a
  // malformed payload — missing, short, non-finite or absurd samples all fail.
  // Roofs carry no samples and skip it, exactly as the client check does.
  assert.equal(validateTerrainSamples("floor", [3, 3, 3, 3, 3]), null);
  assert.match(validateTerrainSamples("floor", [3, 3, 3, 3, 5])!, /uneven/);
  assert.match(validateTerrainSamples("floor", undefined)!, /missing/);
  assert.match(validateTerrainSamples("floor", [3, 3])!, /missing/);
  assert.match(validateTerrainSamples("floor", [3, 3, 3, 3, "3"])!, /uneven/);
  assert.match(validateTerrainSamples("floor", [3, 3, 3, 3, Number.NaN])!, /uneven/);
  assert.match(validateTerrainSamples("floor", [3, 3, 3, 3, 100])!, /not possible/);
  assert.match(validateTerrainSamples("floor", [3, 3, 3, 3, -100])!, /not possible/);
  assert.equal(validateTerrainSamples("roof", undefined), null);
  assert.equal(validateTerrainSamples("roof", [3, 3, 3, 3, 5]), null);
  // A lying client can still send flat numbers for steep ground — the guard
  // stops inconsistent payloads, it does not prove the samples are real. That
  // limit is documented on validateTerrainSamples, not hidden by this test.
});

test("a legacy plot save migrates to world coords with chest stock and bed intact", () => {
  const chest = { kind: "chest", i: 1, j: 1, turn: 0 };
  const bed = { kind: "bed", i: 2, j: 1, turn: 0 };
  const raw = {
    pieces: [chest, bed],
    chests: { [pieceKey(chest)]: [{ id: "mat_tin", n: 5 }] },
    bed: pieceKey(bed),
  };
  const plot = readHomestead(JSON.parse(JSON.stringify(raw)));
  assert.equal(plot.pieces.length, 2);
  const movedChest = plot.pieces.find((p) => p.kind === "chest")!;
  const movedBed = plot.pieces.find((p) => p.kind === "bed")!;
  // The world grid is aligned with the old plot grid, so migrated pieces keep their exact place.
  assert.deepEqual(piecePoint(movedChest), legacyPiecePoint(chest));
  assert.deepEqual(piecePoint(movedBed), legacyPiecePoint(bed));
  assert.deepEqual(plot.chests[pieceKey(movedChest)], [{ id: "mat_tin", n: 5 }]);
  assert.equal(plot.bed, pieceKey(movedBed));
  // A second load is stable: migrated pieces already carry world coords.
  assert.deepEqual(readHomestead(JSON.parse(JSON.stringify(plot))), plot);
});

test("the hub query returns only the matching nearby pieces and old pieces keep tier 1", () => {
  const bench = snapPiece("bench", 1, 1, 0);
  const upgraded = { ...snapPiece("bench", 3, 1, 0), tier: 2 };
  const chest = snapPiece("chest", 1, 3, 0);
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
  const moved = plot.pieces.find((p) => p.kind === "barrel")!;
  assert.deepEqual(plot.chests[pieceKey(moved)], [{ id: "mat_tin", n: 5 }]);
  assert.equal(plot.chests[pieceKey(plot.pieces.find((p) => p.kind === "table")!)], undefined);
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

test("the old plot point still resolves through the legacy helper", () => {
  assert.deepEqual(legacyPiecePoint({ kind: "floor", i: 0, j: 0, turn: 0 }), { x: PLOT.x + 1, z: PLOT.z + 1 });
});
