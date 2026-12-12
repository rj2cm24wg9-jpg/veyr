import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BAR, POISE, REGEN_AFTER, hitsToBreak, poiseDamage, poiseFor, poiseHit, poiseTick } from "./poise.ts";

test("the stagger table of design §13.4 rule 5 holds for each foe listed", () => {
  const rows: Array<[string, number, number]> = [
    ["wolf", 1, 1], ["goblin", 1, 1], ["bandit", 2, 1], ["drowned", 2, 1],
    ["black_guard", 3, 2], ["keep_knight", 5, 3], ["undead_knight", 5, 3],
  ];
  for (const [k, l, h] of rows) {
    assert.equal(hitsToBreak(k, false), l, `${k} lights`);
    assert.equal(hitsToBreak(k, true), h, `${k} heavies`);
  }
});

test("a mace or greatsword deals +60% poise, so fewer hits break a tall bar", () => {
  assert.equal(hitsToBreak("keep_knight", false, "mace"), 4); // ceil(5/1.6)
  assert.equal(hitsToBreak("keep_knight", false, "greatsword"), 4);
  assert.equal(hitsToBreak("keep_knight", true, "mace"), 2); // ceil(3/1.6)
  assert.equal(hitsToBreak("black_guard", false, "sword"), 3);
  assert.ok(poiseDamage(poiseFor("bandit")!, { heavy: false, family: "mace" }) > poiseDamage(poiseFor("bandit")!, { heavy: false }));
});

test("poise regenerates after 3 s without a blow, not before", () => {
  const p = poiseFor("keep_knight")!;
  assert.equal(poiseHit(p, { heavy: false }), false);
  const after = p.cur;
  assert.ok(after < BAR);
  poiseTick(p, 2.9);
  assert.equal(p.cur, after, "no regen inside 3 s");
  poiseTick(p, 0.2); // crosses 3 s
  assert.ok(p.cur > after, "regen starts after 3 s");
  for (let i = 0; i < 20; i++) poiseTick(p, 0.5);
  assert.equal(p.cur, BAR, "refills to full");
  assert.equal(REGEN_AFTER, 3);
});

test("a blow inside the window resets the regen clock", () => {
  const p = poiseFor("keep_knight")!;
  poiseHit(p, { heavy: false });
  poiseTick(p, 2.5);
  poiseHit(p, { heavy: false });
  const c = p.cur;
  poiseTick(p, 2.5);
  assert.equal(p.cur, c);
});

test("a break refills the bar so the next stagger needs a full set of blows", () => {
  const p = poiseFor("bandit")!;
  assert.equal(poiseHit(p, { heavy: false }), false);
  assert.equal(poiseHit(p, { heavy: false }), true);
  assert.equal(p.cur, BAR);
  assert.equal(poiseHit(p, { heavy: false }), false);
});

test("hyper-armour: poise drains but the bar cannot break", () => {
  const p = poiseFor("black_guard")!;
  for (let i = 0; i < 10; i++) assert.equal(poiseHit(p, { heavy: true, armoured: true }), false);
  assert.equal(p.cur, 1);
  assert.equal(poiseHit(p, { heavy: false }), true, "an unarmoured blow now breaks it");
});

test("bosses and unlisted kinds have no poise bar and keep the old rule", () => {
  for (const k of ["boss", "grave_king", "horse", "deer", "ghost", ""]) assert.equal(poiseFor(k), null, k);
  assert.equal(hitsToBreak("grave_king", true), null);
});

test("poise never changes damage: the module has no damage input or output", () => {
  const src = readFileSync(new URL("./poise.ts", import.meta.url), "utf8");
  assert.ok(!/\bdmg\b|\bdamage\(/.test(src.replace(/\/\*[\s\S]*?\*\//g, "")), "no damage terms outside the doc comment");
  for (const d of Object.values(POISE)) assert.ok(d.light >= d.heavy && d.heavy >= 1);
});

test("Mob.takeHit reads poise only behind veyrmarch.ff.poise, keeps the old heavy rule otherwise, and Game passes the weapon family", () => {
  const mobs = readFileSync(new URL("../../play/mobs.ts", import.meta.url), "utf8");
  assert.ok(mobs.includes('ff("poise")') && mobs.includes("poiseHit(this.poise") && mobs.includes("poiseTick(this.poise, dt)"));
  assert.ok(mobs.includes('heavy && this.kind !== "horse" && (this.kind !== "redcap"'), "old rule kept for flag off");
  assert.ok(mobs.includes("family?: string"));
  const game = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(game.includes("heavy, fire, P, mainWeapon().family)"));
  const flags = readFileSync(new URL("../../../ui/flags.ts", import.meta.url), "utf8");
  assert.ok(flags.includes('"poise"'));
});
