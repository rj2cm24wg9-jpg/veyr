// Quick looks at named spots for art review: node scripts/vq/look.mjs --out dir --tag a --quality medium --views "name:zone:x:z:yaw:hour,..." [--hud 0]
// A view may add ":pitch" (camera pitch) and the script runs `--eval "js"` in the page before each shot (window.__veyr is `v`).
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OX, arg, open } from "../lib/harness.mjs";
const out = arg("out", "./shots"), tag = arg("tag", "now"), quality = arg("quality", "medium");
const W = +arg("w", 960), H = +arg("h", 540);
const views = arg("views", "village:over:1.5:-16:3.3:10").split(",").map((s) => s.split(":"));
const pre = arg("eval", "");
mkdirSync(out, { recursive: true });
const g = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: W, height: H, quality });
const stats = {};
try {
  await g.enter("Look");
  await g.V("god", true);
  if (arg("hud", "0") === "0") await g.page.addStyleTag({ content: ".vm-hud,.vm-touch,.vm-toast,.vm-region,.vm-place,.vm-hint,.vm-banner{opacity:0!important}" });
  for (const [name, zone, x, z, yaw, hour] of views) {
    const ox = OX[zone] ?? 17000;
    await g.V("setHour", +hour);
    await g.V("loadZone", zone);
    await g.page.waitForTimeout(300);
    await g.V("teleport", ox + +x, +z, zone);
    // The device's own world still holds the old spot and pulls the player back to it within a
    // second, so without this the shot was taken from wherever the zone's bounds clamp left them
    // (in the mine: a corner, camera outside the rock). Write the spot, let a pull already in
    // flight land, then place again.
    await g.V("soloPlace");
    await g.page.waitForTimeout(1500);
    await g.V("teleport", ox + +x, +z, zone);
    await g.V("face", +yaw);
    if (pre) await g.page.evaluate((js) => new Function("v", js)(window.__veyr), pre);
    await g.settle(+arg("settle", "12"));
    await g.page.screenshot({ path: join(out, `${tag}-${name}.png`), timeout: 180000 });
    stats[name] = await g.V("perf");
    console.log(name, JSON.stringify(stats[name]));
  }
} catch (e) { g.errors.push("harness: " + e.message); }
writeFileSync(join(out, `${tag}-stats.json`), JSON.stringify({ quality, stats, errors: g.errors }, null, 1));
if (g.errors.length) console.log("errors", g.errors.slice(0, 8));
await g.browser.close();
