// Brightness per time of day, headless. For each hour: wait for fog/exposure/grade to settle, then
// log the live light values and the mean luminance (0-255) of the whole frame, the top third (sky) and the bottom third (ground).
//   node scripts/daynight-numbers.mjs --url http://127.0.0.1:4176/ --out ./daynight.json [--quality low] [--hours 0,5,6.2,...]
import { writeFileSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const out = arg("out", "./daynight.json");
const quality = arg("quality", "low");
const envGain = arg("envGain", "");
const yaws = arg("yaws", "0,1.57,3.14,4.71").split(",").map(Number);
const hours = arg("hours", "0,3,5,5.6,6.2,6.8,7.6,10,12.5,15,17,18.2,19.4,20,20.6,22").split(",").map(Number);
// Software GL runs under 24 fps, where the game lowers its own quality (twice at most). For Medium or High the
// run starts on High, lets both drops happen, then picks the tier in the settings panel, where it stays.
const { page, V, settle, browser, enter, click } = await open({ url, width: 480, height: 270, quality: quality === "low" ? "low" : "high" });
async function pinTier(q) {
  for (let i = 0; i < 120 && (await V("perfSample")).downgrades.length < 2; i++) await page.waitForTimeout(2000);
  await V("press", "pause");
  for (let i = 0; i < 30 && !(await click("^" + q[0].toUpperCase() + q.slice(1) + "$")); i++) await page.waitForTimeout(500);
  await page.waitForTimeout(500);
  if (!(await click("^(Resume|Back to the game|Close)"))) await V("press", "pause");
  await page.waitForFunction(() => window.__veyr.state().mode === "play", null, { timeout: 60000 });
  await settle(4);
  const n = (await V("perfSample")).downgrades.length;
  if (n !== 2) throw new Error(`expected two automatic drops before pinning, saw ${n}`);
}
const rows = [];
try {
  // The solo realm owns the clock and its heartbeat pulls the hour back. Pin it at the start of every
  // animation frame instead, so no frame is ever lit for another hour (test-side only; no game code changes).
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.__pinHour = null;
    window.requestAnimationFrame = (cb) => raf((t) => { if (window.__pinHour !== null && window.__veyr?.setHour) window.__veyr.setHour(window.__pinHour); cb(t); });
  });
  await enter("Day");
  await V("god", true);
  await page.addStyleTag({ content: ".vm-hud,.vm-touch,.vm-toast,.vm-region{opacity:0!important}" });
  if (quality !== "low") await pinTier(quality);
  if (envGain !== "") await page.evaluate((g) => window.__veyr.setEnvGain?.(g), Number(envGain));
  await V("teleport", 3, 42);
  for (const hour of hours) {
    await page.evaluate((h) => { window.__pinHour = h; }, hour);
    // wait for fog, exposure and grade to ease in
    let prev = null;
    let sunRef = null;
    for (let i = 0; i < 80; i++) {
      await V("face", yaws[0], 0.25);
      await settle(1);
      const l = await V("lights");
      const key = [l.exp, l.fog].map((x) => x.toFixed(3)).join();
      sunRef = l.sun;
      if (key === prev && i > 6) break;
      prev = key;
    }
    const per = [];
    let lights = null;
    let kept = null;
    for (const yaw of yaws) {
      // keep a frame only if the clock was not pulled back around it: the light read just after pinning
      // must match the reads either side of the screenshot (up to 12 tries)
      let buf;
      for (let k = 0; k < 12; k++) {
        await V("face", yaw, 0.25);
        await settle(2);
        const pinned = await V("lights");
        buf = await page.screenshot();
        lights = await V("lights");
        if (Math.abs(pinned.sun - sunRef) < 0.02 && Math.abs(pinned.sun - lights.sun) < 0.02 && Math.abs(pinned.exp - lights.exp) < 0.02) break;
        lights = null;
      }
      if (!lights) { console.log(JSON.stringify({ hour, yaw, skipped: "clock never held" })); continue; }
      const lum = await page.evaluate(async (b64) => {
        const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
        const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
        const g = c.getContext("2d"); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data;
        const band = (y0, y1) => { let s = 0, n = 0; for (let y = Math.floor(c.height * y0); y < Math.floor(c.height * y1); y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4; s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; } return +(s / n).toFixed(1); };
        return { all: band(0, 1), sky: band(0, 0.33), ground: band(0.67, 1) };
      }, buf.toString("base64"));
      per.push({ yaw, lum });
      kept = lights;
    }
    if (!per.length) continue;
    // a third drop cannot happen (the game allows two), so the picked tier is still in force here
    if ((await V("perfSample")).downgrades.length !== (quality === "low" ? 0 : 2)) throw new Error("unexpected quality change at hour " + hour);
    const avg = (k) => +(per.reduce((s, p) => s + p.lum[k], 0) / per.length).toFixed(1);
    const lum = { all: avg("all"), sky: avg("sky"), ground: avg("ground"), n: per.length, spread: +(Math.max(...per.map((p) => p.lum.all)) - Math.min(...per.map((p) => p.lum.all))).toFixed(1) };
    const row = { hour, lum, sun: +kept.sun.toFixed(2), hemi: +kept.hemi.toFixed(2), exp: +kept.exp.toFixed(3), fog: +kept.fog.toFixed(4), fogC: kept.fogC, env: kept.env, envI: kept.envI == null ? null : +kept.envI.toFixed(3), skyMean: kept.skyMean == null ? null : +kept.skyMean.toFixed(4), hdrMean: kept.hdrMean == null ? null : +kept.hdrMean.toFixed(4), progs: (await V("perf")).progs };
    rows.push(row);
    console.log(JSON.stringify(row));
  }
} finally {
  writeFileSync(out, JSON.stringify(rows, null, 2));
  await browser.close();
}
