import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Matrix4, type BufferGeometry } from "three";
import { Colliders } from "./collide.ts";
import { MARKET, buildMarket } from "./hearthfen-market.ts";
import { paving } from "./hearthfen-paving.ts";
import { WELL } from "./hearthfen-well.ts";

const h = (x: number, z: number) => 0.2 * Math.sin(x) + 0.1 * z;
const lay = () => {
  const made: [string, BufferGeometry][] = [], col = new Colliders();
  const ctx = { batch: { add: (k: string, _m: unknown, g: BufferGeometry) => void made.push([k, g]) }, M: {}, h, col };
  const flags = paving(ctx as never, [{ m: new Matrix4().makeRotationY(0.7).setPosition(5, 9, -3), x: 0.5, z: 1, long: 5, wide: 2, seed: 4, sunk: 0.4 }]);
  return { made, col, flags };
};

describe("the market's old paving", () => {
  it("is one small sheet of stones in the village's own batch, with nothing to bump into", () => {
    const { made, col, flags } = lay();
    assert.deepEqual(made.map(([k]) => k), ["flat"]);
    assert.ok(flags.spots.length >= 14 && made[0][1].getAttribute("position").count / 3 <= flags.spots.length * 5);
    for (const s of flags.spots) assert.equal(col.hit(s.x, s.z, 0.4), false);
  });
  it("lies on the ground wherever the ground goes, facing up", () => {
    const p = lay().made[0][1].getAttribute("position");
    for (let i = 0; i < p.count; i++) assert.ok(Math.abs(p.getY(i) - h(p.getX(i), p.getZ(i)) - 0.028) < 1e-4);
    for (let i = 0; i < p.count; i += 3) {
      const [a, b, c] = [i, i + 1, i + 2].map((k) => [p.getX(k), p.getZ(k)]);
      assert.ok((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0, "wound to be seen from above");
    }
  });
  it("is the same for every player", () => {
    assert.deepEqual(lay().made[0][1].getAttribute("position").array, lay().made[0][1].getAttribute("position").array);
  });
  it("joins the stall to the well and keeps grass off the stones", () => {
    const ctx = { batch: { add() {} }, M: {}, col: new Colliders(), h: () => 0, glows: [], smoke: [], fires: [], lamps: [] };
    const { covers } = buildMarket(ctx as never);
    let met = 0;
    const from = { x: MARKET.stall.x - 2, z: MARKET.stall.z + 0.3 }, to = { x: WELL.x + 2, z: WELL.z + 0.4 };
    for (let k = 0; k <= 40; k++) if ([-0.4, 0, 0.4].some((d) => covers(from.x + ((to.x - from.x) * k) / 40, from.z + ((to.z - from.z) * k) / 40 + d))) met++;
    assert.ok(met >= 34, `${met} of 41`);
    assert.equal(covers(1, 8), false);
  });
});
