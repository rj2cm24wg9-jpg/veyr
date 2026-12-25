import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, Vector3, type BufferAttribute, type BufferGeometry } from "three";
import { banditTent, bed } from "./bandit-tent.ts";
import type { Ctx, Frame, put as Put } from "./props.ts";

const frame = { at: (x: number, y: number, z: number) => new Vector3(x, y, z) } as Frame;
const tris = (g: BufferGeometry) => (g.index?.count ?? g.getAttribute("position").count) / 3;
function pitch(fireX: number) {
  const parts: { key: string; g: BufferGeometry }[] = [];
  const put = ((_c, key, g, _f, x, y, z) => void parts.push({ key, g: g.translate(x, y, z) })) as typeof Put;
  banditTent(put, {} as Ctx, frame, 2.6, 0x7a6a52, { x: fireX, z: 0 });
  return parts;
}
const box = (g: BufferGeometry) => new Box3().setFromBufferAttribute(g.getAttribute("position") as BufferAttribute);

test("a tent is drawn with the camp's canvas, for a few hundred triangles", () => {
  const parts = pitch(9);
  assert.deepEqual([...new Set(parts.map((p) => p.key))], ["flat"]);
  const n = parts.reduce((s, p) => s + tris(p.g), 0);
  assert.ok(n < 600, `${n} triangles`);
});

test("the canvas stands where the plain tent stood, and from without it is the light side that shows", () => {
  const g = pitch(9)[0].g, b = box(g);
  assert.ok(b.max.y > 1.9 && b.max.y <= 2.1 && b.min.y > -0.1 && b.max.z < 1.35 && b.min.z > -1.35 && b.max.x < 1.45, JSON.stringify(b));
  const n = g.getAttribute("normal"), c = g.getAttribute("color"), p = g.getAttribute("position");
  const seen = { out: [] as number[], in: [] as number[] };
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.8 && p.getY(i) < 1.7) seen[n.getY(i) > 0 ? "out" : "in"].push(c.getX(i));
  const mean = (l: number[]) => l.reduce((s, v) => s + v, 0) / l.length;
  assert.ok(seen.out.length && seen.in.length && mean(seen.out) > mean(seen.in) * 1.5, `${mean(seen.out)} without, ${mean(seen.in)} within`);
});

test("it is laced shut at the end away from the fire", () => {
  for (const side of [1, -1]) {
    const back = pitch(9 * side)[1].g, b = box(back);
    assert.ok(b.getCenter(new Vector3()).x * side < -1, "the closed end is the far one");
    const n = back.getAttribute("normal");
    assert.ok(n.getX(0) * side < 0, "its outer side looks away from the tent");
  }
});

test("a bed lies on the ground and is no wall to trip on", () => {
  const all = new Box3();
  bed(((_c, _k, g, _f, x, y, z) => void all.union(box(g.translate(x, y, z)))) as typeof Put, {} as Ctx, frame, 0, 0, 0, 0x6a5a48);
  assert.ok(all.min.y > -0.05 && all.max.y < 0.32 && all.max.z - all.min.z < 1.95);
});
