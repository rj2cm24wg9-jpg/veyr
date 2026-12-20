import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { BOSSES } from "../../data/bosses.ts";
import {
  LAMPSNUFFER, LAMPSNUFFER_ATTACKS, LAMPSNUFFER_VICTORY, lampsnufferAttack, lampsnufferDefense,
  lampsnufferHits, lampsnufferMaxHp, lampsnufferOrders, lampsnufferPreviewAllowed, lampsnufferShadowYaw,
} from "./eliteLampsnufferProposal.ts";

test("an optional Lantern Room elite below main bosses, with a notice-only trophy", () => {
  assert.equal(LAMPSNUFFER.name, "Vesket, the Lampsnuffer (PROPOSAL)");
  assert.equal(LAMPSNUFFER.arena.zone, "mine");
  assert.match(LAMPSNUFFER.lore, /Lantern Room/);
  assert.deepEqual([1, 2, 3, 4].map(lampsnufferMaxHp), [160, 213, 266, 318]);
  assert.ok(Object.values(BOSSES).every(b => b.hp > lampsnufferMaxHp(4)));
  for (const n of [0, 5, 1.5, NaN]) assert.throws(() => lampsnufferMaxHp(n), RangeError);
  assert.equal(LAMPSNUFFER.trophy.id, "key_elite_lampsnuffer_wick");
  assert.match(LAMPSNUFFER_VICTORY, /Lampsnuffer's Wick \(nothing awarded\)/);
});

test("phase two opens with the shadow sweep; enrage speeds recovery separately", () => {
  const first = lampsnufferOrders(59, 100, 51);
  const second = lampsnufferOrders(58, 100, 51);
  const low = lampsnufferOrders(20, 100, 0);
  assert.deepEqual([first.phase, second.phase], [1, 2]);
  assert.deepEqual([0, 1, 2].map(i => lampsnufferAttack(1, i)), ["slash", "thrust", "slash"]);
  assert.deepEqual([0, 1, 2, 3].map(i => lampsnufferAttack(2, i)), ["shadow", "slash", "thrust", "shadow"]);
  assert.equal(first.enraged, false);
  assert.equal(low.enraged, true);
  assert.ok(low.recovery < second.recovery && low.damageScale > second.damageScale);
  assert.equal(lampsnufferOrders(100, 100, 52).enraged, true);
});

test("directional melee and a locked half-chamber leave clear escape space", () => {
  assert.equal(lampsnufferHits("slash", 1, 2, 0), true);
  assert.equal(lampsnufferHits("slash", 1, -2, 0), false);
  assert.equal(lampsnufferHits("thrust", 1, 2, 0), false);
  assert.equal(lampsnufferHits("thrust", 0.2, 4, 0), true);
  for (const side of [-1, 1]) {
    const yaw = lampsnufferShadowYaw(side);
    assert.equal(lampsnufferHits("shadow", side * 3, -3, yaw), true);
    assert.equal(lampsnufferHits("shadow", side * 3, 3, yaw), true);
    assert.equal(lampsnufferHits("shadow", -side * 0.1, 0, yaw), false);
    assert.equal(lampsnufferHits("shadow", side * 5.1, 0, yaw), false);
  }
});

test("only the slash parries, and guard cannot stop the shadow eruption", () => {
  assert.equal(lampsnufferDefense("slash", false, 0.17).result, "parried");
  assert.deepEqual(lampsnufferDefense("slash", false, 0.18), { result: "blocked", multiplier: 0.35 });
  assert.equal(lampsnufferDefense("thrust", false, 0).result, "blocked");
  assert.equal(lampsnufferDefense("thrust", false, null).result, "hit");
  assert.equal(lampsnufferDefense("shadow", false, 0).result, "hit");
  assert.equal(lampsnufferDefense("shadow", true, null).result, "dodged");
});

test("the shipped Skeleton Rogue embeds the non-Idle clips used in the preview", () => {
  const file = readFileSync(new URL(`../../../../public${LAMPSNUFFER.model}`, import.meta.url));
  const data = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)).toString()) as
    { animations: { name: string; channels: unknown[] }[] };
  for (const { clip } of Object.values(LAMPSNUFFER_ATTACKS)) {
    assert.match(clip, /Attack/);
    assert.ok(data.animations.some(a => a.name === clip && a.channels.length > 0), clip);
  }
});

test("only an explicit loopback opt-in exposes the preview", () => {
  const optIn = new URLSearchParams("lampsnufferPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.ok(lampsnufferPreviewAllowed(host, optIn));
  assert.equal(lampsnufferPreviewAllowed("localhost", new URLSearchParams()), false);
  assert.equal(lampsnufferPreviewAllowed("veyrmarch.vercel.app", optIn), false);
});
