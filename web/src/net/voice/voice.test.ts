import test from "node:test";
import assert from "node:assert/strict";
import { audible, mixPeers, spatial, valid } from "./protocol.ts";
import { ProximityVoice } from "./index.ts";

const here = { x: 0, y: 0, z: 0, zone: "over", rightX: 1, rightZ: 0 };
const room = { cid: "b", status: "connected" as const, live: () => [{ cid: "a", j: 0 }], event() {} };

test("3D falloff, camera right, zone and invalid coordinate boundary", () => {
  assert.deepEqual(spatial(here, here), { gain: 1, pan: 0 });
  assert.deepEqual(spatial(here, { ...here, x: -13 }), { gain: 0.5, pan: -1 });
  assert.equal(spatial({ ...here, rightX: 0, rightZ: -1 }, { ...here, z: -2 }).pan, 1);
  for (const change of [{ y: 24 }, { zone: "mine" }, { x: NaN }, { z: Infinity }])
    assert.equal(spatial(here, { ...here, ...change }).gain, 0);
});

test("mute wins and active input is required", () => {
  for (const mode of ["mute", "open"] as const) {
    assert.equal(audible(mode, false), false);
    assert.equal(audible(mode, true), mode === "open");
  }
});

test("reject misdirected, malformed, oversized and non-audio signals", () => {
  const msg = { k: "voice1", op: "hello", to: "b", id: "a".repeat(32) };
  const sdp = "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=fingerprint:sha-256 AA\r\n";
  assert.ok(valid(msg, "b"));
  assert.ok(valid({ ...msg, op: "answer", sdp }, "b"));
  for (const change of [{ to: "c" }, { id: "" }, { k: "chat" }, { op: "ice" }, { sdp },
    { op: "offer", sdp: sdp + "m=video 9\r\n" }, { op: "offer", sdp: sdp.repeat(800) }])
    assert.equal(valid({ ...msg, ...change }, "b"), false);
  assert.equal(valid(null, "b"), false);
});

test("off by default and no prompt in an insecure context", async () => {
  const v = new ProximityVoice(room);
  assert.equal(v.snapshot().status, "off");
  await v.join();
  assert.equal(v.snapshot().status, "unsupported");
  v.leave();
});

test("permission denial, cancellation while prompting, consent and cleanup", async t => {
  const host = new EventTarget();
  let stops = 0, closes = 0, requests = 0;
  const track = { readyState: "live", enabled: true, stop() { stops++; } };
  const stream = { getTracks: () => [track] };
  let grant!: (s: typeof stream) => void;
  const pending = new Promise<typeof stream>(resolve => { grant = resolve; });
  let closedPeers = 0;
  const description = "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=fingerprint:sha-256 AA\r\n";
  class ConnectedPeer {
    connectionState = "new";
    iceGatheringState = "complete";
    onconnectionstatechange?: () => void;
    localDescription = { sdp: description };
    addTrack(input: unknown) { assert.equal(input, track); }
    async setRemoteDescription() {}
    async createAnswer() { return this.localDescription; }
    async setLocalDescription() {
      this.connectionState = "connected";
      this.onconnectionstatechange?.();
    }
    getReceivers() { return []; }
    close() { closedPeers++; }
  }
  const globals = {
    window: host, document: host, isSecureContext: true, StereoPannerNode: class {},
    RTCPeerConnection: ConnectedPeer,
    navigator: { mediaDevices: { async getUserMedia() {
      if (++requests === 1) throw new DOMException("No", "NotAllowedError");
      return pending;
    } } },
    AudioContext: class {
      state = "running";
      async resume() {}
      async close() { closes++; }
      createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
      createAnalyser() { return { disconnect() {}, getFloatTimeDomainData(data: Float32Array) { data.fill(0.2); } }; }
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => { if (old) Object.defineProperty(globalThis, key, old); else Reflect.deleteProperty(globalThis, key); });
  }
  const sent: any[] = [];
  const v = new ProximityVoice({ ...room, event(e) { sent.push(e); } });
  t.after(() => v.leave());
  await v.join();
  assert.equal(v.snapshot().status, "denied");
  v.setMode("open");
  const wait = v.join();
  v.setMode("open");
  assert.equal(v.snapshot().mode, "mute");
  v.leave();
  grant(stream);
  await wait;
  assert.equal(stops, 1);
  assert.equal(v.snapshot().status, "off");
  await v.join();
  const positions = new Map([["a", here]]);
  v.update(here, positions);
  assert.equal(sent.length, 0);
  assert.equal(track.enabled, false);
  v.allow("a", true);
  v.update(here, positions);
  v.update(here, positions);
  assert.equal(sent.length, 1);
  assert.ok(valid(sent[0], "a"));
  v.receive("a", { ...sent[0], to: "b", op: "bye", id: "f".repeat(32) });
  v.update(here, positions);
  assert.equal(sent.length, 1);
  v.silence();
  assert.equal(sent[1].op, "bye");
  v.update(here, positions);
  assert.notEqual(sent[2].id, sent[0].id);
  const invitation = { ...sent[2], to: "b", op: "offer", sdp: description };
  v.receive("stranger", invitation);
  v.receive("a", { ...invitation, id: sent[0].id });
  assert.equal(sent.length, 3);
  v.receive("a", invitation);
  v.receive("a", invitation);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent.length, 4);
  assert.equal(sent[3].op, "answer");
  assert.equal(v.snapshot().peers[0].state, "connected");
  assert.equal(track.enabled, false);
  v.setMode("open");
  assert.equal(v.snapshot().speaking, true);
  v.setMode("mute");
  assert.equal(track.enabled, false);
  v.setMode("open");
  assert.equal(track.enabled, true);
  v.setMode("mute");
  assert.equal(track.enabled, false);
  v.setMode("open");
  v.update(here, new Map([["a", { ...here, x: 25 }]]));
  assert.equal(track.enabled, false);
  assert.equal(closedPeers, 1);
  host.dispatchEvent(new Event("blur"));
  assert.equal(v.snapshot().status, "interrupted");
  assert.equal(v.snapshot().peers.length, 0);
  v.leave();
  v.leave();
  assert.equal(stops, 2);
  assert.equal(closes, 3);
  Object.assign(host, { featurePolicy: { allowsFeature: () => false } });
  await v.join();
  assert.equal(v.snapshot().status, "policy-blocked");
  assert.equal(requests, 3);
  Object.assign(host, { featurePolicy: undefined });
  await v.join();
  (track as typeof track & { onmute(): void }).onmute();
  assert.equal(v.snapshot().status, "interrupted");
  assert.equal(stops, 3);
  const permission = Object.assign(new EventTarget(), {state: "granted"});
  Object.assign(globals.navigator, { permissions: { query: async () => permission } });
  await v.join();
  assert.equal(v.snapshot().status, "ready");
  permission.state = "prompt";
  permission.dispatchEvent(new Event("change"));
  assert.equal(v.snapshot().status, "interrupted");
  assert.equal(stops, 4);
  permission.state = "denied";
  permission.dispatchEvent(new Event("change"));
  assert.equal(stops, 4);
  Object.assign(globals.navigator, { permissions: undefined });
  const late = v.join();
  host.dispatchEvent(new Event("pagehide"));
  await late;
  assert.equal(v.snapshot().status, "interrupted");
  assert.equal(stops, 5);
  for (const [name, expected] of [["NotFoundError","no-input"],["NotReadableError","device-busy"]]) {
    globals.navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("input",name); };
    await v.join();
    assert.equal(v.snapshot().status, expected);
  }
});

test("no credentials, TURN or arbitrary URLs accepted as optional STUN", () => {
  for (const server of ["turn:relay.invalid", "stun:user:pass@host", "https://host"])
    assert.throws(() => new ProximityVoice(room, server), /Invalid STUN/);
  assert.equal(new ProximityVoice(room, "stun:example.invalid:3478").snapshot().status, "off");
});

test("WebView2 shell v1 denies capture before prompting, listen-only cannot transmit", async t => {
  const host = new EventTarget();
  let prompts = 0;
  const globals = {
    window:host, document:host, isSecureContext:true, __veyrXbox:{bridge:1},
    StereoPannerNode:class {}, RTCPeerConnection:class {},
    navigator:{mediaDevices:{getUserMedia(){ prompts++; throw Error("Unexpected request"); }}},
    AudioContext:class { state = "running"; async resume() {} async close() {} },
  };
  for (const [key,value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(() => old ? Object.defineProperty(globalThis,key,old) : Reflect.deleteProperty(globalThis,key));
  }
  const voice = new ProximityVoice(room);
  t.after(() => voice.leave());
  await voice.join();
  assert.equal(voice.snapshot().status,"policy-blocked");
  await voice.listen();
  voice.allow("a",true);
  voice.update(here,new Map([["a",here]]));
  voice.setMode("open");
  assert.equal(voice.snapshot().status,"listening");
  assert.equal(voice.snapshot().peers[0].state,"waiting");
  assert.equal(voice.snapshot().transmitting,false);
  assert.equal(voice.snapshot().mode,"mute");
  assert.equal(prompts,0);
  host.dispatchEvent(new Event("pagehide"));
  assert.equal(voice.snapshot().status,"interrupted");
  assert.deepEqual(voice.snapshot().peers,[]);
});

test("failed direct routes back off, disarm capture and recover only muted", async t => {
  const sdp = "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=fingerprint:sha-256 AA\r\n";
  let now = 0;
  t.mock.method(performance,"now",()=>now);
  const sent: any[] = [];
  const host = new EventTarget();
  const track = {enabled:false,readyState:"live",stop(){}};
  const globals = {
    window:host,document:host,isSecureContext:true, StereoPannerNode:class {},
    RTCPeerConnection:class {
      connectionState = "new";
      addTrack() {}
      async setRemoteDescription() {}
      async createAnswer() { return {}; }
      setLocalDescription() { return new Promise(() => {}); }
      getReceivers() { return []; }
      close() {}
    },
    navigator:{mediaDevices:{async getUserMedia(){return {getTracks:()=>[track]};}}},
    AudioContext:class {
      state = "running";
      async resume() {} async close() {}
      createMediaStreamSource(){return {connect(){},disconnect(){}};}
      createAnalyser(){return {disconnect(){}};}
    },
  };
  for (const [key,value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(() => old ? Object.defineProperty(globalThis,key,old) : Reflect.deleteProperty(globalThis,key));
  }
  const voice = new ProximityVoice({...room,event:e=>sent.push(e)});
  t.after(()=>voice.leave());
  await voice.join();
  voice.allow("a",true);
  const tick = () => voice.update(here,new Map([["a",here]]));
  tick();
  for (const delay of [5000,10000,20000,40000,60000,60000]) {
    voice.setMode("open");
    const previous = sent.at(-1);
    assert.equal(previous.op,"hello");
    voice.receive("a",{ ...previous, to:"b", op:"offer", sdp });
    now += 15001;
    tick();
    assert.equal(voice.snapshot().mode,"mute");
    assert.equal(voice.snapshot().peers[0].state,"unreachable");
    assert.equal(sent.at(-1).op,"bye");
    now += delay - 1;
    tick();
    assert.equal(sent.at(-1).op,"bye");
    now++;
    tick();
    assert.equal(sent.at(-1).op,"hello");
    assert.notEqual(sent.at(-1).id,previous.id);
    assert.equal(track.enabled,false);
  }
});

// Minimal browser for lifecycle tests. Returns the event host and capture counter.
function browser(t: import("node:test").TestContext, pc: new () => unknown = class {}) {
  const host = Object.assign(new EventTarget(), { hidden: false });
  const track = { readyState: "live", enabled: false, stop() {} } as any;
  const log = { captures: 0 };
  const globals = {
    window: host, document: host, isSecureContext: true, StereoPannerNode: class {}, RTCPeerConnection: pc,
    navigator: { mediaDevices: { async getUserMedia() { log.captures++; return { getTracks: () => [track] }; } } },
    AudioContext: class {
      state = "running";
      async resume() {} async close() {}
      createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
      createAnalyser() { return { disconnect() {} }; }
    },
  };
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => { if (old) Object.defineProperty(globalThis, key, old); else Reflect.deleteProperty(globalThis, key); });
  }
  return { host, track, log };
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test("rejoins after a suspend or lost focus, never after a device change", async t => {
  const { host, track, log } = browser(t);
  const v = new ProximityVoice(room);
  t.after(() => v.leave());
  await v.join();
  v.resume();
  assert.equal(log.captures, 1);
  host.dispatchEvent(new Event("blur"));
  host.hidden = true;
  v.resume();
  assert.equal(log.captures, 1, "not while hidden");
  host.hidden = false;
  v.resume();
  await settle();
  assert.deepEqual([v.snapshot().status, log.captures], ["ready", 2]);
  track.onmute();
  v.resume();
  await settle();
  assert.deepEqual([v.snapshot().status, log.captures], ["interrupted", 2]);
});

test("an unanswered invitation is repeated with a new ID and is not a failed route", async t => {
  let now = 0;
  t.mock.method(performance, "now", () => now);
  browser(t);
  const sent: any[] = [];
  const v = new ProximityVoice({ ...room, event: e => sent.push(e) });
  t.after(() => v.leave());
  await v.join();
  v.allow("a", true);
  const tick = () => v.update(here, new Map([["a", here]]));
  tick();
  now = 8001;
  tick();
  assert.deepEqual(sent.map(e => e.op), ["hello", "hello"]);
  assert.notEqual(sent[0].id, sent[1].id);
  assert.equal(v.snapshot().peers[0].state, "waiting");
});

test("the inviter's new invitation replaces a half-made call", async t => {
  let made = 0, closed = 0;
  browser(t, class {
    connectionState = "new";
    constructor() { made++; }
    addTrack() {}
    createOffer() { return new Promise(() => {}); }
    setLocalDescription() {}
    getReceivers() { return []; }
    close() { closed++; }
  });
  const v = new ProximityVoice({ ...room, cid: "a", live: () => [{ cid: "b" }] });
  t.after(() => v.leave());
  await v.join();
  v.allow("b", true);
  v.update(here, new Map([["b", here]]));
  const hello = { k: "voice1", op: "hello", to: "a", id: "a".repeat(32) };
  v.receive("b", hello);
  v.receive("b", hello);
  assert.deepEqual([made, closed], [1, 0]);
  v.receive("b", { ...hello, id: "b".repeat(32) });
  assert.deepEqual([made, closed], [2, 1]);
});

test("players with voice off cannot hold every slot", () => {
  const listener = { x: 0, y: 0, z: 0, zone: "z", rightX: 1, rightZ: 0 };
  const at = (x: number) => ({ x, y: 0, z: 0, zone: "z" });
  const crowd = new Map([["b", at(2)], ["c", at(3)], ["d", at(4)], ["e", at(9)]]);
  const live = [...crowd.keys()].map(cid => ({ cid }));
  const pick = (heard: string[], tried: [string, number][] = []) => [...mixPeers("a", listener, crowd,
    crowd.keys(), live, new Set(), new Set(heard), new Map(tried)).keys()].sort();
  assert.deepEqual(pick([]), ["b", "c", "d"]);
  assert.deepEqual(pick([], [["b", 1], ["c", 1], ["d", 1]]), ["b", "c", "e"], "untried ones get a turn");
  assert.deepEqual(pick(["e"]), ["b", "c", "e"], "someone heard from outranks silent players");
});

test("an automatic rejoin never opens a different mic", async t => {
  const { host, track, log } = browser(t);
  track.label = "headset";
  const v = new ProximityVoice(room);
  t.after(() => v.leave());
  await v.join();
  host.dispatchEvent(new Event("blur"));
  track.label = "webcam";
  v.resume();
  await settle();
  assert.deepEqual([v.snapshot().status, v.snapshot().transmitting, log.captures], ["interrupted", false, 2]);
  v.leave();
  v.forget(); // turned off and on by the player
  await v.join();
  assert.equal(v.snapshot().status, "ready");
});
