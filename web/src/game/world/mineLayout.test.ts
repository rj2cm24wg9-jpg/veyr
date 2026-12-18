import test from "node:test";
import assert from "node:assert/strict";
import { FINDS } from "../data/explore.ts";
import { SEAMS } from "../data/mining.ts";
import { ZONES } from "../data/zones.ts";
import { vault, wallDistanceField } from "./caveField.ts";
import { CHAMBERS, HOLLOW, LAKE, LAKE_LEVEL, mineFloor, mineHeadroom, mineInside, mineRegion, mineRock, mineWater } from "./mineLayout.ts";

const B = ZONES.mine.bounds;
const STEP = 0.25;

/** every cell you can walk to from the adit */
function reachable() {
  const nx = Math.round((B.maxX - B.minX) / STEP) + 1, nz = Math.round((B.maxZ - B.minZ) / STEP) + 1;
  const seen = new Uint8Array(nx * nz);
  const cell = (x: number, z: number) => Math.round((z - B.minZ) / STEP) * nx + Math.round((x - B.minX) / STEP);
  const queue = [cell(0, 4)];
  seen[queue[0]] = 1;
  while (queue.length) {
    const k = queue.pop()!, i = k % nx, j = (k - i) / nx;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= nx || b >= nz || seen[b * nx + a]) continue;
      if (!mineInside(B.minX + a * STEP, B.minZ + b * STEP)) continue;
      seen[b * nx + a] = 1;
      queue.push(b * nx + a);
    }
  }
  return (x: number, z: number) => seen[cell(x, z)] === 1;
}

test("mine: everything the shared data puts underground can be walked to", () => {
  const can = reachable();
  for (const s of SEAMS.filter((s) => s.zone === "mine")) assert.ok(can(s.x, s.z), `seam ${s.ore} at ${s.x.toFixed(1)},${s.z}`);
  for (const f of FINDS.filter((f) => f.zone === "mine")) assert.ok(can(f.x, f.z), `find ${f.id}`);
  for (const c of CHAMBERS) assert.ok(can(c.x, c.z), c.name);
  for (const [x, z] of [[0, 1.5], [0, 4], [-7, 27], [7, 45], [5, 80]]) assert.ok(can(x, z), `spawn or portal at ${x},${z}`);
});

test("mine: the lake and the hollow are reached on foot and stay inside the zone", () => {
  const can = reachable();
  assert.ok(can(LAKE.x, LAKE.z), "lake");
  assert.ok(can(HOLLOW.x, HOLLOW.z), "hollow");
  for (let x = B.minX - 3; x <= B.maxX + 3; x += STEP) for (let z = B.minZ - 3; z <= B.maxZ + 3; z += STEP) {
    if (mineInside(x, z)) assert.ok(x > B.minX && x < B.maxX && z >= B.minZ && z <= B.maxZ, `walkable outside the zone at ${x},${z}`);
  }
  assert.equal(mineRegion(LAKE.x, LAKE.z), "lake");
  assert.equal(mineRegion(HOLLOW.x, HOLLOW.z), "hollow");
  assert.equal(mineRegion(0, 10), "mouth");
});

test("mine: the lake is shallow, level, and dry where you arrive", () => {
  assert.ok(mineWater(LAKE.x, LAKE.z) === 1, "the middle is wet");
  assert.ok(LAKE_LEVEL - mineFloor(LAKE.x, LAKE.z) < 0.6, "never deep enough to need swimming");
  assert.equal(mineWater(6.2, 66), 0, "the squeeze opens on a dry shore");
  assert.equal(mineWater(0, 40), 0);
  for (let z = 0; z <= 87; z += 0.5) assert.ok(Math.abs(mineFloor(0, z + 0.5) - mineFloor(0, z)) < 0.1, "no step in the tunnel floor");
});

test("mine: chambers vault higher than the tunnel and the hollow stays close", () => {
  assert.ok(mineHeadroom(-6, 64) > 8);
  assert.ok(mineHeadroom(LAKE.x, LAKE.z) > 6.5);
  assert.ok(mineHeadroom(HOLLOW.x, HOLLOW.z) < 4);
  assert.ok(Math.abs(mineHeadroom(2, 36) - 5.4) < 0.2);
});

test("cave field: distance is positive inside, negative in rock, and about right", () => {
  const n = 41, step = 0.5, c = 10, r = 6;
  const d = wallDistanceField(n, n, step, (i, j) => Math.hypot(i * step - c, j * step - c) < r);
  const at = (x: number, z: number) => d[Math.round(z / step) * n + Math.round(x / step)];
  assert.ok(Math.abs(at(c, c) - r) < 0.8, `centre ${at(c, c)}`);
  assert.ok(at(c + 3, c) > 2 && at(c + 3, c) < 4);
  assert.ok(at(c + 8, c) < -1 && at(c + 8, c) > -3);
  assert.ok(at(0, 0) < -6);
});

test("cave vault: walls close at the mask edge and the roof flattens under its cap", () => {
  assert.ok(vault(-1.2, 6) < 0, "the roof is below the floor a stride into the rock");
  assert.ok(vault(0, 6) > 1.5 && vault(0, 6) < 2);
  assert.ok(vault(0.8, 4.4) > 2.2 && vault(0.8, 4.4) < 3.4, "a squeeze is stooping height");
  assert.ok(vault(6, 6) > 5.5 && vault(6, 6) <= 6);
  for (let d = -2; d < 8; d += 0.25) assert.ok(vault(d + 0.25, 7) > vault(d, 7), "rises all the way in");
});

test("rock colour is defined everywhere the cave shell samples it, padding included", () => {
  // buildCaveShell samples 3 m past the bounds; z < 0 there once threw and the zone never built
  for (let z = B.minZ - 4; z <= B.maxZ + 4; z += 0.5) for (let x = B.minX - 4; x <= B.maxX + 4; x += 0.5) {
    const c = mineRock(x, z);
    assert.ok(Number.isFinite(c.r) && Number.isFinite(c.g) && Number.isFinite(c.b), `rock at ${x}, ${z}`);
  }
});
