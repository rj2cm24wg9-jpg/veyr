import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type BufferAttribute } from "three";
import { Colliders } from "./collide.ts";
import { SHOPS } from "../data/shops.ts";
import { CLEAR, Flock, buildDoves } from "./hearthfen-doves.ts";
import { FEED, MARKET, PERCHES, buildMarket, unpackMarket } from "./hearthfen-market.ts";
import { AWNING_MESH, BOARD_MESH } from "./hearthfen-market-meshes.ts";

const FAR = { x: 2.5, z: -24 }, IN = { x: 2.4, z: -4.6 };
const make = () => new Flock(FEED.map(([x, z]) => ({ x, y: 0.1, z })), PERCHES.map(([, x, y, z]) => ({ x: x + 6, y, z: z - 5, yaw: 1 })), () => 0.1);
const run = (f: Flock, at: { x: number; z: number }, seconds: number, night = 0, each?: () => void) => { for (let t = 0; t < seconds; t += 1 / 30) { f.step(1 / 30, at, night); each?.(); } };
const doing = (f: Flock) => [...new Set(f.birds.map((b) => b.doing))].sort().join();

describe("the market's doves", () => {
  it("feed until someone walks in, go up one after another, and come back once left alone", () => {
    const f = make();
    run(f, FAR, 10);
    assert.equal(doing(f), "feed");
    const left = new Map<number, number>();
    let t = 0;
    run(f, IN, 5, 0, () => { t++; f.birds.forEach((b, i) => { if (b.doing !== "feed" && !left.has(i)) left.set(i, t); }); });
    assert.equal(doing(f), "perch");
    assert.ok(new Set(left.values()).size >= 4, "not all in one beat");
    assert.ok(Math.max(...left.values()) - Math.min(...left.values()) <= 20, "but all within a moment");
    run(f, { x: IN.x, z: IN.z - CLEAR + 0.5 }, 20);
    assert.equal(doing(f), "perch", "they wait while anyone is near");
    run(f, FAR, 20);
    assert.equal(doing(f), "feed");
    run(f, IN, 5);
    assert.equal(doing(f), "perch", "and it all happens again");
  });
  it("roost at dusk, stay for the night, and come down in the morning", () => {
    const f = make();
    run(f, FAR, 2);
    run(f, FAR, 12, 0.5);
    assert.equal(doing(f), "perch");
    run(f, FAR, 30, 1);
    assert.equal(doing(f), "perch");
    run(f, FAR, 20, 0);
    assert.equal(doing(f), "feed");
  });
  it("are already on their perches for whoever arrives by night or among them", () => {
    for (const [at, night] of [[FAR, 1], [IN, 0]] as const) { const f = make(); f.step(0.03, at, night); assert.equal(doing(f), "perch"); }
  });
  it("never jump, sink or stray", () => {
    const f = make();
    f.step(1 / 30, FAR, 0);
    let was = f.birds.map((b) => ({ ...b }));
    const watch = () => {
      f.birds.forEach((b, i) => {
        assert.ok(Math.hypot(b.x - was[i].x, b.y - was[i].y, b.z - was[i].z) < 0.45, `${b.doing} jumped`);
        assert.ok(b.y > 0.09 && b.y < 5 && [b.x, b.y, b.z, b.yaw, b.pitch, b.open, b.beat].every(Number.isFinite));
        if (b.doing === "feed") assert.ok(Math.hypot(b.x - b.home.x, b.z - b.home.z) < 0.5);
      });
      was = f.birds.map((b) => ({ ...b }));
    };
    for (const [at, s] of [[FAR, 20], [IN, 4], [FAR, 20]] as const) run(f, at, s, 0, watch);
  });
  it("feed clear of Corrin, his stall and anything solid", () => {
    const col = new Colliders();
    buildMarket({ batch: { add() {} }, M: {}, col, h: () => 0, glows: [], smoke: [], fires: [], lamps: [] } as never);
    const shop = SHOPS.find((s) => s.id === "hf_corrin")!;
    for (const [x, z] of FEED) {
      assert.equal(col.hit(x, z, 0.5), false, `${x}, ${z}`);
      assert.ok(Math.hypot(x - shop.x, z - shop.z) > 1.3 && Math.hypot(x - 4.8, z + 6.4) > 1.3, `${x}, ${z}`);
    }
  });
  it("perch on the awning and the ridge, not in or over them", () => {
    for (const [on, x, y, z] of PERCHES) {
      const p = unpackMarket(on === "stall" ? AWNING_MESH : BOARD_MESH, true).getAttribute("position").array;
      let top = -1;
      for (let i = 0; i < p.length; i += 9) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = p.slice(i, i + 9), d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
        if (Math.abs(d) > 1e-9 && u >= 0 && v >= 0 && u + v <= 1) top = Math.max(top, u * ay + v * by + (1 - u - v) * cy);
      }
      assert.ok(Math.abs(top - y) < 0.05, `${on} ${x}: ${y} on ${top}`);
    }
    assert.ok(MARKET.stall);
  });
  it("are few corners, written only into their own place in the sheet", () => {
    const f = make(), d = buildDoves((m) => unpackMarket(m), [0.5, 0.5], f), at = d.geo.getAttribute("position") as BufferAttribute;
    assert.ok(d.corners / 3 / f.birds.length <= 24);
    run(f, FAR, 1);
    const first = at.clone(), wide = d.geo.clone().getAttribute("position") as BufferAttribute;
    d.pose(wide, d.geo.getAttribute("normal") as BufferAttribute, 0);
    assert.notDeepEqual(first.array, wide.array);
    const g = d.geo.clone(); g.computeBoundingBox();
    assert.ok(g.boundingBox!.min.y > 0.05 && g.boundingBox!.max.y < 1);
  });
  it("write only the birds that have stirred, and nothing while all stand still", () => {
    const f = make(), d = buildDoves((m) => unpackMarket(m), [0.5, 0.5], f), each = (d.corners / f.birds.length) * 3;
    const at = d.geo.getAttribute("position") as BufferAttribute, nor = d.geo.getAttribute("normal") as BufferAttribute;
    const pose = () => { at.clearUpdateRanges(); d.pose(at, nor, 0); return at.updateRanges.map((r) => [r.start / each, r.count / each]); };
    const version = at.version;
    assert.deepEqual(pose(), []);
    assert.equal(at.version, version, "nothing is sent to the graphics chip");
    f.birds[1].pitch += 0.2; f.birds[3].x += 0.1;
    assert.deepEqual(pose(), [[1, 3]]);
    const other = d.geo.clone().getAttribute("position") as BufferAttribute;
    other.array.fill(0);
    d.pose(other, nor, 0);
    assert.deepEqual(other.array, at.array, "another sheet gets all of them");
  });
});
