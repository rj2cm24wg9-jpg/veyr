import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5189/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "audio-hooks-wiring-2-out");
mkdirSync(out, { recursive: true });
const h = await open({ url, width: 850, height: 480, quality: "low", query: "?bench=1&tier=low", seed: 37 });
const { page, V } = h;
const fetched = new Set();
const consoleErrors = [];
page.on("response", (r) => {
  if (r.ok()) fetched.add(new URL(r.url()).pathname);
});
page.on("console", (msg) => {
  if (msg.type() === "error") consoleErrors.push(msg.text());
});
const trace = () => page.evaluate(() => window.gameAudioTrace ?? []);
const waitBeat = async (method, event, from = 0) => {
  await page.waitForFunction(({ method, event, from }) => window.gameAudioTrace?.slice(from)
    .some(([m, e]) => m === method && Object.entries(event).every(([k, v]) => e[k] === v)),
  { method, event, from }, { timeout: 45000 });
};
const waitFetch = async (path) => {
  if (fetched.has(path)) return;
  await page.waitForResponse((r) => r.ok() && new URL(r.url()).pathname === path, { timeout: 45000 });
};

try {
  await page.addInitScript(() => {
    localStorage.setItem("veyrmarch.muted", "0");
    document.addEventListener("DOMContentLoaded", async () => {
      const { Audio } = await import("/src/game/engine/audio.ts");
      window.gameAudioTrace = [];
      for (const key of ["combat", "creature", "interact"]) {
        const original = Audio.prototype[key];
        Audio.prototype[key] = function (event) {
          window.gameAudioTrace.push([key, event]);
          return original.call(this, event);
        };
      }
    });
  });
  await h.enter("Audio Tester");
  await V("renderMin", 8);
  const bram = await V("bossState", "bram");
  assert.equal(bram, null);
  await V("teleport", 40, 114, "over");
  await h.settle(6);
  assert.equal(await V("bossState", "bram"), null);
  console.log("ok   fresh overworld had no Bram instance, even at the arena");

  const wolf = (await V("mobs")).find((m) => m.k === "wolf");
  assert.ok(wolf, "the overworld has a wolf");
  await V("wield", "wpn_hunting_bow");
  await V("teleport", wolf.x, wolf.z - 5, "over");
  await V("face", 0);
  await V("swing", false);
  for (const [type, stem] of [["bow-release", "combat_bow_release"], ["bow-impact", "combat_bow_impact"]]) {
    await waitBeat("combat", { type });
    await waitFetch(`/audio/sfx/${stem}_1.opus`);
  }
  await waitFetch("/audio/sfx/wild_wolf_howl_1.opus");
  assert.ok((await trace()).some(([method, e]) => method === "creature" && e.kind === "wolf"));
  console.log("ok   an equipped bow loosed and landed a shot; the nearby wolf fetched its creature cue");

  await V("teleport", 5, -9, "over");
  await V("heal");
  await h.settle(3);
  let mark = (await trace()).length;
  const hp = (await V("state")).hp;
  assert.ok((await V("takeBlow", Math.ceil(hp * 0.70))).lost > 0);
  await waitBeat("combat", { type: "low-health" }, mark);
  await waitFetch("/audio/sfx/combat_low_health_1.opus");
  await h.settle(8);
  assert.equal((await trace()).slice(mark).filter(([m, e]) => m === "combat" && e.type === "low-health").length, 1);
  await V("heal");
  await h.settle(3);
  mark = (await trace()).length;
  assert.ok((await V("takeBlow", Math.ceil(hp * 0.70))).lost > 0);
  await waitBeat("combat", { type: "low-health" }, mark);
  await V("heal");
  console.log("ok   damage below 35% fired once; healing rearmed the warning");

  const gate = (await V("anchors")).gate;
  await V("teleport", gate.x, gate.z - 2, "over");
  await V("face", 0);
  await h.settle(3);
  await V("interact");
  await waitBeat("interact", { object: "gate", type: "locked" });
  await waitFetch("/audio/sfx/ix_locked_1.opus");
  await V("press", "close");

  assert.ok(await V("loadZone", "burger"));
  await V("teleport", 1.5, -46, "over");
  await waitBeat("interact", { object: "portal", type: "ambience-enter" });
  await waitFetch("/audio/amb/ix_portal_bed.opus");
  await V("teleport", 1.5, -41, "over");
  await waitBeat("interact", { object: "portal", type: "ambience-leave" });
  await V("teleport", 1.5, -46, "over");
  await V("face", Math.PI);
  await h.settle(3);
  await V("interact");
  await waitBeat("interact", { object: "portal", type: "travel" });
  await waitFetch("/audio/sfx/ix_portal_1.opus");
  await page.waitForFunction(() => window.__veyr.state().zone === "burger" && window.__veyr.state().mode === "play");
  console.log("ok   locked Green Gate, portal proximity enter/leave, and Burger Land travel fetched their cues");
  await page.waitForFunction(() => Number(document.querySelector(".vm-fade")?.style.opacity) === 0);
  await h.settle(9);
  await page.screenshot({ path: join(out, "audio-hooks-wiring-2-gameplay.png") });
  assert.deepEqual((await V("sfx")).failed, []);
  assert.deepEqual(h.errors, []);
  assert.deepEqual(consoleErrors, []);
  console.log("ok   no sample failures, page or console errors; no direct Audio hook calls");
} finally {
  await h.browser.close();
}
