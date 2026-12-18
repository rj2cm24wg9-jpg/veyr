import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BUILD, emptyHomestead, placementIssue, readHomestead, snapPiece, type Homestead } from "./homestead.ts";
import { FIELD_GROW_MS, FIELD_YIELD, fieldStatus, harvestIssue, happiness, HUNGRY_CAP, settlementLedger, settlerLines, settlersPresent, settlerStops, SETTLERS, storedFood, tierRiseLine, VILLAGE_FOOD, VILLAGE_PALISADE } from "./settlement.ts";
import { piecePoint } from "./homestead.ts";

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

/** The same plot with its food store emptied (the pieces stay). */
function starved(plot: Homestead): Homestead {
  return { ...plot, chests: Object.fromEntries(Object.keys(plot.chests).map((k) => [k, []])) };
}

test("SETL-02: happiness is five needs of 20 points each, and a full village is content", () => {
  const h = happiness(village());
  assert.deepEqual(h.needs.map((n) => n.label), ["Food", "Water", "Beds", "Safety", "Work"]);
  assert.equal(h.score, 100);
  assert.equal(happiness(emptyHomestead()).score, 0);
  const c = happiness({ ...camp(), chests: { a: [{ id: "cons_bread", n: 5 }] } });
  assert.deepEqual(c.needs.map((n) => n.score), [10, 0, 5, 0, 0], "half the food, a quarter of the beds");
  assert.equal(c.score, 15);
});

test("SETL-02: happiness falls hard when food hits zero, whatever else stands", () => {
  const h = happiness(starved(village()));
  assert.equal(h.needs[0].score, 0);
  assert.equal(h.score, HUNGRY_CAP);
});

test("SETL-02: the farmer arrives at a fed, content village, from data", () => {
  const farmer = SETTLERS.find((s) => s.role === "Farmer");
  assert.ok(farmer, "the farmer is a data row");
  assert.deepEqual(settlersPresent(village()).map((s) => s.id), [farmer.id]);
  assert.deepEqual(settlersPresent(camp()), [], "a camp is not enough");
});

test("SETL-02: missing food does not spawn the farmer, and an emptied store sends the farmer away", () => {
  assert.deepEqual(settlersPresent(village("food")), [], "short of the village food line");
  assert.deepEqual(settlersPresent(starved(village())), [], "no food at all");
  const farmer = SETTLERS[0];
  assert.deepEqual(settlerLines(village("food"), village()), [farmer.arrive]);
  assert.deepEqual(settlerLines(village(), starved(village())), [farmer.leave]);
  assert.deepEqual(settlerLines(village(), village()), [], "nothing said when nothing changes");
});

test("SETL-02: settlers work beside the well, the workbench and the fire, facing each", () => {
  const plot = village();
  const stops = settlerStops(plot);
  assert.deepEqual(stops.map((s) => s.act), ["gather", "sweep", "none"]);
  for (const [s, kind] of stops.map((s, k) => [s, ["well", "bench", "campfire"][k]] as const)) {
    const at = piecePoint(plot.pieces.find((p) => p.kind === kind)!);
    assert.ok(Math.abs(Math.hypot(s.x - at.x, s.z - at.z) - 1.3) < 1e-9, kind + ": 1.3 m out");
    const yaw = Math.atan2(at.x - s.x, at.z - s.z);
    assert.ok(Math.abs(yaw - s.face) < 1e-9, kind + ": facing it");
  }
  assert.deepEqual(settlerStops(emptyHomestead()), []);
});

test("SETL-02: Hearthfen is not replaced by the player village", () => {
  // play/npcs.ts is read as text: its Npc class needs the full TypeScript compiler, not type stripping
  const ids = new Set([...readFileSync(new URL("../play/npcs.ts", import.meta.url), "utf8").matchAll(/\bid: "([a-z_0-9]+)"/g)].map((m) => m[1]));
  assert.ok(ids.has("tanic") && ids.has("mara"), "Hearthfen keeps its people");
  for (const s of SETTLERS) assert.ok(!ids.has(s.id), s.id + " is not a Hearthfen NPC id");
});

test("SETL-03: the wheat field is a buildable piece, sown with wheat, low, and walkable", () => {
  const f = BUILD.field;
  assert.equal(f.name, "Wheat field");
  assert.ok(f.cost.some(([id, n]) => id === "mat_wheat" && n > 0), "sown with wheat");
  assert.ok(!f.collision, "you walk through a field");
  const geo = f.geometry!();
  geo.computeBoundingBox();
  assert.ok(geo.boundingBox!.min.y >= -0.01 && geo.boundingBox!.max.y < 1.2, "knee-to-waist-high wheat on the ground");
  assert.ok(geo.getAttribute("position").count / 3 < 1500, "within the kit-piece triangle budget");
  geo.dispose();
  assert.equal(readHomestead({ pieces: [{ ...at("field", 3), sown: 1234 }], chests: {}, bed: null }).pieces[0]?.sown, 1234, "a save keeps when it was sown");
  assert.equal(readHomestead({ pieces: [{ ...at("field", 3), sown: -5 }], chests: {}, bed: null }).pieces[0]?.sown, undefined, "a bad sowing time is dropped");
});

test("SETL-03: a field is harvested only when ripe and only while a farmer lives here", () => {
  const t0 = 1_000_000_000_000;
  const field = { ...at("field", 50), sown: t0 };
  const fed = { ...village(), pieces: [...village().pieces, field] };
  assert.equal(harvestIssue(fed, field, t0 + FIELD_GROW_MS), null, "ripe, with Wenna to tend it");
  assert.match(harvestIssue(fed, field, t0 + FIELD_GROW_MS - 61_000)!, /still growing. Ready in 2 min/);
  const empty = starved(fed);
  assert.match(harvestIssue(empty, empty.pieces.find((p) => p.kind === "field")!, t0 + FIELD_GROW_MS)!, /Nobody tends this field/, "no farmer, no harvest");
  assert.match(harvestIssue(fed, fed.pieces.find((p) => p.kind === "well")!, t0)!, /not a field/);
  assert.ok(FIELD_YIELD > BUILD.field.cost.find(([id]) => id === "mat_wheat")![1], "a harvest returns more wheat than the sowing cost");
});

test("SETL-04: the settlement panel says when the wheat is ready", () => {
  const T = 1_800_000_000_000;
  assert.equal(fieldStatus(village(), T), null, "no field, no line");
  const sown = (p: Homestead, ...times: number[]) => ({ ...p, pieces: [...p.pieces, ...times.map((t, k) => ({ ...at("field", -40 + k * 3, 0), sown: t }))] });
  assert.equal(fieldStatus(sown(village("food"), T - FIELD_GROW_MS), T), "Wheat untended", "no farmer, nobody tends it");
  assert.equal(fieldStatus(sown(village(), T), T), "Wheat ripe in 20 min");
  assert.equal(fieldStatus(sown(village(), T - FIELD_GROW_MS + 61_000), T), "Wheat ripe in 2 min", "rounds up, never says 0");
  assert.equal(fieldStatus(sown(village(), T - FIELD_GROW_MS + 1_000), T), "Wheat ripe in 1 min");
  assert.equal(fieldStatus(sown(village(), T - FIELD_GROW_MS, T), T), "Wheat ready to cut");
  assert.equal(fieldStatus(sown(village(), T - FIELD_GROW_MS, T - 2 * FIELD_GROW_MS), T), "2 fields ready to cut");
  assert.equal(fieldStatus(sown(village(), T - 5 * 60_000, T - 15 * 60_000), T), "Wheat ripe in 5 min", "the soonest field");
});
