// Draws a job on the people stage:  node scripts/people/stage.mjs job.json out.jpg [--port 5180]
// Needs the dev server:  npx vite --host 127.0.0.1 --port 5180 --strictPort
import { readFileSync } from "node:fs";
const [job, out] = process.argv.slice(2), at = process.argv.indexOf("--port"), port = at > 0 ? process.argv[at + 1] : 5180;
const pw = await import(process.env.PLAYWRIGHT || "playwright");
const browser = await pw.chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
page.setDefaultTimeout(240000);
page.on("pageerror", (e) => console.log("page error:", e.message.slice(0, 400)));
page.on("console", (m) => m.type() === "error" && console.log("console:", m.text().slice(0, 400)));
await page.goto(`http://127.0.0.1:${port}/scripts/people/stage.html`);
await page.waitForFunction(() => document.title === "ready");
const info = await page.evaluate((j) => window.stage.show(j), JSON.parse(readFileSync(job, "utf8")));
await page.locator("canvas").screenshot({ path: out, type: "jpeg", quality: 90 });
console.log(out, info.map((i) => `${i.calls}/${i.triangles}`).join(" "));
await browser.close();
