import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.[^/]+$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const { BENT, RUN, RUN_LENGTH, STIR, TOYS, TOY_S, leanOf, stir, trodden } = await import("./toy-road-line.ts");
const { TOY_KIT } = await import("./toy-road.ts");
const THREE = await import("three");
const { PULSE, living, pulseAt, seen } = await import("./warden-door.ts");
const { makeWay, roomy } = await import("./make-way.ts");
const { createHomesteadView } = await import("./homestead-view.ts");
const { emptyHomestead, snapPiece } = await import("../systems/homestead.ts");
const { Colliders } = await import("./collide.ts");
const { CREEPERS, GROVE, WATCHPOST } = await import("./warden-line.ts");
const { CASTLE_DOOR, PATH_MAIN, PATH_SHRINE } = await import("./layout.ts");
const { MOB_SPAWNS, NODE_DEFS, CACHE_DEFS } = await import("../data/world.ts");
const { distToPolyline } = await import("../engine/noise.ts");
const { readGlb } = await import("../engine/glbInfo.ts");

type P = { x: number; z: number };
const gap = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z);
const offRoad = (p: P) => Math.min(distToPolyline(p.x, p.z, PATH_MAIN), distToPolyline(p.x, p.z, PATH_SHRINE));

test("one unbroken root runs from Cookie's step into Bram's door", () => {
  assert.ok(gap(RUN[0], CASTLE_DOOR) < 8);
  const right = CREEPERS[2].pts[0]; // the root already lying along the right of his path
  assert.ok(gap(RUN[RUN.length - 1], right) < 0.8, "joins the root at the door");
  RUN.slice(1).forEach((p, i) => { assert.ok(p.s > RUN[i].s); assert.ok(gap(p, RUN[i]) < 2); });
  assert.ok(Math.abs(RUN_LENGTH / PULSE.gap - 3) < 0.5, "about three pulses on the road at once");
});

test("nothing solid stands on either road, by a spawn, or on what a quest or a gatherer needs", () => {
  const solid = [...TOYS, ...BENT.map((p) => ({ ...p, r: 0.35 * p.size }))];
  for (const p of solid) {
    assert.ok(offRoad(p) - p.r > 2.8, "the protected width of the road is clear");
    for (const [id, , x, z, zone] of MOB_SPAWNS) if (zone === "over") assert.ok(gap(p, { x, z }) > 2.5, id);
    for (const n of [...NODE_DEFS, ...CACHE_DEFS]) if (n.zone === "over" && n.x !== undefined && n.z !== undefined) assert.ok(gap(p, { x: n.x, z: n.z }) > 2, n.id);
    assert.ok(gap(p, { x: 8.6, z: 109.4 }) > 2.5, "room for the waystone at the fork"); // another branch's
    assert.ok(gap(p, WATCHPOST) > 3.5);
  }
  solid.forEach((p, i) => solid.slice(0, i).forEach((q) => assert.ok(gap(p, q) - p.r - q.r > 1.2, "room to walk between any two")));
});

test("the root keeps to one side of the road and never crosses it", () => {
  for (const p of RUN) assert.ok(offRoad(p) - p.r > 2.5, `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
});

test("the last toy looks at Bram, and they are taken further the nearer they are to him", () => {
  const last = TOYS[TOYS.length - 1], d = gap(last, GROVE);
  assert.ok((Math.sin(last.yaw) * (GROVE.x - last.x) + Math.cos(last.yaw) * (GROVE.z - last.z)) / d > 0.97);
  TOYS.slice(1, 4).forEach((p, i) => assert.ok(p.sink > TOYS[i].sink && p.tip > TOYS[i].tip));
});

test("only the ground along the root is trodden bare", () => {
  assert.ok(trodden(RUN[20].x, RUN[20].z));
  assert.ok(!trodden(-8, 130, 3));
  assert.ok(!trodden(-3, 64, 3));
});

test("the kit ships with every toy the road asks for, inside the hero-prop budget", () => {
  const path = new URL("../../../public" + TOY_KIT, import.meta.url), raw = readFileSync(path);
  const json = JSON.parse(raw.subarray(20, 20 + raw.readUInt32LE(12)).toString());
  assert.deepEqual(json.nodes.map((n: { name: string }) => n.name).sort(), [...new Set(TOYS.map((p) => p.part))].sort());
  assert.ok(readGlb(path.pathname).tris <= 3000);
});

test("Low leaves out only what lies in the earth or faces it", () => {
  const box = (y: number) => {
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0, y, 0);
    g.setAttribute("color", new THREE.Float32BufferAttribute(new Array(72).fill(1), 3));
    return living(g);
  };
  const count = (y: number) => seen(box(y), () => 0).getAttribute("position").count / 3;
  assert.equal(count(-2), 0, "buried");
  assert.equal(count(0.5), 10, "standing: all but its underside");
  assert.equal(count(4), 12, "overhead: whole");
});

test("two players on the road see the same pulse, always running towards Bram", () => {
  const now = 1_798_000_000_000, away = Math.abs(pulseAt(now + 1000) - pulseAt(now) + PULSE.gap) % PULSE.gap;
  assert.ok(Math.abs(away - PULSE.speed) < 1e-3, "nine metres on, a second later, whatever the page's age");
  assert.ok(pulseAt(now) >= 0 && pulseAt(now) < PULSE.gap);
});

test("a homestead that already stands on the road is left alone: the root dives under it, the toy and its collider go, and both come back", () => {
  const world = new THREE.Group(), col = new Colliders(), home = createHomesteadView(col, () => 0), toy = TOYS[1], far = TOYS[4];
  world.add(home.root);
  const way = makeWay(world);
  for (const p of [toy, far]) col.circle(p.x, p.z, p.r, way.solid(roomy(p)));
  // three points standing for the toy, then the root's own line
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([...[0, 1, 2].flatMap((y) => [toy.x, y, toy.z]), ...RUN.flatMap((p) => [p.x, 0.3, p.z])], 3));
  const settle = way.settle(g, [{ count: 3, way: roomy(toy) }, { count: RUN.length, way: "strand" }]), y = (i: number) => g.getAttribute("position").getY(i);
  const on = RUN.reduce((a, p, i) => (gap(p, toy) < gap(RUN[a], toy) ? i : a), 0), start = 3;
  settle();
  assert.equal(y(0), 0);
  assert.ok(col.hit(toy.x, toy.z, 0.3));

  const floors = [toy, RUN[on]].map((p) => snapPiece("floor", p.x, p.z, 0));
  home.refresh({ ...emptyHomestead(), pieces: floors }, true);
  settle();
  assert.ok(y(2) < 0, "all of the toy is under the ground");
  assert.ok(y(start + on) < -0.5, "the root is under the floor");
  assert.ok(Math.abs(y(start) - 0.3) < 1e-6 && Math.abs(y(start + RUN.length - 1) - 0.3) < 1e-6, "and nowhere else");
  assert.ok(!col.hit(toy.x, toy.z, 0.3), "nothing unseen to walk into");
  assert.ok(col.hit(far.x, far.z, 0.3));

  home.refresh(emptyHomestead(), true);
  settle();
  assert.equal(y(2), 2);
  assert.ok(Math.abs(y(start + on) - 0.3) < 1e-6);
  assert.ok(col.hit(toy.x, toy.z, 0.3));
});

test("a wall beside a toy only moves what it touches, whichever way it is turned", () => {
  for (const turn of [0, 1]) {
    const world = new THREE.Group(), home = createHomesteadView(new Colliders(), () => 0);
    world.add(home.root);
    home.refresh({ ...emptyHomestead(), pieces: [{ ...snapPiece("wall", 0, 0, turn), x: 0, z: 0 }] }, true);
    const { covered } = makeWay(world), at = (along: number, off: number) => (turn ? covered(off, along, 0.6) : covered(along, off, 0.6));
    assert.ok(at(0, 0.7) && at(1.5, 0));
    assert.ok(!at(0, 0.8) && !at(1.7, 0));
  }
});

test("a toy is thrown towards Bram as the pulse passes, and stands again before the next", () => {
  const over = Array.from({ length: 221 }, (_, i) => stir(i / 10));
  assert.equal(over[0], 0);
  assert.ok(Math.max(...over.slice(0, 40)) > 0.4 && Math.max(...over) === Math.max(...over.slice(0, 40)), "forward first, and that is the furthest it goes");
  assert.ok(Math.min(...over) < -0.1, "then back");
  assert.ok(Math.abs(stir(PULSE.gap)) * leanOf(TOYS.length - 1) < 0.002, "no jerk when the next one comes");
  TOYS.slice(1).forEach((_, i) => { assert.ok(TOY_S[i + 1] > TOY_S[i], "one after the other down the road"); assert.ok(leanOf(i + 1) > leanOf(i), "harder the nearer to him"); });
  assert.equal(leanOf(0), STIR.lean[0]);
});
