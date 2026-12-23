import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { BEASTS, footOf, LASTS, MARK, PEOPLE, PRINTS, SOAK, soakOf, Tracks, type Print, type Underfoot, type Walker } from "./tracks.ts";
import { ContactShadows } from "./dusk.ts";

const flat = () => 0;
const on = (u: Underfoot) => () => u;
/** Walks a body along +z at `speed` for `metres`, looked at 60 times a second. */
function walk(w: Walker, speed: number, metres: number, under: Underfoot = "grass", t = new Tracks()): Print[] {
  const out: Print[] = [];
  let now = 10;
  t.step([w], now, on(under), flat);
  for (let d = 0; d < metres; d += speed / 60) { w.z += speed / 60; now += 1 / 60; out.push(...t.step([w], now, on(under), flat)); }
  return out;
}
const body = (foot: Walker["foot"], more: Partial<Walker> = {}): Walker => ({ x: 5, y: 0, z: 0, r: 0.5, who: {}, foot, ...more });

test("each kind leaves its own print, a ghost none", () => {
  assert.deepEqual([footOf("deer", true), footOf("horse", true), footOf("wolf", true), footOf("goblin", false), footOf("ghost", false)], ["hoof", "shoe", "paw", "boot", "none"]);
  assert.ok(walk(body("hoof"), 2, 5).every((p) => p.mark === MARK.hoof));
  assert.equal(walk(body("none"), 2, 5).length, 0);
});

test("prints fall left and right of the way it went, and point along it", () => {
  const p = walk(body("boot"), 2, 6);
  assert.ok(p.length > 4);
  for (let i = 0; i < p.length; i++) {
    assert.ok(Math.abs(p[i].yaw) < 1e-6);
    if (i) assert.ok((p[i].x - 5) * (p[i - 1].x - 5) < 0, "one foot after the other");
  }
});

test("a bolting deer's prints are further apart than a grazing one's", () => {
  assert.ok(walk(body("hoof"), 8, 20).length < walk(body("hoof"), 1, 20).length * 0.6);
});

test("stone and planks take no print; blood shows on both", () => {
  for (const u of ["stone", "wood"] as const) {
    assert.equal(walk(body("paw"), 2, 6, u).length, 0);
    const b = walk(body("paw", { hurt: true }), 2, 6, u);
    assert.ok(b.length > 1 && b.every((p) => p.mark === MARK.blood));
  }
  assert.ok(walk(body("hoof"), 2, 6).every((p) => p.mark !== MARK.blood), "unhurt, no blood");
});

test("nothing is printed by standing, by a door taken, or in the air", () => {
  const t = new Tracks();
  const w = body("boot");
  for (let i = 0; i < 60; i++) assert.equal(t.step([w], i / 60, on("grass"), flat).length, 0);
  w.x += 40;
  assert.equal(t.step([w], 1.02, on("grass"), flat).length, 0);
  assert.equal(walk(body("boot", { y: 1 }), 3, 8).length, 0);
});

test("a body thrown back scrapes the ground without a gap, and does not step", () => {
  const p = walk(body("boot", { thrown: true }), 5, 3);
  assert.ok(p.length > 5 && p.every((q) => q.mark === MARK.skid));
  for (let i = 1; i < p.length; i++) assert.ok(p[i].z - p[i].long < p[i - 1].z + p[i - 1].long, "each length meets the last");
  assert.ok(walk(body("boot", { thrown: true }), 5, 3, "stone").every((q) => q.mark === MARK.scuff), "stone is scuffed, not rutted");
});

test("a crowd never rubs out a trail, and the oldest print gives way", () => {
  const t = new Tracks();
  const deer = walk(body("hoof"), 2, 5, "grass", t).map((p) => p.slot);
  const crowd = walk(body("boot"), 2, 200, "grass", t).map((p) => p.slot);
  assert.ok(crowd.length > PEOPLE && Math.max(...crowd) < PEOPLE);
  assert.ok(deer.every((s) => s >= PEOPLE && s < PRINTS));
  assert.equal(BEASTS + PEOPLE, PRINTS);
});

test("prints share the shadows' one draw call, and are gone when they have faded", () => {
  const scene = new THREE.Group();
  const c = new ContactShadows(scene);
  const w = { ...body("hoof"), yaw: 0, far: true };
  let now = 1;
  const look = () => c.update([w], flat, 0.7, { now, day: 1, under: on("grass") });
  look();
  assert.equal(c.mesh.count, 0, "too far off for a shadow");
  for (let i = 0; i < 120; i++) { w.z += 0.05; now += 1 / 60; look(); }
  const size = (i: number) => Math.abs(c.mesh.instanceMatrix.array[i * 16]) + Math.abs(c.mesh.instanceMatrix.array[i * 16 + 2]);
  const sized = () => { let n = 0; for (let i = 0; i < c.mesh.count; i++) if (size(i) > 0) n++; return n; };
  const prints = sized();
  assert.ok(prints > 1);
  assert.equal(scene.children.length, 1);
  w.far = false;
  look();
  assert.equal(sized(), prints + 1, "and its shadow");
  w.far = true;
  look();
  assert.equal(sized(), prints, "the shadow goes with it, the prints stay");
  now += LASTS.beast + 1;
  look();
  assert.equal(c.mesh.count, 0);
  c.dispose();
});

test("what is laid on a frame that is never drawn still reaches the graphics card on the next one that is", () => {
  const c = new ContactShadows(new THREE.Group());
  const w = { ...body("hoof"), yaw: 0, far: true };
  const card = new Float32Array(c.mesh.instanceMatrix.array.length);
  const send = () => {
    const a = c.mesh.instanceMatrix;
    for (const r of a.updateRanges) card.set(a.array.subarray(r.start, r.start + r.count), r.start);
    a.clearUpdateRanges();
  };
  for (const undrawn of [3, 400]) {
    for (let i = 0; i < undrawn; i++) {
      w.z += 0.3;
      w.far = i % 2 > 0;
      c.update([w], flat, 0.7, { now: 1 + i / 60, day: 1, under: on("grass") });
    }
    assert.ok(c.mesh.instanceMatrix.updateRanges.length < 80, "and they do not pile up");
    send();
    assert.deepEqual(card, c.mesh.instanceMatrix.array);
  }
  c.dispose();
});

test("another player's screen sees a foe thrown back by how it moves, and only then", () => {
  // walk() goes along +z; facing -z it is going backwards
  const back = walk(body("boot", { led: true, yaw: Math.PI }), 5, 2);
  assert.ok(back.length > 3 && back.every((p) => p.mark === MARK.skid));
  assert.ok(walk(body("boot", { led: true, yaw: 0 }), 6, 4).every((p) => p.mark === MARK.boot), "charging");
  assert.ok(walk(body("boot", { led: true, yaw: Math.PI }), 1.8, 4).every((p) => p.mark === MARK.boot), "backing off on its feet");
  assert.ok(walk(body("boot", { led: true, yaw: Math.PI / 2 }), 5, 4).every((p) => p.mark === MARK.boot), "circling");
});

/** A wounded deer's trail laid in the dry, then `seconds` of rain this hard: how many marks are left to draw. */
function after(rain: number, seconds: number) {
  const c = new ContactShadows(new THREE.Group());
  const w = { ...body("hoof", { hurt: true }), yaw: 0, far: true };
  let now = 1;
  const look = (r: number) => c.update([w], flat, 0.7, { now, day: 1, rain: r, under: on("grass") });
  for (let i = 0; i < 180; i++) { w.z += 0.05; now += 1 / 60; look(0); }
  const laid = c.mesh.count;
  for (let t = 0; t < seconds; t += 0.25) { now += 0.25; look(rain); }
  const left = c.mesh.count;
  c.dispose();
  return { laid, left };
}

test("rain washes a trail out, harder rain sooner; dry ground keeps it", () => {
  const dry = after(0, SOAK.skid * 3);
  assert.ok(dry.laid > 0);
  assert.equal(dry.left, dry.laid, "a dry trail outlives any rain's work");
  assert.equal(after(1, SOAK.print + 1).left, 0);
  assert.ok(after(0.5, SOAK.print + 1).left > 0);
  assert.equal(after(0.5, SOAK.print * 2 + 1).left, 0);
  assert.equal(after(0, LASTS.beast + 5).left, 0, "but not for ever");
  assert.ok(SOAK.blood < SOAK.print && SOAK.print < SOAK.skid);
});

test("a print made in the rain starts whole: only rain that falls on it counts", () => {
  const c = new ContactShadows(new THREE.Group());
  const w = { ...body("hoof"), yaw: 0, far: true };
  let now = 1;
  const look = () => c.update([w], flat, 0.7, { now, day: 1, rain: 1, under: on("grass") });
  for (let i = 0; i < 400; i++) { now += 0.25; look(); }
  assert.equal(c.mesh.count, 0);
  for (let i = 0; i < 60; i++) { w.z += 0.05; now += 1 / 60; look(); }
  assert.ok(c.mesh.count > 0);
  c.dispose();
});

/** Shoved along -z, facing +z, by a blow that dies away; everything laid, and where it came to rest. */
function shove(more: Partial<Walker>, who: object, under: Underfoot = "dirt", speed = 12) {
  const t = new Tracks();
  const w = body("boot", { who, yaw: 0, ...more });
  const out: Print[] = [];
  const ends: number[] = [];
  let now = 5;
  for (let v = speed; now < 6.5; v *= 0.9) {
    if ("kz" in who) (who as { kx: number; kz: number }).kz = -v;
    w.z -= v / 60; now += 1 / 60;
    out.push(...t.step([w], now, on(under), flat));
    ends.push(...t.slides.filter((s) => s.end).map((s) => s.z));
  }
  return { out, ends, z: w.z };
}

test("a slide leaves the floor's own scrape, and a heap where it stops in earth", () => {
  const marks = (u: Underfoot) => [...new Set(shove({ thrown: true }, {}, u).out.map((p) => p.mark))];
  assert.deepEqual(marks("dirt"), [MARK.skid, MARK.heap]);
  assert.deepEqual(marks("grass"), [MARK.skid, MARK.heap]);
  assert.deepEqual(marks("stone"), [MARK.scuff]);
  assert.deepEqual(marks("wood"), [MARK.scratch]);
  const { out, ends, z } = shove({ thrown: true }, {});
  const heaps = out.filter((p) => p.mark === MARK.heap);
  assert.equal(heaps.length, 1);
  assert.equal(ends.length, 1);
  assert.equal(new Set(out.filter((p) => p.mark === MARK.skid).map((p) => p.seed)).size, 1, "one scrape, one grain");
  assert.ok(heaps[0].z < ends[0] && Math.abs(heaps[0].z - z) < 0.6, "ahead of the body, the way it was going");
});

test("a heavier body leaves a wider scrape and a bigger heap", () => {
  const [a, b] = [0.5, 1].map((r) => shove({ thrown: true, r }, {}).out);
  assert.ok(b[0].wide > a[0].wide * 1.5 && b.at(-1)!.wide > a.at(-1)!.wide * 1.5);
});

test("a player struck back slides too: by its own word here, by how it moves on another's screen", () => {
  const skids = (r: { out: Print[] }) => r.out.filter((p) => p.mark === MARK.skid).length;
  assert.ok(skids(shove({}, { kx: 0, kz: 0 })) > 3);
  assert.ok(skids(shove({}, { cid: "b" })) > 3);
  assert.equal(skids(shove({ yaw: Math.PI }, { kx: 0, kz: 0 })), 0, "a lunge is not a shove");
  assert.equal(skids(shove({ foot: "shoe" }, { kx: 0, kz: 0 })), 0, "nor does a rider scrape");
  assert.equal(skids(shove({}, { cid: "b" }, "dirt", 3)), 0, "backing away from a foe is walking");
  assert.equal(skids(shove({}, { kx: 0, kz: 0, y: 2, def: { id: "boe" } })), 0, "a boss in the air touches nothing");
});

test("a charge that stops short heaps the earth up", () => {
  const t = new Tracks();
  const w = body("paw", { r: 0.95, who: {} });
  const out: Print[] = [];
  for (let i = 0; i < 90; i++) { if (i < 60) w.z += 9 / 60; out.push(...t.step([w], 5 + i / 60, on("dirt"), flat)); }
  const heap = out.filter((p) => p.mark === MARK.heap);
  assert.equal(heap.length, 1);
  assert.ok(heap[0].z > w.z);
});

test("every mark fades by itself, and rain takes each in its own time", () => {
  for (const mark of Object.values(MARK)) assert.ok(soakOf(mark) > 0);
  assert.equal(soakOf(MARK.heap), SOAK.heap);
  assert.equal(soakOf(MARK.paw), SOAK.print);
  assert.ok(shove({ thrown: true }, {}, "stone").out.every((p) => p.lasts <= LASTS.people));
});

test("the shader tells marks apart by the whole number, never by the roll behind the point", () => {
  const c = new ContactShadows(new THREE.Group());
  const { vertexShader, fragmentShader } = c.mesh.material as THREE.ShaderMaterial;
  c.dispose();
  // a skid of 6.7 once went the way of the spray, and lay across its own trail
  assert.deepEqual([...vertexShader.matchAll(/aKind\.x\s*[<>]=?\s*([\d.]+)/g)].map((m) => m[1]).filter((n) => +n > 1 && +n % 1), [], "a half-way mark splits a kind in two");
  assert.ok(!fragmentShader.includes("aKind"));
});

test("a slide ends once, though it stutters or the body is taken away first", () => {
  const go = (speeds: number[], gone: boolean) => {
    const t = new Tracks();
    const w = body("boot", { who: {}, thrown: true, yaw: 0 });
    const out: Print[] = [];
    let ends = 0;
    let now = 5;
    const look = (l: Walker[]) => { out.push(...t.step(l, now, on("dirt"), flat)); ends += t.slides.filter((s) => s.end).length; };
    for (const v of speeds) { now += 0.1; w.z -= v * 0.1; look([w]); }
    if (gone) for (let i = 0; i < 20; i++) { now += 0.1; look([]); }
    return { slots: new Set(out.filter((p) => p.mark === MARK.heap).map((p) => p.slot)).size, ends };
  };
  assert.deepEqual(go([0, 9, 9, 0, 9, 9, 0, 0], false), { slots: 1, ends: 1 });
  assert.deepEqual(go([0, 9, 9, 9], true), { slots: 1, ends: 1 });
  assert.deepEqual(go([0, 9, 9, 0, 0], true), { slots: 1, ends: 1 });
  const twice = go([0, 9, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 9, 9, 0], false);
  assert.deepEqual(twice, { slots: 2, ends: 2 }, "two blows, two heaps");
});
