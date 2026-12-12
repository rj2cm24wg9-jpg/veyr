import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DownWatch, ReviveChannel, REVIVE, standHp } from "./events.ts";

test("DownWatch polls about once a second and never overlaps", () => {
  const w = new DownWatch();
  assert.equal(w.due(400), false);
  assert.equal(w.due(700), true);
  assert.equal(w.due(2000), false, "an answer is still pending");
  assert.equal(w.answer({ state: "down" }), "wait");
  assert.equal(w.due(1000), true);
});

test("DownWatch stands only on the realm's revived answer", () => {
  const w = new DownWatch();
  assert.equal(w.answer({ state: "revived", hp_frac: 0.3 }), "stand");
  assert.equal(w.answer({ state: "bled_out" }), "gone");
  assert.equal(w.answer({ state: "up" }), "gone");
  assert.equal(w.answer({ state: "down" }), "wait");
});

test("DownWatch gives up on a realm that never answers", () => {
  const w = new DownWatch();
  assert.equal(w.answer(null), "wait");
  w.due(REVIVE.giveUpS * 1000 + 1);
  assert.equal(w.answer(null), "gone");
});

test("standHp is a fraction of max, never zero", () => {
  assert.equal(standHp(100, 0.3), 30);
  assert.equal(standHp(100, 0.25), 25);
  assert.equal(standHp(1, 0.3), 1);
  assert.equal(standHp(100, undefined), 30);
});

test("ReviveChannel serves its time, cancels on moving or a vanished fallen player", () => {
  const c = new ReviveChannel();
  assert.equal(c.tick(0.1, 0, 0, true), "idle");
  c.begin("a", 3, 5, 5);
  assert.equal(c.hurtScale(), REVIVE.hitTaken);
  assert.equal(c.tick(1, 5, 5, true), "run");
  assert.equal(c.tick(1.9, 5.3, 5, true), "run");
  assert.equal(c.tick(0.2, 5, 5, true), "done");
  c.begin("a", 4, 0, 0);
  assert.equal(c.tick(1, 1.5, 0, true), "cancel");
  c.begin("a", 4, 0, 0);
  assert.equal(c.tick(1, 0, 0, false), "cancel");
  c.end();
  assert.equal(c.hurtScale(), 1);
});

test("Game wires the flagged revive and ignores peer revive events under mpB", () => {
  const g = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  for (const s of ["vm_down", "vm_down_status", "vm_revive_start", "vm_revive_finish", "vm_revive_cancel", "ReviveChannel", "DownWatch"]) assert.ok(g.includes(s), s);
  assert.match(g, /case "revive":\s*\n\s*if \(mpB\(\)/);
});

test("EncounterJoiner joins at once on entering, then every few seconds, never overlapping (MP-30)", async () => {
  const { EncounterJoiner, ENCOUNTER } = await import("./events.ts");
  const j = new EncounterJoiner();
  assert.equal(j.due(16, false), false);
  assert.equal(j.due(16, true), true, "on crossing in");
  assert.equal(j.due(16, true), false, "an answer is pending");
  j.done();
  assert.equal(j.due(ENCOUNTER.rejoinMs - 100, true), false);
  assert.equal(j.due(200, true), true);
  j.done();
  assert.equal(j.due(16, false), false, "outside: nothing");
  assert.equal(j.due(16, true), true, "back in: at once");
});

test("Game joins the encounter only with mpB, off by default", () => {
  const g = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.match(g, /if \(online && mpB\(\) && !online\.realm\.solo && !rematch\) \{\s*\n\s*const here/);
  assert.ok(g.includes('"vm_encounter_join"') && g.includes("n_locked: online.boss[id]?.n_locked"));
});
