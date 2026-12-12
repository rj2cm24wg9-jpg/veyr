import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EngageQueue, RATE, TTL, WINDOW, mpB } from "./engage.ts";

test("a foe is asked about once while it is fought, and again after the TTL", () => {
  const q = new EngageQueue();
  assert.equal(q.note("w1", 0), true);
  assert.equal(q.note("w1", 10), false, "already waiting");
  assert.deepEqual(q.take(20), ["w1"]);
  assert.equal(q.note("w1", 30), false, "just asked");
  assert.equal(q.note("w1", TTL - 1), false);
  assert.equal(q.note("w1", TTL + 20), true, "a long fight asks again, which the realm treats as free");
});

test("never more than the realm's four a second, however many foes are hit", () => {
  const q = new EngageQueue();
  for (let i = 0; i < 9; i++) q.note("f" + i, 0);
  assert.equal(q.take(0).length, RATE);
  assert.equal(q.take(WINDOW - 1).length, 0, "the window has not passed");
  assert.equal(q.take(WINDOW).length, RATE);
  assert.equal(q.take(2 * WINDOW).length, 1);
  assert.equal(q.waiting, 0);
  assert.equal(q.sent, 9);
});

test("answers: limited retries, dead forgets, a refusal is not retried until the TTL", () => {
  const q = new EngageQueue();
  q.note("a", 0); q.note("b", 0); q.note("c", 0);
  q.take(0);
  q.result("a", { ok: false, limited: true }, 5);
  assert.equal(q.waiting, 1, "limited: queued again");
  assert.deepEqual(q.take(WINDOW + 5), ["a"]);
  q.result("b", { ok: true, dead: true }, 6);
  assert.equal(q.note("b", 7), true, "dead: its next life is asked afresh");
  q.result("c", null, 8);
  assert.equal(q.note("c", 9), false, "refused: no spam");
  assert.equal(q.note("c", 8 + TTL + 1), true);
  assert.deepEqual([q.limited, q.dead], [1, 1]);
});

test("a foe that died is forgotten, even while waiting", () => {
  const q = new EngageQueue();
  q.note("a", 0);
  q.forget("a");
  assert.equal(q.waiting, 0);
  q.note("b", 0);
  q.take(0);
  q.forget("b");
  assert.equal(q.note("b", 1), true);
});

test("the flag is off unless veyrmarch.ff.mpB is 1", () => {
  assert.equal(mpB(), false, "no storage here: off");
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => (k === "veyrmarch.ff.mpB" ? "1" : null) };
  assert.equal(mpB(), true);
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: () => "0" };
  assert.equal(mpB(), false);
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

test("Game.ts reads it only online, off the solo path, behind the flag", () => {
  const game = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(game.includes("eng: mpB() && !realm.solo ? new EngageQueue() : null"), "solo and flag-off worlds get no queue");
  assert.ok(game.includes('online?.eng?.note(m.key'), "hits note the foe");
  assert.ok(game.includes('"vm_mob_engage"'));
});

test("keys lists the foes asked about", () => {
  const q = new EngageQueue();
  q.note("a", 0); q.note("b", 0);
  q.take(0);
  assert.deepEqual(q.keys().sort(), ["a", "b"]);
  q.forget("a");
  assert.deepEqual(q.keys(), ["b"]);
});
