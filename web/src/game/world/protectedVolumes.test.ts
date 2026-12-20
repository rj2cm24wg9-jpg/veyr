import assert from "node:assert/strict";
import test from "node:test";
import { ZONES } from "../data/zones.ts";
import { makeProtectedVolumeCheck, protectedVolumeIds, type ProtectedEditVolume } from "./protectedVolumes.ts";

const ground = () => 10;
const ids = (min: ProtectedEditVolume["min"], max: ProtectedEditVolume["max"]) =>
  protectedVolumeIds("waste", { min, max }, ground);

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
