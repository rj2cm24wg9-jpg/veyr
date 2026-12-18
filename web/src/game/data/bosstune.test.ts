import { test } from "node:test";
import assert from "node:assert/strict";
import { BOSSES } from "./bosses.ts";
import { PRESS_MIN_TELL, Pressure, bossTune, fightersOf } from "./bosstune.ts";

const IDS = Object.keys(BOSSES);

test("every boss is tuned, harder than written even alone, and no two alike", () => {
  const seen = new Set<string>();
  for (const id of IDS) {
    const t = bossTune(id, 1)!;
    assert.ok(t, id);
    assert.ok(t.dmg > 1 && t.pace < 1, id + " hits harder and waits less");
    seen.add(t.press.pattern);
  }
  assert.equal(seen.size, IDS.length, "each boss has its own pressure attack");
  assert.equal(bossTune("nobody", 2), null);
});

test("party size 1..4: blows, pace and pressure all rise with every fighter, and stop at four", () => {
  for (const id of IDS) {
    for (let n = 2; n <= 4; n++) {
      const a = bossTune(id, n - 1, 3)!, b = bossTune(id, n, 3)!;
      assert.ok(b.dmg > a.dmg, `${id} dmg at ${n}`);
      assert.ok(b.pace < a.pace, `${id} pace at ${n}`);
      assert.ok(b.press.every < a.press.every, `${id} press interval at ${n}`);
      assert.ok(b.press.targets >= a.press.targets, `${id} targets at ${n}`);
      assert.ok(b.press.targets <= n);
    }
    assert.deepEqual(bossTune(id, 9), bossTune(id, 4));
    assert.deepEqual(bossTune(id, 0), bossTune(id, 1));
    // four fighters never face more than about one and a half times a lone player's blows
    assert.ok(bossTune(id, 4)!.dmg / bossTune(id, 1)!.dmg < 1.3);
  }
  assert.equal(fightersOf(2.6), 3);
});

test("a lone player is never asked for the impossible", () => {
  for (const id of IDS) for (let ph = 1; ph <= 3; ph++) {
    const p = bossTune(id, 1, ph)!.press;
    assert.equal(p.targets, 1);
    assert.ok(p.t >= PRESS_MIN_TELL, id + " warns long enough to walk out");
    assert.ok(p.dmg <= 30, id + " one circle is survivable at 100 health");
    assert.ok(p.every >= 8, id);
  }
});

test("the Grave King presses from the first phase, longer every phase, everyone in the last", () => {
  assert.equal(bossTune("grave_king", 1, 1)!.press.from, 1);
  assert.ok(bossTune("finlay", 1, 1)!.press.from > 1);
  assert.equal(bossTune("grave_king", 4, 1)!.press.chain, 2);
  assert.equal(bossTune("grave_king", 4, 3)!.press.chain, 4);
  assert.equal(bossTune("grave_king", 4, 2)!.press.targets, 2);
  assert.equal(bossTune("grave_king", 4, 3)!.press.targets, 4);
  assert.ok(bossTune("grave_king", 1)!.dmg > bossTune("finlay", 1)!.dmg);
});

function run(p: Pressure<{ x: number; z: number; dead?: boolean; n: string }>, sec: number, phase: number, foes: { x: number; z: number; dead?: boolean; n: string }[]) {
  const hits: string[] = [];
  for (let t = 0; t < sec; t += 0.05) for (const h of p.step(0.05, phase, foes, 0, 0)) hits.push(h.target.n);
  return hits;
}

test("Cookie throws at whoever stands farthest; nothing before its phase", () => {
  const foes = [{ x: 1, z: 0, n: "near" }, { x: 9, z: 0, n: "far" }];
  const p = new Pressure<(typeof foes)[0]>("cookie");
  assert.deepEqual(run(p, 30, 1, foes), [], "phase one has no pressure attack");
  const hits = run(p, 30, 2, foes);
  assert.ok(hits.length >= 3);
  assert.ok(hits.every((n) => n === "far"));
});

test("Boe's collar reaches everyone; the dead and the departed are skipped", () => {
  const foes = [{ x: 1, z: 0, n: "a" }, { x: 2, z: 0, n: "b" }, { x: 3, z: 0, n: "c", dead: true }];
  const p = new Pressure<(typeof foes)[0]>("boe");
  const hits = run(p, 20, 2, foes);
  assert.ok(hits.includes("a") && hits.includes("b"));
  assert.ok(!hits.includes("c"));
});

test("the party size is the most seen this fight, and a reset forgets it", () => {
  const four = [0, 1, 2, 3].map((i) => ({ x: i, z: 0, n: "p" + i }));
  const p = new Pressure<(typeof four)[0]>("finlay");
  p.step(0.05, 1, four, 0, 0);
  assert.equal(p.party, 4);
  p.step(0.05, 1, four.slice(0, 1), 0, 0);
  assert.equal(p.party, 4, "leaving does not make it easier");
  assert.equal(p.tune()!.dmg, bossTune("finlay", 4)!.dmg);
  p.reset();
  assert.equal(p.party, 1);
});

test("volleys take turns through the party; a chain is several circles on one fighter", () => {
  const foes = [0, 1, 2].map((i) => ({ x: i, z: 0, n: "p" + i }));
  const p = new Pressure<(typeof foes)[0]>("finlay", () => 0);
  const hits = run(p, 60, 2, foes);
  for (const f of foes) assert.ok(hits.filter((n) => n === f.n).length >= 2, f.n + " takes a turn");
  const solo = new Pressure<(typeof foes)[0]>("grave_king", () => 0);
  const one = run(solo, 12, 3, foes.slice(0, 1));
  assert.equal(one.length, 4, "phase three: a chain of four on the lone fighter");
});

test("with the realm's multiplier in force the party adds nothing to a boss's blows (MP-31 fix)", async () => {
  const { partyDmg } = await import("../systems/net/events.ts");
  const CFG_A = [1, 1.1, 1.2, 1.3];
  for (const id of ["cookie", "boe", "bram", "finlay", "grave_king"]) {
    const solo = bossTune(id, 1)!.dmg;
    for (let n = 1; n <= 4; n++) {
      const t = bossTune(id, n, 1, true)!;
      assert.equal(t.dmg, solo, `${id} n=${n}: only the boss's own base`);
      // the blow the runner sends: base x realm dmg[n-1] = Config A exactly relative to one player
      assert.equal(partyDmg(100, t.dmg === solo ? CFG_A[n - 1] : 1), Math.round(100 * CFG_A[n - 1]));
    }
    assert.ok(bossTune(id, 4)!.dmg > solo, `${id}: without the realm the old party scaling is unchanged`);
    assert.equal(bossTune(id, 4, 1, false)!.pace, bossTune(id, 4, 1, true)!.pace, "pace follows the party either way");
    assert.deepEqual(bossTune(id, 3, 2, false)!.press, bossTune(id, 3, 2, true)!.press, "the pressure attack too");
  }
  const p = new Pressure<{ x: number; z: number }>("finlay");
  p.party = 4;
  assert.equal(p.dmgMult(false), bossTune("finlay", 4)!.dmg);
  assert.equal(p.dmgMult(true), bossTune("finlay", 1)!.dmg);
  assert.equal(new Pressure("nobody").dmgMult(true), 1, "an unknown boss fights as written");
});

test("each boss asks the realm's party before applying its own party scaling (MP-31 fix)", async () => {
  const { readFileSync } = await import("node:fs");
  for (const f of ["../play/boss.ts", "../play/bosses/boe.ts", "../play/bosses/bram.ts", "../play/bosses/finlay.ts"]) {
    const s = readFileSync(new URL(f, import.meta.url), "utf8");
    assert.match(s, /\.dmgMult\(\(this\.env\.party\?\.\([^)]*\) \?\? 1\) >= 2\)/, f);
    assert.ok(!/tune\(\)\?\.dmg/.test(s), f + " no longer reads the party factor directly");
  }
});

import { BOSS_POISE, BossPoise } from "./bosstune.ts";

test("boss poise: only Bram and the Grave King have a bar; light blows chip, heavy blows break, then immunity", () => {
  assert.deepEqual(Object.keys(BOSS_POISE).sort(), ["bram", "grave_king"]);
  assert.equal(new BossPoise("finlay").has, false);
  assert.equal(new BossPoise("finlay").hit(true, 1), false);
  const p = new BossPoise("grave_king");
  let n = 0;
  while (!p.hit(true, 1)) n++;
  assert.ok(n >= 6 && n <= 14, "heavy blows to break: " + (n + 1));
  assert.equal(p.hit(true, 1), false, "immune right after a break");
  p.tick(8.1, 1);
  const light = new BossPoise("grave_king");
  let l = 0;
  while (!light.hit(false, 1)) l++;
  assert.ok(l > 5 * n, "light blows barely matter: " + (l + 1) + " vs " + (n + 1));
  assert.ok(p.max(3) > p.max(1), "later phases are harder to break");
});

test("boss poise: the bar refills after a pause in the fight, and a reset restores it", () => {
  const p = new BossPoise("bram");
  for (let i = 0; i < 4; i++) p.hit(true, 1);
  const low = p.cur;
  p.tick(1, 1);
  assert.equal(p.cur, low, "no refill while blows are fresh");
  p.tick(10, 1);
  assert.ok(p.cur > low, "refills after a pause");
  p.reset();
  assert.equal(p.cur, BOSS_POISE.bram.max);
});

test("STEVIE-03: Gus greases the thickest of the crowd, Sal sauces the most hurt, Pete smokes out whoever stands off his pit", () => {
  // three fighters: two shoulder to shoulder, one off on their own
  const crowd = [{ x: 4, z: 0, n: "pair1" }, { x: 4.5, z: 0.5, n: "pair2" }, { x: -9, z: 0, n: "alone" }];
  const gus = run(new Pressure<(typeof crowd)[0]>("gus"), 30, 2, crowd);
  assert.ok(gus.length >= 2);
  assert.ok(gus.every((n) => n !== "alone"), "the grease goes where the party bunches");
  const hurt = [{ x: 1, z: 0, n: "fresh", hp: 100, maxHp: 100 }, { x: 8, z: 0, n: "bleeding", hp: 30, maxHp: 100 }];
  const sal = run(new Pressure<(typeof hurt)[0]>("sal"), 30, 2, hurt);
  assert.ok(sal.length >= 2);
  assert.ok(sal.every((n) => n === "bleeding"), "the sauce finds the one already hurt");
  const ring = [{ x: 2, z: 0, n: "inPit" }, { x: 10, z: 0, n: "outside" }];
  const pete = run(new Pressure<(typeof ring)[0]>("pete"), 30, 2, ring);
  assert.ok(pete.length >= 2);
  assert.ok(pete.every((n) => n === "outside"), "the smoke rolls over whoever stands off the pit");
  // nobody off the pit: the farthest still gets it, so standing still in the pit is not free either
  const tight = [{ x: 1, z: 0, n: "a" }, { x: 3, z: 0, n: "b" }];
  assert.ok(run(new Pressure<(typeof tight)[0]>("pete"), 30, 2, tight).every((n) => n === "b"));
  // none of them presses in its first phase
  for (const id of ["gus", "sal", "pete"]) assert.deepEqual(run(new Pressure<(typeof tight)[0]>(id), 30, 1, tight), [], id);
});
