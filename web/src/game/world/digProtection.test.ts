import assert from "node:assert/strict";
import { test } from "node:test";
import { PLOT, pointInPlot } from "../systems/homestead.ts";
import { BOSSES } from "../data/bosses.ts";
import { PORTALS, SHRINES } from "../data/zones.ts";
import { landRefusal } from "./digProtection.ts";
import { BELL, BOUNDS, CASTLE_DOOR, PATH_CAMP, PATH_EAST, PATH_MAIN, PATH_SHRINE, SPAWN } from "./layout.ts";

const refuse = landRefusal({ height: () => 0, water: (x) => (x > 200 ? 1 : 0), plot: (x, z, p) => pointInPlot(x, z, p) });
const at = (x: number, z: number, j = -1) => refuse([Math.floor(x), j, Math.floor(z)]);

test("roads, the bell, the castle door, shrines, gates, boss grounds, water and the homestead are kept, down to their footing", () => {
  for (const path of [PATH_MAIN, PATH_EAST, PATH_CAMP, PATH_SHRINE]) for (const [x, z] of path) if (x < BOUNDS.maxX) for (const j of [-1, -5]) assert.ok(at(x, z, j), `road at ${x}, ${z}, ${j}`);
  const kept = [BELL, CASTLE_DOOR, SPAWN, ...SHRINES.filter((s) => s.zone === "over"), ...PORTALS.filter((p) => p.from === "over"), ...Object.values(BOSSES).filter((b) => b.zone === "over")];
  assert.ok(kept.length > 5);
  for (const s of kept) for (const j of [-1, -4]) assert.ok(at(s.x, s.z, j), JSON.stringify(s));
  assert.match(at(210, 0)!, /water/);
  assert.match(at(PLOT.x + 2, PLOT.z + 2)!, /homestead/);
});

test("nothing can be piled up on a road, and a deep tunnel may pass under it", () => {
  const [x, z] = PATH_MAIN[2];
  assert.ok(at(x, z, 0));
  assert.ok(at(x, z, 3));
  assert.equal(at(x, z, -14), null);
});

test("most of the wild country can be dug", () => {
  let open = 0, all = 0;
  for (let x = BOUNDS.minX + 8; x < 90; x += 5) for (let z = BOUNDS.minZ + 8; z < BOUNDS.maxZ - 8; z += 5) { all++; if (!at(x, z)) open++; }
  assert.ok(open / all > 0.55, `${(open / all * 100).toFixed(0)}% open`);
});
