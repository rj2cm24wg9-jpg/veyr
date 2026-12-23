import assert from "node:assert/strict";
import { test } from "node:test";
import { Excavation, type Block } from "./excavation.ts";
import { STARTER_PATCH, starterProtection } from "./excavationProtection.ts";
import { POCKETS } from "./excavationOre.ts";
import { listen, oreHidden, pocketFound, reading, readingText, readStakes, stakeIssue } from "./prospect.ts";

const flat = () => 0;
const ground = (...cuts: Block[]) => { const f = new Excavation(flat, STARTER_PATCH, starterProtection(flat)); f.restore(cuts); return f; };
const open = (...cuts: Block[]) => { const f = new Excavation(flat, STARTER_PATCH, () => false); f.restore(cuts); return f; };
const [COPPER, TIN, COAL] = ["copper", "tin", "coal"].map((o) => POCKETS.findIndex((p) => p.ore === o));

test("a stake answers for buried ore only: the copper in plain sight is not news", () => {
  const f = ground();
  assert.ok(pocketFound(f, COPPER));
  assert.ok(!pocketFound(f, TIN) && !pocketFound(f, COAL));
  assert.equal(listen(f, -69, 17, 3), COAL, "standing on the copper, the coal beyond answers");
  assert.equal(listen(f, -65, 25, 3), TIN);
});

test("the answer is a quarter and near or far, never an ore, a depth or a distance", () => {
  const at = (x: number, z: number, pocket: number) => reading({ x, z, pocket });
  assert.deepEqual(at(-69, 21, COAL), { bearing: "below", near: true });
  assert.deepEqual(at(-69, 14, COAL), { bearing: "north", near: true });
  assert.deepEqual(at(-63, 21, COAL), { bearing: "west", near: true });
  assert.deepEqual(at(-75, 25, TIN), { bearing: "east", near: false });
  assert.deepEqual(at(-65, 27.5, TIN), { bearing: "south", near: true });
  assert.equal(at(-69, 21, -1), null);
  assert.equal(readingText(at(-75, 25, TIN)), "ore east, far");
  assert.equal(readingText(null), "no answer");
});

test("a weak pick, guarded ground and found ore all sound like empty ground", () => {
  assert.equal(listen(open(), -69, 21, 2), TIN, "coal is not told to a tier 2 pick; the tin beyond it is");
  assert.equal(listen(open(), -69, 21, 1), -1);
  assert.equal(listen(open(), -75.5, 21, 3), COAL);
  assert.notEqual(listen(ground(), -75.5, 21, 3), COAL, "the climb-out landing lies between");
  const wall = new Excavation(flat, STARTER_PATCH, () => true);
  assert.equal(listen(wall, -69, 21, 3), -1);
  const dug = open([-35, 10, 0], [-35, 10, 1], [-35, 10, 2], [-34, 12, 0], [-34, 12, 1]);
  assert.ok(pocketFound(dug, COAL) && pocketFound(dug, TIN));
  assert.ok(!oreHidden(dug));
  assert.equal(listen(dug, -69, 21, 3), -1);
});

test("three stakes, apart, inside the cut and off protected ground; a save is read back by the same rules", () => {
  const f = ground();
  const s = (x: number, z: number) => ({ x, z, pocket: -1 });
  assert.equal(stakeIssue(f, [], -69, 21), null);
  assert.match(stakeIssue(f, [], -77, 21)!, /ends here/);
  assert.match(stakeIssue(f, [], NaN, 21)!, /ends here/);
  assert.match(stakeIssue(f, [], -73, 21)!, /protected/);
  assert.match(stakeIssue(f, [s(-69, 20)], -69, 21)!, /Too close/);
  assert.match(stakeIssue(f, [s(-69, 14), s(-69, 17), s(-65, 17)], -69, 21)!, /All 3/);
  assert.deepEqual(readStakes(f, [[-69, 21, COAL], [-69, 21.2, COAL], [-73, 21, 0], "x", [1, 2], [-65, 17, 99], [-69, 14, 0], [-65, 25, 0]]),
    [{ x: -69, z: 21, pocket: COAL }, s(-65, 17), { x: -69, z: 14, pocket: 0 }]);
  assert.deepEqual(readStakes(f, null), []);
});
