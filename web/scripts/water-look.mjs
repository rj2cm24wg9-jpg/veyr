// WATER-01: stills and draw counts of Hearthfen's creek and river, on the game's held clock so two builds show the same moment.
//   node scripts/water-look.mjs --url http://127.0.0.1:4173/ --out /tmp/water --tag before [--quality low] [--phone] [--views creek,river]
import { mkdirSync, writeFileSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "/tmp/water"), tag = arg("tag", "now"), quality = arg("quality", "low"), only = arg("views", "");
const phone = process.argv.includes("--phone");
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"), width: phone ? 844 : +arg("w", 1280), height: phone ? 390 : +arg("h", 720), dpr: +arg("dpr", 1),
  quality, touch: phone, query: "?fixed=1&seed=1&hold=1", seed: 1,
});
const { page, V } = h;
const log = { quality, phone, stats: {}, errors: h.errors };
const step = async (n) => {
  await V("renderMin", 100000);
  if (n > 1) await V("step", n - 1);
  await V("renderMin", 1);
  await V("step", 1);
};
// [name, x, z, yaw (0 faces +z), pitch, hour, camera distance]
const VIEWS = [
  ["creek", 9, 40, 0.75, 0.3, 17.2, 4.5], ["bridge", 3, 36, 0.15, 0.42, 10, 5], ["river", 71, 16, 0.9, 0.3, 17.2, 5],
  ["span", 82, 0, 0.1, 0.35, 11, 5], ["wade", 24, 48.4, 1.4, 0.45, 12, 4.5], ["night", 9, 40, 0.75, 0.3, 22.5, 4.5],
  ["leap", 24, 45, 0.15, 0.42, 12, 2.5], ["rain", 24, 48.4, 1.4, 0.45, 12, 4.5],
];
let feeding = true;
try {
  // the clock is held, so somebody has to turn it while the menus are clicked through: one step at a time, none queued
  const feed = (async () => { while (feeding) { await page.evaluate(() => { window.__veyr?.step?.(2); }).catch(() => {}); await page.waitForTimeout(80).catch(() => {}); } })();
  await h.enter("Look");
  console.error("in play", Math.round(performance.now() / 1000) + "s");
  await page.evaluate(() => { window.__hour = 12; setInterval(() => window.__veyr.setHour(window.__hour), 8); });
  await page.waitForTimeout(2000);
  feeding = false;
  await feed;
  await page.waitForTimeout(500);
  await V("setWeather", arg("weather", "zone"));
  await V("god", true);
  await page.addStyleTag({ content: ".vm-toast,.vm-region,.vm-place,.vm-hint,.vm-tutor,.vm-tip{opacity:0!important}" });
  for (const [name, x, z, yaw, pitch, hour, cam] of VIEWS) {
    if (only && !only.split(",").includes(name)) continue;
    await page.evaluate((v) => { window.__hour = v; }, hour);
    if (name === "rain") await V("setWeather", "rain");
    await V("teleport", x, z, "over");
    await V("face", yaw, pitch);
    await V("camDistance", cam);
    await step(+arg("frames", 60));
    await page.evaluate(() => { for (const e of document.querySelectorAll("div,span,b")) if (e.childElementCount === 0 && /^hint$/i.test(e.textContent.trim())) e.parentElement.style.opacity = "0"; });
    // the solo world may put a fresh character back at its bedroll once: go again
    for (let k = 0; k < 3; k++) {
      const s = await V("state");
      if (Math.hypot(s.x - x, s.z - z) < 2) break;
      await V("teleport", x, z, "over");
      await V("face", yaw, pitch);
      await step(60);
    }
    // stand on the bank by a trout's lie and wait for it to be out of the water (a build without them just takes the still)
    if (name === "leap") {
      const by = (await V("river").catch(() => null))?.at.find((f) => !f.fly);
      if (by) {
        await V("teleport", by.x - 2.6, by.z - 4.4, "over");
        for (let k = 0; k < 400; k++) {
          await V("renderMin", 100000);
          await V("step", 6);
          if ((await V("river")).at.some((f) => f.up && Math.hypot(f.x - by.x, f.z - by.z) < 3)) break;
        }
        await step(8);
      }
    }
    const p = `${out}/${tag}-${phone ? "phone-" : ""}${quality}-${name}.png`;
    await page.screenshot({ path: p });
    log.stats[name] = { ...(await V("perf")), drawn: await V("breakdown"), life: await V("river").catch(() => null) };
    console.error(name, Math.round(performance.now() / 1000) + "s");
  }
} catch (e) { console.error(e.message); log.errors.push("look: " + e.message); }
feeding = false;
writeFileSync(`${out}/${tag}-${phone ? "phone-" : ""}${quality}.json`, JSON.stringify(log, null, 1));
console.log(JSON.stringify(log));
await h.browser.close();
process.exit(log.errors.length ? 1 : 0);
