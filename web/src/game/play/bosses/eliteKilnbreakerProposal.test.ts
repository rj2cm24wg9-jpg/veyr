import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import {
  KILNBREAKER, KILNBREAKER_ATTACKS, KILNBREAKER_HOT_TIME, KILNBREAKER_VICTORY,
  kilnbreakerAttack, kilnbreakerDefense, kilnbreakerHits, kilnbreakerMaxHp, kilnbreakerPhase, kilnbreakerPreviewAllowed,
} from "./eliteKilnbreakerProposal.ts";

test("the optional proposal is untiered and scales below the weakest main boss", () => {
  assert.match(KILNBREAKER.name, /\(PROPOSAL\)$/);
  assert.match(KILNBREAKER.lore, /Old Quarry Road/);
  assert.deepEqual([1, 2, 3, 4].map(kilnbreakerMaxHp), [140, 189, 238, 287]);
  assert.ok(kilnbreakerMaxHp(4) < Math.min(...Object.values(BOSSES).map(b => b.hp)));
  for (const n of [0, 5, 1.5, NaN]) assert.throws(() => kilnbreakerMaxHp(n), RangeError);
});

test("phase two opens with a vent; both enrage triggers shorten recovery without shortening tells", () => {
  assert.equal(kilnbreakerPhase(78, 140, 0).phase, 1);
  assert.equal(kilnbreakerPhase(77, 140, 0).phase, 2);
  assert.deepEqual([0, 1, 2].map(i => kilnbreakerAttack(1, i)), ["sweep", "jab", "sweep"]);
  assert.deepEqual([0, 1, 2, 3].map(i => kilnbreakerAttack(2, i)), ["vent", "sweep", "jab", "vent"]);
  assert.equal(kilnbreakerPhase(29, 140, 54.99).enraged, false);
  assert.equal(kilnbreakerPhase(28, 140, 0).enraged, true);
  assert.deepEqual(kilnbreakerPhase(140, 140, 55), { phase: 1, enraged: true, recovery: 0.72, damageScale: 1.2 });
  assert.ok(kilnbreakerPhase(29, 140, 0).recovery > kilnbreakerPhase(28, 140, 0).recovery);
});

test("attack footprints respect direction, edges and the marked vent radius", () => {
  assert.equal(kilnbreakerHits("sweep", 2, 0, Math.PI / 2), true);
  assert.equal(kilnbreakerHits("sweep", 0, 2, Math.PI / 2), false);
  assert.equal(kilnbreakerHits("sweep", 0, -1, 0), false);
  assert.equal(kilnbreakerHits("jab", 0.7, 4.1, 0), true);
  assert.equal(kilnbreakerHits("jab", 0.71, 4.1, 0), false);
  assert.equal(kilnbreakerHits("vent", 1.65, 0, 0), true);
  assert.equal(kilnbreakerHits("vent", 1.66, 0, 0), false);
  assert.equal(KILNBREAKER_HOT_TIME, 0.8);
});

test("dodge avoids any hit; only a fresh frontal guard parries the sweep", () => {
  assert.deepEqual(kilnbreakerDefense("sweep", false, 0.18), { result: "parried", multiplier: 0 });
  assert.deepEqual(kilnbreakerDefense("sweep", false, 0.181), { result: "blocked", multiplier: 0.35 });
  assert.equal(kilnbreakerDefense("jab", false, 0.05).result, "blocked");
  assert.equal(kilnbreakerDefense("sweep", false, null).result, "hit");
  assert.equal(kilnbreakerDefense("vent", false, 0).result, "hit");
  for (const key of ["sweep", "jab", "vent"] as const) assert.equal(kilnbreakerDefense(key, true, null).result, "dodged");
});

test("all mapped attack clips have animated rig channels in the shipped knight GLB", () => {
  const b = readFileSync(new URL("../../../../public" + KILNBREAKER.model, import.meta.url));
  const gltf = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  for (const attack of Object.values(KILNBREAKER_ATTACKS)) {
    assert.doesNotMatch(attack.clip, /idle/i);
    assert.ok(gltf.animations.find((a: { name: string }) => a.name === attack.clip)?.channels.length > 0);
  }
});

test("the trophy is explicitly unawarded and the preview requires named loopback and opt-in", () => {
  assert.equal(KILNBREAKER.trophy.id, "key_elite_kilnbreaker_slag");
  assert.ok(KILNBREAKER_VICTORY.includes(KILNBREAKER.trophy.name));
  assert.match(KILNBREAKER_VICTORY, /nothing awarded/);
  const flag = new URLSearchParams("kilnbreakerPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.ok(kilnbreakerPreviewAllowed(host, flag));
  for (const host of ["veyrmarch.vercel.app", "localhost.example", "192.168.1.1"]) assert.equal(kilnbreakerPreviewAllowed(host, flag), false);
  assert.equal(kilnbreakerPreviewAllowed("localhost", new URLSearchParams()), false);
});
