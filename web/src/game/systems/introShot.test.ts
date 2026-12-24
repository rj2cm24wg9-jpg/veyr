import test from "node:test";
import assert from "node:assert/strict";
import { Colliders } from "../world/collide.ts";
import { DUN } from "../world/layout.ts";
import { PUSH, SWEEP, introTitle, introView } from "./introShot.ts";

/** where the view is at the start, the middle and the end */
const path = (v: { side: number; rad: number }, x: number, z: number, a: number) => [0, 0.5, 1].map((u) => {
  const s = a + v.side + (u - 0.5) * 2 * SWEEP, r = v.rad - u * PUSH;
  return { x: x + Math.sin(s) * r, z: z + Math.cos(s) * r };
});

test("the view stands between the boss and the hero, never behind the hero", () => {
  for (const away of [6, 7.5, 9, 12]) {
    const v = introView(() => false, 0, 0, 0, away, 5.8);
    for (const p of path(v, 0, 0, 0)) assert.ok(Math.hypot(p.x, p.z) < away - 1.5, `hero ${away} off`);
  }
});

test("a hero who is right by the boss is to one side of the picture", () => {
  const v = introView(() => false, 0, 0, 0, 3, 5.8);
  assert.ok(Math.abs(v.side) >= 0.7);
});

test("in Cookie's courtyard the letter blocks keep out of it", () => {
  const A = DUN.arena, col = new Colliders();
  const blocks = [...Array(6)].map((_, i) => ({ x: A.x + Math.cos((i / 6) * Math.PI * 2 + 0.3) * 9.5, z: A.z + Math.sin((i / 6) * Math.PI * 2 + 0.3) * 9.5, r: (2.2 + (i % 2) * 0.6) * 0.62 }));
  for (const b of blocks) col.circle(b.x, b.z, b.r);
  const hit = (x: number, z: number, pad: number) => col.hit(x, z, pad);
  const c = { x: A.x, z: A.z - 4.6 };
  for (const [hx, hz] of [[0, 90.6], [1.4, 90.8], [-1.4, 90.8], [0.8, 92.5]]) {
    const a = Math.atan2(A.x + hx - c.x, hz - c.z), v = introView(hit, c.x, c.z, a, Math.hypot(hx, hz - c.z), 5.8);
    for (const p of path(v, c.x, c.z, a)) for (let k = 0; k <= 1; k += 0.1) {
      const x = p.x + (c.x - p.x) * k, z = p.z + (c.z - p.z) * k;
      for (const b of blocks) assert.ok(Math.hypot(x - b.x, z - b.z) > b.r + 0.3, `hero at ${hx},${hz}`);
    }
  }
});

test("Cookie and Bram are named in a word; the rest keep their own titles", () => {
  assert.equal(introTitle("cookie")![0], "Cookie");
  assert.equal(introTitle("bram")![0], "Bram");
  assert.equal(introTitle("finlay"), null);
});
