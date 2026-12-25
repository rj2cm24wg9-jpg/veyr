// Local synthetic media only. No game login, Supabase traffic or real microphone.
import { chromium } from "playwright";
import ts from "typescript";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/") return route.fulfill({ contentType: "text/html", body: "<button>Join</button>" });
    if (!["/index.ts", "/protocol.ts"].includes(path)) return route.abort();
    const source = readFileSync(new URL("." + path, import.meta.url), "utf8");
    return route.fulfill({ contentType: "text/javascript", body: ts.transpile(source, {
      module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022,
    }) });
  });
  await page.goto("http://localhost/");
  await page.evaluate(async () => {
    const { ProximityVoice } = await import("/index.ts");
    const clients = {};
    window.signals = [];
    const pos = { x: 0, y: 0, z: 0, zone: "over", rightX: 1, rightZ: 0 };
    const ids = ["a", "b"];
    for (const cid of ids) clients[cid] = new ProximityVoice({
      cid, status: "connected", live: () => ids.map(cid => ({ cid })),
      event: e => (signals.push([e.op, e.sdp?.includes("a=candidate:")]), setTimeout(() => clients[e.to].receive(cid, structuredClone(e)), 1)),
    });
    window.clients = clients;
    window.remote = { ...pos, x: 2 };
    window.tick = () => {
      for (const id of ids) clients[id].update(pos, new Map(ids.map(i => [i, window.remote])));
      if (clients.b.snapshot().peers[0]?.speaking) window.heard = true;
    };
    document.querySelector("button").onclick = async () => {
      await Promise.all(ids.map(id => clients[id].join()));
      clients.a.allow("b", true);
      clients.b.allow("a", true);
      window.tick();
      window.timer = setInterval(window.tick, 50);
    };
  });
  await page.click("button");
  const connected = () => page.waitForFunction(() =>
    Object.values(clients).every(v => v.snapshot().peers[0]?.state === "connected"), null, { timeout: 25000 });
  await page.waitForFunction(() => window.signals?.some(([op]) => op === "answer"));
  console.log("Signalling and ICE candidate presence", await page.evaluate(() => signals));
  await connected();
  assert.equal(await page.evaluate(() => clients.a.snapshot().transmitting), false);
  await page.evaluate(() => { clients.a.setMode("ptt"); clients.a.hold(true); });
  await page.waitForFunction(() => window.heard, null, { timeout: 8000 });
  await page.evaluate(() => { clients.a.hold(false); remote.x = 30; tick(); });
  assert.deepEqual(await page.evaluate(() => Object.values(clients).map(v => v.snapshot().peers[0].state)), ["away", "away"]);
  await page.evaluate(() => { remote.x = 3; });
  await connected();
  assert.equal(await page.evaluate(() => clients.a.snapshot().transmitting), false);
  await page.evaluate(() => {
    clients.a.setMode("open");
    if (!clients.a.snapshot().transmitting) throw Error("open");
    clients.a.allow("b", false);
    if (clients.a.snapshot().transmitting) throw Error("blocked");
    clearInterval(timer);
    for (const v of Object.values(clients)) v.leave();
  });
  assert.deepEqual(errors, []);
  console.log(browser.version(), "connected, muted, PTT heard, distance cutoff, reconnect, open, block, leave passed");
} finally { await browser.close(); }
