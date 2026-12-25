// Real local libwebrtc transport. Synthetic capture and PCM sink stand in for OS devices.
import { createRequire } from "node:module";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { ProximityVoice } from "./index.ts";
import { deliver } from "./delivery.ts";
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
const clients = {};
const host = {
  resolve: cid => ({cid,position:pos,world:"test",expires:Infinity,positionAt:Date.now()-100}),
  lookup: (_,cid) => cid, permitted:()=>true,consume:()=>true,
  unicast: (to,from,json) => queueMicrotask(()=>clients[to].receive(from,JSON.parse(json))),
};
const ids = ["a","b"];
for (const cid of ids) clients[cid] = new ProximityVoice({
  cid,status:"connected",live:()=>ids.map(cid=>({cid})),
  event:e=>{ assert.ok(deliver(host,cid,JSON.stringify(e))); },
});
const {a,b} = clients;
await a.join(); await b.join();
started = true;
a.allow("b",true); b.allow("a",true);
const tick = setInterval(()=> {
  a.update(pos,new Map([["b",pos]]));
  b.update(pos,new Map([["a",pos]]));
},50);
const samples = Int16Array.from({length:480},(_,i)=>Math.round(9000*Math.sin(Math.PI*i/24)));
const feed = setInterval(()=>inputs[0].onData({samples,sampleRate:48000,channelCount:1,bitsPerSample:16,numberOfFrames:480}),10);
try {
  for (let i=0;i<120 && ![a,b].every(v=>v.snapshot().peers[0]?.state==="connected");i++) await sleep(100);
  assert.equal(a.snapshot().peers[0]?.state,"connected");
  assert.equal(b.snapshot().peers[0]?.state,"connected");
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
} finally {
  clearInterval(feed); clearInterval(tick);
  for (const s of sinks) s.stop();
  a.leave(); b.leave();
  sinks.length = inputs.length = 0;
  await sleep(150);
  globalThis.gc?.();
  await sleep(250);
}
