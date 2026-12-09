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
