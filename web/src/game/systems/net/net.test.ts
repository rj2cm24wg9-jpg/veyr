// MP-01, MP-02, MP-03: the Stage A receiver rules, the sequence counters and the lease keeper.
import test from "node:test";
import assert from "node:assert/strict";
import { refuse, RULES, Seq, Sessions, isSwing, mpA, type GuardCtx, type Sender } from "./events.ts";
import { StageA } from "./index.ts";
import { Lease, LEASE, type ClaimJson, type LeaseHost } from "./runner.ts";

const far = 1e9;
const sender = (o: Partial<Sender> = {}): Sender => ({ x: 0, z: 0, zone: "over", swingAgo: far, castAgo: far, channelAgo: far, ...o });
const ctx = (o: Partial<GuardCtx> = {}): GuardCtx => ({
  me: "me", runner: "run", self: { x: 0, z: 0, zone: "over" }, sender: sender(),
  foe: () => ({ x: 2, z: 0, r: 0.5 }), parryOpen: () => false, ...o,
});

test("the flag is off unless localStorage says so (and off where there is no localStorage)", () => {
  assert.equal(mpA(), false);
});

test("MP-05 requires a live realm session AND matching presence", () => {
  const sessions = new Sessions("self");
  const peer = { ch: "character" };
  assert.equal(sessions.allows("peer", peer, 999), false);
  sessions.learn([{ cid: "peer", ch: peer.ch, ms: 1000 }], 1000);
  assert.equal(sessions.allows("peer", peer, 1999), true);
  assert.equal(sessions.allows("peer", undefined, 1999), false);
  assert.equal(sessions.allows("peer", { ch: "other" }, 1999), false);
  assert.equal(sessions.allows("unknown", peer, 1999), false);
  assert.equal(sessions.allows("peer", peer, 2000), false);
  sessions.learn([{ cid: "replacement", ch: peer.ch, ms: 1000 }], 2000);
  assert.equal(sessions.allows("peer", peer, 2001), false);
  assert.equal(sessions.allows("replacement", peer, 2001), true);
});

test("MP-05 does not change receiver behavior if the realm supplied no session", () => {
  const sessions = new Sessions(undefined);
  assert.equal(sessions.allows("legacy-connection", undefined, 50000), true);
});

test("MP-05 a Stage A receiver recognizes the issued ID of a flag-off sender", () => {
  const sender = new Sessions("sender-session", false);
  const receiver = new Sessions("receiver-session", true);
  receiver.learn([{ cid: "sender-session", ch: "character", ms: 1000 }], 1000);
  assert.equal(sender.cid, "sender-session");
  assert.equal(receiver.allows(sender.cid!, { ch: "character" }, 1001), true);
  assert.equal(receiver.allows("unknown", { ch: "character" }, 1001), false);
  assert.equal(sender.allows("legacy-connection", undefined, 1001), true);
});

for (const n of [2, 3, 4])
  test(`MP-01 with ${n} players: runner-only events are taken from the runner and from nobody else`, () => {
    const peers = ["run", "p1", "p2", "p3"].slice(0, n);
    for (const k of ["hurt", "hz", "kill", "breset", "bmax"])
      for (const from of peers) assert.equal(refuse({ k }, from, ctx()), from === "run" ? null : "not the runner", `${k} from ${from}`);
    // nobody runs the zone yet: none of them counts
    for (const from of peers) assert.equal(refuse({ k: "hurt" }, from, ctx({ runner: null })), "not the runner");
  });

test("MP-01 a peer's `flag` is never applied, whoever sends it", () => {
  assert.equal(refuse({ k: "flag", f: "gate" }, "p1", ctx()), "server only");
  assert.equal(refuse({ k: "flag", f: "gate" }, "run", ctx()), "server only");
});

test("MP-01 `revive` needs the sender standing over you, having just knelt", () => {
  const ev = { k: "revive", to: "me" };
  assert.equal(refuse(ev, "p1", ctx({ sender: null })), "not here");
  assert.equal(refuse(ev, "p1", ctx({ sender: sender({ zone: "hunt", channelAgo: 100 }) })), "not here");
  assert.equal(refuse(ev, "p1", ctx({ sender: sender({ x: RULES.reviveRange + 1, channelAgo: 100 }) })), "too far");
  assert.equal(refuse(ev, "p1", ctx({ sender: sender({ x: 1 }) })), "wait");
  assert.equal(refuse(ev, "p1", ctx({ sender: sender({ x: 1, channelAgo: RULES.reviveMs + 1 }) })), "wait");
  assert.equal(refuse(ev, "p1", ctx({ sender: sender({ x: 1, channelAgo: 900 }) })), null);
});

test("MP-01 the runner takes a `hit` only from someone in reach who has just swung (or cast, for fire)", () => {
  const run = { me: "me", runner: "me" };
  const hit = { k: "hit", m: "w1", d: 80 };
  assert.equal(refuse(hit, "p1", ctx({ ...run, sender: sender({ x: 30, swingAgo: 10 }) })), "too far");
  assert.equal(refuse(hit, "p1", ctx({ ...run, sender: sender({ x: 3 }) })), "wait");
  assert.equal(refuse(hit, "p1", ctx({ ...run, sender: sender({ x: 3, swingAgo: RULES.swingMs + 1 }) })), "wait");
  assert.equal(refuse(hit, "p1", ctx({ ...run, sender: sender({ x: 3, swingAgo: 200 }) })), null);
  assert.equal(refuse(hit, "p1", ctx({ ...run, sender: sender({ x: 3, zone: "hunt", swingAgo: 200 }) })), "not here");
  assert.equal(refuse(hit, "p1", ctx({ ...run, sender: sender({ x: 3, swingAgo: 200 }), foe: () => null })), "not here");
  assert.equal(refuse(hit, "p1", ctx({ ...run, sender: null })), "not here");
  // fire reaches further but needs a cast, not a swing
  const fire = { ...hit, f: 1 };
  assert.equal(refuse(fire, "p1", ctx({ ...run, sender: sender({ x: 20, swingAgo: 10 }) })), "wait");
  assert.equal(refuse(fire, "p1", ctx({ ...run, sender: sender({ x: 20, castAgo: 500 }) })), null);
  assert.equal(refuse(fire, "p1", ctx({ ...run, sender: sender({ x: 60, castAgo: 500 }) })), "too far");
  // a client that does not run the zone only flashes the foe: nothing to guard
  assert.equal(refuse(hit, "p1", ctx({ sender: sender({ x: 30 }) })), null);
});

test("MP-01 the runner takes a `parry` only for a blow it sent that sender", () => {
  const run = { me: "me", runner: "me" };
  assert.equal(refuse({ k: "parry", src: "finlay" }, "p1", ctx(run)), "nothing to parry");
  assert.equal(refuse({ k: "parry", src: "finlay" }, "p1", ctx({ ...run, parryOpen: (f, s) => f === "p1" && s === "finlay" })), null);
  assert.equal(refuse({ k: "parry", src: "finlay" }, "p2", ctx({ ...run, parryOpen: (f, s) => f === "p1" && s === "finlay" })), "nothing to parry");
});

test("MP-01 everything else passes as before", () => {
  for (const k of ["say", "node", "wx", "bell", "hx", "bhp"]) assert.equal(refuse({ k }, "p1", ctx()), null, k);
  assert.ok(isSwing("light2") && isSwing("heavy") && !isSwing("gather") && !isSwing("none"));
});

test("MP-02 a bundle is applied once and in order; late and replayed ones are dropped", () => {
  const s = new Seq();
  assert.equal(s.bundle("a", 1), true);
  assert.equal(s.bundle("a", 2), true);
  assert.equal(s.bundle("a", 2), false, "replayed");
  assert.equal(s.bundle("a", 1), false, "late");
  assert.equal(s.bundle("a", 5), true, "a gap is fine");
  assert.equal(s.bundle("b", 1), true, "counters are per sender");
  assert.equal(s.stale, 2);
  assert.equal(s.q("a"), 5);
  // a sender with no counter (an older client) is let through until it has sent one
  assert.equal(s.bundle("old", undefined), true);
  assert.equal(s.bundle("old", undefined), true);
  assert.equal(s.bundle("a", undefined), false, "a sender that numbered its bundles cannot drop the number");
  s.forget("a");
  assert.equal(s.bundle("a", 1), true, "a client that left and came back starts again");
});

test("MP-02 an event id is applied once; the last 256 per sender are remembered", () => {
  const s = new Seq();
  assert.equal(s.event("a", 1), true);
  assert.equal(s.event("a", 1), false);
  assert.equal(s.event("b", 1), true);
  assert.equal(s.event("a", undefined), true, "no id: an older client");
  for (let i = 2; i <= 257; i++) assert.equal(s.event("a", i), true);
  assert.equal(s.event("a", 257), false);
  assert.equal(s.event("a", 2), false, "still inside the window");
  assert.equal(s.event("a", 1), true, "the 257th-last has been forgotten");
  assert.equal(s.dup, 3);
});

// ---- MP-03 lease keeper, against a stand-in for vm_claim_runner
function realm() {
  let held: { cid: string; until: number } | null = null;
  let now = 0;
  const calls: string[] = [];
  return {
    calls,
    set now(t: number) { now = t; },
    claimFor: (cid: string) => (zone: string, release: boolean): Promise<ClaimJson> => {
      calls.push(`${cid}:${zone}:${release ? "release" : "claim"}`);
      if (held && held.until <= now) held = null;
      if (release) { if (held?.cid === cid) held = null; }
      else if (!held || held.cid === cid) held = { cid, until: now + 6000 };
      const lease = held ? { zone, cid: held.cid, ch: held.cid, ms: held.until - now } : null;
      return Promise.resolve({ granted: !release && held?.cid === cid, lease });
    },
  };
}
const flush = () => new Promise((r) => setTimeout(r, 0));
function client(r: ReturnType<typeof realm>, cid: string, claim?: LeaseHost["claim"], alone = false) {
  const holders: (string | null)[] = [];
  const lease = new Lease({ cid, claim: claim ?? r.claimFor(cid), onHolder: (c) => holders.push(c), alone: () => alone }, "over");
  return { lease, holders };
}

test("MP-03 the first claimant runs the zone, renews every 2 s, and a second client follows it", async () => {
  const r = realm();
  const a = client(r, "a"), b = client(r, "b");
  a.lease.update(0); await flush();
  b.lease.update(0); await flush();
  assert.deepEqual([a.lease.mode, a.lease.mine, b.lease.mine, b.lease.holder], ["lease", true, false, "a"]);
  assert.deepEqual(a.lease.view(1000), { cid: "a", zone: "over", ms: 5000 });
  // no call before the renewal is due
  r.now = 1000; a.lease.update(1000); b.lease.update(1000); await flush();
  assert.equal(r.calls.length, 2);
  r.now = LEASE.renewMs; a.lease.update(LEASE.renewMs); await flush();
  assert.equal(r.calls.length, 3);
  assert.equal(a.lease.until, LEASE.renewMs + 6000);
  assert.deepEqual(b.holders, ["a"]);
});

test("MP-03 when the holder stops renewing, a follower takes over once the lease has lapsed, and not before", async () => {
  const r = realm();
  const a = client(r, "a"), b = client(r, "b");
  a.lease.update(0); await flush();
  b.lease.update(0); await flush();
  // A's tab closes. B asks again only when the lease it knows of has run out.
  for (const t of [2000, 4000, 5900]) { r.now = t; b.lease.update(t); await flush(); }
  assert.equal(r.calls.filter((c) => c.startsWith("b:")).length, 1);
  assert.equal(b.lease.holder, "a");
  r.now = 6040; b.lease.update(6040); await flush();
  assert.deepEqual([b.lease.mine, b.holders], [true, ["a", null, "b"]]);
});

test("MP-03 a nudge (the holder left) makes a follower ask at once; the heartbeat's answer is believed", async () => {
  const r = realm();
  const a = client(r, "a"), b = client(r, "b");
  a.lease.update(0); await flush();
  b.lease.update(0); await flush();
  await r.claimFor("a")("over", true);
  r.now = 500; b.lease.nudge(500); b.lease.update(500); await flush();
  assert.equal(b.lease.mine, true);
  // a heartbeat that names another holder replaces what this client believed
  const c = client(r, "c");
  c.lease.learn({ zone: "over", cid: "b", ch: "b", ms: 4000 }, "over", 1000);
  assert.deepEqual([c.lease.mode, c.lease.holder, c.lease.until], ["lease", "b", 5000]);
  c.lease.learn({ zone: "hunt", cid: "x", ch: "x", ms: 4000 }, "hunt", 1000);
  assert.equal(c.lease.holder, "b", "an answer about another zone is ignored");
});

test("MP-03 walking into another zone gives the old lease up and asks for the new one", async () => {
  const r = realm();
  const a = client(r, "a");
  a.lease.update(0); await flush();
  a.lease.setZone("hunt", 100);
  assert.equal(a.lease.holder, null);
  a.lease.update(100); await flush();
  assert.deepEqual(r.calls, ["a:over:claim", "a:over:release", "a:hunt:claim"]);
  assert.deepEqual([a.lease.mine, a.lease.zone], [true, "hunt"]);
});

test("MP-03 a realm without vm_claim_runner (the old SQL): the client reports `legacy` and stops asking", async () => {
  for (const msg of ["Could not find the function public.vm_claim_runner(p_char, p_cid) in the schema cache", "Unknown function vm_claim_runner", "function vm_claim_runner(...) does not exist"]) {
    let n = 0;
    const c = client(realm(), "a", () => { n++; return Promise.reject(new Error(msg)); });
    c.lease.update(0); await flush();
    assert.equal(c.lease.mode, "legacy", msg);
    c.lease.update(60000); await flush();
    assert.equal(n, 1);
    assert.equal(c.lease.view(0), null);
    assert.deepEqual(c.holders, []);
  }
});

test("MP-03 a dropped call is tried again and does not switch to the old election; a lone holder keeps running through it", async () => {
  let fail = false;
  const r = realm();
  const real = r.claimFor("a");
  const c = client(r, "a", (z, rel) => (fail ? Promise.reject(new Error("Failed to fetch")) : real(z, rel)), true);
  c.lease.update(0); await flush();
  fail = true;
  for (const t of [2000, 3000, 4000, 7000]) { c.lease.update(t); await flush(); }
  assert.deepEqual([c.lease.mode, c.lease.mine], ["lease", true]);
  // with others in the world the lease is dropped when it lapses
  const d = client(realm(), "d");
  d.lease.update(0); await flush();
  d.lease.learn({ zone: "over", cid: "d", ch: "d", ms: 10 }, "over", 0);
  (d.lease as unknown as { busy: boolean }).busy = true;
  d.lease.update(50);
  assert.equal(d.lease.mine, false);
});

test("MP-03 a holder whose live connection is down gives the lease up, and another client takes it at once", async () => {
  const r = realm();
  const a = client(r, "a"), b = client(r, "b");
  a.lease.update(0); await flush();
  b.lease.update(0); await flush();
  a.lease.yield(1000); await flush();
  assert.deepEqual([a.lease.mine, a.holders], [false, ["a", null]]);
  r.now = 1000; b.lease.nudge(1000); b.lease.update(1000); await flush();
  assert.equal(b.lease.mine, true);
  // yielding again does nothing; once it is back it asks like anyone else and follows B
  a.lease.yield(1500); await flush();
  r.now = 2000; a.lease.update(2000); await flush();
  assert.deepEqual([a.lease.mine, a.lease.holder], [false, "b"]);
  assert.equal(r.calls.filter((c) => c === "a:over:release").length, 1);
});

test("MP-02 made-up senders do not grow the replay cache without limit", () => {
  const s = new Seq();
  for (let i = 0; i < 1000; i++) { s.bundle("x" + i, 1); s.event("x" + i, 1); }
  const sizes = s as unknown as { last: Map<string, number>; seen: Map<string, unknown> };
  assert.ok(sizes.last.size <= Seq.SENDERS && sizes.seen.size <= Seq.SENDERS);
  // and they do not push out the history of a player who is present
  const k = new Seq();
  k.keep = (c) => c === "a";
  k.bundle("a", 5); k.event("a", 7);
  for (let i = 0; i < 1000; i++) { k.bundle("x" + i, 1); k.event("x" + i, 1); }
  assert.deepEqual([k.bundle("a", 5), k.event("a", 7)], [false, false]);
});

test("MP-03 a heartbeat answer older than the claim that won the lease does not take it away", async () => {
  const r = realm();
  const b = client(r, "b");
  // B asked the heartbeat at 900 (A still held the lease), claimed at 1000 and won; the heartbeat's answer comes last
  r.now = 1000; b.lease.update(1000); await flush();
  assert.equal(b.lease.mine, true);
  b.lease.learn({ zone: "over", cid: "a", ch: "x", ms: 40 }, "over", 1100, 900);
  assert.equal(b.lease.mine, true);
  // a newer one is believed
  b.lease.learn({ zone: "over", cid: "a", ch: "x", ms: 4000 }, "over", 1300, 1200);
  assert.equal(b.lease.holder, "a");
});

test("MP-03 a clock set back does not stop the lease being taken", async () => {
  const r = realm();
  const b = client(r, "b");
  r.now = 100000; b.lease.update(100000); await flush();
  b.lease.setZone("kingdom", 100100);
  // the clock goes back a minute
  r.now = 40000; b.lease.update(40000); await flush();
  assert.equal(b.lease.mine, true);
});

// The fallen player only takes a revive from a helper "just seen kneeling". A helper on a slow device lands the pull long
// after the kneel began (2.9 s was measured), so the kneel has to count for as long as it is still being seen.
test("a revive from a helper still seen kneeling is taken, however long ago the kneel began", () => {
  const sa = new StageA({ cid: "me", leaseMode: false } as never, (async () => null) as never, "over");
  const ctx = { self: { x: 0, z: 0, zone: "over" }, foe: () => null, at: () => ({ x: 1, z: 0, zone: "over" }), beat: () => {} };
  const ev = { k: "revive", to: "me" };
  for (let t = 0; t <= 2900; t += 100) sa.sawState("friend", "gather", 7, t);
  assert.equal(sa.allow(ev, "friend", 2950, ctx), true);
  // once they have stood up it lapses as before
  sa.sawState("friend", "none", 7, 3000);
  assert.equal(sa.allow(ev, "friend", 3000 + 2900 + RULES.reviveMs, ctx), false);
});
