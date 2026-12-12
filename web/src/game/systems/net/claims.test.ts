import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CLAIM_RETRY_MS, CLAIM_TRIES, ClaimQueue } from "./events.ts";

test("a report and a claim are made once per life, and only when due", () => {
  const q = new ClaimQueue();
  assert.equal(q.report("w1", 0), true);
  assert.equal(q.report("w1", 5), false, "already reported");
  assert.equal(q.claim("w1", 0), true);
  assert.deepEqual(q.take(0), [{ op: "killed", key: "w1" }, { op: "reward", key: "w1" }]);
  assert.deepEqual(q.take(1), [], "waiting for the answers");
});

test("a claim that beats the report is tried again, and ends when paid", () => {
  const q = new ClaimQueue();
  q.claim("w1", 0);
  const t = q.take(0)[0];
  assert.equal(q.result(t, { ok: false, why: "not_killed" }, 10), false);
  assert.deepEqual(q.take(10 + CLAIM_RETRY_MS.reward - 1), []);
  assert.deepEqual(q.take(10 + CLAIM_RETRY_MS.reward), [t]);
  assert.equal(q.result(t, { ok: true }, 2000), true);
  assert.equal(q.claim("w1", 3000), false, "paid: never again for this life");
  assert.equal(q.pending, 0);
});

test("final refusals are dropped, not retried", () => {
  const q = new ClaimQueue();
  q.claim("w1", 0); q.report("w2", 0);
  const [a, b] = q.take(0);
  for (const why of ["not_eligible", "late"]) {
    const x = new ClaimQueue();
    x.claim("k", 0);
    assert.equal(x.result(x.take(0)[0], { ok: false, why }, 1), true, why);
  }
  assert.equal(q.result(a, { ok: false, why: "not_eligible" }, 1), true);
  assert.equal(q.result(b, { ok: false, why: "lease" }, 1), true, "someone else holds the lease: they report");
  assert.equal(q.pending, 0);
});

test("a report is retried while the fighters' engagements land, then gives up", () => {
  const q = new ClaimQueue();
  q.report("w1", 0);
  let now = 0;
  let calls = 0;
  for (;;) {
    const due = q.take(now);
    if (!due.length) { now += 100; if (now > 100000) break; continue; }
    calls++;
    if (q.result(due[0], { ok: false, why: "too_fast" }, now)) break;
  }
  assert.equal(calls, CLAIM_TRIES.killed);
});

test("a failed call is retried the same way; a reset allows the next life", () => {
  const q = new ClaimQueue();
  q.claim("w1", 0);
  assert.equal(q.result(q.take(0)[0], null, 0), false);
  q.reset("w1");
  assert.equal(q.pending, 0);
  assert.equal(q.claim("w1", 5), true, "a new life, a new claim");
});

test("Game.ts pays through the claims only in a shared world with Stage A and mpB on; otherwise vm_loot as before", () => {
  const g = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(g.includes("claims: mpB() && !realm.solo && room.stageA ? new ClaimQueue() : null"));
  assert.ok(g.includes('"vm_mob_killed"') && g.includes('"vm_mob_reward"'));
  assert.ok(g.includes('rpc<LootJson>("vm_loot"'), "the legacy call is still there");
});

test("Game.ts asks for the strict boss rule only with mpB on in a shared world (MP-13)", () => {
  const g = readFileSync(new URL("../../Game.ts", import.meta.url), "utf8");
  assert.ok(g.includes('if (mpB() && !realm.solo) void rpc("vm_boss_rules", {})'));
});
