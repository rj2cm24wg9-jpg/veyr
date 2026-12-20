import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import {
  BRACKENHORN, BRACKENHORN_ATTACK_CLIP, BRACKENHORN_VICTORY, brackenhornAttack, brackenhornDefense, brackenhornFollowup,
  brackenhornHits, brackenhornMaxHp, brackenhornOrders, brackenhornPreviewAllowed,
} from "./eliteBrackenhornProposal.ts";

test("the off-track stag is an optional proposal below the main bosses", () => {
  assert.equal(BRACKENHORN.name, "Brackenhorn, the Broken Crown (PROPOSAL)");
  assert.equal(BRACKENHORN.arena.zone, "hunt");
  assert.match(BRACKENHORN.lore, /off the Hunters' Track/);
  assert.deepEqual([1, 2, 3, 4].map(brackenhornMaxHp), [170, 228, 286, 343]);
  assert.ok(Object.values(BOSSES).every(boss => boss.hp > brackenhornMaxHp(4)));
  for (const invalid of [0, 5, 1.5, NaN]) assert.throws(() => brackenhornMaxHp(invalid), RangeError);
  assert.equal(BRACKENHORN.trophy.id, "key_elite_brackenhorn_tine");
  assert.match(BRACKENHORN_VICTORY, /Brackenhorn's Tine \(nothing awarded\)/);
});

test("phase two adds a mandatory inner-to-outer follow-up independent of enrage", () => {
  const first = brackenhornOrders(58, 100, 53);
  const second = brackenhornOrders(57, 100, 53);
  assert.deepEqual([first.phase, second.phase], [1, 2]);
  assert.deepEqual([0, 1, 2].map(i => brackenhornAttack(1, i)), ["rake", "jab", "rake"]);
  assert.deepEqual([0, 1, 2, 3].map(i => brackenhornAttack(2, i)), ["inner", "rake", "jab", "inner"]);
  assert.equal(brackenhornFollowup("inner"), "outer");
  for (const attack of ["rake", "jab", "outer"] as const) assert.equal(brackenhornFollowup(attack), null);
  const low = brackenhornOrders(20, 100, 0);
  assert.equal(second.enraged, false);
  assert.ok(low.enraged && low.recovery < second.recovery && low.damageScale > second.damageScale);
  assert.equal(brackenhornOrders(100, 100, 54).enraged, true);
});

test("directional cones and the stomp safe spaces match their ground footprints", () => {
  assert.equal(brackenhornHits("rake", 2, -1, Math.PI / 2), true);
  assert.equal(brackenhornHits("rake", -2, -1, Math.PI / 2), false);
  assert.equal(brackenhornHits("jab", 1, 2, 0), false);
  assert.equal(brackenhornHits("jab", 0.2, 4, 0), true);
  for (const [distance, beatOne, beatTwo] of [[0, true, false], [2.8, true, false], [2.81, false, true],
    [5.8, false, true], [5.81, false, false]] as const) {
    assert.equal(brackenhornHits("inner", distance, 0, 0), beatOne);
    assert.equal(brackenhornHits("outer", distance, 0, 0), beatTwo);
  }
});

test("dodge, block and the rake parry use distinct defense windows", () => {
  assert.equal(brackenhornDefense("rake", false, 0.18).result, "parried");
  assert.deepEqual(brackenhornDefense("rake", false, 0.181), { result: "blocked", multiplier: 0.35 });
  assert.equal(brackenhornDefense("jab", false, 0).result, "blocked");
  assert.equal(brackenhornDefense("jab", false, null).result, "hit");
  for (const attack of ["inner", "outer"] as const) {
    assert.equal(brackenhornDefense(attack, false, 0).result, "hit");
    assert.equal(brackenhornDefense(attack, true, 0).result, "dodged");
  }
});

test("the shipped stag contains the non-Idle headbutt and a driven head bone", () => {
  const b = readFileSync(new URL(`../../../../public${BRACKENHORN.model}`, import.meta.url));
  const data = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as {
    nodes: { name: string }[]; animations: { name: string; channels: { target: { node: number } }[] }[];
  };
  assert.match(BRACKENHORN_ATTACK_CLIP, /^Attack/);
  const clip = data.animations.find(a => a.name === BRACKENHORN_ATTACK_CLIP);
  assert.ok(clip?.channels.some(c => data.nodes[c.target.node].name === "Head"));
});

test("the preview requires both a loopback host and explicit opt-in", () => {
  const query = new URLSearchParams("brackenhornPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.ok(brackenhornPreviewAllowed(host, query));
  assert.equal(brackenhornPreviewAllowed("localhost", new URLSearchParams()), false);
  assert.equal(brackenhornPreviewAllowed("veyrmarch.vercel.app", query), false);
});
