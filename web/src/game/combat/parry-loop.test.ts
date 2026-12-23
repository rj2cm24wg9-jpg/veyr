import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { Decal } from "../engine/fx.ts";
import { MARKS, markBonuses } from "../data/marks.ts";
import { loadCodex } from "../data/codex.ts";
import { hitFeedback, swingHit } from "../systems/combat/cues.ts";
import { guardFeedback } from "../systems/combat/impact.ts";
import { riposteFor } from "../systems/combat/riposte.ts";
import { guardLine, heroGuard, noteParry, PARRY_WINDOW } from "./hero-guard.ts";
import { closing, FOE, ParryCue, readTell, threatens } from "./parry-cue.ts";

const DT = 1 / 60;
const blow = () => swingHit({ attacker: "me", target: "foe", family: "sword", slot: "light1", t: 0, at: { x: 0, y: 1, z: 0 }, dmg: 10 });

test("the ground marks still say what the cue reads from them", () => {
  // engine/fx.ts and play/mobs.ts belong to other work: if either changes these, the star goes out without an error
  const d = new Decal({ value: 0 });
  assert.equal(readTell(d.mesh), null, "hidden");
  d.show(1, 3, 0, 4, 0.5, 2.6, 0.4, { color: FOE });
  const cone = readTell(d.mesh)!;
  assert.deepEqual([cone.x, cone.z, cone.reach, cone.progress, cone.ring], [3, 4, 2.6, 0.4, false]);
  d.show(2, 3, 0, 4, 0.5, 3.6, 0.4, { color: FOE, w: 0.6 });
  const line = readTell(d.mesh)!;
  assert.ok(Math.hypot(line.x - 3, line.z - 4) < 1e-6 && Math.abs(line.reach - 3.6) < 1e-6);
  d.show(1, 3, 0, 4, 0.5, 2.6, 0.4);
  assert.equal(readTell(d.mesh), null, "a boss's colour: not every blow of theirs can be parried");
  const mobs = readFileSync(new URL("../play/mobs.ts", import.meta.url), "utf8");
  assert.ok(mobs.includes(`0x${FOE.toString(16)}`) && mobs.includes("parryable: true"));
});

test("only a blow that would reach you is called", () => {
  const t = { x: 0, y: 0, z: 0, yaw: 0, reach: 2.6, ring: false, progress: 0.5 };
  assert.ok(threatens(t, 0, 2));
  assert.ok(!threatens(t, 0, -2), "behind it");
  assert.ok(!threatens(t, 0, 6), "out of reach");
  assert.ok(threatens({ ...t, ring: true }, 0, -2));
});

/** Winds a foe's blow up over `tell` seconds: how long before it lands the star is whole. */
const starFor = (tell: number) => {
  const scene = new THREE.Scene(), hero = new THREE.Group(), d = new Decal({ value: 0 }), cue = new ParryCue();
  scene.add(d.mesh, hero);
  hero.position.set(0, 0, 2);
  let whole = 0, set = 0;
  for (let t = 0; t < tell; t += DT) {
    d.show(1, 0, 0, 0, 0, 2.6, t / tell, { color: FOE });
    cue.step(hero, DT);
    const mesh = scene.children.find((c) => (c as THREE.InstancedMesh).isInstancedMesh) as THREE.InstancedMesh | undefined;
    if (!mesh?.visible) continue;
    set = Math.max(set, tell - t);
    const m = new THREE.Matrix4();
    mesh.getMatrixAt(4, m);
    if (new THREE.Vector3().setFromMatrixScale(m).x > 0.4) whole = Math.max(whole, tell - t);
  }
  d.show(1, 0, 0, 0, 0, 2.6, 1, { color: FOE });
  cue.step(hero, DT);
  assert.ok(!(scene.children.at(-1) as THREE.InstancedMesh).visible, "gone when the blow is loosed");
  return { whole, set };
};

test("the star is whole for exactly the parry window, and longer as Still Hand grows", () => {
  heroGuard.mark = { have: 0, need: 8, rank: 0, wider: 0 };
  for (const tell of [0.42, 0.75]) {
    const s = starFor(tell);
    assert.ok(Math.abs(s.whole - PARRY_WINDOW) <= 1.5 * DT, `${s.whole}`);
    assert.ok(s.set > s.whole + 0.12, "it can be seen coming");
  }
  heroGuard.mark = { have: 100, need: 100, rank: 3, wider: 0.09 };
  assert.ok(Math.abs(starFor(0.75).whole - 0.31) <= 1.5 * DT);
  heroGuard.mark = { have: 0, need: 8, rank: 0, wider: 0 };
  assert.equal(closing(2, PARRY_WINDOW), 0);
});

test("the count on the plaque is Still Hand's own", () => {
  const hand = MARKS.find((m) => m.id === "hand")!;
  const c = { ...loadCodex("nobody"), parries: hand.at[0] - 1 };
  assert.equal(markBonuses({ c, deaths: 0 }).parry, 0);
  assert.deepEqual(heroGuard.mark, { have: hand.at[0] - 1, need: hand.at[0], rank: 0, wider: 0 });
  c.parries++;
  const b = markBonuses({ c, deaths: 0 });
  assert.deepEqual(heroGuard.mark, { have: hand.at[0], need: hand.at[1], rank: 1, wider: b.parry });
});

test("parry, strike, riposte: the plaque says each, and only a riposte bursts", () => {
  const say = () => guardLine(heroGuard, 0.8);
  heroGuard.clock += 100;
  heroGuard.mark = { have: 3, need: 8, rank: 0, wider: 0 };
  assert.equal(say(), null);
  const plain = hitFeedback(blow());
  assert.equal(plain.burst, null);
  guardFeedback("parry");
  assert.equal(say()!.tone, "open");
  heroGuard.clock += 0.4;
  assert.ok(Math.abs(say()!.fill - 0.5) < 1e-6);
  riposteFor(1, 0.5, "sword", false);
  const fb = hitFeedback(blow());
  assert.ok(fb.burst && fb.burst[0] > 20 && fb.hitStop > plain.hitStop);
  assert.equal(say()!.title, "Riposte ×2");
  assert.match(say()!.note, /3 of 8/);
  riposteFor(0, 0.5, "sword", false);
  assert.equal(hitFeedback(blow()).burst, null, "the next blow is an ordinary one");
  heroGuard.clock += 1.9;
  assert.equal(say(), null);
  noteParry();
  heroGuard.clock += 1;
  assert.equal(say()!.tone, "mark", "not taken: still counted");
});
