import test from "node:test";
import assert from "node:assert/strict";
import { deliver, type Authority, type Principal } from "./delivery.ts";

test("authenticated handles determine sender and destination, permission and quota checked per send", () => {
  const a: Principal = {cid:"a",world:"w",party:"p",position:{x:0,y:0,z:0,zone:"z"},positionAt:10,expires:5000};
  const b = {...a, cid:"b", position:{...a.position}};
  const sent: unknown[] = [];
  let allowed = true, quota = true;
  const host: Authority<number> = {
    resolve: h => [a,b][h], lookup: () => 1, permitted: () => allowed, consume: () => quota,
    unicast: (h,from,json) => sent.push([h,from,JSON.parse(json)]),
  };
  const msg = { k:"chat2", to:"b", channel:"proximity", scope:"z", seq:1, text:"hello" };
  const send = (e: object, h=0, now=100) => deliver(host,h,JSON.stringify(e),now);
  assert.ok(send({...msg,from:"forged",extra:true}));
  assert.deepEqual(sent,[[1,"a",msg]]);
  assert.ok(!send(msg,2));
  assert.ok(!send(msg,0,1600));
  assert.ok(!send({...msg,to:"c"}));
  allowed = false; assert.ok(!send(msg)); allowed = true;
  quota = false; assert.ok(!send(msg)); quota = true;
  const hello = {k:"voice1",op:"hello",id:"a".repeat(32),to:"b"};
  assert.ok(send(hello));
  b.position.x = 24;
  assert.ok(!send(hello) && !send(msg));
  const team = {...msg,channel:"party",scope:"p"};
  assert.ok(send(team));
  b.party = "other"; assert.ok(!send(team));
  b.party = "p"; b.world = "other"; assert.ok(!send(team));
  b.world = "w"; b.expires = 99; assert.ok(!send(team));
  assert.equal(sent.length,3);
});

test("party voice may cross zones only for the same current party", () => {
  let party = "team";
  const host: Authority<string> = {
    resolve: cid => ({cid,world:"w",party:cid==="a"?"team":party,expires:100,positionAt:1,
      position:{x:0,y:0,z:0,zone:cid}}),
    lookup: (_,cid)=>cid, permitted:()=>true, consume:()=>true, unicast:()=>{},
  };
  const raw = JSON.stringify({ k:"voice1",op:"hello",id:"f".repeat(32),to:"b",party:"team" });
  assert.ok(deliver(host,"a",raw,2));
  party = "other";
  assert.ok(!deliver(host,"a",raw,2));
});
