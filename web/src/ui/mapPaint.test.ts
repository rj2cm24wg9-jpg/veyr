import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mapPoint } from "./mapPaint.ts";
import { ZONES } from "../game/data/zones.ts";

test("mapPoint puts the zone centre at the canvas centre, north up and east right", () => {
  const size = { w: 400, h: 300, dpr: 2 };
  const b = ZONES.over.bounds;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  assert.deepEqual(mapPoint("over", size, cx, cz), [200, 150]);
  const north = mapPoint("over", size, cx, b.maxZ);
  const east = mapPoint("over", size, b.maxX, cz);
  assert.ok(north[1] < 150, "north edge draws above centre");
  assert.ok(east[0] > 200, "east edge draws right of centre");
  // the 24px margin is honoured on the limiting axis
  assert.ok(north[1] >= 24 - 1e-9 && east[0] <= 400 - 24 + 1e-9);
});

// fog() and paintMap() each walked size.w/size.h twice (grain/draw
// and terrain draw/frame); destructure w/h once in each. mapPoint
// and the terrain cache key keep their single reads.
test("map paint resolves size fields once in fog and paintMap", () => {
  const src = readFileSync(new URL("./mapPaint.ts", import.meta.url), "utf8");
  assert.equal(src.split("const { w, h } = size;").length - 1, 3, "w/h not destructured in terrain, fog and paintMap");
  assert.equal(src.split("size.w").length - 1, 2, "size.w still walked outside mapPoint/cache key");
  assert.equal(src.split("size.h").length - 1, 2, "size.h still walked outside mapPoint/cache key");
});
