import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { CLOD, damp, kick, MUDDY, PUFF, SPRAY, STEPPED, TINT } from "./spray.ts";
import { MARK, PRINTS, Tracks, type Slide, type Underfoot, type Walker } from "./tracks.ts";
import { ContactShadows } from "./dusk.ts";
import { StrikeScars } from "./scars.ts";

const flat = () => 0;
const on = (u: Underfoot) => () => u;
const dice = () => { let i = 0; return () => { const s = Math.sin(++i * 12.9) * 43758.5; return s - Math.floor(s); }; };
const slide = (more: Partial<Slide> = {}): Slide => ({ x: 0, z: 0, yaw: 0, speed: 6, r: 0.5, under: "dirt", end: false, ...more });
const foe = (more: Partial<Walker> = {}): Walker => ({ x: 5, y: 0, z: 0, r: 0.5, who: {}, foot: "boot", thrown: true, ...more });

/** Thrown along +z at `speed`, slowing to a stop as a blow does. */
function thrown(w: Walker, speed: number, under: Underfoot = "dirt") {
  const t = new Tracks();
  const out: Slide[] = [];
  let now = 5;
  for (let v = speed; now < 7; v *= 0.9) { t.step([w], now, on(under), flat); out.push(...t.slides); w.z += v / 60; now += 1 / 60; }
  return out;
}

test("a thrown body kicks up ground all the way, and once more where it stops", () => {
  const s = thrown(foe(), 12);
  assert.ok(s.length >= 3);
  assert.deepEqual(s.map((q) => q.end), s.map((_, i) => i === s.length - 1));
  assert.ok(Math.abs(s.at(-1)!.yaw) < 1e-6 && s.at(-1)!.speed > 6, "it lands as hard as it was thrown");
});

test("walking, a shuffle and a body in the air throw up nothing", () => {
  const onFoot = thrown(foe({ thrown: false }), 12);
  assert.ok(onFoot.every((q) => q.step && !q.end), "it steps, it does not slide");
  assert.equal(onFoot.flatMap((q) => kick(q, 0, dice())).length, 0);
  assert.equal(thrown(foe(), 2).filter((q) => q.end).length, 0);
  assert.equal(thrown(foe({ y: 1 }), 12).length, 0);
});

test("dry earth is dust and clods, grass has turf in it, stone only grit, planks only chips", () => {
  const of = (under: Underfoot, wet = 0) => kick(slide({ under, end: true }), wet, dice());
  assert.ok(of("dirt").some((b) => b.mark === PUFF) && of("dirt").some((b) => b.mark === CLOD));
  assert.ok(of("grass").some((b) => b.tint === TINT.turf));
  assert.ok(of("stone").length && of("stone").every((b) => b.mark === PUFF && b.tint === TINT.stone));
  assert.ok(of("wood").length && of("wood").every((b) => b.mark === CLOD && b.tint === TINT.wood));
  assert.ok(of("wood", 1).every((b) => b.tint === TINT.wood || b.tint === TINT.water));
  assert.equal(kick(slide({ under: "wood", step: true }), 1, dice()).length, 0, "feet leave planks alone");
  assert.ok(of("dirt", 1).length && of("dirt", 1).every((b) => b.tint === TINT.mud && b.lasts < 0.8), "wet: mud, and nothing hangs in the air");
  assert.ok(of("stone", 1).every((b) => b.tint === TINT.water));
  assert.ok(of("dirt").length > kick(slide(), 0, dice()).length, "the stop is the bigger kick");
});

test("rain turns the ground to mud, harder rain sooner, and it dries slowly", () => {
  const after = (rain: number, s: number, from = 0) => { let w = from; for (let t = 0; t < s; t += 0.1) w = damp(w, rain, 0.1); return w; };
  assert.ok(after(1, 3) > MUDDY && after(0.2, 3) < MUDDY && after(0.2, 14) > MUDDY);
  assert.ok(after(0, 20, 1) > MUDDY, "still mud soon after");
  assert.equal(after(0, 90, 1), 0);
});

test("it is drawn with the shadows, never more than its share, and is gone soon after", () => {
  const scene = new THREE.Group();
  const c = new ContactShadows(scene);
  const crowd = Array.from({ length: 12 }, (_, i) => ({ ...foe({ x: i }), yaw: 0 }));
  let now = 1;
  const look = () => c.update(crowd, flat, 0.7, { now, day: 1, rain: 0, under: on("grass") });
  for (let i = 0; i < 60; i++) { for (const w of crowd) w.z += 0.1; now += 1 / 60; look(); }
  assert.equal(scene.children.length, 1);
  assert.equal(c.mesh.count, c.mesh.instanceMatrix.count);
  assert.equal(c.mesh.count, 40 + PRINTS + SPRAY);
  now += 2;
  look();
  assert.ok(c.mesh.count <= 40 + PRINTS, "only the scrapes are left");
  c.dispose();
});

/** Goes along +z at `speed` for a second, then stands. */
function run(w: Walker, speed: number, under: Underfoot = "dirt") {
  const t = new Tracks();
  const out: Slide[] = [];
  let now = 5;
  for (let i = 0; i < 90; i++) { t.step([w], now, on(under), flat); out.push(...t.slides); if (i < 60) w.z += speed / 60; now += 1 / 60; }
  return out;
}
const beast = (more: Partial<Walker> = {}) => foe({ thrown: false, foot: "paw", ...more });

test("feet at a run kick up ground, at a walk only a boss's do", () => {
  assert.ok(run(beast(), 6).length > 3 && run(beast(), 6).every((s) => s.step));
  assert.equal(run(beast(), 2).length, 0);
  assert.ok(run(beast({ r: 0.95 }), 2).length > 0, "a boss treads heavily");
  assert.equal(run(beast({ far: true }), 6).length, 0, "too far off to see");
  assert.ok(run(beast({ foot: "boot", r: 0.5 }), 6).every((s) => s.light));
});

test("a charge that stops short digs in once; a runner on two feet does not", () => {
  const ends = (w: Walker, v: number) => run(w, v).filter((s) => s.end).length;
  assert.equal(ends(beast(), 11), 1);
  assert.equal(ends(beast(), 5), 0);
  assert.equal(ends(beast({ foot: "boot", r: 0.5 }), 11), 0);
});

test("people raise no dust, but splash; a beast's turf flies up behind it", () => {
  const step = (more: Partial<Slide>, wet = 0) => kick(slide({ step: true, ...more }), wet, dice());
  assert.equal(step({ light: true }).length, 0);
  assert.ok([TINT.mud, TINT.water].every((t) => step({ light: true }, 1).some((b) => b.tint === t)));
  assert.ok(step({ light: true, under: "stone" }, 1).every((b) => b.tint === TINT.water));
  assert.ok(step({ under: "grass" }).filter((b) => b.mark === CLOD).every((b) => b.vz < 0));
  assert.equal(step({ under: "wood" }, 1).length, 0);
  assert.ok(step({ r: 0.95, speed: 5 }).length > step({ speed: 5 }).length);
  assert.ok(step({ speed: 10 }).length > step({ speed: 5 }).length, "a charge throws up more than a run");
});

test("a pack on the run never takes a blow's share, and wet ground stays behind at a door", () => {
  const c = new ContactShadows(new THREE.Group());
  const kinds = (from: number, to: number) => { const a = c.mesh.geometry.getAttribute("aKind"); const o: number[] = []; for (let i = 40 + PRINTS + from; i < 40 + PRINTS + to; i++) if (a.getX(i) > 6.5) o.push(a.getW(i)); return o; };
  const pack = Array.from({ length: 10 }, (_, i) => ({ ...beast({ x: i }), yaw: 0 }));
  let now = 1;
  const look = (rain: number) => { now += 1 / 60; c.update(pack, flat, 0.7, { now, day: 1, rain, under: on("dirt") }); };
  for (let i = 0; i < 300; i++) { for (const w of pack) w.z += 0.1; look(1); }
  assert.equal(kinds(0, STEPPED).length, STEPPED);
  assert.equal(kinds(STEPPED, SPRAY).length, 0);
  assert.ok(kinds(0, STEPPED).includes(TINT.mud));
  for (const w of pack) w.x += 2000;
  for (let i = 0; i < 300; i++) { for (const w of pack) w.z += 0.1; look(0); }
  assert.ok(!kinds(0, STEPPED).includes(TINT.mud));
  c.dispose();
});

test("a slam rolls out dust in the dry and a crown of water and mud in the wet, all round it", () => {
  const slam = (wet: number, under: Underfoot = "dirt") => kick(slide({ slam: true, r: 2.4, under }), wet, dice());
  assert.ok(slam(0).every((b) => b.mark === PUFF && b.tint === TINT.earth));
  assert.ok([TINT.water, TINT.mud].every((t) => slam(1).some((b) => b.mark === CLOD && b.tint === t)));
  assert.ok(slam(1, "stone").every((b) => b.tint === TINT.water));
  for (const wet of [0, 1]) for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) assert.ok(slam(wet).some((b) => b.vx * sx > 0 && b.vz * sz > 0 && b.x * b.vx > 0));
  assert.equal(slam(1, "wood").length, 0);
});

test("a scar hears of the rain from whoever draws the ground, and its slam is thrown up once", () => {
  const time = { value: 5 };
  const root = new THREE.Group();
  const scars = new StrikeScars(root, time);
  const c = new ContactShadows(root);
  const look = (rain: number) => { time.value += 0.1; c.update([], flat, 0.7, { now: time.value, day: 1, rain, under: on("dirt") }); };
  look(0);
  assert.deepEqual(StrikeScars.wet.value.toArray(), [0, 0]);
  scars.add({ x: 0, z: 0, yaw: 0, shape: 0, size: 2.4, width: 0, half: 0 } as Parameters<StrikeScars["add"]>[0], 0, 0xd9663a);
  scars.add({ x: 3, z: 0, yaw: 0, shape: 2, size: 5, width: 1, half: 0 } as Parameters<StrikeScars["add"]>[0], 0, 0xd9663a);
  assert.equal(StrikeScars.slams.length, 1, "a charge is not a slam");
  look(0);
  assert.equal(c.mesh.count, 40 + PRINTS + STEPPED + 9);
  assert.equal(StrikeScars.slams.length, 0);
  for (let i = 0; i < 80; i++) look(1);
  assert.deepEqual(StrikeScars.wet.value.toArray(), [1, 1]);
  for (let i = 0; i < 300; i++) look(0);
  assert.ok(StrikeScars.wet.value.x < 0.7 && StrikeScars.wet.value.y === 0, "it drains");
  c.dispose();
  assert.equal(StrikeScars.wet.value.x, 0);
});

/** A foe that dies at once, looked at 60 times a second for `s` seconds. */
function dies(more: Partial<Walker> = {}, who: { kind?: string; def?: { id: string } } = {}, under: Underfoot = "dirt", s = 1.4, t = new Tracks()) {
  const m = { alive: true, deadT: 0, ...who };
  const w = foe({ who: m, thrown: false, ...more });
  let now = 5;
  const falls: { at: number; s: Slide }[] = [];
  const marks: { mark: number; x: number; z: number; wide: number; long: number }[] = [];
  const look = () => { marks.push(...t.step([w], now, on(under), flat).filter((p) => p.mark === MARK.fall)); falls.push(...t.slides.filter((q) => q.fall).map((q) => ({ at: m.deadT, s: { ...q } }))); now += 1 / 60; };
  for (let i = 0; i < 10; i++) look();
  m.alive = false; w.thrown = true; w.far = true;
  for (; m.deadT < s; m.deadT += 1 / 60) look();
  return { falls, marks, m, w, look, t };
}

test("a foe marks the ground once, as its body lands and not as it dies", () => {
  const { falls, marks, m, look } = dies();
  assert.equal(falls.length, 1);
  assert.equal(marks.length, 1);
  assert.ok(falls[0].at > 0.45 && falls[0].at < 0.65);
  assert.ok(dies({}, { kind: "skeleton" }).falls[0].at > 0.65, "a skeleton comes apart more slowly");
  assert.ok(dies({}, { def: { id: "boe" } }, "dirt", 3).falls[0].at > 1.5, "a boss dies in its own time");
  m.alive = true; m.deadT = 0; look();
  m.alive = false; m.deadT = 1; look();
  assert.equal(falls.length, 2, "risen, it can fall again");
});

test("people fall on their backs, beasts roll to their side, each the length of its body", () => {
  const man = dies().marks[0];
  assert.ok(man.z < -0.4 && Math.abs(man.x - 5) < 1e-6 && man.long > man.wide);
  const at = (kind: string) => dies({ foot: "hoof" }, { kind }).marks[0].x - 5;
  assert.ok(at("deer") > 0.2 && at("boar") < -0.2);
  assert.ok(dies({ r: 1 }).marks[0].long > man.long);
});

test("no hollow in stone or planks, in the air, or for one found already dead", () => {
  assert.deepEqual([dies({}, {}, "stone").marks.length, dies({}, {}, "stone").falls.length], [0, 1]);
  assert.equal(dies({}, {}, "wood").falls.flatMap((f) => kick(f.s, 0, dice())).length, 0);
  assert.equal(dies({ y: 1 }).falls.length, 0);
  const t = new Tracks();
  const w = foe({ who: { alive: false, deadT: 1.2 } });
  assert.equal([0, 1, 2].flatMap((i) => t.step([w], 5 + i / 60, on("dirt"), flat)).length, 0);
});

test("a landing body rolls dust out in the dry, and throws water and mud in the wet", () => {
  const thud = (wet: number, under: Underfoot = "dirt") => kick(slide({ under, fall: { wide: 0.55, long: 0.8 } }), wet, dice());
  assert.ok(thud(0).every((b) => b.tint === TINT.earth) && thud(0).some((b) => b.mark === PUFF));
  assert.ok(thud(0, "grass").some((b) => b.tint === TINT.turf));
  assert.ok(thud(0, "stone").every((b) => b.mark === PUFF && b.tint === TINT.stone));
  assert.ok([TINT.water, TINT.mud].every((k) => thud(1).some((b) => b.mark === CLOD && b.tint === k)));
  assert.ok(thud(1, "stone").every((b) => b.tint === TINT.water));
  for (const wet of [0, 1]) assert.ok(thud(wet).length <= 20 && thud(wet).every((b) => b.x * b.vx + b.z * b.vz > 0), "outward, and few enough that a pack fits");
});
