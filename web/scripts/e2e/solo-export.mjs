// E2E-02: a single-player save written by the game's own "Save to file", for the fixtures test.
//   node scripts/e2e/solo-export.mjs [--url http://127.0.0.1:4173/] [--out server/fixtures/e2e/solo]
// The character is new, has opened the mill cache and stands at (1.5, -16) in the Overworld.
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "../lib/harness.mjs";

const out = arg("out", "server/fixtures/e2e/solo");
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: 960, height: 540, quality: "low" });
const { V, page } = h;
try {
  await h.enter("Fixture");
  await V("god", true);
  const cache = (await V("finds")).find((f) => f.id === "c_over_mill");
  await V("teleport", cache.at.x + 1.2, cache.at.z + 1.2, "over");
  await h.settle(6);
  await V("interact");
  await page.waitForFunction(() => window.__veyr.finds().find((f) => f.id === "c_over_mill").got, null, { timeout: 60000 });
  await V("teleport", 1.5, -16, "over");
  if (!(await V("soloPlace"))) throw new Error("position was not written");
  await h.settle(6);
  const bag = (await V("state")).items;
  await page.reload();
  await page.waitForSelector(".vm-title");
  await h.click("^Single Player");
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Save to file"), null, { timeout: 120000 });
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 120000 }), h.click("^Save to file$")]);
  await dl.saveAs(join(out, "01-mill-cache.veyrsave"));
  const sha = execSync("git rev-parse --short HEAD").toString().trim();
  writeFileSync(join(out, "01-mill-cache.json"), JSON.stringify({ commit: sha, name: "Fixture", x: 1.5, z: -16, zone: "over", cache: "c_over_mill", bag }, null, 1) + "\n");
  console.log("wrote", join(out, "01-mill-cache.veyrsave"));
} finally {
  await h.browser.close();
}
