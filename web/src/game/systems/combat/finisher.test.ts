import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FINISH_BELOW, FINISH_IFRAME, HUMANOID_KINDS, finishDamage, finishIframe, finishable, isHumanoid } from "./finisher.ts";
import { POISE } from "./poise.ts";

const foe = (o: Partial<Parameters<typeof finishable>[0]> = {}) => ({ kind: "bandit", state: "stagger", hp: 20, max: 100, alive: true, ...o });

test("a staggered humanoid under 30% can be finished", () => {
  assert.ok(finishable(foe()));
  assert.ok(finishable(foe({ hp: 29.9 })));
});

test("not at 30% or more, not unless staggered, not when dead", () => {
  assert.ok(!finishable(foe({ hp: 30 })));
  assert.ok(!finishable(foe({ hp: 60 })));
  for (const state of ["idle", "chase", "tell", "active", "recover", "flee", "return"]) assert.ok(!finishable(foe({ state })), state);
  assert.ok(!finishable(foe({ alive: false })));
  assert.ok(!finishable(foe({ hp: 0 })));
});

test("never on bosses, elites, beasts or a foe another client runs", () => {
  for (const kind of ["warlord", "kennelmaster", "necromancer", "grave_confessor", "standard_bearer", "wolf", "horse", "boar", "croc", "ghost", "boss_grave_king"])
    assert.ok(!finishable(foe({ kind })), kind);
  assert.ok(!finishable(foe({ puppet: true })));
});

test("every poise humanoid except the beasts is finishable, and the list is fixed", () => {
  for (const k of Object.keys(POISE)) assert.equal(isHumanoid(k), k !== "wolf", k);
  assert.equal(HUMANOID_KINDS.size, 11);
  assert.equal(FINISH_BELOW, 0.3);
});

test("a finisher ends the foe, and never softens the blow", () => {
  assert.equal(finishDamage({ hp: 17.2 }, 5), 18);
  assert.equal(finishDamage({ hp: 3 }, 40), 40);
  assert.ok(finishDamage({ hp: 17.2 }, 5) >= 17.2);
});

test("invulnerability covers the finisher and never shortens a longer one", () => {
  assert.equal(finishIframe(0), FINISH_IFRAME);
  assert.equal(finishIframe(2), 2);
});

test("Game.ts applies it only behind the flag, to foes this client runs", () => {
  const g = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(g.includes('ff("cb15") && finishable(m)'));
  assert.ok(g.includes("finishIframe(P.iframe)"));
  const f = readFileSync(new URL("../../../ui/flags.ts", import.meta.url), "utf8");
  assert.ok(f.includes('"cb15"'));
});
