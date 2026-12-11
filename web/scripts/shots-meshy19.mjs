// MESHY-19: screenshots of the eight Meshy models in place, at normal gameplay camera angles (player on foot, camera behind).
//   node scripts/shots-meshy19.mjs --out dir [--url http://localhost:5173/] [--only guardian,drums,...]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { OX, arg, open } from "./lib/harness.mjs";

const out = arg("out", "meshy19-shots"), url = arg("url", "http://localhost:5173/"), only = arg("only", "").split(",").filter(Boolean);
mkdirSync(out, { recursive: true });
// [name, zone, player x, z, then the point looked at]
const SHOTS = [
  ["guardian", "over", 2, -13, -6.4, -21.6],
  ["drums_crossbow", "over", 8.5, -1.5, 11.5, 3.2],
  ["hammer", "over", 4, 8.5, 4.7, 15.1],
  ["birch", "over", 0, 14, -14, 34],
  ["boulder", "over", 6, 40, 0, 60],
  ["wolf", "over", 14, 49, 14, 58],
  ["warlord", "over", -43, 88, -43, 96],
];
const h = await open({ url, width: 1280, height: 720, quality: "low", seed: 1, query: "?freeze=1&seed=1" });
console.log("entering"); await h.enter("Shots"); console.log("in play");
await h.V("god", true);
await h.page.addStyleTag({ content: ".vm-hud,.vm-toast,.vm-region,.vm-hint,.vm-touch,.vm-perf,.vm-cluster,.vm-stick,.vm-top,.vm-topright,.vm-banner,.vm-objective{opacity:0!important}" });
for (const [name, zone, px, pz, tx, tz] of SHOTS) {
  if (only.length && !only.includes(name)) continue;
  await h.V("setHour", 11);
  await h.V("loadZone", zone);
  await h.page.evaluate(([x, z, yaw, zone]) => { const g = window.__veyr; g.teleport(x, z, zone); g.face(yaw, 0.18); g.arrive(); }, [OX[zone] + px, pz, Math.atan2(tx - px, tz - pz), zone]);
  await h.page.waitForTimeout(9000); // late model loads
  await h.settle(40);
  await h.page.screenshot({ path: join(out, `${name}.png`) });
  console.log(name, "ok");
}
console.log("errors", JSON.stringify(h.errors.slice(0, 5)));
await h.browser.close();
