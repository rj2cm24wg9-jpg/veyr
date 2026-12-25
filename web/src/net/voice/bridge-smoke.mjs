// Browser-side Godot contract check, independent of media routing or real devices.
import { chromium } from "playwright";
import { build } from "esbuild";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const bundle = await build({ entryPoints: [fileURLToPath(new URL("bridge.ts", import.meta.url))],
  bundle: true, format: "iife", globalName: "VeyrVoice", target: "es2022", write: false });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
  args: ["--use-fake-device-for-media-stream"] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", route => route.fulfill({ contentType: "text/html", body: "<button>Join</button>" }));
  await page.goto("http://localhost/");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const result = await page.evaluate(() => {
    const a = window.VeyrVoice.create("a"), b = window.VeyrVoice.create("b");
    const listener = { x: 1, y: 2, z: 3, zone: "over", rightX: 1, rightZ: 0 };
    const frame = cid => JSON.stringify({ connected: true, listener, peers: [{ cid, ...listener }] });
    a.frame(frame("b"));
    b.frame(frame("a"));
    b.allowText("a", true);
    a.say("Can you hear me?");
    const { events, state } = JSON.parse(a.poll());
    b.receive("a", JSON.stringify(events[0]));
    window.a = a;
    window.b = b;
    window.timer = setInterval(() => a.frame(frame("b")), 100);
    document.querySelector("button").onclick = () => { a.voiceOn(false); a.voiceOn(true); };
    return [state.status, JSON.parse(b.poll()).messages];
  });
  assert.deepEqual(result, ["off", [{ from: "a", text: "Can you hear me?" }]]);
  const cdp = await page.context().newCDPSession(page);
  const { targetInfo } = await cdp.send("Target.getTargetInfo");
  const permission = setting => cdp.send("Browser.setPermission", {
    permission:{name:"microphone"}, setting, origin:"http://localhost",
    browserContextId:targetInfo.browserContextId,
  });
  // Record only the fake track reference in this throwaway context to verify release.
  await page.evaluate(() => {
    const devices = navigator.mediaDevices;
    const get = devices.getUserMedia.bind(devices);
    devices.getUserMedia = async opts => {
      const stream = await get(opts);
      window.input = stream.getAudioTracks()[0];
      return stream;
    };
  });
  await permission("denied");
  await page.click("button");
  const waitStatus = status => page.waitForFunction(s => JSON.parse(window.a.poll()).state.status === s, status, {timeout:5000});
  // A refused microphone still lets the player listen.
  await waitStatus("listening");
  assert.equal(await page.evaluate(() => !!window.input), false);
  await permission("granted");
  await page.click("button");
  await waitStatus("ready");
  const mode = () => page.waitForFunction(() => JSON.parse(window.a.poll()).state.mode === "open", null, {timeout:5000});
  await mode();
  // Losing focus releases the device; the On setting brings it back by itself.
  await page.evaluate(() => { window.first = window.input; window.dispatchEvent(new Event("blur")); });
  await page.waitForFunction(() => window.input !== window.first && window.input.readyState === "live");
  assert.equal(await page.evaluate(() => window.first.readyState), "ended");
  await mode();
  // A withdrawn permission does not.
  await permission("denied");
  await waitStatus("interrupted");
  await permission("granted");
  await page.waitForTimeout(600);
  assert.deepEqual(await page.evaluate(() => [window.input.readyState, JSON.parse(window.a.poll()).state.status,
    JSON.parse(window.a.poll()).state.mode]), ["ended","interrupted","mute"]);
  await page.click("button");
  await waitStatus("ready");
  assert.deepEqual(await page.evaluate(() => {
    window.a.voiceOn(false);
    const s = JSON.parse(window.a.poll()).state;
    const released = window.input.readyState;
    clearInterval(window.timer);
    window.a.dispose();
    window.b.dispose();
    return [s.voiceOn, s.status, released, JSON.parse(window.a.poll()).state.status, window.b.say("after")];
  }), [false, "off", "ended", "off", false]);
  // Lose the private roster while the browser still has an active microphone.
  // The device is released, and only the On setting reopens it on a fresh roster.
  await page.evaluate(() => {
    const pose = {x:0,y:0,z:0,zone:"field"};
    window.privateLink = window.VeyrVoice.createPrivate("a");
    window.refreshVoice = seq => privateLink.accept(JSON.stringify({k:"roster1",seq,to:"a",listener:pose,
      peers:[{cid:"b",...pose}],audio:["b"],text:["b"]}),1,0);
    document.querySelector("button").onclick = () => { refreshVoice(1); privateLink.voiceOn(true); };
  });
  await page.click("button");
  await page.waitForFunction(()=>JSON.parse(privateLink.poll()).state.status === "ready");
  assert.equal(await page.evaluate(()=>window.input.readyState),"live");
  await page.waitForFunction(()=>JSON.parse(privateLink.poll()).state.online === false);
  assert.equal(await page.evaluate(()=>{ window.first = window.input; refreshVoice(2); return window.first.readyState; }),"ended");
  await page.waitForFunction(()=>window.input !== window.first && window.input.readyState === "live");
  assert.deepEqual(await page.evaluate(()=>{
    privateLink.voiceOn(false);
    const state = JSON.parse(privateLink.poll()).state;
    const sent = privateLink.send("proximity","Back");
    privateLink.dispose();
    return [window.input.readyState,state.status,state.mode,sent];
  }),["ended","off","mute",true]);
  // WebView2 may provide a host port before its shell marker is installed.
  // A granted site permission must not bypass the shell policy.
  const shell = await page.evaluate(async () => {
    window.chrome.webview = new EventTarget();
    let prompts = 0;
    navigator.mediaDevices.getUserMedia = async () => { prompts++; throw Error("unexpected capture"); };
    const link = window.VeyrVoice.createPrivate("a");
    const pose = {x:0,y:0,z:0,zone:"field"};
    link.accept(JSON.stringify({k:"roster1",seq:1,to:"a",listener:pose,
      peers:[{cid:"b",...pose}],audio:["b"],text:["b"]}),1,0);
    link.voiceOn(true);
    const before = JSON.parse(link.poll()).state;
    link.accept(JSON.stringify({k:"roster1",seq:2,to:"a",listener:pose,
      peers:[{cid:"b",...pose}],audio:["b"],text:["b"]}),1,0);
    await new Promise(resolve=>setTimeout(resolve,250));
    const queued = link.send("proximity","Ready");
    const {state,direct} = JSON.parse(link.poll());
    link.dispose();
    return [before.shellBlocksMic,before.status,state.status,state.mode,state.transmitting,
      prompts,queued,direct.map(p=>[p.to,p.text])];
  });
  assert.deepEqual(shell,[true,"policy-blocked","listening","mute",false,0,true,[["b","Ready"]]]);
  assert.deepEqual(errors, []);
  console.log(browser.version(), "browser bridge global, text, mic denial, live permission withdrawal, listen on refusal, focus-loss rejoin, Off releases the mic, roster loss and missing shell marker fallback passed");
} finally { await browser.close(); }
