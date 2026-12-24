import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Vector3 } from "three";
import { Colliders } from "./collide.ts";
import { buildMarket, frame, unpackMarket } from "./hearthfen-market.ts";
import { RAIL_MESH, SUPPER_MESH } from "./hearthfen-supper-meshes.ts";
import { RAIL, SUPPER, buildSupper } from "./hearthfen-supper.ts";

function build() {
  const keys: string[] = [];
  const ctx = { batch: { add: (k: string) => void keys.push(k) }, M: {}, col: new Colliders(), h: () => 0, glows: [], smoke: [], fires: [], lamps: [] };
  const made = buildSupper(ctx as never), own = [...keys];
  buildMarket(ctx as never);                                    // the neighbours it has to leave room beside
  return { keys: own, ctx, made };
}
const free = (col: Colliders, x: number, z: number, r = 0.4) => { const p = col.resolve(x, z, r); return Math.hypot(p.x - x, p.z - z) < 1e-6; };
const out = (s: typeof SUPPER | typeof RAIL, x: number, z: number) => new Vector3(x, 0, z).applyMatrix4(frame({ h: () => 0 } as never, s));
const villagers = readFileSync(new URL("../play/npcs.ts", import.meta.url), "utf8").split("export const VOSS_NPCS")[0]
  .split(/\n {4}id: |\{\n {4}id: /).slice(1)
  .map((block) => ({
    stops: [...block.matchAll(/\{ x: (-?[\d.]+), z: (-?[\d.]+), wait/g)].map((m) => [+m[1], +m[2]]),
    night: [...block.matchAll(/night: \{ x: (-?[\d.]+), z: (-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]),
  }));

describe("the supper table and the hitching rail", () => {
  it("joins batches the village already draws, and lights no fire", () => {
    const { keys, ctx } = build();
    assert.deepEqual([...new Set(keys)].sort(), ["flat", "window"]);
    assert.equal(ctx.fires.length + ctx.smoke.length, 0);
  });

  it("stays small, smaller on Low, stands on the ground and is painted", () => {
    const n = [SUPPER_MESH, RAIL_MESH].map((m) => [false, true].map((low) => unpackMarket(m, low).getAttribute("position").count / 3));
    const full = n[0][0] + n[1][0], less = n[0][1] + n[1][1];
    assert.ok(full <= 1150 && less <= 900 && less < full, `${full} / ${less}`);
    for (const m of [SUPPER_MESH, RAIL_MESH]) {
      const g = unpackMarket(m);
      g.computeBoundingBox();
      assert.ok(Math.abs(g.boundingBox!.min.y) < 0.1);
      for (const v of g.getAttribute("color").array) assert.ok(v >= 0 && v <= 1);
      for (const v of g.getAttribute("normal").array) assert.ok(Number.isFinite(v));
    }
  });

  it("keeps the road, every villager's stop and the way between stops clear", () => {
    const { ctx } = build(), alone = new Colliders();
    buildSupper({ ...ctx, col: alone } as never);
    for (let z = -26; z < 4; z += 0.5) assert.ok(free(alone, 1.4, z, 1.6), `road at ${z}`);
    assert.ok(villagers.length >= 10 && villagers.flatMap((v) => v.stops).length > 20);
    for (const { stops, night } of villagers) {
      for (const [a, b] of stops.flatMap((a, i) => [stops[(i + 1) % stops.length], ...night].map((b) => [a, b])))
        for (let k = 0; k <= 80; k++) {
          const x = a[0] + ((b[0] - a[0]) * k) / 80, z = a[1] + ((b[1] - a[1]) * k) / 80;
          assert.ok(free(alone, x, z), `${a} to ${b} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        }
    }
  });

  it("leaves a way right round both, and room to stand and read the noticeboard", () => {
    const { ctx } = build();
    const round = (s: typeof SUPPER | typeof RAIL, l: number, r: number, b: number, f: number) => {
      for (let k = 0; k <= 20; k++) {
        const u = l + ((r - l) * k) / 20, v = b + ((f - b) * k) / 20;
        for (const [x, z] of [[u, b], [u, f], [l, v], [r, v]]) { const p = out(s, x, z); assert.ok(free(ctx.col, p.x, p.z), `${x.toFixed(1)}, ${z.toFixed(1)}`); }
      }
    };
    round(SUPPER, -2.5, 3.4, -1.9, 1.9);
    round(RAIL, -2.1, 2.1, -0.7, 1.1);
    assert.ok(free(ctx.col, 3.7, -13.6) && free(ctx.col, 4.4, -13));
  });

  it("keeps grass off the ground it stands on, and only there", () => {
    const { made } = build();
    assert.ok(made.covers(SUPPER.x, SUPPER.z) && made.covers(RAIL.x, RAIL.z) && !made.covers(1.4, -14) && !made.covers(6.5, -15.6));
  });
});
