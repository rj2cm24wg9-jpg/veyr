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
