import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { Decal } from "../engine/fx.ts";
import { guardLine, heroGuard, noteCall, noteHealth, noteRolls, PARRY_WINDOW } from "./hero-guard.ts";
import { AIMED, flight, FOE, leapOf, ParryCue, readTell } from "./parry-cue.ts";

const DT = 1 / 60;
const mobs = readFileSync(new URL("../play/mobs.ts", import.meta.url), "utf8");
const attacks = (() => {
  const out: { kind: string; radius: number; line: string; num: (k: string) => number }[] = [];
  let kind = "", radius = 0;
  for (const line of mobs.slice(mobs.indexOf("export const MOBS"), mobs.indexOf("function critterRig")).split("\n")) {
    kind = /^ {2}([a-z_]+): \{/.exec(line)?.[1] ?? kind;
    radius = Number(/radius: ([\d.]+)/.exec(line)?.[1] ?? radius);
    if (line.includes("A({ name:")) out.push({ kind, radius, line, num: (k) => Number(new RegExp(`\\b${k}: ([\\d.]+)`).exec(line)?.[1]) });
  }
  return out;
})();

test("every beast that strikes with its body is known, as mobs.ts has it", () => {
  // mobs.ts belongs to other work: a beast missing here would have its star close long before it lands
  const body = attacks.filter((a) => a.num("shape") === 2 && (a.line.includes("body: true") || a.kind === "wolf" || a.kind === "horse"));
  assert.ok(body.length >= 11, `${body.length}`);
  for (const a of body) assert.deepEqual(leapOf(a.num("size"), a.num("width"), a.num("tell")), [a.num("size"), a.num("width"), a.num("lunge"), a.num("active"), a.radius, a.num("tell")], a.kind);
  for (const a of attacks.filter((a) => a.num("shape") === 2 && !body.includes(a))) assert.equal(leapOf(a.num("size"), a.num("width"), a.num("tell")), null, `${a.kind} thrusts, it does not leap`);
});

test("every aimed shot is known by its colour", () => {
  const own = attacks.filter((a) => a.line.includes("color: 0x"));
  assert.ok(own.length >= 9);
  for (const a of own) assert.ok(AIMED.has(Number(/color: (0x[0-9a-f]{6})/.exec(a.line)![1])), a.kind);
  const d = new Decal({ value: 0 });
  d.show(0, 0, 0, 0, 0, 2, 0.5, { color: 0x9ad070 });
  assert.equal(readTell(d.mesh)!.wants, "dodge");
  d.show(0, 0, 0, 0, 0, 2.2, 0.5, { color: 0x9ad070 });
  assert.equal(readTell(d.mesh), null, "a broodmother calling her young strikes nobody");
});

/** A wolf winds up and leaps at a hero `d` away: how long before it lands the star was whole, and how long it shone after the mark went. */
const pounce = (d: number, side = 0) => {
  const wolf = leapOf(4.8, 0.8, 0.55)!, lands = flight(wolf, Math.hypot(d, side)), scene = new THREE.Scene(), hero = new THREE.Group(), mark = new Decal({ value: 0 }), cue = new ParryCue();
  heroGuard.clock += 100;
  heroGuard.mark = { have: 0, need: 8, rank: 0, wider: 0 };
  scene.add(mark.mesh, hero);
  hero.position.set(side, 0, d);
  let whole = -1, any = false;
  for (let t = 0; t < 1.2; t += DT) {
    if (t < 0.55) mark.show(2, 0, 0, 0, 0, 4.8, t / 0.55, { color: FOE, w: 0.8 });
    else mark.hide();
    heroGuard.clock += DT;
    cue.step(hero, DT);
    const mesh = scene.children.find((c) => (c as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh | undefined;
    if (!mesh?.visible) continue;
    any = true;
    assert.ok(t < 0.55 + lands + 2 * DT, "gone once it has landed");
    // the amber slivers' length, less what the camera's distance adds: 1 while closing, 1.5 whole
    const m = new THREE.Matrix4(), centre = new THREE.Vector3(), one = new THREE.Vector3();
    for (let i = 4; i < 8; i++) { mesh.getMatrixAt(i, m); centre.add(one.setFromMatrixPosition(m)); }
    const near = Math.min(2, Math.max(0.3, centre.divideScalar(4).distanceTo(new THREE.Vector3(0, 0, 6)) / 6));
    if (whole < 0 && one.setFromMatrixScale(m).x / 0.32 / near > 1.2) whole = 0.55 + lands - t;
  }
  return { lands, whole, any };
};

test("the star waits for the pounce to arrive", () => {
  for (const d of [2.4, 3.2, 4]) {
    const p = pounce(d);
    assert.ok(p.lands > 0.1, `${p.lands}`);
    assert.ok(Math.abs(p.whole - PARRY_WINDOW) < 3 * DT, `at ${d} m it was whole ${p.whole} s before`);
  }
  assert.ok(!pounce(6).any, "it falls short: no star");
  assert.ok(!pounce(3, 2).any, "it goes past: no star");
});

test("an arrow says to leave its ring, and why it hurt", () => {
  heroGuard.clock += 100;
  const scene = new THREE.Scene(), hero = new THREE.Group(), d = new Decal({ value: 0 }), cue = new ParryCue();
  scene.add(d.mesh, hero);
  noteHealth(100);
  for (let t = 0; t < 0.75; t += DT) { heroGuard.clock += DT; d.show(0, 0, 0, 0, 0, 1.3, t / 0.75, { color: 0xffe0a0 }); cue.step(hero, DT); }
  assert.equal(guardLine(heroGuard, 0.8)!.title, "Dodge");
  assert.match(guardLine(heroGuard, 0.8)!.note, /where the ring is/);
  d.hide(); cue.step(hero, DT); heroGuard.clock += 0.15; noteHealth(87);
  assert.equal(guardLine(heroGuard, 0.8)!.title, "Struck");
  assert.match(guardLine(heroGuard, 0.8)!.note, /where the ring is/);
});

test("a roll or a hit is told at once, and the next blow after it still says dodge", () => {
  heroGuard.clock += 100;
  noteRolls(4, 12, 0); noteHealth(100);
  noteCall("dodge", 0.95, true);
  assert.equal(guardLine(heroGuard, 0.8)!.title, "Dodge");
  noteRolls(5, 12, 0);
  assert.equal(guardLine(heroGuard, 0.8)!.title, "Dodged", "no waiting for a clock the clean roll has slowed");
  heroGuard.clock += 0.3; noteCall("dodge", 0.95, true);
  assert.equal(guardLine(heroGuard, 0.8)!.title, "Dodge");
  noteHealth(80);
  assert.equal(guardLine(heroGuard, 0.8)!.title, "Struck");
});
