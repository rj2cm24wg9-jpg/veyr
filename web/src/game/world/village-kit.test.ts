import assert from "node:assert/strict";
import { test } from "node:test";
import { bevelledBox } from "./village-kit.ts";

test("a bevelled door stands upright: its height is up, its thickness is front to back", () => {
  const g = bevelledBox(1.05, 1.95, 0.14, 0.06);
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const near = (got: number, want: number, side: string) => assert.ok(Math.abs(got - want) < 0.08, `${side} ${got.toFixed(3)}, wanted about ${want}`);
  near(max.x - min.x, 1.05, "width");
  near(max.y - min.y, 1.95, "height");
  near(max.z - min.z, 0.14, "depth");
});
