import assert from "node:assert/strict";
import { test } from "node:test";
import { QUESTS } from "../data/quests.ts";
import { fordLead, payFor } from "../systems/ford-lead.ts";
import type { Station } from "./river.ts";
import { bankOf, type Lead, Waymark } from "./waymark.ts";

// a stream along x, running toward -x, with the ford at its middle
const line = Array.from({ length: 81 }, (_, i) => ({ x: 40 - i, y: 0, z: 0, tx: -1, tz: 0 })) as unknown as Station[];
const make = () => new Waymark(line, { x: 0, z: 0 });
const north = { x: 2, z: 30 }, south = { x: 0, z: -12 };
const lead = (at: Lead["at"], said = "Thin the wolves"): (() => Lead) => () => ({ at, said });

test("the lamp burns on the near bank while the way lies over the ford, and not once over", () => {
  const w = make();
  w.update(1, south, lead(north));
  assert.equal(w.call, bankOf(line, south));
  w.update(1, { x: 0, z: 6 }, lead(north));
  assert.equal(w.call, 0);
  w.update(1, { x: 0, z: 6 }, lead(south));
  assert.equal(w.call, bankOf(line, north), "and calls them home again");
});

test("it does not call for what is on this bank, for no place, from far off, or out of the way", () => {
  const w = make();
  for (const [me, at] of [[south, { x: 9, z: -20 }], [south, null], [{ x: 0, z: -60 }, north], [{ x: 34, z: -5 }, { x: 36, z: 8 }]] as const) {
    w.update(1, me, lead(at));
    assert.equal(w.call, 0);
  }
  w.update(1, south, undefined);
  assert.equal(w.call, 0);
});

test("whoever comes over is told what is next, once for each thing, and not when going away from it", () => {
  const w = make(), far = bankOf(line, north);
  assert.equal(w.over(-far, lead(north)), null);
  assert.equal(w.over(far, lead(north)), "Over the ford. Next: Thin the wolves");
  assert.equal(w.over(far, lead(north)), null);
  assert.match(w.over(far, lead(north, "Find Cookie's Castle"))!, /Cookie's Castle/);
  assert.equal(w.over(far, lead(null, "Make a Stone Knife")), null);
});

test("a trout beside them says it too, and which side it is on", () => {
  const w = make();
  assert.equal(w.fed(), null);
  w.update(1, south, lead(north));
  assert.equal(w.fed(), "A trout rises. Next, over the ford: Thin the wolves");
  assert.equal(w.fed(), null);
});

test("what it says it pays is what the quest pays", () => {
  assert.equal(payFor("Thin the wolves"), "120 XP, 25 crowns, 2 × Leather");
  assert.equal(payFor("Speak to Sera"), payFor("Thin the wolves"));
  assert.equal(payFor("Make a Copper Sword"), "");
  for (const q of QUESTS) for (const s of q.steps) assert.ok(payFor(s.text).startsWith(`${QUESTS.find((d) => d.steps.some((t) => t.text === s.text))!.rewards.xp} XP`), s.text);
  assert.equal(fordLead({ text: "", at: null }), null);
  assert.equal(fordLead({ text: "Speak to Tanic", at: south }), null, "the noticeboard has a newcomer first");
  assert.equal(fordLead({ text: "Thin the wolves", at: north })!.said, "Thin the wolves (120 XP, 25 crowns, 2 × Leather)");
});
