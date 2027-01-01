import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Matrix4, PlaneGeometry, BoxGeometry, Vector3, type BufferAttribute } from "three";
import { MOST, Sway, breeze, buildSway, type Hung } from "./hearthfen-sway.ts";
import { MARKET, WELL, frame, unpackMarket } from "./hearthfen-market.ts";
import { BOARD_MESH } from "./hearthfen-market-meshes.ts";
import { PAIL_MESH } from "./hearthfen-well-meshes.ts";

const FAR = { x: 30, z: 0 };
const make = (): Hung[] => [
  { on: new Matrix4().makeTranslation(0, 2.8, 0), geos: [new BoxGeometry(1.2, 0.5, 0.05).translate(0, -0.35, 0)], swing: 1, long: 0.45 },
  { on: new Matrix4().makeTranslation(4, 1.6, 0), geos: [unpackMarket(PAIL_MESH).translate(-0.1, -1.62, -0.13)], swing: 0.8, long: 0.6, round: true },
  { on: new Matrix4().makeTranslation(0, 1.5, 0.05), geos: [new PlaneGeometry(0.6, 0.8)], swing: 0, long: 1, lift: 0.4 },
];
const run = (s: Sway, seconds: number, dt = 1 / 60, you = (_t: number) => FAR, each = () => {}) => { for (let t = 0; t < seconds; t += dt) { s.step(dt, you(t)); each(); } };

describe("what hangs at the well and the noticeboard", () => {
  it("moves gently in the breeze: always a little, never far", () => {
    const s = new Sway(make()), most = [0, 0, 0];
    run(s, 120, 1 / 60, undefined, () => s.now.forEach((n, i) => { most[i] = Math.max(most[i], Math.abs(n.x), Math.abs(n.z), n.up); }));
    assert.ok(most[0] > 0.02 && most[0] < 0.12, `sign ${most[0]}`);
    assert.ok(most[1] > 0.02 && most[1] < 0.12, `bucket ${most[1]}`);
    assert.ok(most[2] > 0.02 && most[2] < 0.06, `paper ${most[2]}`);
    for (let t = 0; t < 200; t += 0.5) assert.ok(Math.abs(breeze(t, 3)) <= 1);
  });
  it("swings harder when someone runs past, and settles again", () => {
    const s = new Sway(make());
    run(s, 5);
    let hard = 0;
    run(s, 2, 1 / 60, (t) => ({ x: -5 + t * 5, z: 0.6 }), () => { hard = Math.max(hard, Math.abs(s.now[0].x)); });
    assert.ok(hard > 0.12 && hard <= MOST, `${hard}`);
    run(s, 12);
    let after = 0;
    run(s, 5, 1 / 60, undefined, () => { after = Math.max(after, Math.abs(s.now[0].x)); });
    assert.ok(after < 0.12, `${after}`);
  });
  it("holds together on a very slow phone, and when a player is moved across the map", () => {
    for (const dt of [1 / 144, 0.05, 0.1]) {
      const s = new Sway(make());
      run(s, 30, dt, (t) => (Math.floor(t) % 2 ? FAR : { x: 0, z: 0 }), () => s.now.forEach((n) => assert.ok(Math.abs(n.x) <= MOST && Math.abs(n.z) <= MOST && n.up >= 0 && n.up < 0.12)));
    }
  });
  it("keeps every sign and paper at its nail, and writes only its own corners", () => {
    const hung = make(), s = new Sway(hung), made = buildSway(hung, [0.5, 0.5], s), at = made.geo.getAttribute("position") as BufferAttribute;
    const still = at.clone();
    run(s, 8, 1 / 60, (t) => ({ x: Math.sin(t * 3), z: 0 }));
    made.pose(at, made.geo.getAttribute("normal") as BufferAttribute, 0);
    let moved = 0;
    for (let i = 0; i < at.count; i++) {
      const a = new Vector3().fromBufferAttribute(still, i), b = new Vector3().fromBufferAttribute(at, i);
      moved += +(a.distanceTo(b) > 0.002);
      assert.ok(a.distanceTo(b) < 0.25);
      if (i >= at.count - 6 && a.y > 1.6) assert.ok(a.distanceTo(b) < 1e-6, "the top of a paper is nailed");
    }
    assert.ok(moved > 30);
    assert.equal(made.corners, at.count);
    assert.ok(at.updateRanges.every((r) => r.start === 0 && r.count === made.corners * 3));
  });
  it("writes nothing while everything hangs as it did", () => {
    const s = new Sway(make()), made = buildSway(make(), [0.5, 0.5], s), at = made.geo.getAttribute("position") as BufferAttribute, nor = made.geo.getAttribute("normal") as BufferAttribute;
    const version = at.version;
    at.clearUpdateRanges();
    made.pose(at, nor, 0);
    assert.deepEqual([at.version, at.updateRanges.length], [version, 0]);
    s.now[2].up += 0.02;
    made.pose(at, nor, 0);
    assert.deepEqual(at.updateRanges, [{ start: (made.corners - 6) * 3, count: 18 }], "one paper lifted: its six corners");
  });
  it("gives the signs room: the furthest swing strikes neither the board, its papers nor a head", () => {
    // the noticeboard's sign, 1.1 by 0.55, hung 0.1 below its arms
    const p = unpackMarket(BOARD_MESH).getAttribute("position").array;
    for (const a of [-MOST, 0, MOST]) for (const down of [0.1, 0.375, 0.65]) {
      const y = 2.89 - down * Math.cos(a), z = 0.72 - down * Math.sin(a);
      assert.ok(y > 2.2 && z > 0.45);
      for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i]) < 0.38) assert.ok(Math.hypot(p[i + 1] - y, p[i + 2] - z) > 0.03, `${y.toFixed(2)}, ${z.toFixed(2)}`);
    }
    // the well's, 1.1 by 0.282, before its shingles: a slab about (0.42, 2.42), 0.6 down to the front, 0.08 thick
    for (const a of [-MOST, 0, MOST]) for (const down of [0.1, 0.24, 0.382]) {
      const z = 0.95 - down * Math.sin(a) - 0.42, y = 2.72 - down * Math.cos(a) - 2.42, along = z * Math.cos(0.6) - y * Math.sin(0.6), off = z * Math.sin(0.6) + y * Math.cos(0.6);
      assert.ok(along > 0.5 || off > 0.08, `${along.toFixed(2)}, ${off.toFixed(2)}`);
    }
    // the bucket stays over the shaft, whose stones begin 0.74 m out
    const pail = unpackMarket(PAIL_MESH).getAttribute("position").array;
    for (let i = 0; i < pail.length; i += 3) assert.ok(Math.hypot(pail[i], pail[i + 2]) + Math.sin(MOST) * 0.87 < 0.74);
    const m = frame({ h: () => 0 } as never, WELL), n = frame({ h: () => 0 } as never, MARKET.board);
    assert.ok(new Vector3(0, 2.72, 0.95).applyMatrix4(m).distanceTo(new Vector3(0, 2.89, 0.72).applyMatrix4(n)) > 5);
  });
});
