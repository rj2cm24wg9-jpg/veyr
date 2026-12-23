import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { DIALOGUES } from "../data/dialogues.ts";
import { QUESTS } from "../data/quests.ts";
import { LIFT_ID, LiftBook, MARA_SAYS, liftEntry, liftStep, maraHears, readLift, type LiftStage } from "./shift-lift.ts";

const shelf = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

test("a clean lift, Mara, then the ride: in that order, kept for one character on this device", () => {
  const s = shelf(), b = new LiftBook(() => s);
  assert.equal(b.reach("lifted"), false, "nobody is in the world yet");
  b.bind("ABC.Winder");
  assert.equal(b.reach("told"), false, "Mara has nothing to hear");
  assert.equal(b.reach("lifted"), true);
  assert.equal(b.reach("lifted"), false, "news once");
  assert.equal(b.rides, false);
  assert.equal(b.reach("ridden"), false, "nobody has said how");
  assert.ok(b.reach("told") && b.rides);
  const again = new LiftBook(() => s);
  again.bind("ABC.Winder");
  assert.equal(again.stage, "told", "after a reload");
  again.bind("ABC.Other");
  assert.equal(again.stage, "", "another character has their own");
  assert.ok(b.reach("ridden") && b.rides, "it goes on carrying them");
});

test("no storage, or nonsense in it, costs nothing but the memory", () => {
  const b = new LiftBook(() => { throw new Error("private mode"); });
  b.bind("A.B");
  assert.ok(b.reach("lifted") && b.reach("told") && b.rides);
  assert.equal(readLift("toString"), "");
  assert.equal(readLift(null), "");
});

test("the Journal has it from the lift to the ride, and it is no quest", () => {
  assert.equal(liftEntry("", true), null);
  assert.ok(!QUESTS.some((q) => q.id === LIFT_ID));
  const rows = (["lifted", "told", "ridden"] as LiftStage[]).map((s) => liftEntry(s, true)!);
  assert.deepEqual(rows.map((r) => [r.stepN, r.done, r.tracked]), [[1, false, true], [2, false, true], [2, true, false]]);
  assert.ok(rows[0].step.includes("Mara") && rows[0].sub.includes("Hearthfen"));
  assert.equal(liftStep("ridden"), null);
  assert.match(readFileSync(new URL("../play/npcs.ts", import.meta.url), "utf8"), /id: "mara", name: "Mara", role: "Smith"/);
});

test("Mara says it for an idle greeting only, once, and never over a quest's words", () => {
  const g = DIALOGUES.mara;
  for (const s of g.start) for (const t of [...g.nodes[s.to].lines, ...(g.nodes[s.to].pick ?? [])]) {
    assert.ok(maraHears("lifted", "Mara", t), t);
    assert.ok(!maraHears("told", "Mara", t) && !maraHears("", "Mara", t) && !maraHears("lifted", "Sera", t));
  }
  // her reply stands in for the last choice, which has to be the one that ends the talk
  for (const s of g.start) assert.equal(g.nodes[s.to].choices!.at(-1)!.to, null);
  for (const q of QUESTS) for (const t of [...q.offer, ...q.thanks]) assert.ok(!maraHears("lifted", "Mara", t));
  assert.ok(MARA_SAYS.length < 200);
});
