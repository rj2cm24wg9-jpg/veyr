import { createPrivate, privateSession } from "./bridge.ts";
import { ProximityVoice } from "./index.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { privateRoom } from "./room-host.ts";
import type { Principal } from "./delivery.ts";

function fixture() {
  let now = 1000;
  const player = (cid: string): Principal => ({
    cid, world:"w", party:"team", position:{ x:0,y:0,z:0,zone:"z" },positionAt:1000,expires:50000,
  });
  const a = player("a"), b = player("b"), c = player("c");
  const roster = new Set([a,b,c]);
  const blocked = new Set<string>();
  const host = privateRoom<Principal>("w",{
    resolve: p => roster.has(p) ? p : undefined,
    permitted: (x,y,k) => !blocked.has(x.cid + y.cid + k),
  },() => now);
  const attach = (p: Principal) => {
    const inbox: any[] = [];
    return {inbox,...host.attach(p, s => inbox.push(JSON.parse(s)))};
  };
  return {a,b,c,roster,blocked,host,attach,advance:(ms:number)=>now+=ms};
}

const chat = (to:string, seq:number) => JSON.stringify({
  k:"chat2",channel:"party",scope:"team",to,seq,text:"hello",from:"forged",
});
test("verified sockets deliver once per recipient with one sender cooldown and no broadcast", () => {
  const {a,b,c,host,attach,advance,blocked} = fixture();
  assert.throws(()=>attach({...a}));
  const alice=attach(a), bob=attach(b), eve=attach(c);
  assert.throws(()=>attach(a));
  assert.ok(alice.receive(chat("b",1)));
  assert.equal(bob.inbox[0].from,"a");
  assert.equal(bob.inbox[0].packet.from,undefined);
  assert.deepEqual(eve.inbox,[]);
  assert.ok(!alice.receive(chat("b",1)));
  assert.ok(!alice.receive(chat("c",2)));
  assert.ok(alice.receive(chat("c",1)));
  advance(1000);
  assert.ok(!alice.receive(chat("c",1)));
  blocked.add("bachat2");
  assert.ok(!alice.receive(chat("b",2)));
  assert.ok(alice.receive(chat("c",2)));
  alice.close();
  assert.ok(!alice.receive(chat("b",3)));
  assert.throws(()=>host.attach(a,()=>{}));
});
test("live roster removes voice separately from text, hides distant positions and expires sessions", () => {
  const {a,b,c,host,attach,blocked,advance} = fixture();
  const alice=attach(a), bob=attach(b);
  c.position.x = 30;
  attach(c);
  host.refresh();
  const frame = alice.inbox.pop();
  assert.deepEqual(frame.peers.map((p:Principal)=>p.cid),["b"]);
  assert.deepEqual(frame.party.members,["a","b","c"]);
  blocked.add("bavoice1");
  host.refresh();
  assert.deepEqual(alice.inbox.at(-1).audio,["c"]);
  assert.deepEqual(alice.inbox.at(-1).text,["b","c"]);
  b.expires = 1500;
  advance(500);
  host.refresh();
  assert.deepEqual(bob.inbox.at(-1),{k:"end1"});
  assert.deepEqual(alice.inbox.at(-1).party.members,["a","c"]);
});
test("signal retries and bursts are bounded per authenticated session", () => {
  const {a,b,attach,advance} = fixture();
  const alice = attach(a);
  attach(b);
  const signal = (i:number)=>JSON.stringify({ k:"voice1",op:"hello",id:String(i).padStart(32,"0"),to:"b",party:"team" });
  for (let i=1;i<=12;i++) assert.ok(alice.receive(signal(i)));
  assert.ok(!alice.receive(signal(13)));
  advance(1000);
  assert.ok(!alice.receive(signal(1)));
  assert.ok(alice.receive(signal(13)));
  b.party = "new";
  assert.ok(!alice.receive(signal(14)));
});

test("restricted bridge accepts only ordered authority snapshots and purges queued work on revocation", () => {
  const {a,b,host,attach,blocked} = fixture();
  const alice = attach(a), bob = attach(b);
  const client = createPrivate("a");
  const read = () => client.accept(JSON.stringify(alice.inbox.shift()),1,0);
  assert.ok(!client.send("party","offline"));
  assert.ok(!("frame" in client || "receive" in client || "say" in client));
  host.refresh();
  const first = JSON.stringify(alice.inbox[0]);
  assert.ok(read());
  assert.ok(client.allowText("b",true));
  assert.ok(bob.receive(chat("a",1)));
  assert.ok(read());
  assert.ok(client.send("party","queued"));
  blocked.add("abchat2");
  host.refresh();
  assert.ok(read());
  assert.ok(!client.accept(first,1,0));
  assert.ok(!client.allowText("b",true));
  blocked.clear();
  host.refresh();
  assert.ok(read());
  const batch = JSON.parse(client.poll());
  assert.deepEqual([batch.messages,batch.events,batch.direct],[[],[],[]]);
  alice.close();
  assert.ok(read());
  assert.ok(!client.accept(first,1,0));
  assert.ok(!client.send("party","offline"));
});

test("fresh game ticks and repeated server packets cannot keep an expired privilege alive", () => {
  const {a,b,host,attach} = fixture();
  const alice = attach(a);
  attach(b);
  let time = 50;
  const client = privateSession("a", t=>new ProximityVoice(t), ()=>time);
  host.refresh();
  const roster = JSON.stringify(alice.inbox[0]);
  assert.ok(client.accept(roster,0,1));
  assert.ok(client.send("party","draft"));
  time += 1501;
  assert.ok(!client.accept(roster,0,1));
  assert.ok(!client.send("party","stale"));
  assert.deepEqual(JSON.parse(client.poll()).direct,[]);
  client.dispose();
});

test("panel exposes only permitted contacts and reflects mute, block and revocation", () => {
  const {a,b,c,host,attach,blocked} = fixture();
  const alice = attach(a);
  attach(b);
  attach(c);
  c.position.x = 90;
  const client = createPrivate("a");
  function update() {
    host.refresh();
    client.accept(JSON.stringify(alice.inbox.shift()),0,1);
    return JSON.parse(client.poll()).state;
  }
  const state = update();
  assert.equal(state.privateSocket,true);
  assert.deepEqual(state.contacts.map((p:{cid:string})=>p.cid),["b"]);
  assert.equal(state.contacts[0].text,false);
  assert.ok(client.voiceChannel("party"));
  assert.ok(client.allowText("c",true));
  client.muteText("c",true);
  assert.equal(update().contacts[1].muted,true);
  client.block("c",true);
  const people = update().contacts;
  assert.ok(people[1].blocked && !people[1].text && !people[1].audio);
  blocked.add("acchat2");
  assert.equal(update().contacts[1].canText,false);
  blocked.add("acvoice1");
  assert.equal(update().contacts.length,1);
  client.dispose();
});

test("a delayed private packet cannot reach a new session reusing a departed CID", () => {
  const {a,b,attach,roster} = fixture();
  const alice = attach(a), bob = attach(b);
  const delayed = chat("b",1);
  bob.close();
  const replacement = {...b};
  roster.add(replacement);
  assert.throws(()=>attach(replacement),/Unavailable/);
  replacement.cid = "fresh";
  const fresh = attach(replacement);
  assert.equal(alice.receive(delayed),false);
  assert.deepEqual([...fresh.inbox],[]);
  assert.ok(alice.receive(chat("fresh",2)));
  assert.equal(fresh.inbox[0].from,"a");
});

test("losing the private roster releases an active mic; only the On setting reopens it", () => {
  let time = 0, live = false, stops = 0;
  const {a,host,attach} = fixture();
  const alice = attach(a);
  class Capture extends ProximityVoice {
    override async join() { live = true; }
    override leave() { live = false; stops++; super.leave(); }
    override snapshot() {
      const s = super.snapshot();
      return live ? {...s,status:"ready" as const} : s;
    }
  }
  const link = privateSession("a", t=>new Capture(t),()=>time);
  function refresh() {
    host.refresh();
    assert.ok(link.accept(JSON.stringify(alice.inbox.shift()),1,0));
  }
  refresh();
  link.voiceOn(true);
  assert.ok(live);
  time += 1500;
  assert.equal(JSON.parse(link.poll()).state.online,false);
  assert.equal(stops,1);
  assert.ok(!live);
  refresh();
  assert.ok(live, "still On, so a fresh roster rejoins");
  link.voiceOn(false);
  refresh();
  assert.ok(!live);
  assert.equal(JSON.parse(link.poll()).state.status,"off");
  link.dispose();
});
