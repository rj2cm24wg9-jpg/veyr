import assert from "node:assert/strict";
import test from "node:test";
import { CAVES, caveFinds, caveLayout, caveSeams, caveSpawns, caveWays, ORE_ROCK, WALKER, type CaveDef } from "../data/caves.ts";
import { SEAM_REACH } from "../data/mining.ts";
import { caveWall, solidOre } from "./caveOre.ts";
import { Colliders } from "./collide.ts";

const deposits = (def: CaveDef) => caveSeams(def).map((s) => ({ x: s.x, z: s.z, max: 5, showDamage: (_left: number) => {} }));
const caves = CAVES as readonly CaveDef[];

/** A step as Game.ts takes it: refused by the cave's wall, then pushed out of whatever stands there. */
function walker(def: CaveDef, nodes = deposits(def)) {
  const L = caveLayout(def), col = new Colliders(), at = { x: 0, z: 0 };
  solidOre(nodes, col, () => [at]);
  const wall = caveWall(L.inside, () => [at]);
  const step = (tx: number, tz: number, speed = 5.4) => {
    const d = Math.hypot(tx - at.x, tz - at.z);
    if (d < 1e-6) return;
    const s = Math.min(d, speed / 60), nx = at.x + (tx - at.x) / d * s, nz = at.z + (tz - at.z) / d * s;
    if (!wall(nx, nz)) { at.x = nx; at.z = nz; }
    const out = col.resolve(at.x, at.z, WALKER);
    at.x = out.x; at.z = out.z;
  };
  return { L, at, step, nodes };
}

test("every cave still has all its ore, and none of it stands in a way through", () => {
  for (const def of caves) {
    const seams = caveSeams(def);
    assert.equal(seams.length, def.ores.reduce((n, [, k]) => n + k, 0), `${def.id} lost ore`);
    assert.equal(new Set(seams.map((s) => `${s.ore}${s.i}`)).size, seams.length);
    const L = caveLayout(def);
    for (const s of seams) assert.ok(L.inside(s.x, s.z) && L.water(s.x, s.z) === 0, `${def.id}: ${s.ore} ${s.i} is out of reach`);
  }
});

test("a walker keeping to the middle gets down every tunnel of every cave, both ways, without the ore turning them aside", () => {
  for (const def of caves) {
    const { at, step } = walker(def);
    for (const way of caveWays(def)) for (const pts of [way, [...way].reverse()]) {
      [at.x, at.z] = pts[0];
      for (const [x, z] of pts.slice(1)) {
        for (let i = 0; i < 900 && Math.hypot(at.x - x, at.z - z) > 0.05; i++) step(x, z);
        assert.ok(Math.hypot(at.x - x, at.z - z) <= 0.05, `${def.id}: stopped at ${at.x.toFixed(1)}, ${at.z.toFixed(1)} on the way to ${x.toFixed(1)}, ${z.toFixed(1)}`);
      }
    }
  }
});

test("run at any deposit from any side: it stops you, you can reach it to mine, and you can always walk away", () => {
  for (const def of caves) {
    const { L, at, step, nodes } = walker(def);
    for (const n of nodes) {
      let reached = 0;
      for (let k = 0; k < 24; k++) {
        const a = k / 24 * Math.PI * 2, x = n.x + Math.cos(a) * 2.6, z = n.z + Math.sin(a) * 2.6;
        if (!L.inside(x, z)) continue;
        at.x = x; at.z = z;
        for (let i = 0; i < 90; i++) {
          step(n.x, n.z);
          assert.ok(Math.hypot(at.x - n.x, at.z - n.z) > ORE_ROCK, `${def.id}: walked into the rock at ${n.x}, ${n.z}`);
        }
        if (Math.hypot(at.x - n.x, at.z - n.z) < SEAM_REACH) reached++;
        assert.ok(Array.from({ length: 16 }, (_, q) => q / 8 * Math.PI).some((q) => L.inside(at.x + Math.cos(q) * 0.6, at.z + Math.sin(q) * 0.6)), `${def.id}: got behind the rock at ${n.x}, ${n.z}`);
        // from where it left you, some of the ways you might turn take you a metre off
        const x0 = at.x, z0 = at.z;
        let free = 0;
        for (let t = 0; t < 16; t++) {
          at.x = x0; at.z = z0;
          for (let i = 0; i < 20; i++) step(at.x + Math.cos(t / 8 * Math.PI) * 9, at.z + Math.sin(t / 8 * Math.PI) * 9);
          if (Math.hypot(at.x - x0, at.z - z0) > 1) free++;
        }
        assert.ok(free >= 2, `${def.id}: stuck beside the rock at ${n.x}, ${n.z} (from ${a.toFixed(2)}: ${free} ways out)`);
      }
      assert.ok(reached > 3, `${def.id}: no room to mine at ${n.x}, ${n.z}`);
    }
  }
});

test("the ore shuts nothing off: all the floor you can stand on is still one piece, from the way in to every room", () => {
  const G = 0.2;
  for (const def of caves) {
    const L = caveLayout(def), B = L.bounds, seams = caveSeams(def), nx = Math.ceil((B.maxX - B.minX) / G), nz = Math.ceil((B.maxZ - B.minZ) / G);
    const open = new Uint8Array(nx * nz), cell = (x: number, z: number) => Math.round((z - B.minZ) / G) * nx + Math.round((x - B.minX) / G);
    let floor = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const x = B.minX + i * G, z = B.minZ + j * G;
      if (L.inside(x, z) && seams.every((s) => Math.hypot(s.x - x, s.z - z) > ORE_ROCK + WALKER)) { open[j * nx + i] = 1; floor++; }
    }
    const queue = [cell(0, 3)];
    let got = 0;
    open[queue[0]] = 2;
    while (queue.length) {
      const c = queue.pop()!;
      got++;
      for (const d of [c - 1, c + 1, c - nx, c + nx]) if (open[d] === 1) { open[d] = 2; queue.push(d); }
    }
    for (const o of L.rooms) assert.equal(open[cell(o.x, o.z)], 2, `${def.id}: ${o.name} is shut off`);
    // slivers of floor behind a rock, too small to stand in, are not a pocket
    assert.ok((floor - got) * G * G < 0.6, `${def.id}: ${((floor - got) * G * G).toFixed(1)} square metres shut off behind the ore`);
  }
});

test("mined out it lets you over; grown back it waits until you have stepped off", () => {
  const col = new Colliders(), at = { x: 9, z: 0 }, seen: number[] = [];
  const n = { x: 0, z: 0, max: 5, showDamage: (left: number) => { seen.push(left); } };
  const inOre = solidOre([n], col, () => [at]);
  const solid = () => col.resolve(0.5, 0, WALKER).x !== 0.5;
  assert.ok(solid() && inOre(0, 0) && !inOre(3, 0));
  n.showDamage(1);
  assert.ok(solid(), "worked but standing");
  n.showDamage(0);
  assert.ok(!solid() && !inOre(0, 0));
  at.x = 0.5;
  n.showDamage(5);
  assert.ok(!solid(), "never closes on somebody");
  at.x = 4;
  n.showDamage(5);
  assert.ok(solid() && inOre(0, 0));
  assert.deepEqual(seen, [1, 0, 5, 5], "the rock is still told every change");
});

test("nothing lives, lies or is left inside the ore", () => {
  for (const def of caves) for (const s of caveSeams(def)) {
    for (const m of caveSpawns(def)) assert.ok(Math.hypot(m.x - s.x, m.z - s.z) > ORE_ROCK + 0.6, `${def.id}: ${m.key} is in the ${s.ore}`);
    for (const f of caveFinds(def)) assert.ok(Math.hypot(f.x - s.x, f.z - s.z) > ORE_ROCK + 1, `${def.id}: ${f.id} is in the ${s.ore}`);
  }
});

test("pushed into the wall you can step back out, and nobody can walk into it", () => {
  for (const def of caves) {
    const L = caveLayout(def), at = { x: 0, z: 0 }, wall = caveWall(L.inside, () => [at]);
    const step = (dx: number, dz: number) => { if (!wall(at.x + dx * 0.09, at.z + dz * 0.09)) { at.x += dx * 0.09; at.z += dz * 0.09; } };
    for (const room of L.rooms) for (let k = 0; k < 16; k++) {
      const dx = Math.cos(k / 8 * Math.PI), dz = Math.sin(k / 8 * Math.PI);
      at.x = room.x; at.z = room.z;
      for (let i = 0; i < 600; i++) step(dx, dz);
      assert.ok(L.inside(at.x, at.z), `${def.id}: walked into the wall of ${room.name}`);
      at.x += dx * 0.4; at.z += dz * 0.4;
      const x0 = at.x, z0 = at.z;
      const out = Array.from({ length: 16 }, (_, t) => {
        at.x = x0; at.z = z0;
        for (let i = 0; i < 12; i++) step(Math.cos(t / 8 * Math.PI), Math.sin(t / 8 * Math.PI));
        return L.inside(at.x, at.z);
      }).filter(Boolean).length;
      assert.ok(out >= 1, `${def.id}: held in the wall at ${x0.toFixed(1)}, ${z0.toFixed(1)}`);
    }
  }
});
