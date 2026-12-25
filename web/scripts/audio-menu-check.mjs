// Xbox Safe Startup: the menus start no audio. Run against a built game: node scripts/audio-menu-check.mjs --url http://127.0.0.1:4173/
import assert from "node:assert/strict";
import { arg, open } from "./lib/harness.mjs";

const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: 1280, height: 720, storage: { "veyrmarch.platform": "xbox", "veyrmarch.muted": "0" } });
const { page } = h;
const audio = [];
page.on("request", (r) => /\/audio\//.test(r.url()) && audio.push(r.url()));
await page.addInitScript(() => {
  window.__contexts = 0;
  const C = window.AudioContext;
  window.AudioContext = class extends C { constructor(...a) { super(...a); window.__contexts++; } };
  window.__pad = { index: 0, connected: true, mapping: "standard", id: "sim", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => [window.__pad];
});
const contexts = () => page.evaluate(() => window.__contexts);
const press = async (i) => {
  for (const on of [true, false]) {
    await page.evaluate(([i, on]) => { window.__pad.buttons[i] = { pressed: on, value: +on }; window.__pad.timestamp++; }, [i, on]);
    await page.waitForTimeout(1500);
  }
};

await page.goto(arg("url", "http://127.0.0.1:4173/"));
await page.waitForSelector(".vm-title");
// everything that used to start the sound: a click, a key, the controller's B (which the menu turns into a key), a touch
await page.mouse.click(5, 5);
await page.keyboard.press("Shift");
await press(1);
await page.evaluate(() => window.dispatchEvent(new Event("touchend")));
await page.waitForTimeout(8000);
console.log("menu:", JSON.stringify({ audioRequests: audio.length, audioContexts: await contexts() }));
assert.equal(audio.length, 0);
assert.equal(await contexts(), 0);

await h.enter("Quiet");
await page.waitForTimeout(8000);
console.log("world:", JSON.stringify({ audioRequests: audio.length, audioContexts: await contexts() }));
assert.ok(audio.length > 0, "sound never loaded in the world");
assert.equal(await contexts(), 1);
console.log("ok; page errors:", h.errors.length);
await h.browser.close();
