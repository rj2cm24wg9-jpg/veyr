// Looks up into the open sky at a few hours and yaws (sun in and out of frame) and saves screenshots plus mean brightness.
//   node scripts/sky-shots.mjs --url http://127.0.0.1:5173/ --out ./shots --tag before [--quality high]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:5173/");
const out = arg("out", "./shots");
const tag = arg("tag", "now");
const quality = arg("quality", "high");
mkdirSync(out, { recursive: true });
const { page, V, settle, browser, enter } = await open({ url, width: 640, height: 360, quality });
const stats = {};
try {
  await enter("Sky");
  await V("god", true);
  await page.addStyleTag({ content: ".vm-hud,.vm-touch,.vm-toast,.vm-region{opacity:0!important}" });
  await V("teleport", 3, 42);
  for (const hour of [12, 17.5]) {
    for (const yaw of [0, 0.79, 1.57, 2.36, 3.14, 3.93, 4.71, 5.5]) {
      await V("setHour", hour);
      await V("face", yaw, -0.55);
      await settle(4);
      await V("face", yaw, -0.55);
      await settle(1);
      const name = `${tag}-h${hour}-y${yaw}`;
      const buf = await page.screenshot({ path: join(out, name + ".png"), timeout: 180000 });
      const lum = await page.evaluate(async (b64) => {
        const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
        const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
        const g = c.getContext("2d"); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0, w = 0;
        for (let i = 0; i < d.length; i += 4) { const l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]); s += l; if (l > 250) w++; }
        return { mean: +(s / (d.length / 4)).toFixed(1), white: +(w / (d.length / 4)).toFixed(3) };
      }, buf.toString("base64"));
      stats[name] = lum;
      console.log(name, JSON.stringify(lum));
    }
  }
} finally {
  writeFileSync(join(out, `${tag}-stats.json`), JSON.stringify(stats, null, 2));
  await browser.close();
}
