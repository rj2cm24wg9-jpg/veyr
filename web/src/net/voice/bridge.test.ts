import test from "node:test";
import assert from "node:assert/strict";
import { ProximityVoice } from "./index.ts";
import { create, session } from "./bridge.ts";
import { mixPeers, type Transport } from "./protocol.ts";

const me = { x: 0, y: 0, z: 0, rightX: 1, rightZ: 0, zone: "over" };
const frame = JSON.stringify({ connected: true, listener: me, peers: [{ ...me, cid: "b" }] });

test("pure peer selection excludes self, absent, distant and unapproved players and caps connections", () => {
  const ids = ["self", "far", "missing", "1", "2", "3", "4", "blocked"];
  const positions = new Map(ids.map(cid => [cid, { ...me, x: cid === "far" ? 30 : 1 }]));
  const live = ids.filter(cid => cid !== "missing").map(cid => ({ cid }));
  assert.deepEqual([...mixPeers("self", me, positions, ids.slice(0, -1), live).keys()], ["1", "2", "3"]);
});

test("Godot JSON transport drains once, rejects stale and forged senders, tears down permanently", () => {
  let time = 0, delivered = 0, left = 0;
  let port!: Transport;
  const b = session("a", t => {
    port = t;
    return {
      async join() {}, allow() {}, setMode() {}, update() {}, silence() {},
      leave() { left++; }, receive() { delivered++; },
      snapshot: () => ({ status: "off", mode: "mute", transmitting: false, speaking: false, peers: [] }),
    };
  }, () => time);
  const hello = { k: "voice1", op: "hello", id: "a".repeat(32), to: "b" } as const;
  assert.ok(b.frame(frame));
  port.event(hello);
  const first = JSON.parse(b.poll());
  assert.deepEqual(first.events, []);
  assert.deepEqual(first.direct, [hello]);
  assert.deepEqual(JSON.parse(b.poll()).direct, []);
  const incoming = JSON.stringify({ ...hello, to: "a" });
  assert.ok(!b.receive("unknown", incoming));
  assert.ok(!b.receive("b", JSON.stringify(hello)));
  assert.ok(b.receive("b", incoming));
  assert.equal(delivered, 1);
  port.event(hello);
  time = 1500;
  assert.ok(!b.receive("b", incoming));
  assert.deepEqual(JSON.parse(b.poll()).direct, []);
  assert.ok(!b.frame("{"));
  assert.ok(!b.frame(frame.replace('"x":0', '"x":null')));
  assert.ok(b.frame(frame));
  b.dispose();
  b.dispose();
  assert.equal(left, 1);
  assert.ok(!b.frame(frame));
  assert.ok(!b.say("hello"));
});

test("public zone text works without microphone, with separate approval, throttling and replay checks", () => {
  let now = 0;
  const b = session("a", t => new ProximityVoice(t), () => now);
  b.frame(frame);
  assert.ok(!b.say("x".repeat(241)));
  assert.ok(!b.say("line\nbreak"));
  assert.ok(b.say("Hello"));
  assert.ok(!b.say("spam"));
  const msg = JSON.parse(b.poll()).events[0];
  const data = JSON.stringify(msg);
  assert.ok(!b.receive("b", data));
  b.allowText("b", true);
  assert.ok(!b.receive("b", data.replace("over", "mine")));
  assert.ok(b.receive("b", data));
  assert.ok(!b.receive("b", JSON.stringify({ ...msg, seq: 2 })));
  now = 1100;
  assert.ok(!b.receive("b", data));
  assert.deepEqual(JSON.parse(b.poll()).messages, [{ from: "b", text: "Hello" }]);
  assert.ok(b.receive("b", JSON.stringify({ ...msg, seq: 2 })));
  b.allowText("b", false);
  assert.deepEqual(JSON.parse(b.poll()).messages, []);
  b.disconnect();
  assert.ok(!b.say("offline"));
});

test("browser factory is safe outside a browser and text survives unsupported capture", () => {
  const b = create("a");
  b.frame(frame);
  b.voiceOn(true);
  assert.equal(JSON.parse(b.poll()).state.status, "unsupported");
  assert.ok(b.say("still here"));
  b.dispose();
});

test("revoked text stays discarded even after reapproval before the next poll", () => {
  const b = create("a");
  b.frame(frame);
  b.allowText("b", true);
  assert.ok(b.receive("b", JSON.stringify({ k: "chat1", zone: "over", seq: 1, text: "queued" })));
  b.allowText("b", false);
  b.allowText("b", true);
  assert.deepEqual(JSON.parse(b.poll()).messages, []);
  b.dispose();
});

test("disconnect releases a pending permission; the setting rejoins until turned off", () => {
  let joins = 0;
  class Pending extends ProximityVoice {
    pending = false;
    override async join() { joins++; this.pending = true; }
    override leave() { this.pending = false; super.leave(); }
    override snapshot(): ReturnType<ProximityVoice["snapshot"]> {
      const state = super.snapshot();
      return this.pending ? { ...state, status: "requesting" } : state;
    }
  }
  const b = session("a", t => new Pending(t), () => 1);
  b.frame(frame);
  assert.equal(joins, 0, "off by default");
  b.voiceOn(true);
  assert.equal(JSON.parse(b.poll()).state.status, "requesting");
  b.disconnect();
  assert.equal(JSON.parse(b.poll()).state.status, "off");
  b.frame(frame);
  assert.equal(joins, 2);
  b.voiceOn(false);
  b.disconnect();
  b.frame(frame);
  const { state } = JSON.parse(b.poll());
  assert.deepEqual([joins, state.voiceOn, state.status, state.mode], [2, false, "off", "mute"]);
  b.dispose();
});

test("direct party and proximity never broadcast, share cooldown and respect local blocks", () => {
  let now = 0;
  const b = session("a", t => new ProximityVoice(t), () => now);
  const update = (x: number, members = ["a","c"]) => b.frame(JSON.stringify({
    connected: true, listener: me, peers: [{ ...me, x, cid: "b" }], party: { id: "p", members },
  }));
  update(24);
  assert.equal(b.send("proximity", "edge"), false);
  update(23);
  assert.ok(b.send("proximity", "near"));
  const batch = JSON.parse(b.poll());
  assert.deepEqual(batch.events, []);
  assert.deepEqual(batch.direct.map((e: any) => e.to), ["b"]);
  assert.ok(!b.send("party", "spam"));
  now = 1000;
  assert.ok(b.send("party", "team"));
  const packet = JSON.parse(b.poll()).direct[0];
  assert.equal(packet.to, "c");
  const incoming = JSON.stringify({ ...packet, to: "a" });
  b.allowText("b", true);
  b.allowText("c", true);
  assert.ok(!b.receive("b", incoming));
  assert.ok(b.receive("c", incoming));
  b.muteText("c", true);
  assert.deepEqual(JSON.parse(b.poll()).messages, []);
  b.muteText("c", false);
  b.block("c", true);
  now = 2000;
  update(2);
  assert.ok(!b.allowText("c", true));
  assert.ok(!b.send("party", "blocked"));
  b.block("c", false);
  assert.ok(!b.receive("c", JSON.stringify({ ...packet, to: "a", seq: 3 })));
  assert.ok(b.send("party", "pending"));
  update(2, ["a"]);
  assert.deepEqual(JSON.parse(b.poll()).direct, []);
  b.dispose();
});

test("proximity rechecks vertical range on drain and rejects false scopes and recipients", () => {
  const b = create("a");
  const update = (y: number) => b.frame(JSON.stringify({ connected: true, listener: me, peers: [{ ...me, cid: "b", y }] }));
  update(1);
  b.allowText("b", true);
  const line = { k: "chat2", channel: "proximity", scope: "over", to: "a", seq: 1, text: "near" };
  for (const patch of [{ scope: "mine" }, { to: "c" }, { channel: "unknown" }, { channel: "party" }])
    assert.ok(!b.receive("b", JSON.stringify({ ...line, ...patch })));
  assert.ok(b.receive("b", JSON.stringify(line)));
  assert.ok(b.send("proximity", "reply"));
  update(25);
  const batch = JSON.parse(b.poll());
  assert.deepEqual([batch.messages, batch.direct], [[], []]);
  assert.ok(!b.frame(JSON.stringify({ ...JSON.parse(frame), party: { id: "team", members: ["b"] } })));
  assert.ok(!b.send("party", "outside"));
  b.dispose();
});

test("party voice is centred for distant members, resets and revokes on group change", () => {
  let port!: Transport;
  let audible = false;
  const b = session("a", t => {
    port = t;
    return {
      async join() {}, allow() {}, setMode() {}, silence() {}, leave() {}, receive() {},
      update(listener, positions) { audible = positions.get("b") === listener; },
      snapshot: () => ({ status:"ready",mode:"mute",transmitting:false,speaking:false,peers:[] }),
    };
  }, () => 1);
  const update = (id:string) => b.frame(JSON.stringify({listener:me,connected:true,peers:[],party:{id,members:["a","b"]}}));
  update("party1");
  assert.ok(!audible);
  assert.ok(b.voiceChannel("party"));
  update("party1");
  assert.ok(audible);
  const hello = { k:"voice1",op:"hello",id:"b".repeat(32),to:"b" } as const;
  port.event(hello);
  const batch = JSON.parse(b.poll());
  assert.deepEqual(batch.events, []);
  assert.deepEqual(batch.direct, [{...hello,party:"party1"}]);
  port.event(hello);
  update("party2");
  assert.ok(!audible);
  assert.equal(JSON.parse(b.poll()).state.channel,"proximity");
  assert.ok(!b.receive("b", JSON.stringify({...hello,to:"a",party:"party1"})));
  b.dispose();
});

test("the nearest three are chosen whatever order they were approved in", () => {
  const ids = ["9m", "8m", "7m", "2m", "1m"];
  const positions = new Map(ids.map(cid => [cid, { ...me, x: parseInt(cid) }]));
  const live = ids.map(cid => ({ cid }));
  assert.deepEqual([...mixPeers("self", me, positions, ids, live).keys()].sort(), ["1m", "2m", "7m"]);
  // An existing call holds on against a barely nearer newcomer.
  assert.deepEqual([...mixPeers("self", me, positions, ids, live, new Set(["8m"])).keys()].sort(), ["1m", "2m", "8m"]);
});

// A scripted port: records what the bridge asks of the browser.
function scripted(joined: "ready" | "policy-blocked" = "ready") {
  const log = { joins: 0, listens: 0, leaves: 0, resumes: 0, allowed: new Set<string>() };
  let status = "off", mode = "mute";
  const port = {
    async join() { log.joins++; status = joined; },
    async listen() { log.listens++; status = "listening"; },
    resume() { log.resumes++; status = "ready"; },
    setMode(value: string) { mode = value; },
    allow(cid: string, yes: boolean) { if (yes) log.allowed.add(cid); else log.allowed.delete(cid); },
    update() {}, silence() {}, receive() {},
    leave() { log.leaves++; status = "off"; mode = "mute"; log.allowed.clear(); },
    snapshot: () => ({ status: status as any, mode: mode as any, transmitting: false, speaking: false, peers: [] }),
  };
  return { log, port, drop() { mode = "mute"; }, suspend() { status = "interrupted"; mode = "mute"; } };
}

test("On opens the mic to every eligible player; block, mute and Off close it", () => {
  const { log, port, drop, suspend } = scripted();
  const b = session("a", () => port, () => 1);
  const two = JSON.stringify({ connected: true, listener: me, peers: ["b", "c"].map(cid => ({ ...me, cid })) });
  b.frame(two);
  assert.deepEqual([log.joins, log.allowed.size], [0, 0]);
  b.voiceOn(true);
  b.frame(two);
  assert.equal(JSON.parse(b.poll()).state.mode, "open");
  assert.deepEqual([...log.allowed], ["b", "c"]);
  b.muteVoice("b", true);
  b.block("c", true);
  b.frame(two);
  assert.deepEqual([...log.allowed], []);
  assert.equal(JSON.parse(b.poll()).state.contacts[0].voiceMuted, true);
  b.muteVoice("b", false);
  assert.deepEqual([...log.allowed], ["b"]);
  drop(); // a lost call mutes the port; the setting opens it again
  b.frame(two);
  assert.equal(JSON.parse(b.poll()).state.mode, "open");
  suspend();
  b.frame(two);
  b.frame(two);
  assert.deepEqual([log.resumes, JSON.parse(b.poll()).state.mode], [1, "open"]);
  b.voiceOn(false);
  b.frame(two);
  assert.deepEqual([log.leaves, log.joins, JSON.parse(b.poll()).state.status], [1, 1, "off"]);
  b.dispose();
});

test("a blocked microphone falls back to listening once", () => {
  const { log, port } = scripted("policy-blocked");
  const b = session("a", () => port, () => 1);
  b.voiceOn(true); // before the first presence frame
  b.frame(frame);
  b.frame(frame);
  b.frame(frame);
  b.frame(frame);
  assert.deepEqual([log.joins, log.listens, [...log.allowed]], [1, 1, ["b"]]);
  assert.equal(JSON.parse(b.poll()).state.mode, "mute");
  port.leave(); // a zone change or network gap releases the session
  b.frame(frame);
  b.frame(frame);
  assert.deepEqual([log.joins, log.listens], [1, 2], "hears again without asking for the mic");
  b.dispose();
});
