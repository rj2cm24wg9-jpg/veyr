import { test } from "node:test";
import assert from "node:assert/strict";
import { loudness, transmits, Proximity, DROP, FAR, NEAR, type Link } from "./core.ts";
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
function pair() {
  let now = 0;
  const log: string[] = [];
  const at = { a: 0, b: 3 };
  const made = (who: "a" | "b") => {
    const other = who === "a" ? "b" : "a";
    const queue: Ev[] = [];
    const room: VoiceRoom = { cid: who, peers: new Map([[other, { name: other.toUpperCase() }]]), event: (e) => void queue.push(e) };
    const links: (Link & { volume: number; closed: boolean })[] = [];
    const p = new Proximity(room, () => {
      const link = {
        volume: -1, closed: false,
        offer: async () => (log.push(who + " offers"), "offer-sdp"),
        answer: async () => (log.push(who + " answers"), "answer-sdp"),
        accept: async () => void log.push(who + " accepts"),
        setVolume(v: number) { this.volume = v; },
        level: () => 0.5, failed: () => false,
        close() { this.closed = true; },
      };
      links.push(link);
      return link;
    }, () => now);
    return { p, queue, links };
  };
  const a = made("a"), b = made("b");
  const run = async (ms = 1000) => {
    for (let t = 0; t < ms; t += 200) {
      now += 200;
      a.p.sent({ c: "a", s: { x: at.a, z: 0, zn: "over" } });
      b.p.sent({ c: "b", s: { x: at.b, z: 0, zn: "over" } });
      b.p.heard({ c: "a", s: { x: at.a, z: 0, zn: "over" }, ev: a.queue.splice(0) });
      a.p.heard({ c: "b", s: { x: at.b, z: 0, zn: "over" }, ev: b.queue.splice(0) });
      await settle();
    }
  };
  return { a, b, at, log, run };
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
  a.p.setMuted("b", true);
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
