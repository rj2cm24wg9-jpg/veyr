// The player's On/Off setting end to end: two browser sessions, the authority host,
// real WebRTC audio from Chromium's fake microphones. No accounts or external services.
import { chromium } from "playwright";
import { build } from "esbuild";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

const bundle = await build({ stdin: { contents: `export * from "./bridge.ts"; export * from "./room-host.ts";`,
  resolveDir: fileURLToPath(new URL(".", import.meta.url)), loader: "ts" },
  bundle: true, format: "iife", globalName: "Voice", target: "es2022", write: false });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", route => route.fulfill({ contentType: "text/html", body: "<button>Voice</button>" }));
  await page.goto("http://localhost/");
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.evaluate(() => {
    const devices = navigator.mediaDevices, get = devices.getUserMedia.bind(devices);
    window.tracks = [];
    devices.getUserMedia = async options => {
      const stream = await get(options);
      tracks.push(...stream.getAudioTracks());
      return stream;
    };
    window.gap = 3;
    const room = Voice.privateRoom("test", {
      resolve: ({ cid }) => ({ cid, world: "test", expires: Infinity, positionAt: Date.now() - 50,
        position: { x: cid === "a" ? 0 : gap, y: 0, z: 0, zone: "field" } }),
      permitted: () => true,
    });
    window.links = {}; window.states = {};
    const channels = {};
    for (const cid of ["a", "b"]) {
      links[cid] = Voice.createPrivate(cid);
      channels[cid] = room.attach({ cid }, raw => links[cid].accept(raw, 1, 0));
    }
    setInterval(() => {
      room.refresh();
      for (const cid of ["a", "b"]) {
        const batch = JSON.parse(links[cid].poll());
        states[cid] = batch.state;
        for (const packet of batch.direct) channels[cid].receive(JSON.stringify(packet));
      }
    }, 100);
    window.next = "b";
    document.querySelector("button").onclick = () => links[next].voiceOn(true);
  });
  const until = (expression, timeout = 20000) => page.waitForFunction(expression, null, { timeout });
  // The fake mic beeps about once a second, so each side latches what it has heard.
  const bothHear = async () => {
    await page.evaluate(() => { window.spoke = {}; });
    await until(() => ["a", "b"].every(cid => {
      const contact = states[cid].contacts[0];
      spoke[cid] ||= contact?.speaking;
      return contact?.state === "connected" && spoke[cid] && states[cid].transmitting;
    }));
  };
  await page.waitForTimeout(500);
  assert.deepEqual(await page.evaluate(() => [tracks.length, states.a.voiceOn, states.a.status]), [0, false, "off"]);
  await page.click("button");
  // The neighbour turns voice on much later than one invitation lifetime.
  await page.waitForTimeout(20000);
  await page.evaluate(() => { window.next = "a"; });
  // b sends the invitations, so b being on first is the slow order.
  
  const started = Date.now();
  await page.click("button");
  await bothHear();
  const connected = Date.now() - started;
  assert.ok(connected < 12000, "late opt-in took " + connected + " ms");

  await page.evaluate(() => links.b.muteVoice("a", true));
  await until(() => !states.b.contacts[0].audio && !states.a.transmitting);
  await page.evaluate(() => links.b.muteVoice("a", false));
  await bothHear();

  await page.evaluate(() => { gap = 40; });
  await until(() => !states.a.transmitting && !states.b.transmitting);
  await page.evaluate(() => { gap = 5; });
  await bothHear();

  // Xbox guide button or app switch: devices are released, then both come back.
  await page.evaluate(() => { window.before = tracks.length; window.dispatchEvent(new Event("blur")); });
  await until(() => tracks.length >= before + 2);
  await bothHear();
  assert.equal(await page.evaluate(() => tracks.filter(t => t.readyState === "live").length), 2);

  await page.evaluate(() => { links.a.voiceOn(false); links.b.voiceOn(false); });
  await until(() => states.a.status === "off" && states.b.status === "off");
  await page.waitForTimeout(500);
  assert.deepEqual(await page.evaluate(() => [tracks.filter(t => t.readyState === "live").length,
    states.a.transmitting, states.b.transmitting]), [0, false, false]);
  assert.deepEqual(errors, []);
  console.log(browser.version(), `off by default, late opt-in connected in ${connected} ms, both heard, mute, range, focus-loss rejoin and Off release passed`);
} finally { await browser.close(); }
