import test from "node:test";
import assert from "node:assert/strict";
import { buried, toppleTurn } from "./fallClear.ts";
import { fallView } from "./fallShot.ts";
import { Colliders } from "../world/collide.ts";

const stones = (at: [number, number][]) => {
  const col = new Colliders();
  for (const [x, z] of at) col.circle(x, z, 0.55);
  return (x: number, z: number, pad: number) => col.hit(x, z, pad);
};

test("with room behind it, it falls straight back", () => {
  assert.equal(toppleTurn(stones([[0, 4], [3, -1]]), 0, 0, 0), 0);
});

test("a pillar behind it turns the fall, by no more than it takes", () => {
  const hit = stones([[0.2, -1.6]]);
  assert.ok(buried(hit, 0, 0, 0) > 0);
  const turn = toppleTurn(hit, 0, 0, 0);
  assert.equal(buried(hit, 0, 0, turn), 0);
  assert.ok(Math.abs(turn) < 1.2);
  // to the side with the shorter way round
  const [hx, hz] = [-Math.sin(turn) * 2, -Math.cos(turn) * 2];
  assert.ok(hx < 0 && hz < 0);
  assert.ok(buried(hit, 0, 0, turn - Math.sign(turn) * (Math.PI / 24)) > 0);
});

test("between two pillars it finds the gap", () => {
  const hit = stones([[0, -1.6], [1.6, 0.2]]);
  const turn = toppleTurn(hit, 0, 0, 0);
  assert.equal(buried(hit, 0, 0, turn), 0);
});

test("wherever it falls among the shrine's stones it lies clear of them, and its head is seen", () => {
  // the shrine as world/overworld.ts sets it: six pillars, eight standing stones, the altar
  const col = new Colliders(), P: [number, number][] = [], c = { x: 40, z: 114 };
  for (const [n, r, o] of [[6, 4.5, 0.5], [8, 9.5, 0]])
    for (let i = 0; i < n; i++) {
      const lx = Math.cos((i / n) * Math.PI * 2) * r, lz = Math.sin((i / n) * Math.PI * 2) * r;
      const x = c.x + lx * Math.cos(o) + lz * Math.sin(o), z = c.z - lx * Math.sin(o) + lz * Math.cos(o);
      P.push([x, z]);
      col.circle(x, z, 0.55);
    }
  col.box(c.x, c.z, 2.2, 1.4, 0.5);
  const hit = (x: number, z: number, p: number) => col.hit(x, z, p);
  const covers = (ax: number, az: number, bx: number, bz: number) => {
    for (let s = 0; s <= 1; s += 0.02) if (P.some(([x, z]) => Math.hypot(ax + (bx - ax) * s - x, az + (bz - az) * s - z) < 0.5)) return true;
    return false;
  };
  let falls = 0, turned = 0;
  for (let x = 32; x <= 48; x += 0.8)
    for (let z = 106; z <= 122; z += 0.8) {
      if (Math.hypot(x - c.x, z - c.z) > 8 || hit(x, z, 0.9)) continue;
      for (let k = 0; k < 12; k++) {
        const toHero = (k / 12) * Math.PI * 2 + x;
        const turn = toppleTurn(hit, x, z, toHero), yaw = toHero + turn;
        falls++;
        if (turn) turned++;
        const v = fallView(hit, x, z, toHero, yaw);
        assert.ok(Math.abs(Math.sin(toHero + v.side - yaw)) >= 0.5, `end on at ${x} ${z} ${toHero}`);
        const vx = x + Math.sin(toHero + v.side) * v.rad, vz = z + Math.cos(toHero + v.side) * v.rad;
        for (const d of [0, 0.7, 1.4, 1.8, 2]) {
          const bx = x - Math.sin(yaw) * d, bz = z - Math.cos(yaw) * d;
          assert.ok(!P.some(([px, pz]) => Math.hypot(bx - px, bz - pz) < 0.6), `in the stone at ${x} ${z} ${toHero}`);
          if (d >= 1.4) assert.ok(!covers(vx, vz, bx, bz), `head hidden at ${x} ${z} ${toHero}`);
        }
      }
    }
  assert.ok(falls > 2000 && turned > 100, `${falls} falls, ${turned} turned`);
});
