import * as THREE from "three";
import assert from "node:assert/strict";
import test from "node:test";
import { SHOPS, SELL_RATE } from "../data/shops.ts";
import { PLAY_ITEMS } from "../data/items.ts";
import { ORES, seamDrops, SEAM_RESPAWN_SECONDS, SEAMS } from "../data/mining.ts";
import { PORTALS } from "../data/zones.ts";
import { Colliders } from "./collide.ts";
import { CHAMBERS, mineFloor, mineHeadroom, mineInside } from "./mineLayout.ts";
import { backIn, board, brimming, BUYER, called, LOADS, HALTS, reckoning, weigh, haltAfter, haltFrom, haltSigns, tidings } from "./seam-halts.ts";
import { railAt, TIPS } from "./seam-line.ts";
import { TUBFUL } from "./seam-ride.ts";

const OX = 17000;

test("each stop asks for a better pick than the one before, and lists only ore that is really there", () => {
  assert.deepEqual(HALTS.map((h) => h.pick), ["Stone Pick", "Copper Pick", "Iron Pick", "Fangbreaker Pickaxe", "Soulbreaker Pickaxe"]);
  for (const [i, h] of HALTS.entries()) {
    if (i) assert.ok(h.tier > HALTS[i - 1].tier);
    assert.ok(h.ores.length >= 3 && h.ores.length <= 4);
    for (const ore of h.ores) assert.ok(SEAMS.some((s) => s.zone === "mine" && s.ore === ore && Math.abs(s.z - h.z) < 11), `${ore} by the ${h.name}`);
    assert.equal(Math.max(...SEAMS.filter((s) => s.zone === "mine" && HALTS.every((q) => Math.abs(q.z - s.z) >= Math.abs(h.z - s.z))).map((s) => ORES[s.ore].tier)), h.tier);
  }
});

test("the next stop is the first it can brake for, and there always is one", () => {
  assert.equal(haltAfter(30, 1), 2);
  assert.equal(haltAfter(30, -1), 1);
  assert.equal(haltAfter(40, 1, 8.5), 3, "too fast for the Cart Hall");
  assert.equal(haltAfter(40, 1, -8.5), 2, "rolling the other way it has all the room it needs");
  assert.equal(haltFrom(24, 1), 2, "not three metres on");
  assert.equal(haltFrom(81, 1), 4);
  for (let z = 6; z <= 83.6; z += 0.1) for (const way of [-1, 1]) assert.ok(HALTS[haltAfter(z, way, 8 * way)]);
});

test("what is said fits the pick in hand", () => {
  assert.equal(tidings(2), "Next stop: the Cart Hall. Iron and silver: you need an Iron Pick.");
  assert.equal(tidings(2, "wpn_soulbreaker_pick"), "Next stop: the Cart Hall. Iron and silver: your pick will do.");
  assert.equal(tidings(3, "wpn_stone_pick"), "Next stop: the Deep Gallery. Black iron: you need the Fangbreaker Pickaxe.");
  assert.equal(tidings(0, "wpn_fists"), "Next stop: the Lantern Room. Stone, copper and tin: you need a Stone Pick.");
  for (const [i, forged] of [[1, "bronze"], [2, "steel"], [3, "blackiron"]] as const) assert.ok(tidings(i, `wpn_home_${forged}_pick`).endsWith("your pick will do."), forged);
  for (const [i, h] of HALTS.entries()) { assert.ok(tidings(i).length < 90); assert.ok(h.ores.every((o) => called(o).length < 12)); }
});

test("the boards stand on open floor, over everybody's head and out of everybody's way", () => {
  const land = new Colliders(), root = new THREE.Group();
  const floor = (x: number, z: number) => mineFloor(x - OX, z);
  const signs = haltSigns(root, floor, OX, land), p = signs.mesh.geometry.getAttribute("position"), sign = signs.mesh.geometry.getAttribute("aSign");
  assert.ok(p.count / 3 <= 760, `${p.count / 3} triangles`);
  assert.equal(root.children.length, 1, "one draw");
  for (const { sign: z, side, out } of HALTS) {
    const { x, yaw } = railAt(z), at = (q: number, k = q + out): [number, number] => [x + side * k * Math.cos(yaw), z - side * k * Math.sin(yaw)], [px, pz] = at(2.35);
    assert.ok(mineInside(...at(2.7)));
    for (const k of [0.28, 1.35, 2.35]) assert.ok(mineHeadroom(...at(k)) > 3.25);
    for (const s of SEAMS) if (s.zone === "mine") assert.ok(Math.hypot(s.x - px, s.z - pz) > 1.7, `${s.id} is ${Math.hypot(s.x - px, s.z - pz).toFixed(2)} off`);
    // the chamber's own lamp, as zones/mine.ts stands them
    const i = HALTS.findIndex((h) => h.sign === z), c = CHAMBERS[i], lamp = [c.x + (i === 0 ? -1 : 1) * c.r * 0.55, c.z];
    for (const k of [0.36, 1.35, 2.35]) assert.ok(Math.hypot(at(k)[0] - lamp[0], at(k)[1] - lamp[1]) > 1.2, `a lamp in front of the ${c.name} board`);
    for (const tip of TIPS) assert.ok(Math.abs(tip.z - z) > 3);
    const [bx, bz] = at(1.35), under = land.resolve(OX + bx, bz, 0.42);
    assert.ok(Math.hypot(under.x - OX - bx, under.z - bz) < 1e-6, "you walk under the board");
    assert.ok(Math.hypot(land.resolve(OX + px + 0.05, pz, 0.42).x - OX - px) > 0.2, "and not through the post");
    assert.equal(land.hit(OX + px, pz, 0.25), false, "which stops neither the camera nor a bolt");
  }
  for (let i = 0; i < p.count; i++) {
    const h = HALTS[sign.getX(i)], { x, yaw } = railAt(h.sign), across = Math.abs((p.getX(i) - x) * Math.cos(yaw) - (p.getZ(i) - h.sign) * Math.sin(yaw));
    if (across < 2.2) assert.ok(p.getY(i) - mineFloor(p.getX(i), p.getZ(i)) > 1.9, "nothing hangs lower than a tall man");
  }
});

test("one lantern comes up as the last goes down", () => {
  const signs = haltSigns(new THREE.Group(), () => 0, 0);
  assert.equal(signs.lit(), -1);
  for (let i = 0; i < 30; i++) signs.light(3, 1 / 60);
  assert.equal(signs.lit(), 3);
  for (let i = 0; i < 30; i++) signs.light(1, 1 / 60);
  assert.equal(signs.lit(), 1);
  for (let i = 0; i < 60; i++) signs.light(-1, 1 / 60);
  assert.equal(signs.lit(), -1);
});

test("a haul is what those seams pay into the bag, at what the smith outside gives for it", () => {
  const haul = weigh({ iron: 2, silver: 1, gold: 1 });
  assert.deepEqual(haul.ores, [["gold", 2], ["silver", 2], ["iron", 6]]);
  // the same sum the long way: every drop of every seam, sold one by one as the realm does it
  const paid = (["iron", "silver", "iron", "gold"] as const).flatMap((o) => seamDrops(o, 9)).reduce((n, [id, k]) => n + k * Math.floor(PLAY_ITEMS[id].value * SELL_RATE), 0);
  assert.equal(haul.crowns, paid);
  const holt = SHOPS.find((s) => s.id === BUYER.id)!;
  assert.deepEqual([holt.name, SELL_RATE], [BUYER.name, BUYER.rate]);
  assert.ok(holt.buys && holt.zone === "kingdom");
  const said = reckoning(haul, "wpn_iron_pick");
  assert.equal(said, `Haul weighed: worth ${paid} crowns at Holt's Smithy in Harrenvale. Next pick: Fangbreaker Pickaxe.`);
  assert.equal(reckoning(haul, "wpn_iron_sword"), said, "with a sword drawn as well");
  assert.ok(!reckoning(weigh({ graveiron: 1 }), "wpn_iron_sword").includes("Next pick"));
  assert.equal(reckoning(weigh({ tin: 1 }), "wpn_soulbreaker_pick"), "Haul weighed: nobody buys it raw. Keep it for the forge.");
  assert.equal(weigh({ stone: 4, tin: 1 }).crowns, 0);
});

test("no board hangs before the camera of whoever comes in or turns back to the work, and whoever weighs a haul has it before them", () => {
  const signs = haltSigns(new THREE.Group(), (x, z) => mineFloor(x - OX, z), OX), p = signs.mesh.geometry.getAttribute("position"), kind = signs.mesh.geometry.getAttribute("aSign");
  const points: THREE.Vector3[] = [], letters: THREE.Vector3[] = [];
  for (let i = 0; i < p.count; i++) if (kind.getX(i) === 0) { const v = new THREE.Vector3().fromBufferAttribute(p, i); points.push(v); if (kind.getY(i) === 2) letters.push(v); }
  const door = PORTALS.find((t) => t.to === "mine")!, eye = new THREE.PerspectiveCamera(), q = new THREE.Vector3();
  assert.equal(door.tyaw, 0);
  // the camera of Game.ts over the shoulder, which the end wall of the mine brings close behind them
  const sees = (px: number, pz: number, yaw: number, pitch: number, [fov, aspect, shoulder, boom]: number[]) => {
    const y = mineFloor(px, pz) + 1.55, bx = -Math.sin(yaw) * Math.cos(pitch), bz = -Math.cos(yaw) * Math.cos(pitch), rx = -Math.cos(yaw) * shoulder, rz = Math.sin(yaw) * shoulder;
    let back = boom;
    for (let s = 0.6; s <= boom; s += 0.3) if (pz + bz * s < 0.75 || !mineInside(px + bx * s, pz + bz * s)) { back = Math.max(0.25, s - 0.65); break; }
    eye.fov = fov; eye.aspect = aspect; eye.updateProjectionMatrix();
    eye.position.set(px + bx * back + rx, y + Math.sin(pitch) * back, pz + bz * back + rz);
    eye.lookAt(px + rx * 0.9, y, pz + rz * 0.9); eye.updateMatrixWorld();
    return points.some((v) => q.copy(v).applyMatrix4(eye.matrixWorldInverse).z < -0.1 && (q.applyMatrix4(eye.projectionMatrix), Math.abs(q.x) < 1 && Math.abs(q.y) < 1));
  };
  for (const lens of [[60, 16 / 9, 0.45, 5.4], [60, 844 / 390, 0.45, 5.4], [60, 21 / 9, 0.45, 5.4], [70, 390 / 844, 0, 7.2]]) for (const pitch of [0.1, 0.22, 0.3]) {
    for (let z = door.tz; z < 10; z += 0.25) assert.ok(!sees(door.tx, z, 0, pitch, lens), `coming in, aspect ${lens[1].toFixed(2)} at ${z}`);
    // from the scales, back to the work
    for (let turn = -20; turn <= 20; turn += 5) assert.ok(!sees(2.63, 6.56, (turn * Math.PI) / 180, pitch, lens), `turning back, aspect ${lens[1].toFixed(2)} at ${turn} degrees`);
  }
  // set down by the tub, looking back at the daylight
  for (const v of letters) {
    const dx = v.x - 2.63, dz = 6.56 - v.z, dy = v.y - mineFloor(2.63, 6.56) - 1.6;
    assert.ok(dz > 3 && dz < 6.2 && Math.abs(dx / dz) < 0.35 && Math.abs(dy / dz) < 0.4, `${dx.toFixed(1)} ${dy.toFixed(1)} ${dz.toFixed(1)}`);
  }
});

test("a stop tells when all its seams of an ore are worked out, and how long until one is back", () => {
  const iron = SEAMS.filter((s) => s.zone === "mine" && s.ore === "iron" && Math.abs(s.z - 45) < 9.5).map((s) => s.id), silver = SEAMS.filter((s) => s.zone === "mine" && s.ore === "silver" && Math.abs(s.z - 45) < 9.5).map((s) => s.id);
  assert.ok(iron.length > 1 && silver.length);
  const broke = (gone: Record<string, number>) => (id: string) => gone[id] ?? null;
  const all = (ids: string[], ago: number) => Object.fromEntries(ids.map((id) => [id, ago]));
  assert.equal(backIn(2, "iron", broke({})), 0);
  assert.equal(backIn(2, "iron", broke(all(iron.slice(1), 5))), 0, "one still stands");
  assert.equal(backIn(2, "iron", broke(all(iron, 5))), 3);
  assert.equal(backIn(2, "iron", broke({ ...all(iron, 5), [iron[0]]: 100 })), 1, "the first of them");
  assert.equal(backIn(2, "iron", broke(all(iron, SEAM_RESPAWN_SECONDS))), 0);
  for (const [i, h] of HALTS.entries()) for (const o of h.ores) assert.ok(Number.isFinite(backIn(i, o, broke({}))), `${o} by the ${h.name}`);
  const ago = broke(all([...iron, ...silver], 40));
  assert.equal(tidings(2, "wpn_iron_pick", ago), "Next stop: the Cart Hall. Iron and silver: worked out, back in 2 min.");
  assert.ok(tidings(2, "wpn_stone_pick", ago).endsWith("you need an Iron Pick."), "the pick comes first");
  assert.ok(tidings(2, "wpn_iron_pick", broke(all(iron, 40))).endsWith("your pick will do."), "there is silver yet");
});

test("with a full tub's ore unweighed the stops call to the scales, until it is weighed", (t) => {
  const store = new Map<string, string>(), was = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
  t.after(() => { board.haul = null; if (was) Object.defineProperty(globalThis, "localStorage", was); else delete (globalThis as { localStorage?: unknown }).localStorage; });
  assert.equal(LOADS, TUBFUL);
  const owe = (owed: unknown, who = "local") => store.set(`veyrmarch.haul.${who}`, JSON.stringify({ seen: [], owed }));
  const signs = haltSigns(new THREE.Group(), () => 0, 0), run = (s: number) => { for (let i = 0; i < s * 60; i++) signs.light(-1, 1 / 60); };
  run(2); assert.equal(signs.call(), 0, "nothing mined");
  owe({ iron: 3, silver: 1 }); run(2); assert.equal(signs.call(), 0, "a tub with room in it");
  owe({ iron: 3, silver: 2 }); run(2); assert.equal(signs.call(), 1);
  assert.equal(signs.lit(), -1, "no stop is lit for it as one the tub makes for");
  // weighed: gone in half a second, not when next looked for
  owe({}); board.haul = weigh({ iron: 3, silver: 2 }); run(0.5); assert.equal(signs.call(), 0);
  owe({ iron: 9 }); run(2); assert.equal(signs.call(), 1);
  store.set("veyrmarch.char", "another"); run(2); assert.equal(signs.call(), 0, "each character's own");
  for (const bad of ["", "null", "[]", "{", '{"owed":7}', '{"owed":{"iron":"x","gold":-9,"tea":8}}']) { store.set("veyrmarch.haul.another", bad); assert.equal(brimming(), false, bad); }
});

test("each side of a board points its own way to the scales, and the lanterns swing there", () => {
  const signs = haltSigns(new THREE.Group(), () => 0, 0), geo = signs.mesh.geometry, p = geo.getAttribute("position"), kind = geo.getAttribute("aSign"), uv = geo.getAttribute("uv"), hang = geo.getAttribute("aHang"), n = geo.getAttribute("normal");
  const up = new Set<number>(), back = new Set<number>(), swings = HALTS.map(() => 0);
  for (let i = 0; i < p.count; i++) {
    const stop = kind.getX(i);
    // seen from further down the mine, going up to them, the strip from the head of the sheet; from above, the one at its foot
    if (kind.getY(i) === 3) { assert.equal(uv.getY(i) > 1 / 6, n.getZ(i) > 0); (n.getZ(i) > 0 ? up : back).add(stop); }
    if (hang.getW(i)) { swings[stop]++; assert.ok(Math.hypot(p.getX(i) - hang.getX(i), p.getZ(i) - hang.getZ(i)) < 0.2 && p.getY(i) < hang.getY(i) + 0.02); }
    if (kind.getY(i) === 1) assert.equal(hang.getW(i), 1, "the light swings with its lantern");
  }
  assert.deepEqual([[...up], [...back]], [[1, 2, 3, 4], [1, 2, 3, 4]], "at the scales themselves there is nowhere to point");
  assert.ok(swings.every((k) => k > 100 && k === swings[0]));
});

test("the lanterns show the way out to the smith, and down or up to the hall a new pick opens", (t) => {
  t.after(() => { board.cue = null; board.flare = 0; });
  const signs = haltSigns(new THREE.Group(), () => 0, 0), run = (s: number) => { for (let i = 0; i < s * 60; i++) signs.light(-1, 1 / 60); };
  board.cue = { at: -1, strip: "", here: "To Holt's Smithy", sum: { due: 14, have: 0 } };
  board.flare = 3; run(2); assert.equal(signs.call(), 0, "not before the haul has been read");
  run(3); assert.equal(signs.call(), 1);
  const out = signs.way(0)!;
  assert.ok(out[0] < -0.8 && out[2] < 0, `the door is to the left of the board, and behind it: ${out}`);
  for (const i of [1, 2, 3, 4]) assert.equal(signs.way(i), null, "the rest is on the board by the door alone");
  board.cue = { at: 2, strip: "Cart Hall", here: "Your pick opens this" };
  run(3); assert.equal(signs.call(), 1);
  for (const i of [0, 1]) { const w = signs.way(i)!; assert.ok(w[2] > 0.8 && w[3] === 1, `down from stop ${i}`); }
  for (const i of [3, 4]) { const w = signs.way(i)!; assert.ok(w[2] < -0.8 && w[3] === 0, `up from stop ${i}`); }
  assert.deepEqual(signs.way(2)!.slice(0, 3).map(Math.abs), [0, 0, 0], "and there, no further");
  board.cue = null; run(2); assert.equal(signs.call(), 0);
});
