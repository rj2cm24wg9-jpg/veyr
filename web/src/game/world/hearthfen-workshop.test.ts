import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Colliders } from "./collide.ts";
import { frame, unpackMarket } from "./hearthfen-market.ts";
import { buildWell } from "./hearthfen-well.ts";
import { WORKSHOP_MESH } from "./hearthfen-workshop-meshes.ts";
import { WORKSHOP, buildWorkshop } from "./hearthfen-workshop.ts";
import { Vector3 } from "three";

function build(make: typeof buildWorkshop = buildWorkshop) {
  const keys: string[] = [];
  const ctx = { batch: { add: (k: string) => void keys.push(k) }, M: {}, col: new Colliders(), h: () => 0, glows: [], smoke: [], fires: [], lamps: [] };
  return { keys, ctx, made: make(ctx as never) };
}
const free = (col: Colliders, x: number, z: number, r = 0.4) => { const p = col.resolve(x, z, r); return Math.hypot(p.x - x, p.z - z) < 1e-6; };
const out = (x: number, z: number) => new Vector3(x, 0, z).applyMatrix4(frame({ h: () => 0 } as never, WORKSHOP));
const villagers = readFileSync(new URL("../play/npcs.ts", import.meta.url), "utf8").split("export const VOSS_NPCS")[0]
  .split(/\n {4}id: |\{\n {4}id: /).slice(1)
  .map((block) => ({
    stops: [...block.matchAll(/\{ x: (-?[\d.]+), z: (-?[\d.]+), wait/g)].map((m) => [+m[1], +m[2]]),
    night: [...block.matchAll(/night: \{ x: (-?[\d.]+), z: (-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]),
  }));

describe("Tanic's workshop", () => {
  it("joins batches the village already draws, with one lantern", () => {
    const { keys, ctx } = build();
    assert.deepEqual([...new Set(keys)].sort(), ["flat", "window"]);
    assert.equal(ctx.lamps.length, 1);
  });

  it("stays small, smaller on Low, stands on the ground and is painted", () => {
    const g = unpackMarket(WORKSHOP_MESH), low = unpackMarket(WORKSHOP_MESH, true);
    const full = g.getAttribute("position").count / 3, less = low.getAttribute("position").count / 3;
    assert.ok(full <= 950 && less <= 720 && less < full, `${full} / ${less}`);
    g.computeBoundingBox();
    assert.ok(Math.abs(g.boundingBox!.min.y) < 0.1);
    for (const v of g.getAttribute("color").array) assert.ok(v >= 0 && v <= 1);
    for (const v of g.getAttribute("normal").array) assert.ok(Number.isFinite(v));
  });

  it("keeps the door, every villager's stop and the way between stops clear", () => {
    const { ctx } = build();
    for (let z = 0.4; z < 4; z += 0.2) for (const x of [-0.6, 0, 0.6]) { const p = out(x, z); assert.ok(free(ctx.col, p.x, p.z), `door ${x}, ${z}`); }
    assert.ok(villagers.length >= 10 && villagers.flatMap((v) => v.stops).length > 20);
    for (const { stops, night } of villagers) {
      for (const [a, b] of stops.flatMap((a, i) => [stops[(i + 1) % stops.length], ...night].map((b) => [a, b])))
        for (let k = 0; k <= 80; k++) {
          const x = a[0] + ((b[0] - a[0]) * k) / 80, z = a[1] + ((b[1] - a[1]) * k) / 80;
          assert.ok(free(ctx.col, x, z), `${a} to ${b} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        }
    }
  });

  it("leaves nowhere a player can be pinned between the bench and the saw horses", () => {
    const { ctx } = build();
    for (let x = -3; x < 3; x += 0.2) { const p = out(x, 1.7); assert.ok(free(ctx.col, p.x, p.z), `along the front at ${x.toFixed(1)}`); }
    for (let x = -8; x < -1; x += 0.2) { const p = out(x, 3.4); assert.ok(free(ctx.col, p.x, p.z), `past the horses at ${x.toFixed(1)}`); }
  });

  it("is built with the well, the supper table and the wagon, and keeps grass off them", () => {
    const { made, ctx } = build(buildWell);
    assert.equal(ctx.lamps.length, 4);
    const bench = out(-2.5, 0.7), green = out(0, 5);
    assert.ok(made.covers(bench.x, bench.z) && made.covers(-3.6, -7.6) && !made.covers(green.x, green.z));
  });
});
