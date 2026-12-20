// Run against Vite dev to instrument the game's own Audio instance without adding runtime hooks.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, OX } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "combat-audio-out");
mkdirSync(out, { recursive: true });
const h = await open({ url, query: "?bench=1", width: 720, height: 405, quality: "low" });
const { page, V } = h;
const requests = [];
page.on("request", (r) => {
  const path = new URL(r.url()).pathname;
  if (path.startsWith("/audio/sfx/combat_")) requests.push(path);
});

const groups = {
  weapon: [["swing", [false], "swing"], ["hit", [false], "light_hit"], ["hit", [true], "heavy_hit"], ["crit", [], "crit"]],
  defence: [["block", [], "block"], ["parry", [], "parry"], ["dodge", [], "dodge"]],
  injury: [["hurt", [], "hurt"], ["death", [], "death"]],
  creatures: [["growl", [], "growl"], ["yelp", [], "yelp"], ["shriek", [], "shriek"]],
  magic: [["ember", [], "ember"], ["burn", [], "burn"], ["charge", [], "charge"], ["beam", [], "beam"]],
};

try {
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await page.keyboard.press("Shift");
  await page.waitForFunction(() => window.__veyr?.sfx()?.loaded > 0);
  assert.deepEqual(requests, [], "no new audio fetches at the title, even after unlock");
  console.log("ok   title did not fetch combat recordings");

  await h.enter("Cue Tester");
  await V("renderMin", 8);
  await page.evaluate(async () => {
    const { Audio } = await import("/src/game/engine/audio.ts");
    const descriptor = Object.getOwnPropertyDescriptor(Audio.prototype, "samplesState");
    Object.defineProperty(Audio.prototype, "samplesState", {
      ...descriptor,
      get() {
        window.combatAudioCheck = { audio: this, played: [] };
        return descriptor.get.call(this);
      },
    });
    window.__veyr.sfx();
    Object.defineProperty(Audio.prototype, "samplesState", descriptor);
    const { audio, played } = window.combatAudioCheck;
    const rec = audio.rec1;
    audio.rec1 = function (id, ...args) {
      const recorded = rec.call(this, id, ...args);
      if (id.startsWith("combat_")) played.push({ id, recorded, rate: args[1]?.rate });
      return recorded;
    };
  });
  await page.keyboard.press("Shift");
  await page.evaluate(() => window.combatAudioCheck.audio.setMuted(false));
  await page.waitForFunction(() => window.combatAudioCheck.audio.ctx?.state === "running");

  const run = (entries) => page.evaluate((list) => {
    const { audio, played } = window.combatAudioCheck;
    played.length = 0;
    for (const [method, args] of list) audio[method](...args);
    return played.slice();
  }, entries);
  const prove = async (label, entries) => {
    const ids = entries.map(([, , id]) => "combat_" + id);
    const first = await run(entries);
    assert.deepEqual(first.map(({ id }) => id), ids);
    await page.waitForFunction((ids) => ids.every((id) => window.combatAudioCheck.audio.samples.has(id)), ids);
    const played = await run(entries);
    assert.deepEqual(played.map(({ id, recorded }) => [id, recorded]), ids.map((id) => [id, true]));
    for (const id of ids) assert.equal(requests.filter((path) => path.endsWith(`/${id}_1.opus`)).length, 1, id);
    console.log(`ok   ${label}: ${ids.join(", ")}`);
  };

  for (const [name, entries] of Object.entries(groups)) await prove(name, entries);
  const state = await V("state");
  const at = { pos: { x: state.x, y: state.y + 1.4, z: state.z } };
  await prove("awaiting producer (direct contract calls)", [
    ["combat", [{ type: "bow-release", at }], "bow_release"],
    ["combat", [{ type: "bow-impact", at }], "bow_impact"],
    ["combat", [{ type: "armour-impact", material: "plate", at }], "armour_impact"],
    ["combat", [{ type: "low-health" }], "low_health"],
  ]);
  const metal = await run(["plate", "mail"].map((material) => ["combat", [{ type: "armour-impact", material, at }]]));
  assert.ok(metal[0].rate < metal[1].rate);
  const impact = ["combat", [{ type: "bow-impact", at: { ...at, eventId: "arrow-contact" } }]];
  assert.equal((await run([impact, impact])).length, 1, "repeat contact is silent");
  console.log("ok   contract distinguishes armour materials and suppresses duplicate contact");
  await page.screenshot({ path: join(out, "combat-audio-world.png") });

  const clear = () => page.evaluate(() => { window.combatAudioCheck.played.length = 0; });
  const recorded = (id) => page.waitForFunction((id) => window.combatAudioCheck.played.some((p) => p.id === id && p.recorded), id, { timeout: 90000 });
  await V("god", true);
  await V("wield", "wpn_stone_knife");
  await clear();
  await V("swing", false);
  await recorded("combat_swing");
  console.log("ok   weapon: equipped light attack dispatched the recorded swing");
  const idle = () => page.waitForFunction(() => window.__veyr.state().action === "none");
  await idle();
  await clear();
  await V("press", "dodge");
  await recorded("combat_dodge");
  console.log("ok   defence: player dodge dispatched the recorded dodge");
  await idle();
  await V("god", false);
  await clear();
  assert.ok((await V("takeBlow", 9)).lost > 0);
  await recorded("combat_hurt");
  await h.settle(4);
  await page.screenshot({ path: join(out, "combat-audio-hurt.png") });
  console.log("ok   gameplay damage triggered the recorded hurt cue");

  await V("god", true);
  await V("seed", 42);
  await clear();
  await V("teleport", 18, -11, "over");
  await V("face", 0);
  await V("spawnTest", "horse", 1);
  await recorded("combat_charge");
  await page.screenshot({ path: join(out, "combat-audio-telegraph.png") });
  console.log("ok   telegraph: a charging foe dispatched the recorded charge");

  await V("loadZone", "kennel");
  await clear();
  await V("teleport", OX.kennel, 107, "kennel");
  await V("face", 0);
  await recorded("combat_yelp");
  await page.screenshot({ path: join(out, "combat-audio-creature.png") });
  console.log("ok   creatures: Boe encounter dispatched the recorded yelp");
  assert.deepEqual(h.errors, []);
  console.log("ok   no page or console errors");
} finally {
  await h.browser.close();
}
