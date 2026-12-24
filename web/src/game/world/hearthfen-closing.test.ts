import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Matrix4, Vector3, type BufferAttribute } from "three";
import { Colliders } from "./collide.ts";
import { Closing, LONG, OPEN, ROLL, SHUT, buildClosing } from "./hearthfen-closing.ts";
import { MARKET, buildMarket, frame, unpackMarket } from "./hearthfen-market.ts";
import { AWNING_MESH, CRATES_MESH, GOODS_MESH, SHUTTERS_MESH } from "./hearthfen-market-meshes.ts";
import { COVER_MESH } from "./hearthfen-supper-meshes.ts";

const ORDER = [AWNING_MESH, COVER_MESH, GOODS_MESH, SHUTTERS_MESH, CRATES_MESH];
const stand = (at: number, low = false) => {
  const c = new Closing();
  c.at = at;
  const made = buildClosing((m) => unpackMarket(m, low), [0.5, 0.5], [0.1, 0.2, 0.3, 0.4], { stall: new Matrix4(), supper: new Matrix4() }, c);
  const all = [...made.geo.getAttribute("position").array], out: number[][] = [];
  for (const m of ORDER) out.push(all.splice(0, unpackMarket(m, low).getAttribute("position").count * 3));
  const [awning, cover, goods, shutters, crates] = out;
  return { made, awning, cover, goods, shutters, crates };
};
const span = (p: number[], axis: number) => { const v = p.filter((_, i) => i % 3 === axis); return [Math.min(...v), Math.max(...v)]; };
const run = (c: Closing, seconds: number, night: number) => { let moved = 0; for (let t = 0; t < seconds; t += 0.05) moved += +c.step(0.05, night); return moved; };

describe("the market's evening", () => {
  it("shuts at dusk, stays shut all night, and opens in the morning", () => {
    const c = new Closing();
    run(c, 1, 0);
    assert.equal(c.at, 0);
    run(c, LONG / 2, SHUT + 0.02);
    assert.ok(c.at > 5 && c.at < LONG);
    run(c, LONG, 1);
    assert.equal(c.at, LONG);
    assert.equal(run(c, 5, 0.13), 0, "nothing moves, so nothing is sent to the card");
    run(c, LONG + 1, OPEN - 0.02);
    assert.equal(c.at, 0);
  });
  it("is already done for whoever arrives by night, or comes back to it", () => {
    const c = new Closing();
    c.step(0.05, 0.9);
    assert.equal(c.at, LONG);
    c.step(0.05, 0, true);
    assert.equal(c.at, 0);
  });
  it("by day leaves every piece exactly where it was modelled", () => {
    const s = stand(0);
    ORDER.forEach((m, i) => {
      const was = unpackMarket(m).getAttribute("position").array, now = [s.awning, s.cover, s.goods, s.shutters, s.crates][i];
      was.forEach((v, k) => assert.ok(Math.abs(v - now[k]) < 1e-5));
    });
  });
  it("by night hides the stock, gathers the awnings and puts the shutters up", () => {
    const s = stand(LONG);
    assert.ok(span(s.goods, 1)[1] < 0.9 && span(s.goods, 0)[0] > -1.5 && span(s.goods, 0)[1] < 1.5, "inside the counter");
    assert.ok(span(s.goods, 2)[0] > 0.05 && span(s.goods, 2)[1] < 1.05, "inside the counter");
    for (const [p, back] of [[s.awning, -1.08], [s.cover, -1.5]] as const) {
      const [a, b] = span(p, 2);
      assert.ok(a > back - 0.02 && b - a < 0.35, `${a}..${b}`);
      assert.ok(span(p, 1)[0] > 2.1);
    }
    const [low, high] = span(s.shutters, 1);
    assert.ok(low > 0.88 && low < 0.95 && high > 2.1 && high < 2.2, `${low}..${high}, from the counter to the bar`);
    assert.ok(span(s.shutters, 2)[1] < 0.84, "behind the lanterns, not over them");
  });
  it("leaves the doves a roll of cloth to roost on", () => {
    const { awning } = stand(LONG);
    let near = 9;
    for (let i = 0; i < awning.length; i += 3) near = Math.min(near, Math.abs(awning[i + 1] - ROLL.y) + Math.abs(awning[i + 2] - ROLL.z));
    assert.ok(near < 0.02 && ROLL.y > 2.6);
  });
  it("stacks the small crate and the keg on the two that stay", () => {
    const day = stand(0).crates, night = stand(LONG).crates;
    assert.ok(span(day, 0)[1] > 2.75 && span(day, 1)[1] < 0.55);
    assert.ok(span(night, 0)[1] < 2.36 && span(night, 1)[1] > 0.95 && span(night, 1)[1] < 1.05);
    let still = 0;
    for (let i = 0; i < day.length; i += 9) still += +day.slice(i, i + 9).every((v, k) => Math.abs(v - night[i + k]) < 1e-5);
    assert.equal(still, 20, "both standing crates whole, and nothing else");
  });
  it("never jumps, tears or leaves a bad number on the way", () => {
    let was = stand(0).made.geo.getAttribute("position").array;
    for (let t = 0.05; t <= LONG; t += 0.05) {
      const { geo } = stand(t).made, now = geo.getAttribute("position").array;
      now.forEach((v, i) => assert.ok(Number.isFinite(v) && Math.abs(v - was[i]) < 0.12, `${t}`));
      for (const v of geo.getAttribute("normal").array) assert.ok(Number.isFinite(v));
      was = now;
    }
  });
  it("darkens the gathered cloth, and gives the daylight colours back", () => {
    const sum = (t: number) => [...stand(t).made.geo.getAttribute("color").array].slice(0, 900).reduce((n, v) => n + v, 0);
    assert.ok(sum(LONG) < sum(0) * 0.6);
  });
  it("writes only its own corners", () => {
    const { made } = stand(4), wide = made.geo.clone().getAttribute("position") as BufferAttribute;
    assert.equal(made.corners, wide.count);
    made.pose(wide, made.geo.getAttribute("normal") as BufferAttribute, made.geo.getAttribute("color") as BufferAttribute, 0);
    assert.deepEqual(wide.updateRanges, [{ start: 0, count: made.corners * 3 }]);
  });
  it("keeps clear of the road, every villager's walk", () => {
    const col = new Colliders(), ctx = { batch: { add() {} }, M: {}, col, h: () => 0, glows: [], smoke: [], fires: [], lamps: [] };
    buildMarket(ctx as never);
    const free = (x: number, z: number, r = 0.4) => { const p = col.resolve(x, z, r); return Math.hypot(p.x - x, p.z - z) < 1e-6; };
    const stall = frame(ctx as never, MARKET.stall), beside = new Vector3(2.55, 0, 0.55).applyMatrix4(stall);
    assert.ok(!free(beside.x, beside.z, 0.1));
    const text = readFileSync(new URL("../play/npcs.ts", import.meta.url), "utf8").split("export const VOSS_NPCS")[0];
    for (const block of text.split(/\n {4}id: |\{\n {4}id: /).slice(1)) {
      const all = (re: RegExp) => [...block.matchAll(re)].map((m) => [+m[1], +m[2]]);
      const stops = all(/\{ x: (-?[\d.]+), z: (-?[\d.]+), wait/g), night = all(/night: \{ x: (-?[\d.]+), z: (-?[\d.]+)/g);
      for (const [a, b] of stops.flatMap((a, i) => [stops[(i + 1) % stops.length], ...night].map((b) => [a, b])))
        for (let k = 0; k <= 80; k++) {
          const p = new Vector3(a[0] + ((b[0] - a[0]) * k) / 80, 0, a[1] + ((b[1] - a[1]) * k) / 80);
          for (const [x, z] of [[1.95, 0.2], [1.98, 0.95], [2.55, 0.55], [2.62, -0.08]]) {
            const at = new Vector3(x, 0, z).applyMatrix4(stall);
            assert.ok(p.distanceTo(at) > 0.7, `${block.slice(0, 12)} from ${a} to ${b}`);
          }
        }
    }
  });
});
