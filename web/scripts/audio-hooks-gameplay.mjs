import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const out = arg("out", "audio-hooks-gameplay-out");
mkdirSync(out, { recursive: true });
const h = await open({ url, width: 850, height: 480, quality: "low", query: "?bench=1&tier=low", seed: 37, storage: {
  "veyrmarch.ff.homeTravel": "1",
} });
const { page, V } = h;
const requests = [];
page.on("request", (req) => {
  const path = new URL(req.url()).pathname;
  if (/^\/audio\/sfx\/(wc|sw|pq)_/.test(path)) requests.push(path);
});
const waitBeat = (method, type, identity, from = 0) => page.waitForFunction(({ method, type, identity, from }) =>
  window.gameAudioTrace?.slice(from).some(([name, beat]) => name === method && beat.type === type &&
    Object.entries(identity ?? {}).every(([key, value]) => beat[key] === value)), { method, type, identity, from }, { timeout: 90000 });
const length = () => page.evaluate(() => window.gameAudioTrace.length);

try {
  await page.addInitScript(() => {
    localStorage.setItem("veyrmarch.muted", "0");
    document.addEventListener("DOMContentLoaded", async () => {
      const { Audio } = await import("/src/game/engine/audio.ts");
      window.gameAudioTrace = [];
      for (const key of ["weaponHit", "steed", "water", "realm", "questStinger"]) {
        const call = Audio.prototype[key];
        Audio.prototype[key] = function (event) {
          if (event.type !== "stop" && event.type !== "gait") window.gameAudioTrace.push([key, event]);
          return call.call(this, event);
        };
      }
    });
  });
  await h.enter("Audio Tester");
  console.log("ok   entered single-player");
  await V("renderMin", 8);
  await waitBeat("questStinger", "start", { questId: "q_bell" });
  await waitBeat("questStinger", "discovery");
  console.log("ok   the real quest book starts The Bell Rang and a new place produces discovery");

  await V("teleport", 6, 24, "over");
  await V("setLevel", 5);
  await V("press", "steed");
  assert.ok((await V("steed")).calling, "the whistle starts a mount");
  await waitBeat("steed", "mount");
  await page.waitForFunction(() => window.__veyr.steed().riding);
  await V("face", 2.6);
  await page.keyboard.down("KeyW");
  try {
    await page.waitForFunction(() => window.__veyr.steed().speed > 3 && window.__veyr.state().z < 22);
    const f = (await V("state")).frameN;
    while (!requests.some((path) => /\/sw_hoof_(soft|hard)_1\.opus$/.test(path))) {
      assert.ok((await V("state")).frameN < f + 120, "riding produces a hoof contact");
      await h.settle(4);
    }
  } finally { await page.keyboard.up("KeyW"); }
  await V("press", "steed");
  await waitBeat("steed", "dismount");
  await page.waitForFunction(() => !window.__veyr.steed().riding);
  console.log("ok   whistle mounted, riding on the ground fetched a hoof take, and whistle dismounted");

  await V("teleport", -22, 35);
  await V("face", 0);
  const water = await length();
  await page.keyboard.down("KeyW");
  try {
    for (const type of ["enter", "wade", "exit"]) await waitBeat("water", type, undefined, water);
  } finally { await page.keyboard.up("KeyW"); }
  console.log("ok   walking across the creek produced entry, wading contacts and exit");

  const recall = await length();
  await V("press", "bag");
  await page.getByRole("button", { name: "Backpack", exact: true }).waitFor({ state: "visible" });
  assert.ok(await h.click("^Backpack$"));
  await page.getByRole("button", { name: "Home Stone · Recall", exact: true }).waitFor({ state: "visible", timeout: 45000 });
  assert.equal(await h.click("^Home Stone · Recall$"), true, "the enabled Home Stone button is visible");
  await waitBeat("realm", "waystone", undefined, recall);
  await page.waitForFunction(() => window.__veyr.state().mode === "play" && Math.abs(window.__veyr.state().x - 16) < 1);
  console.log("ok   Home Stone recall invoked the waystone event after accepted travel");

  await V("wield", "wpn_iron_axe");
  await V("teleport", 0, 163.5);
  await V("loadZone", "castle");
  const portal = await length();
  await V("interact");
  await waitBeat("realm", "depart", undefined, portal);
  await waitBeat("realm", "arrive", undefined, portal);
  assert.equal((await V("state")).zone, "castle");
  console.log("ok   interacting with the castle door produced departure and arrival");

  await V("teleport", 0, 30, "over");
  const wolf = (await V("zoneMobs", "over")).find((m) => m.alive && m.k === "wolf");
  assert.ok(wolf, "the overworld has a nearby melee target");
  await V("teleport", wolf.x + 1.8, wolf.z);
  const here = (await V("mobs")).find((m) => m.k === "wolf" && Math.hypot(m.x - wolf.x, m.z - wolf.z) < 6);
  assert.ok(here);
  await V("aim", here.x, here.z);
  const attack = await length();
  await page.evaluate(() => {
    window.__veyr.wield("wpn_iron_axe");
    window.__veyr.press("attackDown");
    window.__veyr.press("attackUp");
  });
  await waitBeat("weaponHit", "swing", { weapon: "axe" }, attack);
  await page.waitForFunction((from) => window.gameAudioTrace.slice(from).some(([key, beat]) =>
    key === "weaponHit" && beat.weapon === "axe" && ["hit", "crit"].includes(beat.type) && beat.surface === "flesh"), attack, { timeout: 90000 });
  console.log("ok   equipped axe swing and confirmed flesh impact came from a real attack on a wolf");

  await page.evaluate(() => {
    const caption = document.createElement("pre");
    caption.textContent = window.gameAudioTrace.slice(-12).map(([hook, event]) =>
      `${hook}: ${event.weapon ?? event.questId ?? event.placeId ?? ""} ${event.type}`).join("\n");
    caption.style.cssText = "position:absolute;z-index:10000;top:3em;left:1em;background:#172021;color:white;padding:0.7em;margin:0;font:13px monospace";
    document.body.appendChild(caption);
  });
  await page.screenshot({ path: join(out, "audio-hooks-gameplay.png") });
  assert.deepEqual(h.errors, []);
  console.log("ok   no page or console errors; no direct Audio hook calls");
} catch (error) {
  console.error("gameplay state:", await page.evaluate(() => ({
    state: window.__veyr?.state(), steed: window.__veyr?.steed(), progress: window.__veyr?.progress(),
    trace: window.gameAudioTrace?.slice(-14),
  })).catch(() => null), h.errors, requests);
  throw error;
} finally {
  await h.browser.close();
}
