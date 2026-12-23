import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { BufferGeometry } from "three";
import { Colliders } from "./collide.ts";
import { unpackMarket } from "./hearthfen-market.ts";
import { HOOKS_MESH, PAIL_MESH, WELL_MESH, YARD_MESH } from "./hearthfen-well-meshes.ts";
import { WELL, buildWellYard } from "./hearthfen-well.ts";

function build() {
  const keys: string[] = [];
  const ctx = { batch: { add: (k: string) => void keys.push(k) }, M: {}, col: new Colliders(), h: () => 0, glows: [], smoke: [], fires: [], lamps: [] };
  return { keys, ctx, yard: buildWellYard(ctx as never) };
}
const tris = (g: BufferGeometry) => g.getAttribute("position").count / 3;
const free = (col: Colliders, x: number, z: number, r = 0.4) => { const p = col.resolve(x, z, r); return Math.hypot(p.x - x, p.z - z) < 1e-6; };
const nearWell = (x: number, z: number) => Math.hypot(x - WELL.x, z - WELL.z) < 1.7;
const villagers = readFileSync(new URL("../play/npcs.ts", import.meta.url), "utf8").split("export const VOSS_NPCS")[0]
  .split(/\n {4}id: |\{\n {4}id: /).slice(1)
  .map((block) => ({
    stops: [...block.matchAll(/\{ x: (-?[\d.]+), z: (-?[\d.]+), wait/g)].map((m) => [+m[1], +m[2]]),
    night: [...block.matchAll(/night: \{ x: (-?[\d.]+), z: (-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]),
  }));

describe("Hearthfen well", () => {
  it("joins batches the village already draws, with one lantern", () => {
    const { keys, ctx } = build();
    assert.deepEqual([...new Set(keys)].sort(), ["flat", "shingle", "stone", "window"]);
    assert.equal(ctx.lamps.length, 1);
  });

  it("stays small, smaller on Low, stands on the ground and is painted", () => {
    const hung = [PAIL_MESH, HOOKS_MESH, HOOKS_MESH].map((m) => [tris(unpackMarket(m)), tris(unpackMarket(m, true))]);
    let full = hung.reduce((n, [f]) => n + f, 0), low = hung.reduce((n, [, l]) => n + l, 0);
    for (const m of [WELL_MESH, YARD_MESH]) {
      const g = unpackMarket(m);
      full += tris(g); low += tris(unpackMarket(m, true));
      g.computeBoundingBox();
      assert.ok(Math.abs(g.boundingBox!.min.y) < 0.12);
      for (const v of g.getAttribute("color").array) assert.ok(v >= 0 && v <= 1);
      for (const v of g.getAttribute("normal").array) assert.ok(Number.isFinite(v));
    }
    assert.ok(full <= 1200 && low <= 950 && low < full, `${full} / ${low}`);
  });

  it("keeps the road, every villager's stop and the way between stops clear", () => {
    const { ctx } = build();
    for (let z = -26; z < 4; z += 0.5) assert.ok(free(ctx.col, 1.4, z, 0.8), `road at ${z}`);
    assert.ok(villagers.length >= 10 && villagers.flatMap((v) => v.stops).length > 20);
    for (const { stops, night } of villagers) {
      const legs = stops.flatMap((a, i) => [stops[(i + 1) % stops.length], ...night].map((b) => [a, b]));
      for (const [a, b] of legs) for (let k = 0; k <= 60; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / 60, z = a[1] + ((b[1] - a[1]) * k) / 60;
        // the well itself always stood on some of these lines; only what is new here must keep off them
        assert.ok(nearWell(x, z) || free(ctx.col, x, z), `${a} to ${b} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
  });

  it("leaves the villager at the well's east side clear of the posts and the crank", () => {
    const [hx, hz] = [-2.6 - WELL.x, -6.2 - WELL.z];
    for (const along of [-1, 1, 1.42]) assert.ok(Math.hypot(Math.cos(WELL.yaw) * along - hx, -Math.sin(WELL.yaw) * along - hz) > 0.6);
  });

  it("lets a player walk all the way round, and out to the road", () => {
    const { ctx, yard } = build();
    for (let a = 0; a < 6.28; a += 0.05) {
      const dz = Math.sin(a) * 1.6, dx = Math.cos(a) * 1.6;
      assert.ok(free(ctx.col, WELL.x + dx, WELL.z + dz), `${a.toFixed(2)} round the well`);
    }
    for (let x = -7.6; x < 1.4; x += 0.2) assert.ok(free(ctx.col, x, -10.4), `home to the road at ${x.toFixed(1)}`);
    assert.ok(yard.covers(WELL.x, WELL.z - 1.6) && !yard.covers(1.4, -6));
  });
});
