import { test } from "node:test";
import assert from "node:assert/strict";
import { createChoices, loudness, transmits, Proximity, CONNECT_MS, DROP, FAR, GAP_MS, JOIN, NEAR, type Choices, type Link, type LinkState } from "./core.ts";
import type { VoiceRoom } from "./tap.ts";
import type { Ev } from "../net/room.ts";

test("full volume near, fading to silence at range", () => {
  assert.equal(loudness(0), 1);
  assert.equal(loudness(NEAR), 1);
  assert.ok(loudness(12) > loudness(20) && loudness(20) > 0);
  assert.equal(loudness(FAR), 0);
  assert.equal(loudness(Infinity), 0);
  assert.equal(loudness(NaN), 0);
});

test("nothing leaves the device unless voice chat is on and the microphone is open", () => {
  assert.equal(transmits({ on: true, mic: true }), true);
  assert.equal(transmits({ on: false, mic: true }), false);
  assert.equal(transmits({ on: true, mic: false }), false);
});

const settle = () => new Promise((r) => setImmediate(r));

/** Two players and a room between them that delivers what each queued when asked. */
function pair(choices: { a?: Choices; b?: Choices } = {}, net = { state: "connected" as LinkState }) {
  let now = 0;
  const log: string[] = [];
  const at = { a: 0, b: 3, zoneB: "over" };
  const made = (who: "a" | "b") => {
    const other = who === "a" ? "b" : "a";
    const queue: Ev[] = [];
    const peers = new Map([[other, { name: other.toUpperCase(), ch: "char-" + other }]]);
    const room: VoiceRoom = { cid: who, peers, event: (e) => void queue.push(e) };
    const links: (Link & { volume: number; closed: boolean })[] = [];
    const p = new Proximity(room, () => {
      const link = {
        volume: -1, closed: false,
        offer: async () => (log.push(who + " offers"), "offer-sdp"),
        answer: async () => (log.push(who + " answers"), "answer-sdp"),
        accept: async () => void log.push(who + " accepts"),
        setVolume(v: number) { this.volume = v; },
        level: () => 0.5, state() { return this.closed ? "failed" as const : net.state; }, paths: () => "host",
        close() { this.closed = true; },
      };
      links.push(link);
      return link;
    }, () => now, choices[who]);
    return { p, queue, links, peers };
  };
  const a = made("a"), b = made("b");
  const run = async (ms = 1000) => {
    for (let t = 0; t < ms; t += 200) {
      now += 200;
      a.p.sent({ c: "a", s: { x: at.a, z: 0, zn: "over" } });
      b.p.sent({ c: "b", s: { x: at.b, z: 0, zn: at.zoneB } });
      b.p.heard({ c: "a", s: { x: at.a, z: 0, zn: "over" }, ev: a.queue.splice(0) });
      a.p.heard({ c: "b", s: { x: at.b, z: 0, zn: at.zoneB }, ev: b.queue.splice(0) });
      await settle();
    }
  };
  /** the clock moves and nothing runs, as when a console puts the game away */
  const sleep = (ms: number) => void (now += ms);
  return { a, b, at, log, run, sleep, net };
}

test("no call until both turn voice on; then one caller, one answer", async () => {
  const { a, b, log, run } = pair();
  a.p.setOn(true);
  await run(10_000);
  assert.deepEqual(log, []);
  b.p.setOn(true);
  await run(2000);
  assert.deepEqual(log, ["a offers", "b answers", "a accepts"]);
  assert.equal(a.links[0].volume, 1);
  assert.equal(b.links[0].volume, 1);
  assert.equal(a.p.list()[0].speaking, true);
});

test("quieter with distance, hung up beyond range, called again on return", async () => {
  const { a, b, at, run } = pair();
  a.p.setOn(true);
  b.p.setOn(true);
  await run(2000);
  at.b = 18;
  await run();
  assert.ok(a.links[0].volume > 0 && a.links[0].volume < 1);
  at.b = DROP + 5;
  await run();
  assert.equal(a.links[0].closed, true);
  assert.equal(b.links[0].closed, true);
  at.b = 2;
  await run(10_000);
  assert.equal(a.links.length, 2);
  assert.equal(a.links[1].volume, 1);
});

test("muting a player silences only them, turning voice off ends the call, leaving ends everything", async () => {
  const { a, b, run } = pair();
  a.p.setOn(true);
  b.p.setOn(true);
  await run(2000);
  a.p.choose("b", "mute");
  assert.equal(a.links[0].volume, 0);
  assert.equal(b.links[0].volume, 1);
  b.p.setOn(false);
  await run();
  assert.equal(a.links[0].closed, true);
  assert.equal(b.links[0].closed, true);
  a.p.left();
  assert.equal(a.p.on, false);
});

test("an offer to someone with voice off, or to someone else, is ignored; voice messages never reach the game", () => {
  const { a } = pair();
  const b = a.p.heard({ c: "b", ev: [{ k: "vc", t: "offer", to: "a", n: 1, sdp: "x" }, { k: "say", t: "hi" }] });
  assert.deepEqual(b.ev, [{ k: "say", t: "hi" }]);
  a.p.setOn(true);
  a.p.heard({ c: "b", ev: [{ k: "vc", t: "offer", to: "someone", n: 1, sdp: "x" }, { k: "vc", t: "offer", to: "a", n: 2, sdp: "x".repeat(30_000) }] });
  assert.equal(a.links.length, 0);
});

const both = async (p: ReturnType<typeof pair>) => {
  p.a.p.setOn(true);
  p.b.p.setOn(true);
  await p.run(2000);
};

test("no path between two networks is said, retried ever more slowly, and cleared when it connects", async () => {
  const p = pair({}, { state: "connecting" as LinkState });
  const said: string[] = [];
  p.a.p.onTrouble = (paths) => said.push(paths);
  await both(p);
  assert.equal(p.a.p.list()[0].trouble, false);
  await p.run(CONNECT_MS);
  assert.equal(p.a.p.list()[0].trouble, true);
  assert.equal(p.b.p.list()[0].trouble, true);
  assert.equal(p.a.p.list()[0].connected, false);
  assert.deepEqual(said, ["host"]);
  await p.run(120_000);
  assert.ok(p.a.links.length >= 3 && p.a.links.length <= 6, String(p.a.links.length));
  assert.ok(p.a.links.slice(0, -1).every((l) => l.closed));
  p.net.state = "connected";
  await p.run(80_000);
  assert.equal(p.a.p.list()[0].trouble, false);
  assert.equal(p.a.p.list()[0].connected, true);
});

test("a call that drops out is made again", async () => {
  const p = pair();
  await both(p);
  p.net.state = "disconnected";
  await p.run(12_000);
  assert.equal(p.a.links[0].closed, true);
  p.net.state = "connected";
  await p.run(20_000);
  assert.equal(p.a.p.list()[0].connected, true);
});

test("after a suspend, short or long, both sides set the call up afresh and remember the mute", async () => {
  for (const away of [GAP_MS + 1000, 120_000]) {
    const p = pair();
    await both(p);
    p.a.p.choose("b", "mute");
    p.sleep(away);
    await p.run(10_000);
    assert.equal(p.a.links[0].closed, true);
    assert.equal(p.b.links[0].closed, true);
    assert.equal(p.a.p.list()[0].connected, true);
    assert.equal(p.b.p.list()[0].connected, true);
    assert.equal(p.a.p.list()[0].muted, true);
    assert.equal(p.a.links.at(-1)!.volume, 0);
  }
});

test("a player who drops out of the world and comes back is called again", async () => {
  const p = pair();
  await both(p);
  const was = p.a.peers.get("b")!;
  p.a.peers.delete("b");
  await p.run();
  assert.equal(p.a.links[0].closed, true);
  p.a.peers.set("b", was);
  await p.run(10_000);
  assert.equal(p.a.p.list()[0].connected, true);
});

test("block ends the call for both without calling it a fault, survives a reload by character, and can be taken back", async () => {
  const kept = new Map<string, string>();
  const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  for (const who of ["a", "b"] as const) {
    kept.clear();
    const other = who === "a" ? "b" : "a";
    const first = pair({ [who]: createChoices(store) });
    await both(first);
    first[who].p.choose(other, "block");
    await first.run(60_000);
    assert.equal(first.a.links.length, 1);
    assert.equal(first.a.links[0].closed, true);
    assert.equal(first[other].p.list()[0].connected, false);
    assert.equal(first[other].p.list()[0].trouble, false);
    // the same two characters, a new page
    const again = pair({ [who]: createChoices(store) });
    await both(again);
    await again.run(20_000);
    assert.equal(again[who].p.list()[0].blocked, true);
    assert.equal(again[who].p.list()[0].connected, false);
    again[who].p.choose(other, null);
    await again.run(30_000);
    assert.equal(again[who].p.list()[0].connected, true);
  }
});

test("spoiled or missing storage does not break mute and block", () => {
  const c = createChoices({ getItem: () => "{not json", setItem: () => { throw new Error("full"); } });
  c.set("x", "block");
  assert.equal(c.get("x"), "block");
  c.set("x", null);
  assert.equal(c.get("x"), undefined);
});

test("falloff edges: no step at either end, never louder further out, nothing from a nonsense distance", () => {
  assert.ok(loudness(NEAR + 0.01) > 0.99);
  assert.ok(loudness(FAR - 0.01) >= 0 && loudness(FAR - 0.01) < 0.001);
  assert.equal(loudness(-1), 0);
  assert.equal(loudness(-0), 1);
  for (let d = 0; d < FAR + 2; d += 0.25) assert.ok(loudness(d + 0.25) <= loudness(d), `at ${d}`);
});

test("a call is set up at the join range and not just beyond it", async () => {
  for (const [d, calls] of [[JOIN, 1], [JOIN + 0.01, 0]] as const) {
    const p = pair();
    p.at.b = d;
    await both(p);
    assert.equal(p.a.links.length, calls, `at ${d}`);
  }
});

test("between silent and dropped the call is kept without sound, a fault or a speaking mark", async () => {
  const p = pair();
  await both(p);
  for (const d of [FAR, JOIN + 1, DROP]) {
    p.at.b = d;
    await p.run();
    assert.equal(p.a.links.length, 1, `at ${d}`);
    assert.equal(p.a.links[0].closed, false, `at ${d}`);
    assert.equal(p.a.links[0].volume, 0, `at ${d}`);
    const [other] = p.a.p.list();
    assert.deepEqual([other.connected, other.speaking, other.trouble], [true, false, false], `at ${d}`);
  }
  p.at.b = DROP + 0.01;
  await p.run();
  assert.equal(p.a.links[0].closed, true);
});

test("a player in another zone is silent however close, and heard again on return", async () => {
  const p = pair();
  await both(p);
  p.at.zoneB = "cave";
  await p.run();
  for (const side of [p.a, p.b]) {
    assert.equal(side.links[0].closed, true);
    assert.equal(side.p.list()[0].distance, Infinity);
  }
  p.at.zoneB = "over";
  await p.run(20_000);
  assert.equal(p.b.p.list()[0].connected, true);
  assert.equal(p.b.links.at(-1)!.volume, 1);
});

test("mute stops the speaking mark at once, holds through walking and rejoining, and unmuting far off stays silent", async () => {
  const p = pair();
  await both(p);
  assert.equal(p.a.p.list()[0].speaking, true);
  p.a.p.choose("b", "mute");
  assert.equal(p.a.p.list()[0].speaking, false);
  for (const d of [20, DROP + 5, 1]) {
    p.at.b = d;
    await p.run(10_000);
  }
  assert.equal(p.a.links.at(-1)!.volume, 0, "a new call to a muted player starts silent");
  p.b.p.setOn(false);
  await p.run();
  p.b.p.setOn(true);
  await p.run(10_000);
  assert.equal(p.a.links.at(-1)!.volume, 0);
  p.at.b = FAR + 1;
  await p.run();
  p.a.p.choose("b", null);
  assert.equal(p.a.links.at(-1)!.volume, 0);
  assert.equal(p.a.p.list()[0].speaking, false);
});
