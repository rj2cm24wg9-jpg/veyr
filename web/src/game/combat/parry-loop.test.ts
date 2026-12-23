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
import { guardLine, heroGuard, noteBlock, noteHealth, noteParry, noteRolls, PARRY_WINDOW } from "./hero-guard.ts";
import { closing, FOE, GREAT, ParryCue, readTell, threatens } from "./parry-cue.ts";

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
  d.show(0, 3, 0, 4, 0, 0.9, 0.4, { color: 0x4fbf9a });
  assert.equal(readTell(d.mesh), null, "a ring you want to stand in");
  const mobs = readFileSync(new URL("../play/mobs.ts", import.meta.url), "utf8");
  assert.ok(mobs.includes(`0x${FOE.toString(16)}`) && mobs.includes("parryable: true"));
});

test("only a blow that would reach you is called", () => {
  const t = { x: 0, y: 0, z: 0, yaw: 0, reach: 2.6, half: 2.6, lane: false, aimed: false, great: false, ring: false, progress: 0.5, wants: "parry" as const };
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

test("a great foe's swing can be parried; its lanes and rings want your feet", () => {
  const d = new Decal({ value: 0 });
  for (const color of GREAT) {
    d.show(1, 0, 0, 0, 0, 3, 0.4, { color });
    assert.equal(readTell(d.mesh)!.wants, "parry");
    // Bram and the Shift Below turn their cone round to draw it
    d.show(1, 0, 0, 0, Math.PI, 3, 0.4, { color });
    assert.ok(threatens(readTell(d.mesh)!, 0, 2));
    d.show(0, 0, 0, 0, 0, 3, 0.4, { color });
    assert.equal(readTell(d.mesh)!.wants, "dodge");
    d.show(2, 0, 0, 0, 0, 14, 0.4, { color, w: 1.4 });
    const lane = readTell(d.mesh)!;
    assert.equal(lane.wants, "dodge");
    assert.ok(threatens(lane, 1, 9) && !threatens(lane, 4, 9) && !threatens(lane, 0, -3), "only in its way");
  }
});

test("the bosses keep to that rule", () => {
  // their files belong to other work: a new blow or colour there must be looked at here, or the cue would lie
  const swings = { "boss.ts": 1, "bosses/boe.ts": 1, "bosses/bram.ts": 1, "bosses/finlay.ts": 2, "bosses/shift-below.ts": 1 };
  for (const [file, n] of Object.entries(swings)) {
    const src = readFileSync(new URL(`../play/${file}`, import.meta.url), "utf8");
    assert.equal(src.split("parryable: true").length - 1, n, `${file}: blows that can be parried`);
    for (const line of src.split("\n").filter((l) => /\.show\([012],/.test(l)))
      for (const c of line.match(/0x[0-9a-f]{6}/g) ?? []) assert.ok(GREAT.has(Number(c)) || c === "0xb04a3a", `${file}: ${c}`); // 0xb04a3a: things falling from the roof
  }
});

test("the cross stands from the start and the plaque says dodge, then what came of it", () => {
  heroGuard.clock += 100;
  heroGuard.mark = { have: 3, need: 8, rank: 0, wider: 0 };
  const scene = new THREE.Scene(), hero = new THREE.Group(), d = new Decal({ value: 0 }), cue = new ParryCue();
  scene.add(d.mesh, hero);
  hero.position.set(0, 0, 5);
  const say = () => guardLine(heroGuard, 0.8), run = (color: number, shape: 1 | 2) => {
    for (let t = 0; t < 0.8; t += DT) { heroGuard.clock += DT; d.show(shape, 0, 0, 0, 0, 14, t / 0.8, { color, w: 1.4 }); cue.step(hero, DT); if (t > 0.1) assert.equal(say()?.tone === "flee", shape === 2); }
    d.hide(); cue.step(hero, DT); heroGuard.clock += 0.15;
  };
  noteHealth(100); noteRolls(4, 12, 0);
  run(0xd96a3a, 2);
  assert.equal(say(), null, "walked clear: nothing to say");
  run(0xd96a3a, 2); noteHealth(84);
  assert.equal(say()!.title, "Struck"); assert.match(say()!.note, /cannot be parried/);
  run(0xd96a3a, 2);
  assert.equal(say(), null, "the next blow clears old advice");
  heroGuard.clock += 3; run(0xd96a3a, 2); noteBlock(); noteHealth(80);
  assert.equal(say()!.title, "Blocked", "the health a block lets through is not a second mistake");
  heroGuard.clock += 3; run(0xd96a3a, 2); noteRolls(5, 12, 0);
  assert.equal(say()!.title, "Dodged"); assert.match(say()!.note, /5 of 12/);
  heroGuard.clock += 3; run(0xd96a3a, 1); heroGuard.raisedAt = heroGuard.clock - 0.5; noteBlock();
  assert.equal(say()!.title, "Too early");
  heroGuard.clock += 3; heroGuard.raisedAt = heroGuard.clock - 5; run(0xd96a3a, 1); noteBlock(); noteHealth(76);
  assert.equal(say(), null, "a shield simply held is no mistake");
  heroGuard.clock += 3; noteHealth(60);
  heroGuard.call = { wants: "dodge", at: heroGuard.clock, progress: 0.4, aimed: false }; noteHealth(50); heroGuard.clock += 0.13;
  assert.equal(say(), null, "a helper's blow, while the great foe still winds up");
  assert.equal(say(), null, "hurt by something no mark called");
});
