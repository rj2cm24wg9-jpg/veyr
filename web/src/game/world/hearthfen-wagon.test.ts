import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Vector3 } from "three";
import { Colliders } from "./collide.ts";
import { frame, unpackMarket } from "./hearthfen-market.ts";
import { WAGON_MESH } from "./hearthfen-wagon-meshes.ts";
import { WAGON, buildWagon } from "./hearthfen-wagon.ts";

function build() {
  const keys: string[] = [];
  const ctx = { batch: { add: (k: string) => void keys.push(k) }, M: {}, col: new Colliders(), h: () => 0, glows: [], smoke: [], fires: [], lamps: [] };
  return { keys, ctx, made: buildWagon(ctx as never) };
}
const free = (col: Colliders, x: number, z: number, r = 0.4) => { const p = col.resolve(x, z, r); return Math.hypot(p.x - x, p.z - z) < 1e-6; };
const out = (x: number, z: number) => new Vector3(x, 0, z).applyMatrix4(frame({ h: () => 0 } as never, WAGON));
const villagers = readFileSync(new URL("../play/npcs.ts", import.meta.url), "utf8").split("export const VOSS_NPCS")[0]
  .split(/\n {4}id: |\{\n {4}id: /).slice(1)
  .map((block) => ({
    stops: [...block.matchAll(/\{ x: (-?[\d.]+), z: (-?[\d.]+), wait/g)].map((m) => [+m[1], +m[2]]),
    night: [...block.matchAll(/night: \{ x: (-?[\d.]+), z: (-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]),
  }));

describe("the carter's wagon", () => {
  it("joins batches the village already draws, with one lantern", () => {
    const { keys, ctx } = build();
    assert.deepEqual([...new Set(keys)].sort(), ["flat", "window"]);
    assert.equal(ctx.lamps.length, 1);
  });

  it("stays small, smaller on Low, stands on the ground and is painted", () => {
    const g = unpackMarket(WAGON_MESH), full = g.getAttribute("position").count / 3, less = unpackMarket(WAGON_MESH, true).getAttribute("position").count / 3;
    assert.ok(full <= 1050 && less <= 850 && less < full, `${full} / ${less}`);
    g.computeBoundingBox();
    assert.ok(Math.abs(g.boundingBox!.min.y) < 0.1);
    for (const v of g.getAttribute("color").array) assert.ok(v >= 0 && v <= 1);
    for (const v of g.getAttribute("normal").array) assert.ok(Number.isFinite(v));
  });

  it("keeps the road, the way home, every villager's stop and the way between stops clear", () => {
    const { ctx } = build();
    for (let z = -27; z < -12; z += 0.5) assert.ok(free(ctx.col, 1.4, z, 1.8), `road at ${z}`);
    for (let k = 0; k <= 40; k++) assert.ok(free(ctx.col, 1.4 - (8.6 * k) / 40, -20 + (6 * k) / 40 + 5 * Math.sin((Math.PI * k) / 40)), `way home ${k}`);
    assert.ok(villagers.length >= 10 && villagers.flatMap((v) => v.stops).length > 20);
    for (const { stops, night } of villagers) {
      for (const [a, b] of stops.flatMap((a, i) => [stops[(i + 1) % stops.length], ...night].map((b) => [a, b])))
        for (let k = 0; k <= 80; k++) {
          const x = a[0] + ((b[0] - a[0]) * k) / 80, z = a[1] + ((b[1] - a[1]) * k) / 80;
          assert.ok(free(ctx.col, x, z), `${a} to ${b} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        }
    }
  });

  it("can be walked right round", () => {
    const { ctx } = build();
    for (let k = 0; k <= 40; k++) for (const [u, v] of [[-3.6 + (6.2 * k) / 40, -1.4], [-3.6 + (6.2 * k) / 40, 2.5], [-3.6, -1.4 + (3.9 * k) / 40], [2.6, -1.4 + (3.9 * k) / 40]]) {
      const p = out(u, v);
      assert.ok(free(ctx.col, p.x, p.z), `${u.toFixed(1)}, ${v.toFixed(1)}`);
    }
  });

  it("keeps grass off the ground it stands on, and only there", () => {
    const { made } = build();
    const goods = out(0.6, 1.4);
    assert.ok(made.covers(WAGON.x, WAGON.z) && made.covers(goods.x, goods.z) && !made.covers(1.4, -19) && !made.covers(-7.5, -15));
  });
});
