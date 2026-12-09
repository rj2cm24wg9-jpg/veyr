import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLIPS, hitWindow, loadClips, markers, parseClips, resetClips, setClips, sfxAt, speed, steps, stride, trail } from "./markers.ts";

// today's `hitAt` for every clip, as `startAction` in Game.ts was called before CB-00
const TODAY: Record<string, number> = { light1: 0.36, light2: 0.36, light3: 0.42, heavy: 0.3, cast: 0.3, "gather.mine": 0.45, "gather.revive": 0.85 };

test("with no clips file every clip hits at today's hitAt, armed or not", () => {
  resetClips();
  for (const [k, h] of Object.entries(TODAY)) {
    for (const armed of [true, false]) assert.deepEqual(hitWindow(k, armed), { at: h, from: h, to: h }, k);
    assert.equal(markers.hitWindow(k).at, h);
  }
  assert.deepEqual(Object.keys(CLIPS).filter((k) => CLIPS[k].hitAt !== undefined).sort(), Object.keys(TODAY).sort());
  assert.equal(hitWindow("no-such-clip").at, Infinity);
});

test("fallback trail, sounds, steps and speed are today's rules", () => {
  resetClips();
  for (const k of ["light1", "light2", "light3", "heavy"]) {
    assert.deepEqual(trail(k), { from: TODAY[k] * 0.45, to: Math.min(0.95, TODAY[k] + 0.3) });
    assert.deepEqual(sfxAt(k), [{ at: 0, id: "swing" }]);
  }
  for (const k of ["cast", "gather.mine", "gather.revive", "run"]) assert.equal(trail(k), null);
  assert.deepEqual(sfxAt("cast"), []);
  assert.deepEqual(steps("run"), [0, 0.5]);
  assert.deepEqual(steps("light1"), []);
  assert.equal(stride("run"), 1.15);
  assert.equal(stride("sprint"), 1.6);
  assert.equal(stride("heavy"), null);
  // Running_A plays at rate move / 1.45, move = speed / SPEEDS.walk (4.2)
  assert.ok(Math.abs(speed("run")! - 1.45 * 4.2) < 1e-9);
  assert.ok(Math.abs(speed("walk")! - 0.8 * 4.2) < 1e-9);
  assert.equal(speed("heavy"), null);
});

test("Game.ts takes every hit time through the accessor", () => {
  const src = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  for (const k of Object.keys(TODAY)) assert.ok(src.includes(`hitWindow("${k}"`) || (k.startsWith("light") && src.includes("hitWindow(a, ")), k);
  // no literal hit fraction left on a hitting action
  assert.equal(/startAction\("(light[123]|heavy|cast|gather)", [^,]+, \d/.test(src.replace(/startAction\("light1", 0\.4, 0\.4\);\s*P\.hitDone = true;/, "")), false);
});

test("an authored clips file moves the window into action time", () => {
  resetClips();
  const ok = setClips({
    version: 1, model: "adv_knight",
    clips: {
      "2H_Melee_Attack_Chop": { active: [0.38, 0.5], trail: [0.3, 0.56], sfx: [{ at: 0.32, id: "swing" }] },
      "Unarmed_Melee_Attack_Punch_B": { active: [0.3, 0.42] },
      Running_A: { step: [0.1, 0.6], speed: 5.5 },
    },
  });
  assert.equal(ok, true);
  const h = hitWindow("heavy"); // scrub 0.2 + at * 0.6
  assert.ok(Math.abs(h.from - 0.3) < 1e-9 && Math.abs(h.to - 0.5) < 1e-9 && h.at === h.from);
  const tr = trail("heavy")!;
  assert.ok(Math.abs(tr.from - 1 / 6) < 1e-9 && Math.abs(tr.to - 0.6) < 1e-9);
  assert.ok(Math.abs(sfxAt("heavy")[0].at - 0.2) < 1e-9);
  // light2 armed has no markers (falls back); bare-handed reads the punch clip
  assert.equal(hitWindow("light2").at, 0.36);
  assert.ok(Math.abs(hitWindow("light2", false).at - 0.3) < 1e-9);
  assert.deepEqual(steps("run"), [0.1, 0.6]);
  assert.equal(speed("sprint"), 5.5);
  assert.equal(stride("run"), 1.15);
  resetClips();
  assert.equal(hitWindow("heavy").at, 0.3);
});

test("a missing or malformed file falls back without an error", async () => {
  resetClips();
  assert.equal(parseClips(null), null);
  assert.equal(parseClips({ version: 2, model: "adv_knight", clips: {} }), null);
  assert.equal(setClips("<!doctype html>"), false);
  // a bad clip is dropped, the good ones kept
  const f = parseClips({ version: 1, model: "adv_knight", clips: { a: { active: [0.6, 0.2] }, b: { step: [2] }, c: { active: [0.2, 0.4] } } })!;
  assert.deepEqual(Object.keys(f.clips), ["c"]);
  assert.equal(await loadClips("/models/adv_knight.clips.json", async () => ({ ok: false, json: async () => ({}) })), false);
  assert.equal(await loadClips("x", async () => ({ ok: true, json: async () => { throw new SyntaxError("Unexpected token <"); } })), false);
  assert.equal(await loadClips("x", async () => { throw new TypeError("network"); }), false);
  for (const [k, h] of Object.entries(TODAY)) assert.equal(hitWindow(k).at, h);
  assert.equal(await loadClips("x", async () => ({ ok: true, json: async () => ({ version: 1, model: "adv_knight", clips: { "1H_Melee_Attack_Stab": { active: [0.36, 0.49] } } }) })), true);
  assert.ok(Math.abs(hitWindow("light3").at - 0.4) < 1e-9); // (0.36 - 0.1) / 0.65
  resetClips();
});
