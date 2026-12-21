import test from "node:test";
import assert from "node:assert/strict";
import { Excavation } from "../world/excavation.ts";
import { footprint, planEarth, type Intent, type Site } from "./earthworks.ts";

const site = (): Site => ({
  field: new Excavation(() => 0, { minX: -10, maxX: 10, minZ: -10, maxZ: 10 }, () => false),
  pick: true, stones: 1, room: 10, earth: { soil: 0, stoneCells: [], revision: 0 }, check: () => null,
});
function apply(s: Site, a: Intent) {
  const p = planEarth(s, a);
  if (typeof p === "string") throw new Error(p);
  s.field.restore(p.removed);
  s.earth = p.earth;
  s.stones += p.stoneDelta;
}
const cells = [[0, 0], [1, 0]];
const terrace = { work: "Terrace", cells, fill: "Soil" } as const;
test("turns rotate the second cell, terrace and flatten conserve spoil", () => {
  const s = site();
  assert.deepEqual([0,1,2,3].map(t => footprint(1, -1, 0, "Terrace", t)[1]), [[1,0],[0,1],[-1,0],[0,-1]]);
  apply(s, terrace);
  assert.equal(s.earth.soil, 1);
  assert.deepEqual(s.field.snapshot(), [[1,0,0]]);
  assert.equal(typeof planEarth(s, terrace), "string");
  apply(s, { ...terrace, work: "Flatten" });
  assert.equal(s.earth.soil, 0);
  assert.deepEqual(s.field.snapshot(), []);
});
test("stone refills only the deepest open layer and is recovered as stone exactly once", () => {
  const s = site();
  apply(s, { cut: [0,0,0] });
  apply(s, { cut: [0,0,1] });
  const fill: Intent = { work: "Backfill", fill: "Stone", cells: [[0,0]] };
  apply(s, fill);
  assert.equal(s.stones, 0);
  assert.deepEqual(s.field.snapshot(), [[0,0,0]]);
  assert.equal(typeof planEarth(s, fill), "string");
  apply(s, { cut: [0,0,1] });
  assert.equal(s.stones, 1);
  assert.equal(s.earth.soil, 2);
  assert.equal(typeof planEarth(s, { cut: [0,0,1] }), "string");
});
test("a blocked last layer rejects an entire batch and tunnels are never filled", () => {
  const s = site();
  s.field.restore([[0,0,0],[0,0,1]]);
  s.check = ([x,,k]) => x === 1 && k === 1 ? "occupied" : null;
  assert.equal(planEarth(s, terrace), "occupied");
  assert.equal(s.earth.soil, 0);
  assert.deepEqual(s.field.snapshot(), [[0,0,0],[0,0,1]]);
  s.field.restore([[0,0,1]]);
  assert.match(String(planEarth(s, terrace)), /tunnel/);
  s.check = () => "protected";
  assert.equal(planEarth(s, terrace), "protected");
});
