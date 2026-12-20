import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import {
  ASHGLASS, ASHGLASS_ATTACKS, ASHGLASS_CAST, ASHGLASS_CAST_BONE, ASHGLASS_VICTORY, ashglassAttack, ashglassBeamFrame, ashglassDefense,
  ashglassHits, ashglassMaxHp, ashglassOrders, ashglassPreviewAllowed,
} from "./eliteAshglassProposal.ts";

test("the off-road spellcaster is a reward-free proposal tuned below main bosses", () => {
  assert.equal(ASHGLASS.name, "Ashglass, the Cinder Surveyor (PROPOSAL)");
  assert.equal(ASHGLASS.arena.zone, "waste");
  assert.deepEqual([1, 2, 3, 4].map(ashglassMaxHp), [180, 239, 299, 358]);
  assert.ok(Object.values(BOSSES).every(boss => boss.hp > ashglassMaxHp(4)));
  for (const invalid of [0, 5, 1.5, NaN]) assert.throws(() => ashglassMaxHp(invalid), RangeError);
  assert.equal(ASHGLASS.trophy.id, "key_elite_ashglass_lens");
  assert.match(ASHGLASS_VICTORY, /Ashglass Lens \(nothing awarded\)/);
});

test("phase two adds the diverging sweep independently of timed or low-HP enrage", () => {
  const first = ashglassOrders(59, 100, 54);
  const second = ashglassOrders(58, 100, 54);
  assert.deepEqual([first.phase, second.phase], [1, 2]);
  assert.deepEqual([0, 1, 2].map(i => ashglassAttack(1, i)), ["bolt", "scour", "bolt"]);
  assert.deepEqual([0, 1, 2, 3].map(i => ashglassAttack(2, i)), ["sweep", "bolt", "scour", "sweep"]);
  const low = ashglassOrders(20, 100, 0);
  assert.equal(second.enraged, false);
  assert.ok(low.enraged && low.recovery < second.recovery && low.damageScale > second.damageScale);
  assert.equal(ashglassOrders(100, 100, 55).enraged, true);
});

test("directional marks respect yaw, beam width, and front/rear reach", () => {
  assert.equal(ashglassHits("bolt", 4, 0.4, Math.PI / 2), true);
  assert.equal(ashglassHits("bolt", -4, 0, Math.PI / 2), false);
  assert.equal(ashglassHits("bolt", 0.9, 3, 0), false);
  assert.equal(ashglassHits("scour", 0.9, 3, 0), true);
  assert.equal(ashglassHits("scour", 0, 5, 0), false);
});

test("the two projected beams diverge with a continuous safe lane and no rear hit", () => {
  for (const yaw of [0, Math.PI / 2, -2.1]) {
    for (const d of [0, 0.5, 2, 4, 7]) assert.equal(ashglassHits("sweep", d * Math.sin(yaw), d * Math.cos(yaw), yaw), false);
    for (const beam of ASHGLASS_ATTACKS.sweep.beams) {
      const { x, z, fx, fz } = ashglassBeamFrame(beam, yaw);
      assert.equal(ashglassHits("sweep", x + fx * 5, z + fz * 5, yaw), true);
      assert.equal(ashglassHits("sweep", x - fx, z - fz, yaw), false);
      assert.equal(ashglassHits("sweep", x + fx * 8, z + fz * 8, yaw), false);
    }
  }
});

test("dodge, block and the bolt parry have distinct defense windows", () => {
  assert.equal(ashglassDefense("bolt", false, 0.18).result, "parried");
  assert.deepEqual(ashglassDefense("bolt", false, 0.181), { result: "blocked", multiplier: 0.35 });
  assert.equal(ashglassDefense("scour", false, 0).result, "blocked");
  assert.equal(ashglassDefense("scour", false, null).result, "hit");
  assert.equal(ashglassDefense("sweep", false, 0).result, "hit");
  assert.equal(ashglassDefense("sweep", true, 0).result, "dodged");
});

test("the shipped mage embeds both non-Idle casts with a driven right hand", () => {
  const b = readFileSync(new URL(`../../../../public${ASHGLASS.model}`, import.meta.url));
  const gltf = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as {
    nodes: { name: string }[]; animations: { name: string; channels: { target: { node: number } }[] }[];
  };
  for (const name of Object.values(ASHGLASS_CAST)) {
    assert.match(name, /^Spellcast/);
    const clip = gltf.animations.find(a => a.name === name);
    assert.ok(clip?.channels.some(c => gltf.nodes[c.target.node].name === ASHGLASS_CAST_BONE));
  }
});

test("the preview requires both loopback host and explicit opt-in", () => {
  const enabled = new URLSearchParams("ashglassPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.ok(ashglassPreviewAllowed(host, enabled));
  assert.equal(ashglassPreviewAllowed("localhost", new URLSearchParams()), false);
  assert.equal(ashglassPreviewAllowed("veyrmarch.vercel.app", enabled), false);
});
