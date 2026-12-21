import assert from "node:assert/strict";
import test from "node:test";
import { ZONES } from "../data/zones.ts";
import { makeProtectedVolumeCheck, protectedVolumeIds, type ProtectedEditVolume } from "./protectedVolumes.ts";

const ground = () => 10;
const ids = (min: ProtectedEditVolume["min"], max: ProtectedEditVolume["max"]) =>
  protectedVolumeIds("waste", { min, max }, ground);

test("the castle steps and towers follow their individual heights and tapered footprints", () => {
  const at = (x: number, y: number, z: number) =>
    protectedVolumeIds("over", { min: [x, y, z], max: [x, y, z] }, ground);
  assert.ok(at(2.4, 6.35, 164.2).includes("foundation:cookie:stair:0"));
  assert.ok(!at(2.51, 6.35, 164.2).includes("foundation:cookie:stair:0"));
  assert.ok(at(2.4, 5.45, 161.2).includes("foundation:cookie:stair:3"));
  assert.ok(at(4.4, 18.65, 167.2).includes("foundation:cookie:gatehouse-tower:east"));
  assert.ok(!at(4.4, 18.71, 167.2).includes("foundation:cookie:gatehouse-tower:east"));
  assert.ok(at(5.2, 10, 192).includes("foundation:cookie:hill-keep"));
  assert.ok(!at(5.2, 39, 192).includes("foundation:cookie:hill-keep"));
});

test("nursery walls preserve the north and south openings and the floor has no invented thickness", () => {
  const at = (x: number, y: number, z: number) =>
    protectedVolumeIds("castle", { min: [x, y, z], max: [x, y, z] }, () => 0);
  const wall = (x: number, z: number) => at(x, 8, z).some((id) => id.startsWith("foundation:cookie:nursery-wall:"));
  assert.ok(wall(14.9, 104));
  assert.ok(!wall(0, 89));
  assert.ok(!wall(0, 119));
  assert.ok(at(15.5, 0.01, 104).includes("foundation:cookie:nursery-floor"));
  assert.ok(!at(15.5, -0.01, 104).includes("foundation:cookie:nursery-floor"));
  assert.ok(!at(16.01, 0.01, 104).includes("foundation:cookie:nursery-floor"));
});

test("settlement footprints distinguish cottage plinths from raised Drear hut decks", () => {
  assert.ok(protectedVolumeIds("kingdom", { min: [-86, 9.56, -52], max: [-86, 9.56, -52] }, ground).includes("foundation:millcross:aldo"));
  assert.ok(!protectedVolumeIds("kingdom", { min: [-86, 9.54, -52], max: [-86, 9.54, -52] }, ground).includes("foundation:millcross:aldo"));
  const drearAt = (x: number, y: number) => protectedVolumeIds("mire", { min: [x, y, 64], max: [x, y, 64] }, () => -3);
  assert.ok(drearAt(-49.5, 0.5).includes("foundation:drear:deck:1"));
  assert.ok(!drearAt(-49.5, 0.45).includes("foundation:drear:deck:1"));
  assert.ok(!drearAt(-49.1, 0.5).includes("foundation:drear:deck:1"));
});

test("Drear hut stilts reach their authored depth and leave gaps under the raised deck", () => {
  const at = (x: number, y: number, z: number) => protectedVolumeIds("mire", {
    min: [x, y, z], max: [x, y, z],
  }, () => -2);
  assert.ok(at(-55.5, -2.4, 64).includes("foundation:drear:stilts:1"));
  assert.ok(!at(-55.5, -2.5, 64).includes("foundation:drear:stilts:1"));
  assert.ok(!at(-53, -1, 64).includes("foundation:drear:stilts:1"));
  assert.ok(at(-40, 0.4, 62).includes("foundation:drear:village-deck-stringers"));
  assert.ok(!at(-38, 0.4, 62).includes("foundation:drear:village-deck-stringers"));
});

test("settlement masonry supports retain gate access and use their local authored bottom", () => {
  const at = (zone: "over" | "kingdom" | "mire", x: number, y: number, z: number) =>
    protectedVolumeIds(zone, { min: [x, y, z], max: [x, y, z] }, ground);
  const wall = (x: number, y: number, z: number) =>
    at("kingdom", x, y, z).some((id) => id.startsWith("foundation:harrenvale:curtain:"));
  assert.ok(wall(44.6, 8.7, 0));
  assert.ok(!wall(44.6, 8.5, 0));
  assert.ok(!wall(-44.6, 8.7, 0));
  assert.ok(at("over", 10.5, 9.7, 7.5).includes("foundation:hearthfen:smithy"));
  assert.ok(at("kingdom", -101.5, 9.41, -49.5).includes("foundation:millcross:windmill"));
  assert.ok(at("mire", 22.1, -0.5, -2.9).includes("foundation:sunken-chapel:nave"));
});

test("castle hill walls and interior floor and wall bases stay separate from door openings", () => {
  const castleAt = (x: number, y: number, z: number) => protectedVolumeIds("castle", {
    min: [x, y, z], max: [x, y, z],
  }, () => 0);
  assert.ok(castleAt(0, -0.3, 30).includes("foundation:cookie:interior:traps"));
  assert.ok(!castleAt(0, -0.41, 30).includes("foundation:cookie:interior:traps"));
  assert.ok(castleAt(4, 1.1, -1).some((id) => id.startsWith("foundation:cookie:interior-wall:")));
  assert.ok(!castleAt(0, 1.1, -1).some((id) => id.startsWith("foundation:cookie:interior-wall:")));
  assert.ok(protectedVolumeIds("over", { min: [15, 10, 192], max: [15, 10, 192] }, ground).includes("foundation:cookie:hill-wall:0"));
});

test("a below-surface edit that clips the approach edge is denied by the full volume, not its center", () => {
  assert.deepEqual(ids([4.5, 7.5, 125], [6.5, 8, 126]), ["route:bone-gate"]);
  assert.deepEqual(ids([4.51, 7.5, 125], [6.5, 8, 126]), []);
  assert.deepEqual(ids([4, 7.5, 143], [5, 8, 144]), []);
});

test("the support band follows the original terrain slope but is finite above and below it", () => {
  const slope = (_x: number, z: number) => z - 114;
  const undercut: ProtectedEditVolume = { min: [0, 7.5, 124], max: [1, 8, 125] };
  assert.deepEqual(protectedVolumeIds("waste", undercut, slope), ["route:bone-gate"]);
  assert.deepEqual(ids([0, 5, 124], [1, 7.99, 125]), []);
  assert.deepEqual(ids([0, 12.01, 124], [1, 14, 125]), []);
});

test("Bone Gate footing, portal and approach retain independent footprints and support depths", () => {
  assert.deepEqual(ids([5.9, 6, 131.5], [6.1, 7, 132.5]), ["gate:bone:footing"]);
  assert.deepEqual(ids([0, 7, 139.8], [1, 7.5, 140.2]), ["portal:waste_citadel:entrance"]);
  assert.deepEqual(ids([6, 7, 128], [7, 9, 129]), []);
});

test("the boolean adapter uses the zone's world X offset and never matches a different zone", () => {
  const { ox } = ZONES.waste;
  const edit: ProtectedEditVolume = { min: [ox + 4, 8, 124], max: [ox + 5, 9, 125] };
  assert.equal(makeProtectedVolumeCheck("waste", ox, ground)(edit), true);
  assert.equal(makeProtectedVolumeCheck("waste", 0, ground)(edit), false);
  assert.equal(makeProtectedVolumeCheck("mine", ox, ground)(edit), false);
});

test("boss arena volumes include a circle's edge, not the corners of its bounding square", () => {
  const edit = (x: number, z: number) => protectedVolumeIds("citadel", {
    min: [x, 6, z], max: [x + 2, 7, z + 2],
  }, ground);
  assert.deepEqual(edit(16, 112), ["boss:grave_king"]);
  assert.deepEqual(edit(15, 127), []);
});

test("Bone Gate walls use the authored footprint, height and common gate terrain datum", () => {
  assert.deepEqual(ids([37.5, 10, 132], [38, 10.5, 133]), ["gate:bone:east-wall"]);
  assert.deepEqual(ids([-38, 19, 132], [-37.5, 20, 133]), ["gate:bone:west-wall"]);
  assert.deepEqual(ids([37.51, 10, 132], [38, 11, 133]), []);
  assert.deepEqual(ids([25, 20.01, 132], [26, 21, 133]), []);
});

test("the central Bone Gate stone posts and lintel preserve the opening without assuming bearing depth", () => {
  assert.ok(ids([5.9, 10.1, 132], [6.1, 10.2, 132]).includes("gate:bone:post-base"));
  assert.ok(!ids([5.9, 9.8, 132], [6.1, 9.9, 132]).includes("gate:bone:post-base"));
  assert.ok(!ids([0, 11, 132], [0, 19.99, 132]).includes("gate:bone:lintel"));
  assert.ok(ids([0, 20, 132], [0, 20.1, 132]).includes("gate:bone:lintel"));
});

test("Citadel mesa protection fills the gap to the sampled terrain but does not invent buried foundations", () => {
  const slope = (_x: number, z: number) => z - 145;
  const edit = (minY: number, maxY: number) => protectedVolumeIds("waste", {
    min: [30, minY, 153], max: [31, maxY, 153],
  }, slope);
  assert.deepEqual(edit(7, 8), ["structure:citadel:mesa-base"]);
  assert.deepEqual(edit(7, 7.99), []);
  assert.deepEqual(edit(45, 46), ["structure:citadel:mesa-base"]);
  assert.deepEqual(edit(45.01, 46), []);
});

test("Hearthfen plinth geometry and the castle gatehouse add finite, local foundation coverage", () => {
  const at = (x: number, y: number, z: number) => protectedVolumeIds("over", { min: [x, y, z], max: [x, y, z] }, ground);
  assert.ok(at(-12, 9.66, -13).includes("foundation:hearthfen:home"));
  assert.ok(!at(-12, 9.64, -13).includes("foundation:hearthfen:home"));
  assert.ok(!at(-9, 10, -9.5).includes("foundation:hearthfen:home"));
  assert.ok(at(7.9, 7, 168).includes("foundation:cookie:gatehouse"));
  assert.ok(!at(8.01, 7, 168).includes("foundation:cookie:gatehouse"));
});

test("Kingsbridge pier depth comes from the authored deck and pillar offsets, and IDs are unique", () => {
  const edit = (low: number, high: number) => protectedVolumeIds("over", {
    min: [72, low, -0.3], max: [92, high, 0.3],
  }, ground).filter((id) => id.startsWith("bridge:"));
  assert.deepEqual(edit(1, 1.05), ["bridge:kingsbridge:piers"]);
  assert.deepEqual(edit(0, 1.04), []);
  assert.deepEqual(edit(10.34, 10.36), ["bridge:kingsbridge:deck"]);
});

test("Kingsbridge's stone spans reach each bank without spanning the timber break", () => {
  const at = (x: number) => protectedVolumeIds("over", { min: [x, 9.6, 2.5], max: [x, 9.7, 2.5] }, ground);
  assert.ok(at(70.01).includes("bridge:kingsbridge:west-span"));
  assert.ok(at(93.99).includes("bridge:kingsbridge:east-span"));
  assert.ok(!at(69.99).includes("bridge:kingsbridge:west-span"));
  assert.ok(!at(82).some((id) => id.endsWith("-span")));
});

test("the authored east road shoulder protects only the graded surface outside the core corridor", () => {
  const edit = (y: number) => protectedVolumeIds("over", { min: [224, y, 8], max: [224, y, 8] }, ground);
  assert.ok(edit(10).includes("route:hearthfen-kingsbridge"));
  assert.ok(!edit(9).includes("route:hearthfen-kingsbridge"));
});

test("all five non-Overworld outdoor zones expose separate authored road surfaces", () => {
  for (const [zone, x, z, id] of [
    ["kingdom", -112, -1.5, "route:kingdom:roads"],
    ["hunt", -66, 58, "route:hunt:trails"],
    ["mire", 6, 10, "route:mire:causeway"],
    ["waste", 4.86, 54, "route:waste:ash-road"],
    ["burger", 2.59, 30, "route:burger:griddle-lane"],
  ] as const) {
    const at = (y: number) => protectedVolumeIds(zone, { min: [x, y, z], max: [x, y, z] }, ground);
    assert.ok(at(10).includes(id), id);
    assert.ok(!at(9.9).includes(id), id);
  }
});

test("axis-width causeway touches the full edit box without rounding past its endpoint", () => {
  const at = (x: number, z: number) => protectedVolumeIds("kingdom", {
    min: [x, 10, z], max: [x + 1, 10, z + 0.5],
  }, ground);
  assert.ok(at(4.4, -125).includes("route:kingdom:causeway"));
  assert.ok(!at(4.41, -125).includes("route:kingdom:causeway"));
  assert.ok(!at(0, -111.99).includes("route:kingdom:causeway"));
});
