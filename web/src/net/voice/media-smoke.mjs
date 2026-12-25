// Real local libwebrtc transport. Synthetic capture and PCM sink stand in for OS devices.
import { createRequire } from "node:module";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { ProximityVoice } from "./index.ts";
import { privateSession } from "./bridge.ts";
import { privateRoom } from "./room-host.ts";
const rtc = createRequire(import.meta.url)("@roamhq/wrtc");
const { RTCAudioSource, RTCAudioSink } = rtc.nonstandard;
const inputs = [new RTCAudioSource(), new RTCAudioSource()];
let input = 0, energy = 0, frames = 0;
const sinks = [];
const stub = { connect(){return this;}, disconnect(){}, setTargetAtTime(){} };
class Context {
  state = "running";
  async resume() {}
  async close() {}
  createMediaStreamSource(stream) {
    if (input === 2 && started) {
      const sink = new RTCAudioSink(stream.getAudioTracks()[0]);
      sink.ondata = ({samples}) => {
        frames++;
        for (const v of samples) energy = Math.max(energy,Math.abs(v));
      };
      sinks.push(sink);
    }
    return stub;
  }
  createAnalyser(){return {...stub,getFloatTimeDomainData(){}};}
  createGain(){return {...stub,gain:{...stub}};}
  createStereoPanner(){return {...stub,pan:{...stub}};}
}
let started = false;
Object.assign(globalThis,{isSecureContext:true, AudioContext:Context, StereoPannerNode:class {},
  Audio:class {}, window:new EventTarget(), document:new EventTarget(),
  RTCPeerConnection:rtc.RTCPeerConnection, MediaStream:rtc.MediaStream});
Object.defineProperty(navigator,"mediaDevices",{value:{async getUserMedia(){
  return new rtc.MediaStream([inputs[input++].createTrack()]);
}}});
const pos = { x:0,y:0,z:0,zone:"over",rightX:1,rightZ:0 };
const clients = {}, links = {}, channels = {};
let allowed = true, party = "team", distance = 0;
const hub = privateRoom("test", {
  resolve: ({cid}) => ({cid,position:{...pos,x:cid==="a"?0:distance},world:"test",party:cid==="a"?"team":party,
    expires:Infinity,positionAt:Date.now()-100}),
  permitted: (_a,_b,kind) => allowed || kind === "chat2",
});
const ids = ["a","b"];
for (const cid of ids) {
  links[cid] = privateSession(cid, t => clients[cid] = new ProximityVoice(t), () => performance.now());
  channels[cid] = hub.attach({cid}, raw => links[cid].accept(raw,1,0));
}
function flush() {
  hub.refresh();
  for (const cid of ids) {
    const batch = JSON.parse(links[cid].poll());
    assert.deepEqual(batch.events,[]);
    for (const packet of batch.direct) assert.ok(channels[cid].receive(JSON.stringify(packet)));
  }
}
const {a,b} = clients;
hub.refresh();
await a.join(); await b.join();
started = true;
function approve() {
  assert.ok(links.a.approve("b",true,true));
  assert.ok(links.b.approve("a",true,true));
}
approve();
const tick = setInterval(flush,50);
async function connected() {
  for (let i=0;i<120 && ![a,b].every(v=>v.snapshot().peers[0]?.state==="connected");i++) await sleep(100);
  assert.equal(a.snapshot().peers[0]?.state,"connected");
  assert.equal(b.snapshot().peers[0]?.state,"connected");
}
async function disconnected() {
  assert.equal(a.snapshot().transmitting,false);
  assert.equal(b.snapshot().transmitting,false);
  await sleep(300);
  energy = frames = 0;
  await sleep(400);
  assert.equal(energy,0);
  for (const v of [a,b]) assert.deepEqual(v.snapshot().peers,[]);
}
const samples = Int16Array.from({length:480},(_,i)=>Math.round(9000*Math.sin(Math.PI*i/24)));
const feed = setInterval(()=>inputs[0].onData({samples,sampleRate:48000,channelCount:1,bitsPerSample:16,numberOfFrames:480}),10);
try {
  await connected();
  await sleep(500);
  console.log({frames,energy,sinks:sinks.length});
  assert.ok(frames > 0 && energy < 100);
  a.setMode("ptt"); a.hold(true);
  await sleep(1000);
  const peak = energy;
  assert.ok(peak>1000);
  a.hold(false);
  await sleep(500);
  energy = frames = 0;
  await sleep(500);
  assert.ok(energy < 100 && frames > 0);
  console.log({peak, mutedPeak:energy, mutedFrames:frames});

  // No more signalling is needed once connected. Server revocation still has to stop RTP.
  links.a.mode("open");
  await sleep(600);
  assert.ok(energy > 1000);
  allowed = false;
  flush();
  await disconnected();
  assert.equal(links.a.approve("b",true,true),false);
  allowed = true;
  distance = 100;
  flush();
  for (const link of Object.values(links)) assert.ok(link.voiceChannel("party"));
  approve();
  await connected();
  assert.equal(a.snapshot().mode,"mute");
  links.a.mode("ptt");
  links.a.hold(true);
  await sleep(750);
  assert.ok(energy > 1000);
  const partyPeak = energy;
  party = "other";
  flush();
  await disconnected();
  assert.equal(b.snapshot().mode,"mute");
  console.log({partyPeak,afterPartyExit:energy,permissionRevocation:"passed"});

  // Lower CID offers here. Test a receive-only answer, then a receive-only offer.
  party = "team";
  distance = 1;
  flush();
  for (const link of Object.values(links)) link.voiceChannel("proximity");
  b.leave();
  await b.listen();
  assert.equal(b.snapshot().status,"listening");
  assert.equal(input,2);
  approve();
  await connected();
  b.setMode("open");
  assert.equal(b.snapshot().mode,"mute");
  a.setMode("ptt"); a.hold(true);
  await sleep(750);
  assert.ok(energy > 1000);
  const answerPeak = energy;
  a.leave(); b.leave();
  await sleep(350);
  energy = 0;
  started = false;
  input = 1;
  await a.listen();
  assert.equal(input,1);
  await b.join();
  started = true;
  approve();
  await connected();
  b.setMode("ptt"); b.hold(true);
  inputs[0] = inputs[1];
  await sleep(850);
  assert.ok(energy > 1000);
  assert.equal(a.snapshot().transmitting,false);
  console.log({listenAnswer:answerPeak,listenOffer:energy});
} finally {
  clearInterval(feed); clearInterval(tick);
  for (const s of sinks) s.stop();
  links.a.dispose(); links.b.dispose();
  sinks.length = inputs.length = 0;
  await sleep(150);
  globalThis.gc?.();
  await sleep(250);
}
