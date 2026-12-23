// Hearthfen's evening in the real village: everyone gets home, every lantern is lit by hand, and pictures of it.
//   node scripts/npc-dusk.mjs --url http://127.0.0.1:4173/ --out /tmp/dusk --tag after --quality low --phone
//   --before: only the pictures, for a build without the evening routine
// Software WebGL: pictures and counts only, never a frame rate.
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "./lib/harness.mjs";

const out = arg("out", "/tmp/dusk"), tag = arg("tag", "now"), quality = arg("quality", "low"), url = arg("url", "http://127.0.0.1:4173/");
const phone = process.argv.includes("--phone"), before = process.argv.includes("--before");
mkdirSync(out, { recursive: true });
const h = await open({ url, ...(phone ? { width: 844, height: 390, dpr: 2, touch: true } : { width: 1280, height: 720 }), quality, seed: 7 });
const { page } = h;
// the realm puts the clock right on every heartbeat: hold the hour we want instead, before each frame
await page.addInitScript(() => {
  const raf = window.requestAnimationFrame.bind(window);
  window.__pin = null;
  window.requestAnimationFrame = (cb) => raf((t) => { if (window.__pin !== null) window.__veyr?.setHour?.(window.__pin); cb(t); });
  window.__pass = (sec) => { window.__veyr.setHour(window.__pin); window.__veyr.villagePass(sec); window.__pin = window.__veyr.weather().hour; };
  window.__until = (hour) => { while (window.__pin < hour) window.__pass(0.5); };
});
const pin = (hour) => page.evaluate((v) => { window.__pin = v; window.__veyr.setHour(v); }, hour);
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
async function enterOnce(name) {
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await tap(page, /^Single Player/);
  const did = new Set();
  for (let i = 0; i < 300; i++) {
    await page.waitForTimeout(600);
    const [mode, labels] = await page.evaluate(() => [window.__veyr.state().mode, [...document.querySelectorAll("button")].map((b) => b.textContent.trim())]);
    if (mode === "play") return h.settle(4);
    const press = async (key, re) => { if (!did.has(key)) { did.add(key); await tap(page, re); } };
    if (await page.$(".vm-creator:not(.vm-select) input")) {
      if (!did.has("made")) await page.fill(".vm-creator:not(.vm-select) input", name);
      await press("made", /^(Create|Wake in Hearthfen)$/);
    } else if (labels.includes("Create")) await press("world", /^Create$/);
    else if (labels.includes("Continue")) await press("continue", /^Continue$/);
    else if (labels.includes("New World")) await press("newworld", /^New World$/);
    else if (labels.includes("Play")) await press("play", /^Play$/);
    else if (labels.includes("New Character")) await press("newchar", /^New Character$/);
  }
  throw new Error("never reached play");
}
const shot = async (name) => { await page.screenshot({ path: `${out}/${tag}-${phone ? "phone" : "desk"}-${quality}-${name}.png` }); };
const look = (x, z, lx, lz, settleFrames = 5) => h.view("over", x, z, Math.atan2(lx - x, lz - z), undefined, { settleFrames });
try {
  await enterOnce("Watcher");
  await pin(18.45);
  await look(-1, -14, 2.5, 2);
  if (!before) {
    await page.evaluate(() => window.__pass(20));
    const s = await h.V("villageLights");
    check(Object.keys(s).filter((k) => k.startsWith("lamp:")).length === 8, "eight lanterns found");
    check(Object.values(s).every((k) => k === 0), "all dark before anybody has been round " + JSON.stringify(s));
    const at = await page.evaluate(() => { for (let i = 0; i < 600; i++) { window.__pass(0.25); const v = window.__veyr.villagers().find((p) => p.clip === "light"); if (v) return { ...v, hour: window.__pin }; } return null; });
    check(!!at, "somebody lights a lantern: " + JSON.stringify(at));
    if (at) await look(at.x + 3.2, at.z - 3.2, at.x, at.z, 2);
    await page.evaluate(() => window.__pass(1.6));
    await h.settle(2);
  } else { await pin(19.05); await look(4, -20, 2.4, -16); }
  await shot("lighting");
  await look(-1, -14, 2.5, 2);
  if (!before) await page.evaluate(() => window.__until(19.45));
  else await pin(19.45);
  await h.settle(4);
  await shot("green");
  console.log("counts", JSON.stringify(await h.V("perf")));
  if (!before) {
    console.log("19.45h", JSON.stringify(await h.V("villageLights")), (await h.V("villagers")).map((v) => `${v.id}:${v.day}`).join(" "));
    await h.V("teleport", 60, 0);
    const l = await page.evaluate(() => { window.__until(20.38); return window.__veyr.villageLights(); });
    check(Object.entries(l).every(([k, v]) => !k.startsWith("lamp:") || v === 1), "every lantern lit by hand by 20:23 " + JSON.stringify(l));
    const late = await page.evaluate(() => { window.__until(20.95); return window.__veyr.villagers().filter((v) => v.day !== "in"); });
    check(!late.length, "everybody home before night " + JSON.stringify(late));
    await pin(6.3);
    const v = await page.evaluate(() => { window.__pass(110); return window.__veyr.villagers(); });
    check(v.every((q) => q.day === "out"), "everybody back at work in the morning " + v.map((q) => `${q.id}:${q.x.toFixed(1)},${q.z.toFixed(1)}:${q.clip}`).join(" "));
  }
  check(h.errors.length === 0, "no page errors " + h.errors.slice(0, 3).join(" | "));
} finally { await h.browser.close(); }
process.exit(failed ? 1 : 0);
