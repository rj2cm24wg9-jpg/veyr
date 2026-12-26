import { test } from "node:test";
import assert from "node:assert/strict";
import { distToPolyline } from "../engine/noise.ts";
import { PATH_MAIN } from "./layout.ts";
import { onWaymark, setWaymark, WAYMARKS } from "./loop-mark-spot.ts";

test("the waymarks stand beside the north road, not on it, leading from Hearthfen to the castle", () => {
  for (const w of WAYMARKS) {
    const d = distToPolyline(w.x, w.z, PATH_MAIN);
    assert.ok(d > 2 && d < 5, `${w.x},${w.z} is ${d.toFixed(1)} m from the road`);
  }
  WAYMARKS.reduce((a, b) => { assert.ok(b.z > a.z && b.z - a.z <= 45, "the next one is further north and not too far"); return b; });
});

test("a world built later still hears whether the castle is being looked for", () => {
  setWaymark(true);
  const heard: boolean[] = [];
  onWaymark((v) => heard.push(v));
  setWaymark(true); setWaymark(false);
  assert.deepEqual(heard, [true, false]);
});
