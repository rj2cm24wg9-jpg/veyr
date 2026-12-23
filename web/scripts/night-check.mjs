// NIGHT-01: the night director and its creatures in the real game.
//   node scripts/night-check.mjs --url http://127.0.0.1:4173/ --out /tmp/night
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/night");
mkdirSync(out, { recursive: true });
// ?bench=1 exposes spawnTest (it does not freeze time without ?freeze=1)
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: 1280, height: 720, quality: "low", query: "?bench=1" });
let failed = 0;
const check = (ok, what) => {
  console.log((ok ? "ok   " : "FAIL ") + what);
  if (!ok) failed++;
};
const wait = async (fn, n = 40) => {
  for (let i = 0; i < n; i++) {
    const v = await fn();
    if (v) return v;
    await h.settle(4);
  }
  return null;
};
try {
  await h.enter("Nightwatch");
  await h.V("god", true);
  // The solo realm owns the clock and its 5 s heartbeat pulls the hour back. Pin it at the start of every
  // animation frame (as daynight-numbers.mjs does); test-side only.
  await h.page.evaluate(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.__pinHour = null;
    window.requestAnimationFrame = (cb) => raf((t) => { if (window.__pinHour !== null) window.__veyr.setHour(window.__pinHour); cb(t); });
  });
  const pin = (hr) => h.page.evaluate((x) => { window.__pinHour = x; }, hr);
  // ---- noon in Hearthfen: the bear (an "always" slot) wakes, nothing of the night does
  await pin(12);
  await h.V("teleport", 150 - 40, 150, "over");
  const day = await wait(async () => {
    const n = await h.V("night");
    return n.length ? n : null;
  });
  console.log("noon:", JSON.stringify(day));
  check(!!day && day.some((m) => m.kind === "bear"), "at noon the sleeping bear stands in the high wood");
  check(!!day && day.every((m) => m.kind === "bear"), "at noon nothing of the night stands");
  // ---- midnight near the glade: the warg and the dead wake, within budget, none beside the player
  await pin(23);
  await h.V("teleport", 70, 95, "over");
  const night = await wait(async () => {
    const n = await h.V("night");
    return n.some((m) => m.kind !== "bear") ? n : null;
  });
  await h.settle(30);
  const n2 = await h.V("night");
  console.log("midnight:", JSON.stringify(n2));
  check(!!night, "night foes wake at midnight");
  check(n2.filter((m) => m.alive).length <= 8, `no more than eight night foes (${n2.length})`);
  await h.page.screenshot({ path: `${out}/midnight.png` });
  // close to the graves (and the haunt dressing around them): the dead are there to be seen
  await h.V("teleport", 72, 108, "over");
  await h.settle(40);
  await h.page.screenshot({ path: `${out}/midnight_graves.png` });
  // ---- dawn: idle night foes are put to rest
  await h.V("teleport", -100, 0, "over");
  await pin(8);
  const rested = await wait(async () => {
    const n = await h.V("night");
    return n.every((m) => m.kind === "bear") ? n : null;
  });
  check(!!rested, `at dawn, away from them, the night's foes are gone (${JSON.stringify(await h.V("night"))})`);
  // ---- the mine at noon is dangerous anyway
  // teleport takes world coordinates: the mine's local x is offset by its ZONES ox (17000, data/zones.ts)
  const MINE_OX = 17000;
  await h.V("loadZone", "mine");
  await h.V("teleport", MINE_OX + 0, 4, "mine");
  const mine = await wait(async () => {
    const n = (await h.V("night")).filter((m) => m.key.startsWith("nt_mn_"));
    return n.length ? n : null;
  });
  console.log("mine:", JSON.stringify(mine));
  check(!!mine && mine.length > 0, "the mine has its own cave creatures at noon");
  check((await h.V("night")).every((m) => m.key.startsWith("nt_mn_")), "nothing of the overworld follows into the mine");
  // ---- every new creature in front of the camera, with its model
  await pin(12);
  await h.V("teleport", 3, 42, "over");
  await h.settle(10);
  for (const kind of ["spider", "broodmother", "warg", "gravewolf", "bear", "bat", "ooze", "skel_archer", "wraith"]) {
    await h.V("spawnTest", kind, 2);
    await h.settle(40);
    // standing is not enough: a model that fails to load leaves the stand-in body behind
    const dressed = await wait(async () => (await h.V("mobs")).some((m) => m.k === kind && m.body), 30);
    check(!!dressed, `${kind} wears its own model`);
    await h.page.screenshot({ path: `${out}/kind_${kind}.png` });
    const ms = await h.V("mobs");
    check(ms.some((m) => m.k === kind), `${kind} stands and lives (${ms.filter((m) => m.k === kind).length})`);
  }
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} finally {
  await h.browser.close();
}
process.exit(failed ? 1 : 0);
