import test from "node:test";
import assert from "node:assert/strict";
import { pineCards, treeGeo } from "../engine/kit.ts";
import { setLowTierModels } from "../engine/lowTier.ts";
import { NODE_DEFS } from "../data/world.ts";
import { isPine } from "./pine.ts";

test("pines: the young wood round Hearthfen, and nothing else, is pine", () => {
  const pines = NODE_DEFS.filter((d) => d.kind === "wood" && isPine(d));
  assert.deepEqual(pines.map((d) => d.id), ["wood_0", "wood_1", "wood_2", "wood_3", "wood_4"]);
  assert.ok(pines.every((d) => d.zone === "over" && d.item === "mat_wood"));
});

test("pines: the same cards make a crown that narrows to a point and leaves the paint on the trunk in view, on every tier", () => {
  try {
    for (const low of [true, false]) {
      setLowTierModels(() => low);
      const { whole, trunk } = treeGeo("young", 47), wood = trunk.getAttribute("position").count, p = pineCards(whole, wood);
      assert.equal(p.count, whole.getAttribute("position").count, "a place for every corner, and no new ones");
      const widest = [0, 0, 0];
      for (let i = 0; i < p.count; i++) {
        if (i < wood) { assert.equal(p.getW(i), 0, "wood is left as it is"); continue; }
        const y = p.getY(i);
        assert.ok(p.getW(i) === 1 && y > 1.95 && y < 8.2, `card at ${y}`);
        const band = Math.min(2, Math.floor((y - 1.95) / 2));
        widest[band] = Math.max(widest[band], Math.hypot(p.getX(i), p.getZ(i)));
      }
      assert.ok(widest[0] > widest[1] && widest[1] > widest[2] && widest[2] > 0, String(widest));
      const index = whole.index!;
      for (let i = 0; i < index.count; i += 3) { // no card is folded flat to nothing
        if (index.getX(i) < wood) continue;
        const [a, b, c] = [0, 1, 2].map((k) => index.getX(i + k)).map((k) => [p.getX(k), p.getY(k), p.getZ(k)]);
        const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
        assert.ok(Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) > 0.01);
      }
    }
  } finally { setLowTierModels(() => false); }
});
