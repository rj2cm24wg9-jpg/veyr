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

test("partyDmg is exactly 1 alone and rounds a party's multiplier (MP-31)", async () => {
  const { partyDmg } = await import("./events.ts");
  assert.equal(partyDmg(42, undefined), 42);
  assert.equal(partyDmg(42, 1), 42);
  assert.equal(partyDmg(42, 1.1), 46);
  assert.equal(partyDmg(42, 1.3), 55);
});

test("ThreatTable: top threat after 6 to 10 s, a turn on a parry, proximity breaks ties (MP-31)", async () => {
  const { ThreatTable, THREAT } = await import("./events.ts");
  const t = new ThreatTable();
  const c = (a: number, b: number) => [{ key: "a", dist: a }, { key: "b", dist: b }];
  assert.equal(t.pick(c(5, 5), 0.1, 0), "a", "a tie goes to the first; no history");
  t.hit("b"); t.hit("b", true);
  assert.equal(t.pick(c(5, 5), 1, 0), "a", "kept until the 6 s are up");
  assert.equal(t.pick(c(5, 5), 6, 0), "b", "then the top threat holder");
  t.hit("a"); t.hit("a"); t.hit("a"); t.hit("a");
  assert.equal(t.pick(c(5, 5), 1, 0.99), "b", "still kept");
  t.turn();
  assert.equal(t.pick(c(5, 5), 0.1, 0.5), "a", "a parry lets it turn at once");
  assert.equal(t.pick([{ key: "b", dist: 3 }], 0.1, 0), "b", "the target left: the one that remains");
  assert.equal(t.pick([], 1, 0), null);
  const u = new ThreatTable();
  u.support("a"); u.taunt("b");
  assert.equal(u.pick(c(5, 5), 0, 0), "b", "a taunt (x3) beats support (x1.5)");
  assert.ok(THREAT.minS === 6 && THREAT.maxS === 10);
  const v = new ThreatTable();
  assert.equal(v.pick(c(9, 2), 0, 0), "b", "closer wins an empty table");
});

test("Cookie and Finlay use the threat table only in a locked party; Game scales the runner's damage (MP-31)", () => {
  for (const f of ["../../play/boss.ts", "../../play/bosses/finlay.ts"]) {
    const s = readFileSync(new URL(f, import.meta.url), "utf8");
    assert.match(s, /this\.env\.party\?\.\([^)]*\) \?\? 1\) >= 2/, f);
    assert.ok(s.includes("this.threat.turn()") && s.includes("this.threat.hit("), f);
  }
  const g = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(g.includes("partyDmg(base, m.dmg)") && g.includes("const sent = scaled(o?.src, d,") && g.includes("damage: bossLog.slice(-60)"));
});

test("ParryGate: the runner asks at most every 0.3 s and not while the boss is immune (MP-32)", async () => {
  const { ParryGate, PARRY } = await import("./events.ts");
  const g = new ParryGate();
  assert.equal(g.ask("boe", 1000), true);
  assert.equal(g.ask("boe", 1100), false, "inside 0.3 s");
  assert.equal(g.ask("boe", 1000 + PARRY.rateMs), true);
  g.granted("boe", 2000);
  assert.equal(g.ask("boe", 2000 + PARRY.immuneMs - 1), false, "immune for 8 s");
  assert.equal(g.ask("finlay", 2100), true, "each boss on its own");
  assert.equal(g.ask("boe", 2000 + PARRY.immuneMs), true);
  g.granted("boe", 20000);
  g.reset("boe");
  assert.equal(g.ask("boe", 20001), true, "a new fight starts clean");
});

test("Game staggers a boss on a parry only when the realm grants it, with mpB (MP-32)", () => {
  const g = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.match(g, /if \(pb && mpB\(\) && !o\.realm\.solo\) \{[\s\S]{0,700}"vm_parry"[\s\S]{0,400}if \(!a\?\.granted\) return;\s*\n\s*parryGate\.granted\(id, Date\.now\(\)\);\s*\n\s*pb\.parry\(t\);/);
  assert.ok(g.includes("if (pb) pb.parry(t);"), "the old path is kept for the flag off");
});

test("BossSizer asks again for fighters who came in late, never after a blow, never for a smaller pool (MPT-06)", async () => {
  const { BossSizer } = await import("./events.ts");
  const s = new BossSizer();
  s.start();
  assert.equal(s.due(1000, true, 2016, 1584, false), false, "the first answer is still on its way");
  s.done();
  assert.equal(s.due(0, true, 2016, 1584, false), true, "the realm counted three and four are here");
  assert.equal(s.due(1000, true, 2016, 1584, false), false, "one question at a time");
  s.done();
  assert.equal(s.due(BossSizer.EVERY, true, 2016, 2016, false), false, "sized right");
  assert.equal(s.due(BossSizer.EVERY, true, 720, 2016, false), false, "someone stepped out: it never shrinks");
  assert.equal(s.due(BossSizer.EVERY, true, 2016, 1584, true), false, "a blow has landed");
  assert.equal(s.due(BossSizer.EVERY, false, 2016, 1584, false), true, "just after the intro still counts");
  s.done();
  assert.equal(s.due(BossSizer.AFTER, false, 2016, 1584, false), false, "the fight is on");
  s.start();
  s.done();
  let asked = 0;
  for (let i = 0; i < 100; i++) if (s.due(BossSizer.EVERY, true, 2016, 1584, false)) { asked++; s.done(); }
  assert.equal(asked, BossSizer.TRIES, "a realm that never agrees is not asked for ever");
});
