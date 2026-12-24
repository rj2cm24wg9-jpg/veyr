import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Object3D, PointLight, Vector3, type BufferAttribute } from "three";
import { banditSack, buildBanditFire } from "./bandit-fire.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

const GROUND = 1.29;
function lay() {
  const added: { key: string; tris: number }[] = [];
  const ctx = { glows: [], smoke: [], fires: [], lamps: [] } as unknown as Ctx;
  const put = ((_c, key, g) => void added.push({ key, tris: (g.index?.count ?? g.getAttribute("position").count) / 3 })) as typeof Put;
  const frame = { at: (x: number, y: number, z: number) => new Vector3(3091.6 + x, GROUND + y, -79.4 + z) } as Frame;
  return { ctx, added, fire: buildBanditFire(put, ctx, frame) };
}
/** Stands in for the flame Game.ts adds at each anchor. */
function lit(at: Vector3) {
  const calls: unknown[][] = [];
  const f = Object.assign(new Object3D(), {
    setType: (...a: unknown[]) => void calls.push(a), smoke: 1, embers: 1, wind: 0, lightStrength: 1,
    light: new PointLight(0xffffff, 1, 0, 2), fill: new PointLight(0xffffff, 1, 0, 2),
  });
  f.position.set(at.x, at.y - 0.18, at.z);
  return { f, calls };
}

test("the pit uses only meshes the camp already draws, and fewer triangles than the ring it replaces", () => {
  const { added } = lay();
  assert.deepEqual([...new Set(added.map((a) => a.key))].sort(), ["bark", "ember", "stone"]);
  assert.ok(added.reduce((n, a) => n + a.tris, 0) < 8 * 320, "eight stones of 320 triangles was the old ring alone");
});

test("the flame the game lit there becomes a campfire standing on the ground, once", () => {
  const { ctx, fire } = lay(), root = new Object3D();
  const other = lit(new Vector3(3103.6, 5, 89.2)), mine = lit(ctx.fires[0]);
  root.add(other.f, new Object3D(), mine.f);
  fire.tend(root);
  fire.tend(root);
  assert.deepEqual(mine.calls.map((c) => c[0]), ["campfire"]);
  assert.ok(mine.f.position.y >= GROUND && mine.f.position.y < GROUND + 0.15, `foot at ${mine.f.position.y}`);
  assert.ok(mine.f.lightStrength > 1 && mine.f.light.distance > 8, "the light reaches the men at 5 to 8 m");
  assert.equal(other.calls.length, 0, "other fires are left alone");
});

test("a zone built again tends its new flame", () => {
  const { ctx, fire } = lay(), a = new Object3D(), b = new Object3D();
  const one = lit(ctx.fires[0]), two = lit(ctx.fires[0]);
  fire.tend(a); // nothing lit yet
  a.add(one.f);
  fire.tend(a);
  b.add(two.f);
  fire.tend(b);
  assert.deepEqual([one.calls.length, two.calls.length], [1, 1]);
});

test("a sack stands on the ground, is no bigger than a man can carry, and joins the tents' mesh", () => {
  const box = new Box3(), keys = new Set<string>();
  banditSack(((_c, key, g, _f, x, y, z) => {
    keys.add(key);
    box.union(new Box3().setFromBufferAttribute(g.getAttribute("position") as BufferAttribute).translate(new Vector3(x, y, z)));
  }) as typeof Put, {} as Ctx, {} as Frame, -0.24);
  assert.deepEqual([...keys], ["flat"]);
  const size = box.getSize(new Vector3());
  assert.ok(Math.abs(box.min.y) < 0.01 && size.y > 0.5 && size.y < 0.7 && size.x < 0.75, JSON.stringify(size));
});

test("smoke stands over the wood and firelight climbs in it, in the pools the game draws already", () => {
  const { ctx, fire } = lay(), at = ctx.fires[0];
  assert.deepEqual(ctx.smoke, fire.smoke, "the town's rule for chimneys keeps every one of these");
  const up = fire.smoke.map((s) => s.y - GROUND);
  assert.ok(up.every((y, i) => !i || (y > up[i - 1] && y - up[i - 1] < 6)), `no gap in the column: ${up}`);
  assert.ok(up.at(-1)! > 10 && fire.smoke.length <= 3, "above the treetops, on three sources at most");
  assert.ok(fire.smoke.every((s) => Math.hypot(s.x - at.x, s.z - at.z) < 4), "over the camp still");
  assert.equal(ctx.glows.length, 4);
  assert.ok(ctx.glows.some((g) => g.x > at.x + 3 && g.y < GROUND + 3), "a haze beyond the fire from the west road");
});
