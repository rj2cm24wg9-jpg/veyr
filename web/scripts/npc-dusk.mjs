// Hearthfen's evening in the real village: somebody is at the lanterns as they catch, everyone gets home, and pictures of it.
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
  if (process.argv.includes("--roster")) console.log("lamps", JSON.stringify(await h.V("lampsLit")));
  await pin(before ? 18.8 : 17.9);
  await look(2, -13, 4, -4);
  if (!before) {
    await page.evaluate(() => window.__until(18.5));
    // a second of the evening per frame, as the lanterns come on: who is at each one, and a picture of the first
    const caught = [];
    let was = new Set((await h.V("lampsLit")).map(String)), taken = false;
    for (let i = 0; i < 75; i++) {
      const s = await page.evaluate(() => new Promise((ok) => {
        window.__pass(1);
        requestAnimationFrame(() => requestAnimationFrame(() => ok({ hour: window.__pin, lit: window.__veyr.lampsLit().map(String), who: window.__veyr.villagers().filter((v) => v.clip === "light") })));
      }));
      for (const l of s.lit) if (!was.has(l)) {
        const [x, z] = l.split(",").map(Number), by = s.who.find((v) => Math.hypot(v.x - x, v.z - z) < 1.6);
        caught.push(`${x.toFixed(1)},${z.toFixed(1)}@${s.hour.toFixed(3)} by ${by?.id ?? "-"}`);
        if (by && !taken && caught.length > 1) {
          taken = true;
          // from the side, on open ground, near enough to see the reach
          const [px, pz] = await page.evaluate(([x, z, vx, vz]) => {
            const a = Math.atan2(vx - x, vz - z), V = window.__veyr;
            for (const k of [1.3, -1.3, 0.8, -0.8, 1.8, -1.8]) {
              const at = (r) => [vx + Math.sin(a + k) * r, vz + Math.cos(a + k) * r];
              if ([2, 3, 4, 5, 6, 7, 8].every((r) => !V.solid(...at(r)))) return at(3.2);
            }
            return [vx + Math.sin(a) * 3, vz + Math.cos(a) * 3];
          }, [x, z, by.x, by.z]);
          await look(px, pz, by.x, by.z, 1);
          await shot("lighting");
        }
      }
      was = new Set(s.lit);
    }
    console.log("caught", caught.join(" | "));
    check(caught.filter((c) => !c.endsWith("by -")).length >= 4, "somebody is reaching up at lanterns as they catch");
    check(taken, "pictured");
  } else await shot("lighting");
  await look(-1, -14, 2.5, 2, 2);
  if (!before) await page.evaluate(() => window.__until(19.4));
  else await pin(19.4);
  await h.settle(4);
  await shot("green");
  if (!before) {
    console.log("19.4h", (await h.V("villagers")).map((v) => `${v.id}:${v.day}`).join(" "));
    await h.V("teleport", 60, 0);
    const late = await page.evaluate(() => { window.__until(20.95); return window.__veyr.villagers().filter((v) => v.day !== "in"); });
    check(!late.length, "everybody home before night " + JSON.stringify(late));
    await pin(6.3);
    const v = await page.evaluate(() => { window.__pass(110); return window.__veyr.villagers(); });
    check(v.every((q) => q.day === "out"), "everybody back at work in the morning " + v.map((q) => `${q.id}:${q.x.toFixed(1)},${q.z.toFixed(1)}:${q.clip}`).join(" "));
  }
  console.log("counts", JSON.stringify(await h.V("perf")));
  check(h.errors.length === 0, "no page errors " + h.errors.slice(0, 3).join(" | "));
} finally { await h.browser.close(); }
process.exit(failed ? 1 : 0);
