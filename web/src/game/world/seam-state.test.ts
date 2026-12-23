import * as THREE from "three";
import assert from "node:assert/strict";
import test from "node:test";
import type { InstancedBufferAttribute } from "three";
import { ORES, seamDamage, SEAM_RESPAWN_SECONDS, type Ore } from "../data/mining.ts";
import { temper, changed, LONG_AGO, LUMPS, lumpsFor, settled, SPENT_PLAYED, sproutsAt, heapAt, HEAP_GROWN, HEAP_LOW } from "./seam-state.ts";
import { noteBreak, noteWound, sinceBreak, woundOf } from "./seam-memory.ts";
import { CHUNKS, lumpTurns, packTurns, woundAt, type Point } from "./seam-wound.ts";
import { seamMesh, slopeAt } from "./seam-rock.ts";

test("every blow on every ore knocks at least one lump off, and only the last clears the rock", () => {
  for (const { hits } of Object.values(ORES)) {
    assert.equal(lumpsFor(hits, hits), LUMPS);
    for (let left = hits; left > 0; left--) {
      assert.ok(lumpsFor(left - 1, hits) < lumpsFor(left, hits), `${left} of ${hits}`);
      assert.ok(lumpsFor(left, hits) >= 1);
    }
    assert.equal(lumpsFor(0, hits), 0);
  }
});

test("a blow plays from the lumps there were to the lumps there are", () => {
  const whole = settled(4, 4, 100);
  assert.equal(100 - whole.since, LONG_AGO, "nothing plays on a rock first seen");
  const hit = changed(whole, 4, 3, 4, 200);
  assert.deepEqual(hit, { lumps: 6, before: 8, since: 200, stage: "whole" });
  assert.deepEqual(changed(hit, 1, 0, 4, 300), { lumps: 0, before: 6, since: 300, stage: "spent" });
});

test("a saved world opens on its broken seams quietly: no burst for ore paid in another session", () => {
  for (const { hits } of Object.values(ORES)) {
    const look = changed(settled(hits, hits, 10), hits, 0, hits, 20);
    assert.equal(look.stage, "spent");
    assert.ok(20 - look.since >= SPENT_PLAYED);
  }
  // the rule leans on no blow being able to break a whole seam
  for (const ore of Object.keys(ORES) as Ore[]) assert.ok(seamDamage(ore, 99) < ORES[ore].hits);
});

test("sprouts count the respawn: none during the burst, one more at a time, all eight just before it returns", () => {
  assert.equal(sproutsAt(1, SEAM_RESPAWN_SECONDS), 0);
  let last = 0;
  for (let t = SPENT_PLAYED; t < SEAM_RESPAWN_SECONDS; t++) {
    const n = sproutsAt(t, SEAM_RESPAWN_SECONDS);
    assert.ok(n === last || n === last + 1);
    last = n;
  }
  assert.equal(last, LUMPS);
  assert.deepEqual(changed({ lumps: 0, before: 1, since: 0, stage: "spent" }, 0, 5, 5, 150), { lumps: 8, before: 0, since: 150, stage: "whole" });
});

test("a seam rock is no heavier than the 180 triangles it replaces, and has all eight lumps", () => {
  for (const shape of ["boulder", "pillar", "wall"] as const) {
    const geo = seamMesh(shape, 1).mesh.geometry, lump = geo.getAttribute("aLump");
    assert.ok(geo.getAttribute("position").count / 3 <= 180, shape);
    assert.deepEqual([...new Set(Array.from({ length: lump.count }, (_, i) => lump.getW(i)))].sort(), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
    geo.computeBoundingBox();
    assert.ok(geo.boundingBox!.min.y > -0.3 && geo.boundingBox!.min.y <= 0, "stands on the ground");
  }
});

test("no facet is inside out, and only the wall's rock is open, at the back", () => {
  for (const shape of ["boulder", "pillar", "wall"] as const) {
    const geo = seamMesh(shape, 1).mesh.geometry, p = geo.getAttribute("position"), n = geo.getAttribute("normal"), lump = geo.getAttribute("aLump");
    const at = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
    const edges: string[] = [];
    for (let i = 0; i < p.count; i += 3) {
      if (lump.getW(i)) continue;
      if (shape === "wall") assert.ok(n.getZ(i) > -0.1);
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) edges.push(at(i + a) + ">" + at(i + b));
    }
    const all = new Set(edges);
    assert.equal(all.size, edges.length, "two facets run the same way along one edge");
    if (shape !== "wall") for (const e of edges) assert.ok(all.has(e.split(">").reverse().join(">")), `${shape} has a hole`);
  }
});

test("telling a rock the same hits again uploads nothing; a blow uploads once", () => {
  const rock = seamMesh("boulder", 2), show = rock.seam("a", 1, 4, 3, false), look = rock.mesh.geometry.getAttribute("aLook") as InstancedBufferAttribute;
  const v = look.version;
  for (let i = 0; i < 60; i++) show(4);
  assert.equal(look.version, v);
  show(3);
  assert.equal(look.version, v + 1);
  assert.deepEqual([look.getX(1), look.getY(1), look.getW(1)], [6, 8, 0]);
});

test("sprouts pick up after a reload where they were, for the character who broke the seam", () => {
  const saved = new Map<string, string>([["veyrmarch.char", "a"]]);
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) } });
  const hits = ORES.copper.hits, t = 1_000_000;
  noteBreak("s", t);
  noteBreak("other", t + 5000);
  const ago = sinceBreak("s", t + 80_000);
  assert.equal(ago, 80);
  const look = changed(settled(hits, hits, 7), hits, 0, hits, 7, ago!);
  assert.equal(sproutsAt(7 - look.since, SEAM_RESPAWN_SECONDS), sproutsAt(80, SEAM_RESPAWN_SECONDS));
  assert.ok(sproutsAt(80, SEAM_RESPAWN_SECONDS) > 1);
  assert.equal(7 - settled(0, hits, 7, 1).since, SPENT_PLAYED, "reloading straight after the break does not replay the burst");
  // nothing is made of a note that cannot be right
  assert.equal(sinceBreak("s", t + 400_000), null);
  assert.equal(sinceBreak("s", t - 1), null);
  saved.set("veyrmarch.char", "b");
  assert.equal(sinceBreak("s", t + 80_000), null);
  for (const raw of ["{", "7", "null", '{"s":"x"}']) { saved.set("veyrmarch.seams.b", raw); assert.equal(sinceBreak("s", t), null); }
  // a rock struck to nothing writes the note itself; one found broken does not
  const rock = seamMesh("wall", 2);
  saved.delete("veyrmarch.seams.b");
  rock.seam("found", 0, 4, 3, false)(0);
  assert.equal(sinceBreak("found"), null);
  const show = rock.seam("mined", 1, 4, 3, false);
  for (const left of [3, 2, 1, 0]) show(left);
  assert.ok(sinceBreak("mined")! < 5);
});

test("spent, sprouting and ready each stand at their own height, and never drop back", () => {
  assert.equal(heapAt(0, SEAM_RESPAWN_SECONDS), HEAP_LOW, "spent: flat until the first sprout");
  assert.equal(heapAt(SPENT_PLAYED, SEAM_RESPAWN_SECONDS), HEAP_LOW);
  let last = HEAP_LOW, sprouts = 0;
  const steps = new Set<string>();
  for (let age = 0; age <= SEAM_RESPAWN_SECONDS + 20; age += 0.5) {
    const h = heapAt(age, SEAM_RESPAWN_SECONDS), n = sproutsAt(age, SEAM_RESPAWN_SECONDS);
    assert.ok(h >= last && n >= sprouts, `age ${age}`);
    if (n > sprouts) steps.add(last.toFixed(3)); // each sprout opens on a heap that has finished its last step
    last = h; sprouts = n;
  }
  assert.equal(steps.size, LUMPS);
  assert.ok(Math.abs(last - HEAP_GROWN) < 1e-9);
  // the rubble has no collider, so it must stay low; and every whole rock stands well above it
  assert.ok(HEAP_GROWN <= 1);
  for (const shape of ["boulder", "pillar", "wall"] as const) {
    const geo = seamMesh(shape, 1).mesh.geometry;
    geo.computeBoundingBox();
    assert.ok(geo.boundingBox!.max.y > HEAP_GROWN * 1.5, shape);
  }
});

test("the wound opens on the side struck, and the ore nearest it falls first", () => {
  for (const shape of ["boulder", "pillar", "wall"] as const) {
    const geo = seamMesh(shape, 1).mesh.geometry, p = geo.getAttribute("position"), part = geo.getAttribute("aLump");
    const corners: Point[] = [], lumps: Point[] = [];
    for (let i = 0; i < p.count; i++) {
      if (part.getW(i)) lumps[part.getW(i) - 1] = [part.getX(i), part.getY(i), part.getZ(i)];
      else corners.push([p.getX(i), p.getY(i), p.getZ(i)]);
    }
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, from: Point = [Math.sin(a) * 4, 2, Math.cos(a) * 4], w = woundAt(corners, from, shape === "wall");
      assert.ok(corners.includes(w));
      assert.ok(w[1] > 0.3 && w[1] < 2.2, `${shape} wound at ${w[1]} m: within a swing`);
      if (shape === "wall") assert.ok(w[2] > 0, "a wall is struck on its open side");
      else assert.ok((w[0] * from[0] + w[2] * from[2]) / 4 / Math.hypot(w[0], w[2]) > 0.7, `${shape} from ${k}: faces the striker`);
      const turns = lumpTurns(lumps, w), packed = packTurns(turns), away = lumps.map((l) => Math.hypot(l[0] - w[0], l[1] - w[1], l[2] - w[2]));
      assert.deepEqual([...turns].sort(), [1, 2, 3, 4, 5, 6, 7, 8]);
      assert.equal(away[turns.indexOf(8)], Math.min(...away));
      assert.equal(away[turns.indexOf(1)], Math.max(...away));
      // what the shader unpacks
      assert.deepEqual(turns.map((_, i) => (Math.floor(packed[i < 4 ? 0 : 1] / 8 ** (i % 4)) % 8) + 1), turns);
    }
    assert.ok(woundAt(corners, [0, 0, 0], false).every(Number.isFinite), "standing on it is no trouble");
  }
});

test("later blows go into the wound the first one opened", () => {
  const { mesh, seam } = seamMesh("boulder", 1), show = seam("w", 0, 4, 3, false), wound = mesh.geometry.getAttribute("aWound");
  const look = (x: number, z: number) => mesh.onBeforeRender(null as never, null as never, { matrixWorld: new THREE.Matrix4().makeTranslation(x, 1, z) } as never, null as never, null as never, null as never);
  look(5, 0); show(3);
  const first = [wound.getX(0), wound.getZ(0)];
  assert.ok(first[0] > 0.3);
  look(-5, 0); show(2); show(1); show(0);
  assert.deepEqual([wound.getX(0), wound.getZ(0)], first);
  show(4); show(3);
  assert.ok(wound.getX(0) < -0.3, "a seam that returned is opened afresh");
});

test("a rock found worked keeps the side it was struck from, for that character", () => {
  const saved = new Map<string, string>([["veyrmarch.char", "a"]]);
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) } });
  const visit = (x: number) => {
    const { mesh, seam } = seamMesh("pillar", 1), wound = mesh.geometry.getAttribute("aWound");
    mesh.onBeforeRender(null as never, null as never, { matrixWorld: new THREE.Matrix4().makeTranslation(x, 1, 0) } as never, null as never, null as never, null as never);
    return { show: seam("p", 0, 6, 3, false), at: () => [wound.getX(0), wound.getY(0), wound.getZ(0)] };
  };
  const first = visit(5);
  assert.equal(woundOf("p"), null, "looking at a rock notes nothing");
  first.show(5);
  const struck = first.at();
  assert.ok(struck[0] > 0.3);
  // reloaded and seen from the other side: many hits down, or only one, which reads just like a first blow
  for (const left of [2, 5]) {
    const again = visit(-5);
    again.show(left);
    assert.deepEqual(again.at(), struck);
  }
  // broken: kept while it regrows, and let go once it has returned, seen or not
  noteBreak("p", 1000);
  assert.ok(woundOf("p", 1000 + 80_000));
  assert.equal(woundOf("p", 1000 + 400_000), null);
  noteWound("p", struck as Point);
  const back = visit(-5);
  back.show(1); back.show(0); back.show(6); back.show(5);
  assert.ok(back.at()[0] < -0.3, "a seam that returned is opened afresh");
  saved.set("veyrmarch.char", "b");
  const other = visit(-5);
  other.show(2);
  assert.ok(other.at()[0] < -0.3, "another character's rock has its own wound");
  // a note that cannot be right is passed over
  for (const raw of ["{", "7", "[]", '{"p":"x"}', '{"p":null}', '{"p":{"at":[1,2]}}', '{"p":{"at":[9,9,9]}}']) {
    saved.set("veyrmarch.wounds.b", raw);
    const v = visit(-5); v.show(2);
    assert.ok(v.at().every(Number.isFinite) && v.at()[0] < -0.3, raw);
  }
  noteWound("q", [0.1234, 1, 2]);
  assert.deepEqual(woundOf("q"), [0.123, 1, 2]);
});

test("the rock comes apart in chunks of several facets, each moving as one", () => {
  for (const shape of ["boulder", "pillar", "wall"] as const) {
    const geo = seamMesh(shape, 1).mesh.geometry, p = geo.getAttribute("position"), l = geo.getAttribute("aLump");
    const facets = new Map<string, number>();
    for (let i = 0; i < p.count; i += 3) if (!l.getW(i)) {
      const at = (k: number) => [l.getX(k), l.getY(k), l.getZ(k)].join();
      assert.ok(at(i) === at(i + 1) && at(i) === at(i + 2), "a facet is never torn");
      assert.ok(Math.hypot(l.getX(i) - p.getX(i), l.getY(i) - p.getY(i), l.getZ(i) - p.getZ(i)) < 1.8, "a chunk is close by its facets");
      facets.set(at(i), (facets.get(at(i)) ?? 0) + 1);
    }
    assert.equal(facets.size, CHUNKS, shape);
    assert.ok([...facets.values()].filter((n) => n >= 3).length >= CHUNKS * 0.7, `${shape}: ${[...facets.values()]}`);
  }
});

test("what a seam pays is always ore already lying at its foot when the last blow lands", () => {
  for (const [name, ore] of Object.entries(ORES)) for (const left of [1, 2])
    assert.ok(LUMPS - lumpsFor(left, ore.hits) >= ore.yield, `${name}, ${left} left`);
});

test("ore knocked off a rock on a bank is told how the bank lies, in the rock's own space", () => {
  const rock = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(10, 3, -4);
  const near = (a: number[], b: number[]) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} is not ${b}`));
  near(slopeAt(rock, () => 3), [0, 0]);
  near(slopeAt(rock, (x) => x * 0.2), [0, 0.2]); // turned a quarter, the rock's z runs along the world's x
  near(slopeAt(rock, (_x, z) => z * 0.2), [-0.2, 0]);
  near(slopeAt(rock, (x) => x * 9), [0, 0.7]); // a cliff is not followed
});

test("a rock answers the pick by how many blows it takes, from loose stone to the deepest ore", () => {
  assert.equal(temper(ORES.stone.hits), 0);
  assert.equal(temper(ORES.graveiron.hits), 1);
  const ores = Object.values(ORES).sort((a, b) => a.hits - b.hits);
  for (let i = 1; i < ores.length; i++) assert.ok(temper(ores[i].hits) >= temper(ores[i - 1].hits));
  const rock = seamMesh("wall", 1), kind = rock.mesh.geometry.getAttribute("aKind");
  rock.seam("hard", 0, 7, 1, true);
  assert.deepEqual([kind.getX(0), kind.getY(0), kind.getZ(0), kind.getW(0)], [1, 0, 1, 1]);
});
