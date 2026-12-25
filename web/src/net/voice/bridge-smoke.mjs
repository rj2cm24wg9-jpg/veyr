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
    b.approve("a", false, true);
    a.say("Can you hear me?");
    const { events, state } = JSON.parse(a.poll());
    b.receive("a", JSON.stringify(events[0]));
    window.a = a;
    window.b = b;
    window.timer = setInterval(() => a.frame(frame("b")), 100);
    document.querySelector("button").onclick = () => a.join();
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
  await waitStatus("denied");
  assert.equal(await page.evaluate(() => !!window.input), false);
  await permission("granted");
  await page.click("button");
  await waitStatus("ready");
  await page.evaluate(() => window.a.mode("open"));
  await permission("denied");
  await waitStatus("interrupted");
  assert.deepEqual(await page.evaluate(() => [window.input.readyState, JSON.parse(window.a.poll()).state.mode]), ["ended","mute"]);
  await permission("granted");
  await page.click("button");
  await page.waitForFunction(() => JSON.parse(window.a.poll()).state.status === "ready");
  assert.deepEqual(await page.evaluate(() => {
    const s = JSON.parse(window.a.poll()).state;
    clearInterval(window.timer);
    window.a.dispose();
    window.b.dispose();
    return [s.mode, s.transmitting, JSON.parse(window.a.poll()).state.status, window.b.say("after")];
  }), ["mute", false, "off", false]);
  assert.deepEqual(errors, []);
  console.log(browser.version(), "browser bridge global, text, mic denial, live permission withdrawal, muted rejoin and disposal passed");
} finally { await browser.close(); }
