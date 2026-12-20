// Run against Vite dev to instrument the game's Audio instance without shipping test hooks.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "ui-gather-craft-audio-out");
mkdirSync(out, { recursive: true });
const h = await open({ url, query: "?bench=1", width: 720, height: 405, quality: "low" });
const { page } = h;
const requests = [];
page.on("request", (request) => {
  const path = new URL(request.url()).pathname;
  if (path.startsWith("/audio/sfx/life_")) requests.push(path);
});

const ui = {
  click: "click", hover: "hover", open: "open", close: "close", "bag-open": "open", "bag-close": "close",
  equip: "equip", hotbar: "hover", loot: "loot", coin: "trade", buy: "trade", sell: "trade",
  "quest-accept": "quest", "quest-complete": "quest_complete", "level-up": "level", "mark-earned": "level",
  "codex-discovery": "codex", error: "error", notification: "notify",
};
const gather = { "wood-chop": "chop", "tree-fall": "fall", "herb-pick": "herb", "fish-catch": "fish", skin: "skin" };
const stationStart = {
  workbench: "craft_workbench", forge: "craft_forge", anvil: "craft_forge",
  alchemy: "craft_alchemy", tanning: "gather_skin", cooking: "craft_cooking",
};
const groups = {
  UI: Object.entries(ui).map(([type, cue]) => ["ui", [{ type }], "ui_" + cue]),
  gathering: Object.entries(gather).map(([type, cue]) => ["gather", [{ type }], "gather_" + cue]),
  crafting: Object.entries(stationStart).flatMap(([station, start]) => Object.entries({ start, success: "craft_success", fail: "ui_error" })
    .map(([type, cue]) => ["craft", [{ type, station }], cue])),
  legacy: [["ui", [], "ui_click"], ["pickup", [], "ui_loot"], ["craft", [], "craft_success"],
    ["gather", ["mat_wood"], "gather_chop"], ["spent", ["mat_wood"], "gather_fall"]],
};

try {
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.__veyr?.sfx()?.loaded > 0);
  assert.deepEqual(requests, []);
  console.log("ok   Low title did not fetch new recordings after unlock");

  await h.enter("Cue Tester");
  await h.V("renderMin", 8);
  await page.evaluate(async () => {
    const { Audio } = await import("/src/game/engine/audio.ts");
    const descriptor = Object.getOwnPropertyDescriptor(Audio.prototype, "samplesState");
    Object.defineProperty(Audio.prototype, "samplesState", {
      ...descriptor,
      get() {
        window.lifeAudioCheck = { audio: this, played: [], tones: 0 };
        return descriptor.get.call(this);
      },
    });
    window.__veyr.sfx();
    Object.defineProperty(Audio.prototype, "samplesState", descriptor);
    const check = window.lifeAudioCheck;
    const { audio, played } = check;
    const rec = audio.rec1;
    audio.rec1 = function (id, gain, options) {
      const recorded = rec.call(this, id, gain, options);
      if (id.startsWith("life_")) played.push({ id, recorded, positional: !!this.scope });
      return recorded;
    };
    const tone = audio.tone;
    audio.tone = function (...args) {
      check.tones++;
      return tone.apply(this, args);
    };
    audio.setMuted(false);
  });
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.lifeAudioCheck.audio.ctx?.state === "running");
  assert.deepEqual(requests, [], "entering the world alone must not fetch the new recordings");

  const run = (entries) => page.evaluate((entries) => {
    const check = window.lifeAudioCheck;
    const { audio, played } = check;
    played.length = 0;
    check.tones = 0;
    for (const [method, input] of entries) {
      const args = [...input];
      if ((method === "gather" || method === "craft") && typeof args[0] === "object") {
        const { x, y, z } = window.__veyr.state();
        args[0] = { ...args[0], at: { pos: { x, y: y + 1.4, z }, eventId: args[0].eventId } };
      }
      audio[method](...args);
    }
    return { played: played.slice(), tones: check.tones };
  }, entries);

  const initial = await run([groups.UI[0]]);
  assert.deepEqual(initial.played.map(({ id, recorded }) => [id, recorded]), [["life_ui_click", false]]);
  assert.ok(initial.tones > 0, "first typed click synthesized a fallback");
  await page.waitForFunction(() => window.lifeAudioCheck.audio.samples.has("life_ui_click"));
  assert.deepEqual(requests, ["/audio/sfx/life_ui_click_1.opus"]);
  console.log("ok   first typed click synthesized a fallback and fetched only its take");

  for (const [label, entries] of Object.entries(groups)) {
    const ids = entries.map(([, , cue]) => "life_" + cue);
    const positional = label === "gathering" || label === "crafting";
    assert.deepEqual((await run(entries)).played.map(({ id }) => id), ids);
    await page.waitForFunction((ids) => ids.every((id) => window.lifeAudioCheck.audio.samples.has(id)), ids);
    assert.deepEqual((await run(entries)).played, ids.map((id) => ({ id, recorded: true, positional })));
    for (const id of ids) assert.equal(requests.filter((path) => path === `/audio/sfx/${id}_1.opus`).length, 1, id);
    console.log(`ok   ${label}: ${entries.length} dispatches, ${new Set(ids).size} recordings`);
  }
  const repeat = ["gather", [{ type: "tree-fall", eventId: "life-check-tree" }]];
  assert.equal((await run([repeat, repeat])).played.length, 1);
  console.log("ok   duplicate positioned tree-fall was suppressed");
  await page.screenshot({ path: join(out, "ui-gather-craft-bus.png") });
  assert.deepEqual(h.errors, []);
  console.log("ok   no page or console errors");
} finally {
  await h.browser.close();
}
