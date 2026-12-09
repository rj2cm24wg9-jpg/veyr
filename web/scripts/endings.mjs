// CP-02: both ending screens, reached through the test hook, at two sizes.
//   node scripts/endings.mjs [--url http://127.0.0.1:4173/] [--out dir]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const WANT = { finlay: /TO BE CONTINUED[\s\S]*Finlay kneels/, graveking: /THE GRAVE KING HAS FALLEN[\s\S]*The salt road waits\./ };
let bad = 0;
for (const [width, height] of [[844, 390], [1280, 720]]) {
  const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width, height, quality: "low" });
  try {
    await h.enter("Ender");
    for (const which of ["finlay", "graveking"]) {
      await h.V("ending", which);
      await h.page.waitForSelector(".vm-panel.ending");
      const text = await h.page.locator(".vm-panel.ending").innerText();
      const ok = WANT[which].test(text) && (which === "finlay" || !/Finlay|CONTINUED|Wasteland/.test(text));
      console.log(`${ok ? "ok  " : "FAIL"} ${which} ending at ${width}x${height}`);
      if (!ok) bad = 1;
      if (out) await h.page.screenshot({ path: join(out, `ending-${which}-${width}x${height}.png`) });
    }
  } finally {
    await h.browser.close();
  }
}
process.exit(bad);
