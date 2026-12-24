// Draws the hall:  node scripts/people/hall.mjs job.json out-prefix [--port 5180]     job: {"tier":"high","shots":[{"name":"a","who":"isolde","zoom":0,"free":[0.3,0,1,1],"w":1440,"h":900,"worn":["arm_steel_head"]}]}
// Needs the dev server:  npx vite --host 127.0.0.1 --port 5180 --strictPort
import { readFileSync } from "node:fs";
const [file, out] = process.argv.slice(2), at = process.argv.indexOf("--port"), port = at > 0 ? process.argv[at + 1] : 5180, job = JSON.parse(readFileSync(file, "utf8"));
const pw = await import(process.env.PLAYWRIGHT || "playwright");
const browser = await pw.chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.setDefaultTimeout(240000);
page.on("pageerror", (e) => console.log("page error:", e.message.slice(0, 400)));
page.on("console", (m) => m.type() === "error" && console.log("console:", m.text().slice(0, 400)));
await page.goto(`http://127.0.0.1:${port}/scripts/people/hall.html`);
await page.waitForFunction(() => document.title === "ready");
await page.evaluate((t) => window.hall.open(t), job.tier ?? "high");
for (const [i, s] of job.shots.entries()) {
  const info = await page.evaluate((x) => window.hall.shot(x), s), path = `${out}_${s.name ?? i}.jpg`;
  await page.locator("canvas").screenshot({ path, type: "jpeg", quality: 90 });
  console.log(path, JSON.stringify(info));
}
console.log("after closing", JSON.stringify(await page.evaluate(() => window.hall.close())));
await browser.close();
