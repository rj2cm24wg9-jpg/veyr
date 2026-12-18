import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BUILD, emptyHomestead, placementIssue, readHomestead, snapPiece, type Homestead } from "./homestead.ts";
import { settlementLedger, storedFood, tierRiseLine, VILLAGE_FOOD, VILLAGE_PALISADE } from "./settlement.ts";

const at = (kind: string, x: number, z = 10, turn = 0) => snapPiece(kind, x, z, turn);

/** A camp: one bedroll and a fire. */
function camp(): Homestead {
  return { ...emptyHomestead(), pieces: [at("bed", 1), at("campfire", 5)] };
}

/** Everything §17.1 asks of a village, with `drop` taken away. */
function village(drop: "bed" | "well" | "bench" | "palisade" | "food" | null = null): Homestead {
  const pieces = [at("campfire", 5)];
  for (let k = 0; k < (drop === "bed" ? 3 : 4); k++) pieces.push(at("bed", -20 + k * 2));
  if (drop !== "well") pieces.push(at("well", 12));
  if (drop !== "bench") pieces.push(at("bench", 16));
  for (let k = 0; k < (drop === "palisade" ? VILLAGE_PALISADE - 1 : VILLAGE_PALISADE); k++) pieces.push(at("palisade", 30 + k * 2, 20, 0));
  const chest = at("barrel", 40);
  pieces.push(chest);
  const chests = { [`prop:${chest.i}:${chest.j}`]: drop === "food" ? [{ id: "cons_bread", n: VILLAGE_FOOD - 1 }] : [{ id: "cons_bread", n: 6 }, { id: "mat_meat", n: 4 }] };
  return { pieces, chests, bed: null };
}

test("SETL-01: the well is a buildable piece with a cost, a footprint and its own look", () => {
  const well = BUILD.well;
  assert.equal(well.name, "Well");
  assert.equal(well.footprint, "prop");
  assert.deepEqual(well.cost.map(([id]) => id), ["mat_stone", "mat_wood", "mat_iron"]);
  assert.ok(well.geometry, "the well draws as its own instanced batch");
  const geo = well.geometry!();
  geo.computeBoundingBox();
  assert.ok(geo.boundingBox!.min.y >= -0.01 && geo.boundingBox!.max.y > 1.8 && geo.boundingBox!.max.y < 2.6, "stands on the ground, about two metres tall");
  geo.dispose();
  assert.equal(placementIssue(emptyHomestead(), at("well", 3)), null, "it can be placed on open ground");
  assert.equal(readHomestead({ pieces: [at("well", 3)], chests: {}, bed: null }).pieces[0]?.kind, "well", "a save keeps it");
});

test("SETL-01: wild ground, then a camp with a bedroll and a fire", () => {
  const wild = settlementLedger(emptyHomestead());
  assert.equal(wild.tier, -1);
  assert.equal(wild.next?.name, "Camp");
  const c = settlementLedger(camp());
  assert.equal(c.tier, 0);
  assert.equal(c.name, "Camp");
  assert.equal(c.next?.name, "Village");
  assert.deepEqual(c.next!.needs.map((n) => [n.label, n.have, n.need]), [
    ["Beds", 1, 4], ["Well", 0, 1], ["Workbench", 0, 1], ["Palisade", 0, VILLAGE_PALISADE], ["Food in store", 0, VILLAGE_FOOD],
  ]);
});

test("SETL-01: a village needs all five of beds, well, workbench, palisade and food; missing any one keeps it a camp", () => {
  const v = settlementLedger(village());
  assert.equal(v.tier, 1);
  assert.equal(v.name, "Village");
  assert.equal(v.next, null, "no town or city yet: Phase 19 is camp to village only");
  for (const drop of ["bed", "well", "bench", "palisade", "food"] as const) {
    const l = settlementLedger(village(drop));
    assert.equal(l.tier, 0, "without " + drop + " it is still a camp");
    assert.ok(l.next!.needs.some((n) => n.have < n.need), drop + " shows as missing");
  }
});

test("SETL-01: missing food is missing food: potions, materials and empty stacks do not count", () => {
  const plot = village("food");
  const key = Object.keys(plot.chests)[0];
  plot.chests[key].push({ id: "cons_draught", n: 20 }, { id: "mat_wood", n: 50 }, { id: "cons_stew", n: 0 });
  assert.equal(storedFood(plot), VILLAGE_FOOD - 1);
  assert.equal(settlementLedger(plot).tier, 0);
});

test("SETL-01: a village without a camp's fire is not a village: tiers are climbed in order", () => {
  const plot = village();
  plot.pieces = plot.pieces.filter((p) => p.kind !== "campfire");
  assert.equal(settlementLedger(plot).tier, -1);
});

test("SETL-01: a line marks each climb, and nothing is said for staying or falling back", () => {
  assert.match(tierRiseLine(-1, 0)!, /camp/);
  assert.match(tierRiseLine(0, 1)!, /village/);
  assert.equal(tierRiseLine(1, 1), null);
  assert.equal(tierRiseLine(1, 0), null);
});

test("SETL-01: the realm migration carries the well, so a live realm can be brought level when the owner applies it", () => {
  const sql = readFileSync(new URL("../../../server/migrations/SETL-01_well.sql", import.meta.url), "utf8");
  assert.match(sql, /insert into vm_home_piece_defs/);
  assert.match(sql, /\('well', 'Well', 'prop', false, 0, '\[\["mat_stone",10\],\["mat_wood",4\],\["mat_iron",1\]\]'::jsonb/);
  assert.match(sql, /on conflict \(kind\) do update/, "safe to run more than once");
  const seed = readFileSync(new URL("../../../server/seed.sql", import.meta.url), "utf8");
  assert.match(seed, /\('well', 'Well', 'prop'/, "single player reseeds itself from seed.sql, so it has the well with no manual step");
});
