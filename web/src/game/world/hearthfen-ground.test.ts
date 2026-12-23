import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Matrix4, type BufferGeometry } from "three";
import { trodden } from "./hearthfen-ground.ts";

describe("worn earth", () => {
  const h = (x: number, z: number) => 0.2 * Math.sin(x) + 0.1 * z;
  const made: [string, BufferGeometry][] = [];
  const ctx = { batch: { add: (k: string, _m: unknown, g: BufferGeometry) => void made.push([k, g]) }, M: {}, h };
  trodden(ctx as never, new Matrix4().makeRotationY(0.7).setPosition(5, 9, -3), 0.5, 1, 2, 1.5, 4);
  const [key, g] = made[0], p = g.getAttribute("position"), n = g.getAttribute("normal");

  it("is one small patch in the village's own batch", () => {
    assert.deepEqual([made.length, key], [1, "flat"]);
    assert.ok(p.count / 3 <= 30);
  });

  it("lies just on the ground wherever the ground goes, facing up", () => {
    for (let i = 0; i < p.count; i++) {
      const up = p.getY(i) - h(p.getX(i), p.getZ(i));
      assert.ok(up > 0 && up < 0.03, `${up}`);
      assert.deepEqual([n.getX(i), n.getY(i), n.getZ(i)], [0, 1, 0]);
    }
    for (let i = 0; i < p.count; i += 3) {
      const [a, b, c] = [i, i + 1, i + 2].map((k) => [p.getX(k), p.getZ(k)]);
      assert.ok((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0, "wound to be seen from above");
    }
  });
});
