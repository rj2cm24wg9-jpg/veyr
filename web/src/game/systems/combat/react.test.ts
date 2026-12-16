import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { REACT_HEAVY, REACT_LIGHT, REACT_MAX, REACT_STAGGER_TIME, REACT_TIME, reactDone, reactEnvelope, reactOffset, reactSide } from "./react.ts";

const foe = (yaw: number) => ({ x: 0, z: 0, yaw });

test("side from the blow's position: front, back, left, right, at any yaw", () => {
  for (const yaw of [0, 0.7, 2.4, -1.9]) {
    const f = { x: Math.sin(yaw), z: Math.cos(yaw) };
    const l = { x: Math.cos(yaw), z: -Math.sin(yaw) };
    assert.equal(reactSide(foe(yaw), { x: 3 * f.x, z: 3 * f.z }), "front", `front ${yaw}`);
    assert.equal(reactSide(foe(yaw), { x: -3 * f.x, z: -3 * f.z }), "back", `back ${yaw}`);
    assert.equal(reactSide(foe(yaw), { x: 3 * l.x, z: 3 * l.z }), "left", `left ${yaw}`);
    assert.equal(reactSide(foe(yaw), { x: -3 * l.x, z: -3 * l.z }), "right", `right ${yaw}`);
  }
});

test("a hit from behind plays the back reaction (leans forward), from the front leans back", () => {
  const t = 0.05;
  assert.ok(reactOffset("back", t).pitch > 0 && reactOffset("back", t).roll === 0);
  assert.ok(reactOffset("front", t).pitch < 0);
  assert.ok(reactOffset("left", t).roll > 0 && reactOffset("right", t).roll < 0);
});

test("four directions give four distinct, mirrored offsets", () => {
  const o = (s: "front" | "back" | "left" | "right") => reactOffset(s, 0.05);
  assert.equal(o("front").pitch, -o("back").pitch);
  assert.equal(o("left").roll, -o("right").roll);
  const set = new Set(["front", "back", "left", "right"].map((s) => JSON.stringify(o(s as "front"))));
  assert.equal(set.size, 4);
});

test("the flinch rises fast, falls to nothing, and is bigger for a heavy and a stagger", () => {
  assert.equal(reactEnvelope(0), 0);
  assert.equal(reactEnvelope(0.05), 1);
  assert.ok(reactEnvelope(0.1) > reactEnvelope(0.2) && reactEnvelope(0.2) > 0);
  assert.equal(reactEnvelope(REACT_TIME), 0);
  assert.equal(reactEnvelope(-1), 0);
  assert.equal(reactEnvelope(NaN), 0);
  assert.ok(Math.abs(reactOffset("front", 0.05).pitch) === REACT_LIGHT);
  assert.ok(Math.abs(reactOffset("front", 0.05, { heavy: true }).pitch) === REACT_HEAVY);
  assert.ok(Math.abs(reactOffset("front", 0.05, { heavy: true, staggered: true }).pitch) <= REACT_MAX);
  assert.ok(reactOffset("front", 0.4, { staggered: true }).pitch !== 0 && reactOffset("front", 0.4).pitch === 0);
  assert.ok(reactDone(REACT_TIME) && !reactDone(REACT_TIME, true) && reactDone(REACT_STAGGER_TIME, true));
});

test("mobs.ts applies it only behind veyrmarch.ff.reacts and does not change damage, AI or state", () => {
  const m = readFileSync(new URL("../../play/mobs.ts", import.meta.url), "utf8");
  assert.ok(m.includes('ff("reacts")') && m.includes("reactSide(") && m.includes("reactOffset("));
  assert.ok(readFileSync(new URL("../../../ui/flags.ts", import.meta.url), "utf8").includes('"reacts"'));
  const src = readFileSync(new URL("./react.ts", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/\bdmg\b|\bhp\b|\bstate\b/.test(src), "no damage, health or AI state in the module");
});

import { Flinch } from "./react.ts";

test("boss flinch: leans away from the blow, softer than a mob, and ends upright", () => {
  const f = new Flinch();
  assert.equal(f.step(0.1, false), null, "nothing before a blow");
  f.hit({ x: 0, z: 0, yaw: 0 }, { x: 0, z: 5 }, true);
  const mid = f.step(0.05, false)!;
  assert.ok(mid.pitch < 0 && mid.pitch >= -0.34 * 0.6 - 1e-9, "front blow leans back, scaled: " + mid.pitch);
  assert.equal(mid.roll, 0);
  const end = f.step(1, false)!;
  assert.deepEqual(end, { pitch: 0, roll: 0 }, "one upright frame at the end");
  assert.equal(f.step(0.1, false), null, "then nothing");
});
