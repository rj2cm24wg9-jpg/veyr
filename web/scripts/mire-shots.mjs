// Mire views at several hours plus the live light values, for judging fog and exposure.
//   node scripts/mire-shots.mjs --url http://127.0.0.1:4174/ --out ./shots --tag now [--quality high] [--w 844 --h 390]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4174/");
const out = arg("out", "./shots");
const tag = arg("tag", "now");
const quality = arg("quality", "high");
const width = +arg("w", 844), height = +arg("h", 390);
const views = (arg("views", "")).split(",").filter(Boolean);
mkdirSync(out, { recursive: true });
const { page, V, settle, browser, enter, view } = await open({ url, width, height, quality, touch: true });
const res = {};
try {
  await enter("Mire");
  await V("god", true);
  await V("setLevel", 13);
  await page.addStyleTag({ content: ".vm-hud,.vm-touch,.vm-toast,.vm-region{opacity:0!important}" });
  const VIEWS = [["bank", 78, 76, 2.35, 12], ["bank-am", 78, 76, 2.35, 8], ["bank-dusk", 78, 76, 2.35, 18.5], ["bank-night", 78, 76, 2.35, 23], ["cause", 0, 40, 0, 12]];
  for (const [name, x, z, yaw, hour] of VIEWS) {
    if (views.length && !views.includes(name)) continue;
    await view("mire", x, z, yaw, hour);
    await settle(30);
    const lights = await V("lights");
    const buf = await page.screenshot({ path: join(out, `${tag}-${name}.png`), timeout: 180000 });
    res[name] = lights;
    console.log(name, JSON.stringify(lights));
  }
} finally {
  writeFileSync(join(out, `${tag}-mire.json`), JSON.stringify(res, null, 2));
  await browser.close();
}
