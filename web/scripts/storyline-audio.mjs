// Low-tier solo gameplay smoke, served from a production Vite build.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "");
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"),
  quality: "low", width: 960, height: 540,
});
const { page, V } = h;
const requests = [];
page.on("request", (r) => {
  const path = new URL(r.url()).pathname;
  if (/\/audio\/(?:music\/story-act|sfx\/storyline)/.test(path)) requests.push(path);
});
await page.addInitScript(() => {
  window.storylineBuffers = [];
  const original = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    window.storylineBuffers.push(this.buffer?.duration);
    return original.apply(this, args);
  };
});
const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 20000, polling: 200 });
async function talk() {
  const at = await V("npc", "tanic");
  assert.ok(at, "Tanic is in the world");
  await V("teleport", at.x, at.z - 1.1, "over");
  assert.ok(await V("soloPlace"));
  await V("aim", at.x, at.z);
  await until(() => window.__veyr.prompt().startsWith("Talk"));
  await page.keyboard.press("KeyE");
  for (let n = 0; n < 25 && (await V("state")).mode === "talk"; n++) {
    await V("press", "talk");
  }
}

try {
  await page.goto(arg("url", "http://127.0.0.1:4173/"));
  await page.evaluate(() => localStorage.setItem("veyrmarch.muted", "0"));
  await h.enter("Story Audio");
  assert.equal(await page.evaluate(() => localStorage.getItem("veyrmarch.muted")), "0");
  console.log("ok   entered Low-tier Single Player");
  await V("god", true);
  assert.deepEqual(requests, [], "storyline audio is not fetched before reaching a story quest");
  await talk();
  await V("give", "wpn_stone_knife", 1);
  for (let n = 0; n < 4 && !requests.some((p) => p.includes("storyline_start")); n++) {
    await talk();
    await h.settle(8);
  }
  assert.ok((await V("objective")).quests.q_cookie, "Tanic's quest advances to the Cookie chapter");
  await until(() => window.storylineBuffers.some((d) => Math.abs(d - 2.8) < 0.06));
  console.log("ok   starting Cookie through Tanic fetched and played the decoded chapter-start stinger");
  await until(() => window.__veyr.music().decks.some((deck) => deck.id === "story_act_1" && !deck.paused && deck.time > 0.5));
  console.log("ok   Act I played through the music director");
  assert.equal(requests.filter((p) => p.endsWith("/storyline_start_1.opus")).length, 1);
  assert.ok(requests.every((p) => /story-act-1|storyline_start/.test(p)));
  assert.deepEqual(h.errors, []);
  console.log("ok   no other act or chapter fetch, no duplicate start fetch, no page errors");
  if (out) {
    mkdirSync(out, { recursive: true });
    await page.screenshot({ path: join(out, "storyline-act-1.png") });
  }
} finally {
  await h.browser.close();
}
