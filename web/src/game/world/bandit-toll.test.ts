import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Euler, Matrix4, Vector3, type BufferGeometry } from "three";
import { banditCoffer, banditTollTable } from "./bandit-toll.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

function make(what: (put: typeof Put, ctx: Ctx, f: Frame) => unknown) {
  const parts: { key: string; g: BufferGeometry; color: unknown }[] = [], ctx = { glows: [], fires: [], smoke: [], lamps: [] } as unknown as Ctx;
  const put = ((_c, key, g, _f, x, y, z, rx = 0, ry = 0, rz = 0, color) => {
    g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(rx, ry, rz)).setPosition(x, y, z));
    parts.push({ key, g, color });
  }) as typeof Put;
  what(put, ctx, { at: (x: number, y: number, z: number) => new Vector3(x, y, z) } as Frame);
  const box = new Box3();
  for (const p of parts) box.union(new Box3().setFromBufferAttribute(p.g.getAttribute("position") as never));
  return { parts, ctx, box, tris: parts.reduce((s, { g }) => s + (g.index?.count ?? g.getAttribute("position").count) / 3, 0) };
}

test("coffer and table use only meshes the camp already draws, light no fire, and are cheap", () => {
  const a = make(banditCoffer), b = make(banditTollTable);
  assert.deepEqual([...new Set([...a.parts, ...b.parts].map((p) => p.key))].sort(), ["bark", "ember", "flat", "metal", "planks", "planksDark"]);
  for (const { ctx } of [a, b]) assert.equal(ctx.fires.length + ctx.lamps.length + ctx.smoke.length, 0);
  assert.ok(a.tris + b.tris < 2400, `${a.tris} and ${b.tris} triangles`);
});

test("the coffer stands on the ground inside the space the strongbox always kept, its lock to the front", () => {
  const { box, parts } = make(banditCoffer);
  assert.ok(Math.abs(box.min.y) < 0.01 && box.max.y > 0.75 && box.max.y < 0.95, `${box.min.y} to ${box.max.y}`);
  assert.ok(box.min.x > -0.7 && box.max.x < 0.7 && box.min.z > -0.45 && box.max.z < 0.47);
  // every arch bulges up, none hangs under the lid's edge
  for (const { g } of parts.filter((p) => p.key === "metal")) assert.ok(new Box3().setFromBufferAttribute(g.getAttribute("position") as never).min.y > 0.05);
});

test("the money lies on the table and the tally faces whoever pays", () => {
  const { parts, box } = make(banditTollTable);
  assert.ok(Math.abs(box.min.y) < 0.03, `${box.min.y}`);
  const bounds = (g: BufferGeometry) => new Box3().setFromBufferAttribute(g.getAttribute("position") as never);
  for (const { g } of parts.filter((p) => p.key === "metal")) {
    const b = bounds(g);
    assert.ok(b.min.y > 0.66 && b.max.y < 0.95 && b.min.x > -0.78 && b.max.x < 0.78 && Math.abs(b.max.z) < 0.37 && b.min.z > -0.37, `${b.min.toArray()} ${b.max.toArray()}`);
  }
  const strokes = parts.filter((p) => p.color === 0xd8d0be).map((p) => bounds(p.g)), board = bounds(parts.find((p) => p.color === 0x54463c)!.g);
  assert.equal(strokes.length, 18);
  for (const s of strokes) assert.ok(board.min.x < s.min.x && board.max.x > s.max.x && s.max.z > 0.4, "on the board, on its outer side");
});
