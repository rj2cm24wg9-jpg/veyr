import * as THREE from "three";
import assert from "node:assert/strict";
import test from "node:test";
import { SEAMS, type Ore } from "../data/mining.ts";
import { Colliders } from "./collide.ts";
import { mineFloor, mineInside } from "./mineLayout.ts";
import { board as slate, HALTS } from "./seam-halts.ts";
import { DRIVE, ENDS, ROLL, TUBFUL, type Seat } from "./seam-ride.ts";
import { railAt, TIPS } from "./seam-line.ts";
import { gaze } from "./seam-rock.ts";
import type { Voice } from "./seam-sound.ts";
import { FULL, spoilTub } from "./seam-tub.ts";

const store = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
const OX = 17000, real = performance.now;
let clock = 1e6;
test.beforeEach(() => { store.clear(); performance.now = () => clock; });
test.afterEach(() => { performance.now = real; });

/** A tub with a player who is moved as Game.ts moves one: legs, walls, the ground, and then the zone. */
function stand(note: object, fps = 60) {
  store.set("veyrmarch.tub.local", JSON.stringify(note));
  const land = new Colliders(), said: string[] = [], heard = { n: 0 };
  const me = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, dead: false, zone: "mine" as "mine" | "over", action: "none", phase: 1 };
  type Mate = { x: number; y: number; z: number; yaw: number; dead: boolean; zone: "mine" | "over" };
  const mates: Mate[] = [], root = new THREE.Group();
  const floor = (x: number, z: number) => mineFloor(x - OX, z);
  const seat: Voice & Seat = { audio: { tone: () => void heard.n++, hiss: () => void heard.n++, step: () => void heard.n++ }, players: () => [me, ...mates], stops: [], lift: () => 0, say: (s) => void said.push(s) };
  const tub = spoilTub(root, floor, OX, land.scoped("mine"), seat);
  const dt = 1 / fps;
  tub.tick(); // it reads its note on the first frame
  const step = (ax = 0, az = 0) => {
    clock += 1000 * dt;
    const k = 1 - Math.exp(-dt * (ax || az ? 10 : 14));
    me.vx += (ax - me.vx) * k; me.vz += (az - me.vz) * k;
    const nx = me.x + me.vx * dt, nz = me.z + me.vz * dt;
    if (mineInside(nx - OX, nz)) { me.x = nx; me.z = nz; }
    Object.assign(me, land.resolve(me.x, me.z, 0.42));
    me.y = floor(me.x, me.z) + seat.lift(me.x, me.z);
    tub.tick();
  };
  const run = (s: number, ax = 0, az = 0) => { for (let i = 0; i < s * fps; i++) step(ax, az); };
  /** The prompts in reach, the way Game.ts asks for them. */
  const offers = () => seat.stops.filter((s) => Math.hypot(s.x - me.x, s.z - me.z) <= s.r && s.label()).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
  const key = (name: string) => { const it = offers().find((s) => s.label()!.startsWith(name)); assert.ok(it, `no "${name}" here`); it.act(); };
  /** Beside the tub, looking up or down the gallery, and on. */
  const board = (way: number, side = 1) => {
    const z = tub.state().z, { x, yaw } = railAt(z);
    Object.assign(me, { x: OX + x + side * 1.4 * Math.cos(yaw), z: z - side * 1.4 * Math.sin(yaw) });
    gaze.set(0, 0, way);
    step(); step();
    key("Ride to ");
  };
  const ridden = () => offers().some((s) => s.label()!.startsWith("Step off"));
  return { heard, root, mates, tub, me, step, run, offers, key, board, ridden, said, seat, land, floor };
}
const EMPTY = { loads: [], heap: [], upper: [] };
/** In the open: on the cave's floor, and not inside the tub. */
const safe = (s: ReturnType<typeof stand>, why: string) => {
  const z = s.tub.state().z, x = OX + railAt(z).x;
  assert.ok(mineInside(s.me.x - OX, s.me.z), `in the rock: ${why}`);
  assert.ok(Math.hypot(s.me.x - x, s.me.z - z) > 0.8, `in the tub: ${why}`);
  assert.ok(Math.abs(s.me.y - s.floor(s.me.x, s.me.z)) < 0.05, `off the ground: ${why}`);
};

test("left to itself it halts at every stop there and back, and puts you down on open floor by the board", () => {
  const s = stand({ z: 20, ...EMPTY });
  for (const [way, i] of [[1, 1], [1, 2], [1, 3], [1, 4], [-1, 3], [-1, 2], [-1, 1], [-1, 0], [1, 1]]) {
    const { z: end, name } = HALTS[i];
    s.board(way);
    assert.equal(s.tub.signs?.bound(), i);
    s.run(0.6);
    let last = s.me.z, t = 0;
    for (; s.ridden() && t < 40; t += 1 / 60) {
      s.step();
      assert.ok(Math.abs(s.me.z - last) < 0.3, "never at a jump");
      assert.ok(mineInside(s.me.x - OX, s.me.z), `through the rock at ${s.me.z.toFixed(1)}`);
      last = s.me.z;
    }
    s.run(0.5);
    assert.equal(s.tub.state().z, end);
    assert.ok(t < 8 && !s.ridden(), `${t.toFixed(1)} s`);
    safe(s, name);
    const { x, z } = s.me;
    s.run(1);
    assert.deepEqual([s.me.x, s.me.z], [x, z], "clear of the post as well");
  }
});

test("driven, it goes by every stop, and the prompt names the one it would halt at", () => {
  for (const fps of [60, 30, 12]) for (const way of [1, -1]) {
    const s = stand({ z: way > 0 ? ENDS[0] : ENDS[1], ...EMPTY }, fps), called: string[] = [];
    s.board(way); s.run(0.6);
    for (let i = 0; i < 30 * fps && s.ridden(); i++) {
      s.step(0, 4.2 * way);
      const label = s.offers().find((o) => o.label()!.startsWith("Step off"))?.label();
      if (label && called.at(-1) !== label) called.push(label);
    }
    assert.equal(s.tub.state().z, way > 0 ? ENDS[1] : ENDS[0]);
    assert.deepEqual(called, (way > 0 ? HALTS.slice(1) : HALTS.slice(0, -1).reverse()).map((h) => `Step off · ${h.name}`));
  }
});

test("let go of anywhere at any speed, it halts at the stop it named", () => {
  for (const way of [1, -1]) for (let hold = 0.3; hold < 8; hold += 0.37) {
    const s = stand({ z: way > 0 ? ENDS[0] : ENDS[1], ...EMPTY });
    s.board(way); s.run(0.6); s.run(hold, 0, 4.2 * way);
    s.step(); s.step();
    const to = HALTS[s.tub.signs!.bound()];
    assert.ok(s.said.at(-1)!.startsWith(`Next stop: the ${to.name}.`));
    s.run(9);
    assert.equal(s.tub.state().z, to.z, `${way}, ${hold.toFixed(2)} s`);
  }
});

test("a stop is called once, and never to somebody who is getting off or has arrived", () => {
  const calls = (s: ReturnType<typeof stand>) => s.said.filter((t) => t.startsWith("Next stop")).length;
  const s = stand({ z: 28, ...EMPTY });
  s.board(1); s.run(0.6);
  for (let i = 0; i < 8; i++) { s.run(0.15, 0, 4.2); s.run(0.1); }
  assert.equal(calls(s), 1, "tapping forward");
  s.run(1.5, 0, 4.2);
  const before = calls(s);
  s.run(0.5, 4.2, 0);
  assert.ok(!s.ridden());
  assert.equal(calls(s), before, "stepping off");
  const e = stand({ z: 28, ...EMPTY });
  e.board(1);
  for (let i = 0; i < 600 && e.tub.state().z !== ENDS[1]; i++) e.step(0, 4.2);
  assert.equal(e.tub.state().z, ENDS[1]);
  e.step(0, 4.2); e.step(); e.step();
  assert.ok(e.ridden());
  assert.equal(calls(e), 1, "at the end of the line");
});

test("the prompt names the stop you look toward, and its lantern is lit and no other", () => {
  const s = stand({ z: 45, ...EMPTY });
  const { x, yaw } = railAt(45);
  Object.assign(s.me, { x: OX + x + 1.4 * Math.cos(yaw), z: 45 - 1.4 * Math.sin(yaw) });
  for (const [way, i] of [[1, 3], [-1, 1]]) {
    gaze.set(0, 0, way); s.run(1);
    assert.deepEqual(s.offers().map((o) => o.label()), [`Ride to ${HALTS[i].name}`]);
    assert.equal(s.tub.signs!.lit(), i);
  }
  Object.assign(s.me, { x: OX + railAt(30).x, z: 30 }); s.run(1);
  assert.equal(s.tub.signs!.lit(), -1);
});

test("pushing along the rails is faster than running, and pushing the other way turns it round", () => {
  const s = stand({ z: 28, ...EMPTY });
  s.board(1); s.run(1.7);
  let z = s.me.z; s.run(0.5);
  assert.ok(Math.abs(s.me.z - z - ROLL / 2) < 0.1, "by itself");
  s.run(1.5, 0, 4.2);
  z = s.me.z; s.run(1, 0, 4.2);
  assert.ok(s.me.z - z > DRIVE - 0.3 && DRIVE > 6.4, "driven");
  s.run(4, 0, -4.2);
  z = s.me.z; s.run(0.5, 0, -4.2);
  assert.ok(s.ridden() && s.me.z < z - 3, "back the way it came");
  assert.equal(s.me.vx, 0);
});

test("a push aside steps off on that side, at any frame rate, wherever on the line, and a roll does at once", () => {
  for (const fps of [120, 60, 30, 8]) for (const at of [12, 30, 48, 58, 64, 75]) for (const side of [-1, 1]) for (const roll of [false, true]) {
    const why = `${fps} fps, from ${at}, side ${side}, ${roll ? "rolling" : "walking"}`;
    const s = stand({ z: at, ...EMPTY }, fps);
    s.board(1); s.run(1.2);
    assert.ok(s.ridden(), why);
    const from = s.me.x;
    if (roll) { s.me.action = "dodge"; s.me.x += side * 9 / fps; s.step(); s.me.action = "none"; } else s.run(0.5, 4.2 * side, 0);
    assert.ok(!s.ridden(), why);
    s.run(0.6);
    safe(s, why);
    if (mineInside(from - OX + side * 2.2, s.me.z)) assert.equal(Math.sign(s.me.x - OX - railAt(s.me.z).x), side, why);
    s.run(4);
    assert.equal(s.tub.state().goal, s.tub.state().z, "and it rolls to a stop by itself");
  }
});

test("whoever walked up to it with the key still down stays on", () => {
  const s = stand({ z: 28, ...EMPTY });
  s.board(1);
  s.run(1.5, -4.2, 0);
  assert.ok(s.ridden());
  s.run(0.3); s.run(0.6, -4.2, 0);
  assert.ok(!s.ridden());
});

test("the key gets you down as well; the prompts are for whoever is there, and for nobody while it is at work", () => {
  const s = stand({ z: 30, ...EMPTY });
  Object.assign(s.me, { x: OX + railAt(40).x, z: 40 });
  s.step();
  assert.equal(s.offers().length, 0, "out of reach");
  s.board(1); s.run(2);
  assert.deepEqual(s.offers().map((o) => o.label()), ["Step off · Cart Hall"]);
  s.key("Step off "); s.run(1);
  safe(s, "by the key");
  s.run(3); s.board(1); s.run(3.5, 0, 4.2); s.key("Step off "); s.run(5); s.board(-1); s.run(5, 0, -4.2);
  assert.equal(s.said.filter((t) => t.startsWith("Push along")).length, 1, "told how once");
  const full = stand({ z: 30, ...EMPTY, loads: Array(FULL).fill("iron") });
  for (let i = 0; i < 30; i++) { full.step(); const z = full.tub.state().z; Object.assign(full.me, { x: OX + railAt(z).x + 1.4, z }); assert.equal(full.offers().length, 0, "on its way to the tip"); }
});

test("it never comes before the seam: its own prompt is only there when nothing else is", () => {
  const { seat } = stand({ z: 30, ...EMPTY });
  for (const s of seat.stops as (Seat["stops"][number] & { fallback?: () => boolean; radius: number })[]) assert.equal(!!s.fallback?.(), s.radius < 5);
  assert.ok(seat.stops.length < 160);
});

test("a ride keeps the loads, and the work goes on where it left the tub", () => {
  const s = stand({ z: 30, loads: ["tin", "copper"], heap: ["iron"], upper: ["tin"] });
  s.board(1); s.run(1.2);
  s.tub.come(33); // a blow at a seam it is passing does not call it back
  s.run(3, 0, 4.2); s.key("Step off "); s.run(3);
  const { z, loads, heap, upper } = s.tub.state();
  assert.deepEqual([loads, heap, upper], [2, 1, 1]);
  assert.ok(z > 50);
  const note = JSON.parse(store.get("veyrmarch.tub.local")!);
  assert.deepEqual([note.z, note.loads], [z, ["tin", "copper"]]);
  const seam = SEAMS.find((q) => q.id === "seam_mine_blackiron_0")!;
  s.tub.come(seam.z); for (let i = 0; i < 3; i++) s.tub.load("blackiron", OX + seam.x, 1, seam.z);
  s.run(25);
  assert.deepEqual([s.tub.state().loads, s.tub.state().heap], [0, 2]);
});

test("a reload in the middle of a ride finds the tub near by with its loads, and nobody inside it", () => {
  const s = stand({ z: 10, loads: ["tin"], heap: [], upper: [] });
  s.board(1); s.run(4, 0, 4.2);
  const note = JSON.parse(store.get("veyrmarch.tub.local")!), at = s.me.z;
  assert.ok(Math.abs(note.z - at) < 10, `${note.z} and ${at}`);
  const b = stand(note);
  Object.assign(b.me, { x: OX + railAt(note.z).x, z: note.z });
  b.run(0.5);
  safe(b, "after the reload");
  assert.equal(b.tub.state().loads, 1);
});

test("death, a trip elsewhere and a change of character let go of the rider without moving them", () => {
  for (const how of ["dead", "sent", "zone"] as const) {
    const s = stand({ z: 20, ...EMPTY });
    s.board(1); s.run(2);
    if (how === "dead") s.me.dead = true;
    if (how === "zone") s.me.zone = "over";
    if (how !== "dead") Object.assign(s.me, { x: 40, z: 40 });
    const { x, z } = s.me;
    s.tub.tick(); s.tub.tick();
    assert.deepEqual([s.me.x, s.me.z], [x, z], how);
    assert.ok(!s.ridden());
    assert.equal(s.seat.lift(x, z), 0);
  }
  const s = stand({ z: 20, loads: ["gold"], heap: [], upper: [] });
  const other = { z: 60, loads: ["tin"], heap: [], upper: [] };
  store.set("veyrmarch.tub.b", JSON.stringify(other));
  s.board(1); s.run(1);
  store.set("veyrmarch.char", "b");
  s.step();
  assert.ok(!s.ridden());
  assert.deepEqual([s.tub.state().z, s.tub.state().loads], [60, 1]);
  assert.deepEqual(JSON.parse(store.get("veyrmarch.tub.b")!), other, "the other's tub is as they left it");
});

test("riding past both tips with their heaps full goes through neither", () => {
  const s = stand({ z: 10, loads: [], heap: Array(4).fill("iron"), upper: Array(4).fill("iron") });
  s.board(1); s.run(0.5);
  for (let i = 0; i < 1200 && s.ridden(); i++) {
    s.step(0, 4.2);
    for (const { z, side } of TIPS) { const { x, yaw } = railAt(z); assert.ok(Math.hypot(s.me.x - OX - x - side * 2.25 * Math.cos(yaw), s.me.z - z + side * 2.25 * Math.sin(yaw)) > 1.5); }
  }
});

test("a menu in a world of one's own holds the ride where it is", () => {
  const s = stand({ z: 28, ...EMPTY });
  s.board(1); s.run(1);
  const { x, z } = s.me;
  s.seat.held = true;
  for (let i = 0; i < 900; i++) { clock += 1000 / 60; s.tub.tick(); }
  assert.deepEqual([s.me.x, s.me.z], [x, z]);
  s.seat.held = false;
  s.run(1);
  assert.ok(s.ridden() && s.me.z > z + 3 && s.me.z < z + 6);
});

test("whoever leaves the mine from the board has left the tub", () => {
  const s = stand({ z: ENDS[0], ...EMPTY });
  s.board(1); s.run(0.2);
  assert.ok(s.ridden(), "a second press finds the ride, and not the way out behind it");
  clock += 5000; // elsewhere: nothing in the mine is told of the time
  Object.assign(s.me, { x: OX, z: 4 });
  s.run(2);
  assert.ok(!s.ridden());
  assert.deepEqual([s.me.x, s.me.z], [OX, 4], "where they came in, and nobody is moved");
});

test("a tub ridden up to daylight stands clear of the way in and out", () => {
  const s = stand({ z: 20, ...EMPTY });
  s.board(-1);
  for (let i = 0; i < 900; i++) { s.step(); if (s.ridden()) assert.ok(Math.hypot(s.me.x - OX, s.me.z - 1.5) > 2.6, "out of reach of the way out"); }
  assert.equal(s.tub.state().z, ENDS[0]);
  Object.assign(s.me, { x: OX, z: 4 });
  s.run(0.5);
  assert.deepEqual([s.me.x, s.me.z], [OX, 4]);
});

test("nobody is put down in a heap", () => {
  for (const { z, side } of TIPS) for (const off of [-1, -0.4, 0, 0.4, 1]) for (const how of ["key", "push"]) {
    const s = stand({ z: z - 8, loads: [], heap: Array(4).fill("iron"), upper: Array(4).fill("iron") });
    s.board(1);
    while (s.me.z < z + off) s.step();
    if (how === "key") s.key("Step off "); else for (let i = 0; i < 30 && s.ridden(); i++) s.step(4.2 * side, 0);
    let x = s.me.x;
    for (let i = 0; i < 60; i++) { s.step(); assert.ok(Math.abs(s.me.x - x) < 0.25, `thrown ${(s.me.x - x).toFixed(2)} at ${z}, ${off}, ${how}`); x = s.me.x; }
  }
});

test("a roll goes off on the side they lean to, whichever way they look; one they came with does not count", () => {
  for (const fps of [60, 30]) for (const side of [-1, 1]) for (const look of [-0.3, 0, 0.3]) for (const held of [0.05, 0.15]) {
    const s = stand({ z: 24, ...EMPTY }, fps);
    s.board(1); s.run(1);
    s.run(held, 4.2 * side, 0);
    // Game.ts rolls the way they face, for want of any way on them
    s.me.action = "dodge"; s.me.x += Math.sin(look) * 9 / fps; s.me.z += Math.cos(look) * 9 / fps;
    s.step(); s.me.action = "none"; s.run(1);
    assert.ok(!s.ridden());
    assert.equal(Math.sign(s.me.x - OX - railAt(s.me.z).x), side, `${fps} ${side} ${look} ${held}`);
  }
  const s = stand({ z: 24, ...EMPTY });
  s.me.action = "dodge";
  s.board(1); s.run(0.46);
  s.me.action = "none"; s.run(1);
  assert.ok(s.ridden());
});

test("their legs are still while they drive", () => {
  const s = stand({ z: 24, ...EMPTY }, 30);
  s.board(1); s.run(1);
  for (let i = 0; i < 60; i++) { s.me.phase += 0.4; s.step(0, 6.4); assert.equal(s.me.phase, 0); }
});

test("a rock that broke as they set out is in the tub, and is not thrown the length of the mine", () => {
  const s = stand({ z: 12, ...EMPTY });
  s.board(1); s.run(0.3);
  s.tub.come(12); s.tub.load("tin", OX + 1, 1, 12);
  s.run(4, 0, 4.2); s.key("Step off "); s.run(1);
  while (s.tub.state().z !== s.tub.state().goal) s.step();
  s.heard.n = 0; s.run(2);
  assert.equal(s.tub.state().loads, 1);
  assert.equal(s.heard.n, 0, "nothing lands in it");
});

test("others who ride are seen on a tub, and yours stays yours", () => {
  const s = stand({ z: 24, ...EMPTY }), tubs = () => s.root.children.filter((c) => c.name === "spoil-tub" && c.visible);
  assert.equal(tubs().length, 1);
  const at = (z: number) => ({ x: OX + railAt(z).x, z, y: s.floor(OX + railAt(z).x, z) });
  const mate = { ...at(40), yaw: railAt(40).yaw, dead: false, zone: "mine" as "mine" | "over" };
  s.mates.push(mate);
  s.step();
  assert.equal(tubs().length, 1, "on foot, though between the rails");
  for (const way of [1, -1]) {
    for (let z = 40, i = 0; i < 40; i++, z += way * 0.1) { Object.assign(mate, at(z), { yaw: railAt(z).yaw + (way > 0 ? 0 : Math.PI) }); mate.y += 0.385; s.step(); assert.equal(tubs().length, 2); assert.ok(Math.abs(tubs()[1].position.z - z - way) < 0.1, "ahead of them"); }
    Object.assign(mate, at(50)); s.step(); assert.equal(tubs().length, 1, "off again");
  }
  mate.y += 0.385; mate.zone = "over"; s.step();
  assert.equal(tubs().length, 1);
  assert.equal(s.tub.state().z, 24);
});

test("ore aboard is hauled straight up to the Lantern Room and weighed there, once", () => {
  for (const drive of [false, true]) {
    store.clear();
    const s = stand({ z: 62, loads: ["iron", "silver"], heap: [], upper: [] }), told = (re: RegExp) => s.said.filter((t) => re.test(t)).length;
    const beside = (way: number) => { const { z } = s.tub.state(), { x, yaw } = railAt(z); Object.assign(s.me, { x: OX + x + 1.4 * Math.cos(yaw), z: z - 1.4 * Math.sin(yaw), vx: 0, vz: 0 }); gaze.set(0, 0, way); s.step(); s.step(); return s.offers().map((o) => o.label()); };
    assert.deepEqual(beside(1), ["Ride to Dangerous Depths"], "going down it is a ride as ever");
    assert.deepEqual(beside(-1), ["Haul to Lantern Room"]);
    assert.equal(s.tub.signs!.bound(), 0);
    s.key("Haul to Lantern Room"); s.run(0.6);
    if (drive) { s.run(2, 0, -4.2); s.run(0.3); }
    assert.equal(told(/^Hauling/), 1);
    for (let i = 0; i < 60 * 30 && s.ridden(); i++) s.step();
    s.run(1);
    assert.equal(s.tub.state().z, ENDS[0], "past every stop on the way");
    assert.deepEqual(beside(-1), ["Weigh the haul"]);
    const heard = s.heard.n;
    s.key("Weigh the haul"); s.run(0.4);
    assert.ok(!s.ridden() && s.heard.n > heard);
    assert.equal(told(/^Haul weighed: worth 14 crowns at Holt's Smithy/), 1);
    assert.deepEqual(slate.haul, { ores: [["silver", 2], ["iron", 3]], crowns: 14 });
    assert.equal(s.tub.signs!.lit(), 0);
    assert.deepEqual(beside(-1), ["Ride to Abandoned Cut"], "weighed once");
    assert.equal(s.tub.state().loads, 2, "the tub's own work goes on");
    // and not again after a reload
    const b = stand(JSON.parse(store.get("veyrmarch.tub.local")!));
    Object.assign(s, b); assert.ok(!beside(1).includes("Weigh the haul"));
  }
});

test("the ore of a tub that filled and tipped itself is still owed its weighing, and nothing is weighed twice", () => {
  assert.equal(TUBFUL, FULL);
  const s = stand({ z: 6, loads: ["iron"], heap: [], upper: [] });
  const by = () => { s.run(30); s.tub.come(7.6); s.run(12); const { z } = s.tub.state(), { x } = railAt(z); Object.assign(s.me, { x: OX + x + 1.4, z }); s.step(); s.step(); };
  const mine = (...ores: Ore[]) => { for (const o of ores) { s.tub.load(o, OX, 1, 8); s.run(2); } };
  by(); s.key("Weigh the haul");
  assert.deepEqual(slate.haul?.ores, [["iron", 3]]);
  // four more fill it, and off it goes with all of them
  mine("gold", "coal", "tin", "coal"); by();
  assert.equal(s.tub.state().loads, 0);
  s.key("Weigh the haul");
  assert.deepEqual(slate.haul?.ores, [["gold", 2], ["coal", 6], ["tin", 3]]);
  // seven in a rush: five are tipped, and the same ore over again is no ore weighed before
  for (let i = 0; i < 7; i++) s.tub.load("iron", OX, 1, 8);
  by(); s.key("Weigh the haul");
  assert.deepEqual(slate.haul?.ores, [["iron", 21]]);
  assert.equal(s.tub.state().loads, 2);
  assert.ok(!s.offers().some((o) => o.label() === "Weigh the haul"));
  // a reload while it is on its way to the tip
  mine("silver", "silver", "silver"); s.run(1);
  assert.ok(s.tub.state().out);
  const b = stand(JSON.parse(store.get("veyrmarch.tub.local")!)), { z } = b.tub.state();
  Object.assign(b.me, { x: OX + railAt(z).x + 1.4, z }); gaze.set(0, 0, -1); b.step(); b.step();
  assert.deepEqual(b.offers().map((o) => o.label()), [z < 10 ? "Weigh the haul" : "Haul to Lantern Room"]);
});

test("the slate and what was weighed are each character's own", () => {
  const s = stand({ z: 6, loads: ["iron"], heap: [], upper: [] });
  const by = () => { const { z } = s.tub.state(), { x } = railAt(z); Object.assign(s.me, { x: OX + x + 1.4, z }); s.step(); s.step(); };
  by(); s.key("Weigh the haul");
  store.set("veyrmarch.tub.b", JSON.stringify({ z: 6, loads: ["iron"], heap: [], upper: [] }));
  store.set("veyrmarch.char", "b");
  by();
  assert.equal(slate.haul, null);
  s.key("Weigh the haul");
});
