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
      async join() {}, hold() {}, allow() {}, setMode() {}, update() {}, silence() {},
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
  b.approve("b", false, true);
  assert.ok(!b.receive("b", data.replace("over", "mine")));
  assert.ok(b.receive("b", data));
  assert.ok(!b.receive("b", JSON.stringify({ ...msg, seq: 2 })));
  now = 1100;
  assert.ok(!b.receive("b", data));
  assert.deepEqual(JSON.parse(b.poll()).messages, [{ from: "b", text: "Hello" }]);
  assert.ok(b.receive("b", JSON.stringify({ ...msg, seq: 2 })));
  b.approve("b", false, false);
  assert.deepEqual(JSON.parse(b.poll()).messages, []);
  b.disconnect();
  assert.ok(!b.say("offline"));
});

test("browser factory is safe outside a browser and text survives unsupported capture", () => {
  const b = create("a");
  b.frame(frame);
  b.join();
  assert.equal(JSON.parse(b.poll()).state.status, "unsupported");
  assert.ok(b.say("still here"));
  b.dispose();
});

test("revoked text stays discarded even after reapproval before the next poll", () => {
  const b = create("a");
  b.frame(frame);
  b.approve("b", false, true);
  assert.ok(b.receive("b", JSON.stringify({ k: "chat1", zone: "over", seq: 1, text: "queued" })));
  b.approve("b", false, false);
  b.approve("b", false, true);
  assert.deepEqual(JSON.parse(b.poll()).messages, []);
  b.dispose();
});

test("disconnect cancels pending permission and clears open mic before reconnect", () => {
  class Pending extends ProximityVoice {
    pending = false;
    override async join() { this.pending = true; }
    override leave() { this.pending = false; super.leave(); }
    override snapshot(): ReturnType<ProximityVoice["snapshot"]> {
      const state = super.snapshot();
      return this.pending ? { ...state, status: "requesting" } : state;
    }
  }
  const b = session("a", t => new Pending(t), () => 1);
  b.frame(frame);
  b.join();
  assert.equal(JSON.parse(b.poll()).state.status, "requesting");
  b.disconnect();
  b.frame(frame);
  assert.equal(JSON.parse(b.poll()).state.status, "off");
  b.mode("open");
  b.disconnect();
  b.frame(frame);
  assert.equal(JSON.parse(b.poll()).state.mode, "mute");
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
  b.approve("b", false, true);
  b.approve("c", false, true);
  assert.ok(!b.receive("b", incoming));
  assert.ok(b.receive("c", incoming));
  b.muteText("c", true);
  assert.deepEqual(JSON.parse(b.poll()).messages, []);
  b.muteText("c", false);
  b.block("c", true);
  now = 2000;
  update(2);
  assert.ok(!b.approve("c", true, true));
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
  b.approve("b", false, true);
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
      async join() {}, hold() {}, allow() {}, setMode() {}, silence() {}, leave() {}, receive() {},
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
