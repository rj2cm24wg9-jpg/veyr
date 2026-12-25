import assert from "node:assert/strict";
import test from "node:test";
import { privateTap } from "./room-tap.ts";

class Channel extends EventTarget {
  readyState = 1;
  bufferedAmount = 0;
  sent: string[] = [];
  send(raw: string) { this.sent.push(raw); }
  close() { this.readyState = 3; }
  accept(data: unknown) { this.dispatchEvent(new MessageEvent("message",{data})); }
}
const pose = {x:0,y:0,z:0,zone:"field"};
const roster = JSON.stringify({k:"roster1",seq:1,to:"a",listener:pose,
  peers:[{cid:"b",...pose}],text:["b"],audio:[]});

test("Claude room tap uses the dedicated socket only and never admits public voice/chat", t => {
  t.mock.timers.enable({apis:["setInterval"]});
  const socket = new Channel();
  let joins = 0, clears = 0, online = false;
  let controls!: Parameters<Parameters<typeof privateTap>[1]>[0];
  const join = privateTap(() => {
    joins++;
    return {socket,right:()=>({x:1,z:0})};
  }, (link,state,lines) => {
    controls = link;
    online = (state as {online:boolean}).online;
    assert.deepEqual(lines,[]);
  }, () => clears++);
  const room = {cid:"a",event(){assert.fail("public broadcast");}};
  join(room,true).left();
  assert.equal(joins,0);
  const instance = join(room,false);
  t.after(()=>instance.left());
  const game = {k:"combat"};
  const bundle = {c:"b",s:pose,ev:[{k:"vc"},{k:"chat2"},{k:"voice1"},game]};
  instance.sent(bundle);
  assert.deepEqual(instance.heard(bundle).ev,[game]);
  assert.equal(bundle.ev.length,4);
  t.mock.timers.tick(100);
  assert.equal(online,false);
  assert.equal(controls.send("proximity","no roster"),false);
  assert.equal("accept" in controls,false);
  assert.equal("say" in controls,false);
  socket.accept(roster);
  t.mock.timers.tick(100);
  assert.ok(online);
  assert.ok(controls.send("proximity","Ready"));
  t.mock.timers.tick(100);
  assert.deepEqual(socket.sent.map(raw=>JSON.parse(raw)),[
    {k:"chat2",to:"b",channel:"proximity",scope:"field",text:"Ready",seq:1},
  ]);
  socket.bufferedAmount = 65537;
  t.mock.timers.tick(100);
  assert.equal(socket.readyState,3);
  socket.accept(roster);
  assert.equal(controls.approve("b",false,true),false);
  instance.left();
  assert.equal(clears,1);
});

test("room replacement, delayed leave and socket loss cannot revive old chat", t => {
  const sockets: Channel[] = [];
  let clears = 0;
  const join = privateTap(()=>{
    const socket = new Channel();
    sockets.push(socket);
    return {socket,right:()=>({x:1,z:0})};
  },()=>{},()=>clears++);
  const old = join({cid:"a"},false);
  const next = join({cid:"b"},false);
  t.after(()=>next.left());
  old.left();
  assert.equal(clears,1);
  assert.equal(sockets[0].readyState,3);
  assert.equal(sockets[1].readyState,1);
  sockets[1].dispatchEvent(new Event("error"));
  assert.equal(clears,2);
  assert.equal(sockets[1].readyState,3);
});
