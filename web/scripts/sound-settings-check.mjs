// Xbox sound and subtitle settings, changed with the controller alone, still hold after a restart.
// Needs a built or dev game: node scripts/sound-settings-check.mjs --url http://127.0.0.1:4173/
import assert from "node:assert/strict";
import { arg, open } from "./lib/harness.mjs";

const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: 1280, height: 720, storage: { "veyrmarch.platform": "xbox", "veyrmarch.gfx.xbox": '{"quality":"low"}', "veyrmarch.vol.music": "" } });
const { page } = h;
await page.addInitScript(() => {
  window.__pad = { index: 0, connected: true, mapping: "standard", id: "sim", timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => [window.__pad];
});
// held, then let go, for two drawn frames each: a slow frame cannot miss it
const frames = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const press = async (i) => {
  for (const on of [true, false]) {
    await page.evaluate(([i, on]) => { window.__pad.buttons[i] = { pressed: on, value: +on }; window.__pad.timestamp++; }, [i, on]);
    await frames();
    await page.waitForTimeout(100);
  }
};
const [A, MENU, UP, DOWN, LEFT, RIGHT] = [0, 9, 12, 13, 14, 15];
/** the controller's own highlight: its group's name and its own */
const lit = () => page.evaluate(() => {
  const e = document.querySelector("[data-pad-focus]");
  return { group: e?.closest('[role="group"]')?.getAttribute("aria-label") ?? e?.getAttribute("aria-label") ?? "", name: e?.textContent?.trim() ?? "" };
});
/** down the settings to the group, then along its row */
const to = async (group, name) => {
  for (let i = 0; i < 45 && (await lit()).group !== group; i++) await press(DOWN);
  assert.equal((await lit()).group, group, "the d-pad never reached " + group);
  for (const side of [LEFT, LEFT, LEFT, RIGHT, RIGHT, RIGHT]) {
    if (!name || (await lit()).name === name) return;
    await press(side);
  }
  assert.equal((await lit()).name, name);
};
const kept = () => page.evaluate(() => Object.fromEntries(["vol.music", "vol.sfx", "muted", "cues", "captions"].map((k) => [k, localStorage.getItem("veyrmarch." + k)])));

await h.enter("Kept");
await press(MENU);
await page.waitForSelector("[data-pad-focus]");
// up from Resume is the top of the settings
for (let i = 0; i < 5 && (await lit()).group !== "Playing on"; i++) await press(UP);
await to("Effects volume"); await press(LEFT); await press(LEFT);
await to("Subtitle size", "Large"); await press(A);
await to("Dark background behind subtitles", "Background off"); await press(A);
await to("Sound captions", "Sound captions off"); await press(A);
const before = await kept();
console.log("kept:", JSON.stringify(before));
assert.equal(before.cues, "off");
assert.deepEqual(JSON.parse(before.captions), { size: "l", plate: false });
assert.ok(Number(before["vol.sfx"]) < 1 && before["vol.sfx"] !== null, "the slider did not move");

await page.reload();
await h.enter("Kept");
assert.deepEqual(await kept(), before);
assert.deepEqual(await page.evaluate(() => [document.documentElement.dataset.subSize, document.documentElement.dataset.subPlate]), ["l", "off"]);
await press(MENU);
await page.waitForSelector('[data-vol="sfx"]');
const shown = await page.evaluate(() => ({
  sfx: Number(document.querySelector('[data-vol="sfx"]').value), music: Number(document.querySelector('[data-vol="music"]').value),
  pressed: [...document.querySelectorAll('[aria-pressed="true"]')].map((b) => b.textContent.trim()),
}));
console.log("after restart:", JSON.stringify(shown));
assert.equal(shown.sfx, Math.round(Number(before["vol.sfx"]) * 100));
assert.ok(shown.music > 0, "an empty stored level silenced the music");
for (const name of ["Large", "Background off", "Sound captions off"]) assert.ok(shown.pressed.includes(name), name);
console.log("ok; page errors:", h.errors.length, h.errors.slice(0, 2));
await h.browser.close();
