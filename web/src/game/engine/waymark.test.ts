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

test("going home from the wolves, it calls those whose way it is, and lets the others keep to the path", () => {
  // Hearthfen's own ground, as it lies from the ford: the first two wolves of the forest, and Sera by the north stakes
  const w = make(), sera = { x: 10, z: -14 }, far = { x: 29, z: 17 }, near = { x: -3, z: 21 };
  for (let k = 0; k <= 0.5; k += 0.1) {
    w.update(1, { x: far.x + (sera.x - far.x) * k, z: far.z + (sera.z - far.z) * k }, lead(sera, "Tell Sera"));
    assert.equal(w.call, 0, `${k * 100}% of the way home by the path`);
  }
  w.update(1, near, lead(sera, "Tell Sera"));
  assert.equal(w.call, bankOf(line, near));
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

test("what is to be gathered by the stream is shown, in the water beside it; nothing else is", () => {
  const w = make(), bed = (_x: number, z: number) => Math.min(0.6, Math.abs(z) * 0.4 - 1.2);
  const flint = { x: 12, z: 3.2 };
  w.update(1, { x: 4, z: 9 }, () => ({ at: flint, said: "Gather", seek: flint }));
  assert.deepEqual(w.seek, flint);
  const at = w.water(flint, bed)!;
  assert.ok(bed(at.x, at.z) < at.y - 0.15 && Math.hypot(at.x - flint.x, at.z - flint.z) < 1.9, JSON.stringify(at));
  for (const [me, seek] of [[{ x: 4, z: 9 }, { x: 12, z: 9 }], [{ x: 4, z: 60 }, flint], [{ x: 4, z: 9 }, null]] as const) {
    w.update(1, me, () => ({ at: flint, said: "Gather", seek }));
    assert.equal(w.seek, null);
  }
});

test("the light lies clear of the bank, yet whoever stands on it can reach what it is for", () => {
  const w = make(), REACH = 2.2; // Game.ts: how near a node must be to be gathered
  for (const edge of [2.6, 2.8, 3, 3.2]) for (const z of [2.9, 3.2, 3.4, -3.3]) {
    const at = w.water({ x: 12, z }, (_x, v) => (Math.abs(v) < edge ? -1 : 0.4))!, off = Math.abs(at.z - z);
    assert.ok(off < REACH - 0.3, `${off.toFixed(2)} m from it`);
    assert.ok(edge - Math.abs(at.z) > 0.55 && off > 1.7, `${(edge - Math.abs(at.z)).toFixed(2)} m out from the edge`);
  }
});

test("only work that gathers is sought: the nearest flint for a first knife, then what the marker is on", () => {
  const node = { x: 1, z: 2 }, flint = { x: 3, z: 4 };
  const seek = (text: string, f: typeof flint | null = flint) => fordLead({ text, at: node }, undefined, () => f)!.seek;
  assert.equal(seek("Make an edge"), flint);
  assert.equal(seek("Make an edge", null), null);
  assert.equal(seek("Gather for a Stone Pick"), node);
  assert.equal(seek("Bring Mara four copper"), node);
  for (const t of ["Thin the wolves", "Show Tanic your knife", "Make a Stone Pick"]) assert.equal(seek(t), null, t);
});

test("with all the ore worked out, it looks to what comes back first, and says so once; not for other errands", () => {
  const w = make(), first = { x: -20, z: 2 }, me = { x: 30, z: -3 }, none: Lead["at"] = null;
  w.update(1, me, lead(none, "Gather for a Copper Sword"), () => first);
  assert.deepEqual([w.seek, w.waits], [first, true]);
  assert.match(w.worked()!, /worked out/);
  assert.equal(w.worked(), null);
  w.update(1, me, () => ({ at: first, said: "Gather for a Copper Sword", seek: first }), () => first);
  assert.equal(w.waits, false, "it is back: there is something to break");
  for (const said of ["Make a Copper Sword", "Thin the wolves"]) {
    w.update(1, me, lead(none, said), () => first);
    assert.deepEqual([w.seek, w.waits], [null, false], said);
  }
  w.update(1, me, lead(none, "Gather for a Copper Sword"), () => null);
  assert.deepEqual([w.seek, w.waits], [null, false], "nor while some is left");
});
