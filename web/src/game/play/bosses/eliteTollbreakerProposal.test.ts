import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOSSES } from "../../data/bosses.ts";
import {
  TOLLBREAKER, TOLLBREAKER_ATTACKS, TOLLBREAKER_GUARD, TOLLBREAKER_VICTORY, tollbreakerDefense,
  tollbreakerInArc, tollbreakerMaxHp, tollbreakerMove, tollbreakerOrders, tollbreakerPreviewAllowed, tollbreakerStrike,
} from "./eliteTollbreakerProposal.ts";

test("the optional Harrenvale proposal stays below the main bosses at all supported party sizes", () => {
  assert.match(TOLLBREAKER.name, /Switchback, the Tollbreaker \(PROPOSAL\)/);
  assert.match(TOLLBREAKER.lore, /Harrenvale/);
  assert.equal(TOLLBREAKER.arena.zone, "kingdom");
  assert.deepEqual([1, 2, 3, 4].map(tollbreakerMaxHp), [150, 198, 246, 294]);
  assert.ok(Object.values(BOSSES).every(boss => boss.hp > tollbreakerMaxHp(4)));
  for (const invalid of [0, 5, 1.5, NaN]) assert.throws(() => tollbreakerMaxHp(invalid), RangeError);
  assert.equal(TOLLBREAKER.trophy.id, "key_elite_tollbreaker_badge");
  assert.match(TOLLBREAKER_VICTORY, /Tollbreaker's Badge \(nothing awarded\)/);
});

test("phase two guards more often; enrage can come from either low HP or elapsed time", () => {
  assert.equal(tollbreakerOrders(57, 100, 54).phase, 1);
  const phase2 = tollbreakerOrders(56, 100, 54);
  assert.equal(phase2.phase, 2);
  assert.equal(phase2.enraged, false);
  assert.deepEqual([0, 1, 2, 3].map(n => tollbreakerMove(1, n)), ["cut", "guard", "thrust", "cut"]);
  assert.deepEqual([0, 1, 2, 3, 4].map(n => tollbreakerMove(2, n)), ["guard", "thrust", "guard", "cut", "guard"]);
  for (const orders of [tollbreakerOrders(20, 100, 0), tollbreakerOrders(100, 100, 55)]) {
    assert.ok(orders.enraged && orders.recovery < phase2.recovery && orders.damageScale > 1);
  }
});

test("striking a held guard from the front provokes a riposte; flank and expired guard do not", () => {
  assert.equal(tollbreakerStrike(true, 0, 2, 0), "riposte");
  assert.equal(tollbreakerStrike(true, 4, 0, Math.PI / 2), "riposte");
  assert.equal(tollbreakerStrike(true, 0, -2, 0), "punish");
  assert.equal(tollbreakerStrike(true, 2, 0, 0), "punish");
  assert.equal(tollbreakerStrike(false, 0, 2, 0), "hit");
});

test("directional hit footprints track reach and angle of the ground mark", () => {
  const { cut, riposte, thrust } = TOLLBREAKER_ATTACKS;
  assert.equal(tollbreakerInArc(3, 0, Math.PI / 2, thrust), true);
  assert.equal(tollbreakerInArc(4, 0, Math.PI / 2, thrust), false);
  assert.equal(tollbreakerInArc(-3, 0, Math.PI / 2, thrust), false);
  assert.equal(tollbreakerInArc(1.5, 2, 0, cut), true);
  assert.equal(tollbreakerInArc(1.5, 2, 0, riposte), false);
});

test("dodge, facing guard and tight parry windows resolve independently", () => {
  assert.deepEqual(tollbreakerDefense("riposte", true, null), { result: "dodged", multiplier: 0 });
  assert.deepEqual(tollbreakerDefense("riposte", false, 0.18), { result: "parried", multiplier: 0 });
  assert.deepEqual(tollbreakerDefense("riposte", false, 0.181), { result: "blocked", multiplier: 0.35 });
  assert.equal(tollbreakerDefense("thrust", false, 0).result, "blocked");
  for (const invalid of [null, -1, NaN]) assert.equal(tollbreakerDefense("cut", false, invalid).result, "hit");
});

test("the shared KayKit animations target the shipped hooded rogue bones", () => {
  type Gltf = { skins: { joints: number[] }[]; nodes: { name: string }[]; animations?: { name: string; channels: { target: { node: number } }[] }[] };
  const gltf = (file: string): Gltf => {
    const b = readFileSync(new URL(`../../../../public${file}`, import.meta.url));
    return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  };
  const body = gltf(TOLLBREAKER.body);
  const source = gltf("/models/adv_knight.glb");
  const joints = new Set(body.skins.flatMap(skin => skin.joints.map(joint => body.nodes[joint].name)));
  for (const clip of [TOLLBREAKER_GUARD.clip, ...new Set(Object.values(TOLLBREAKER_ATTACKS).map(a => a.clip))]) {
    const anim = source.animations?.find(a => a.name === clip);
    assert.ok(anim, clip);
    assert.ok(anim.channels.some(c => source.nodes[c.target.node].name === "hand.r"), clip);
    assert.ok(anim.channels.filter(c => joints.has(source.nodes[c.target.node].name)).length > 20, clip);
  }
});

test("preview requires an explicit query on a loopback host", () => {
  const enabled = new URLSearchParams("tollbreakerPreview=1");
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) assert.ok(tollbreakerPreviewAllowed(host, enabled));
  for (const host of ["localhost.example.org", "vercel.app", "192.168.0.2"]) assert.equal(tollbreakerPreviewAllowed(host, enabled), false);
  for (const query of ["", "tollbreakerPreview=0"]) assert.equal(tollbreakerPreviewAllowed("localhost", new URLSearchParams(query)), false);
});
