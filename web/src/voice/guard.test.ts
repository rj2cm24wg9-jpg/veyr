// Voice is an extra: whatever goes wrong in it, the room it rides on must keep carrying the game.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Room } from "../net/room.ts";
import type { Backend, PresenceMeta } from "../net/backend.ts";
import { Proximity, CONNECT_MS, type Link } from "./core.ts";
import { micLevel, soundState, wake } from "./device.ts";
import { roomTap, type RoomVoice, type VoiceRoom } from "./tap.ts";
import { soundShort, soundSays, troubleSays } from "./words.ts";

const quiet = () => {
  const said: string[] = [];
  console.warn = (...a: unknown[]) => void said.push(a.join(" "));
  return said;
};

function inRoom(join: typeof roomTap.join) {
  const sent: unknown[] = [];
  let hear = (_: unknown) => {}, present = (_: PresenceMeta[]) => {}, left = false;
  const channel = {
    send: (p: unknown) => void sent.push(p), leave: () => void (left = true), track() {}, onStatus() {},
    onMessage: (f: typeof hear) => void (hear = f), onPresence: (f: typeof present) => void (present = f),
  };
  roomTap.join = join;
  try {
    const me = { id: "char-me", name: "Me", look: {} };
    const room = new Room({ kind: "local", channel: () => channel } as unknown as Backend, "w", me as never, "over");
    const got: unknown[] = [];
    room.onBundle = (b) => void got.push(b);
    return { room, sent, got, hear: (b: unknown) => hear(b), left: () => left };
  } finally {
    roomTap.join = null;
  }
}
const boom = (): never => {
  throw new Error("voice broke");
};

test("voice that throws at every turn costs the game nothing: joining, sending, hearing and leaving", () => {
  const said = quiet();
  const r = inRoom(() => ({ sent: boom, heard: boom, left: boom }) as RoomVoice);
  for (let i = 0; i < 50; i++) r.room.tick({ x: i });
  r.hear({ c: "other", s: { x: 1, z: 2 } });
  assert.equal(r.sent.length, 50);
  assert.deepEqual(r.got, [{ c: "other", s: { x: 1, z: 2 } }]);
  r.room.leave();
  assert.equal(r.left(), true, "the others must see me go");
  assert.equal(said.filter((l) => /voice broke/.test(l)).length, 3, "said once for each part, not every tick");
});

test("voice that cannot even start still lets the player into the world", () => {
  quiet();
  const r = inRoom(boom);
  r.room.tick({ x: 1 });
  assert.equal(r.sent.length, 1);
  r.room.leave();
});

/** One player with voice on, and another standing next to them who has it on too. */
function near(make: () => Link, cid = "a") {
  let now = 0;
  const events: { t?: unknown; to?: unknown }[] = [];
  const room: VoiceRoom = { cid, peers: new Map([["b", { name: "B", ch: "char-b" }]]), event: (e) => void events.push(e) };
  const p = new Proximity(room, make, () => now);
  p.setOn(true);
  const run = async (ms: number) => {
    for (let t = 0; t < ms; t += 500) {
      now += 500;
      p.heard({ c: "b", s: { x: 3, z: 0, zn: "over" }, ev: [{ k: "vc", t: "on" }] });
      p.sent({ c: cid, s: { x: 0, z: 0, zn: "over" } });
      await new Promise((r) => setImmediate(r));
    }
  };
  return { p, events, run };
}
const link = (over: Partial<Link> = {}): Link => ({
  offer: async () => "o", answer: async () => "a", accept: async () => {}, setVolume() {}, level: () => 0, state: () => "connected", paths: () => "host", close() {}, ...over,
});

test("a device that cannot make a call says that, not that the networks could not meet, and tries less and less", async () => {
  let tries = 0, works = false;
  const n = near(() => {
    tries++;
    if (!works) throw new DOMException("blocked", "NotAllowedError");
    return link();
  });
  const told: string[][] = [];
  n.p.onTrouble = (...a) => void told.push(a);
  await n.run(60_000);
  assert.ok(tries >= 2 && tries <= 5, String(tries));
  assert.deepEqual(told, [["", "NotAllowedError"]]);
  assert.deepEqual([n.p.list()[0].trouble, n.p.list()[0].broken], [true, "NotAllowedError"]);
  works = true;
  await n.run(70_000);
  assert.deepEqual([n.p.list()[0].connected, n.p.list()[0].trouble, n.p.list()[0].broken], [true, false, ""]);
});

test("a call the browser refuses to describe is told apart too; one that finds no path still blames the network", async () => {
  const refused = near(() => link({ offer: async () => Promise.reject(new DOMException("no", "OperationError")), state: () => "connecting" }));
  await refused.run(2000);
  assert.equal(refused.p.list()[0].broken, "OperationError");
  const noPath = near(() => link({ state: () => "connecting" }));
  await noPath.run(CONNECT_MS + 2000);
  assert.deepEqual([noPath.p.list()[0].trouble, noPath.p.list()[0].broken], [true, ""]);
  assert.match(troubleSays("Wren", ""), /two networks could not connect/);
  assert.doesNotMatch(troubleSays("Wren", "OperationError"), /network/);
  assert.match(troubleSays("Wren", "OperationError"), /Wren.*OperationError/);
});

test("being called on a device that cannot answer does not throw", () => {
  const n = near(boom, "z");
  n.p.heard({ c: "b", s: { x: 1, z: 0, zn: "" } });
  n.p.sent({ c: "z", s: { x: 0, z: 0, zn: "" } });
  n.p.heard({ c: "b", ev: [{ k: "vc", t: "offer", to: "z", n: 1, sdp: "x" }] });
  assert.equal(n.p.list()[0].trouble, true);
});

test("a malformed message loses only itself, and a place that is no number leaves the last good one", async () => {
  const n = near(() => link());
  await n.run(1000);
  const b = n.p.heard({ c: "b", ev: [null, 7, { k: "vc" }, { k: "vc", t: "offer", to: "a", sdp: {} }, { k: "say", t: "hi" }] as never });
  assert.deepEqual(b.ev?.filter((e) => e?.k), [{ k: "say", t: "hi" }]);
  n.p.sent({ c: "a", s: { x: NaN, z: 0, zn: "over" } });
  n.p.heard({ c: "b", s: { x: Infinity, z: 0, zn: "over" } });
  assert.equal(n.p.list()[0].distance, 3);
});

test("a device that cannot start sound does not throw, says so, and works once it can", () => {
  const said = quiet();
  const g = globalThis as { AudioContext?: unknown };
  g.AudioContext = class { constructor() { throw new DOMException("no device", "NotSupportedError"); } };
  for (let i = 0; i < 10; i++) assert.equal(wake(), null);
  assert.equal(soundState(), "unavailable");
  assert.equal(said.length, 1);
  assert.match(soundSays("unavailable"), /could not start/);
  assert.equal(soundShort("unavailable"), "No sound on this device");
  assert.match(soundSays("suspended"), /Press/);
  assert.equal(soundSays("running"), "");
  assert.equal(micLevel(), 0);
  g.AudioContext = class { state = "running"; };
  assert.ok(wake());
  assert.equal(soundState(), "running");
  delete g.AudioContext;
});
