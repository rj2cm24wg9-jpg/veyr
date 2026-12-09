// Visual evidence capture for the graphics audit (HEADLESS SwiftShader: colours and look only, never performance).
// node capture.mjs --url http://127.0.0.1:4173/ --out DIR --quality high --w 1280 --h 720 --set full|phone
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
process.env.PLAYWRIGHT ||= "/tmp/vis/pw-shim.mjs";
const { open, OX } = await import("/tmp/vm_main/web/scripts/lib/harness.mjs");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };
const url = arg("url", "http://127.0.0.1:4173/"), out = arg("out", "/tmp/vis/out"), q = arg("quality", "high");
const W = +arg("w", 1280), H = +arg("h", 720), set = arg("set", "full");
mkdirSync(out, { recursive: true });
// [name, zone, x, z, yaw, hour]
const FULL = [
  ["01-hearthfen-square", "over", 1.5, -16, 3.3, 10], ["02-hearthfen-street", "over", -6, -2, 0.6, 15.5], ["03-smithy-npc", "over", 6, 2, 1.7, 11],
  ["04-hero-closeup", "over", 1.5, -20, Math.PI, 10], ["05-creek-water", "over", 3, 42, 0.2, 9], ["06-forest-edge", "over", -4, 72, 0.1, 13],
  ["07-deep-forest", "over", -30, 100, 0.8, 16], ["08-castle-approach", "over", 2, 138, 0, 17.5], ["09-dusk-village", "over", 0, -10, 2.6, 19.6],
  ["10-night-village", "over", -2, -4, 2.2, 22.5], ["11-castle-hall-interior", "castle", 0, 40, 0, 12], ["12-cookie-arena", "castle", 0, 86, 0, 12],
  ["13-harrenvale-market", "kingdom", 0, 0, 0.5, 15], ["14-kingsroad", "kingdom", 0, -120, 0, 11], ["15-blackwood", "hunt", -28, -70, 0.4, 14],
  ["16-hunt-deep", "hunt", 10, 40, 1.2, 17], ["17-kennels-interior", "kennel", 0, 40, 0, 20], ["18-mire-drear", "mire", -36, 50, 0.4, 14],
  ["19-mire-water", "mire", 0, 0, 0.4, 14], ["20-keep-court", "keep", 0, 40, 0, 12], ["21-wasteland", "waste", 0, 0, 0.3, 13],
  ["22-waste-camp", "waste", -26, -92, 0.5, 18], ["23-citadel-hall", "citadel", 0, 40, 0, 12],
];
const PHONE = [["01-hearthfen-square", "over", 1.5, -16, 3.3, 10], ["06-forest-edge", "over", -4, 72, 0.1, 13], ["13-harrenvale-market", "kingdom", 0, 0, 0.5, 15], ["21-wasteland", "waste", 0, 0, 0.3, 13]];
const views = set === "phone" ? PHONE : FULL;
const t0 = Date.now();
const { browser, page, V, enter, view, errors } = await open({ url, width: W, height: H, quality: q, seed: 1 });
const stats = {};
const shot = async (name) => { await page.screenshot({ path: join(out, `${name}.png`), timeout: 300000 }); };
try {
  await page.goto(url); await page.waitForSelector(".vm-title", { timeout: 240000 });
  await page.waitForTimeout(2500); await shot("00-title");
  await enter("Audit");
  await shot("00b-first-hud");
  await V("god", true);
  for (const [name, zone, x, z, yaw, hour] of views) {
    try {
      await view(zone, x, z, yaw, hour);
      await page.waitForTimeout(1500);
      await shot(name);
      try { stats[name] = await V("perf"); } catch (e) { stats[name] = { err: String(e).slice(0, 80) }; }
      console.log(((Date.now() - t0) / 1000) | 0, "s", name, JSON.stringify(stats[name]).slice(0, 160));
    } catch (e) { console.log("FAILED", name, String(e).slice(0, 200)); stats[name] = { failed: String(e).slice(0, 200) }; }
  }
  if (set === "full") {
    for (const [zone, id, z] of [["castle", "cookie", 86], ["kennel", "boe", 116], ["keep", "finlay", 124], ["citadel", "grave_king", 112]]) {
      try {
        await V("loadZone", zone); await page.waitForTimeout(400);
        await V("teleport", OX[zone], z - 9, zone); await V("face", 0);
        for (let i = 0; i < 300; i++) { const b = await V("bossState", id).catch(() => null); if (b?.st && b.st !== "idle" && b.st !== "sleep") break; await page.waitForTimeout(150); }
        await page.waitForTimeout(2500); await shot(`30-boss-${id}-intro`);
        await page.waitForTimeout(7000); await shot(`31-boss-${id}-fight`);
        console.log("boss", id, JSON.stringify(await V("bossState", id).catch(() => null)).slice(0, 160));
      } catch (e) { console.log("FAILED boss", id, String(e).slice(0, 200)); }
    }
  }
} finally {
  writeFileSync(join(out, "stats.json"), JSON.stringify({ quality: q, viewport: [W, H], label: "HEADLESS (SwiftShader) - counts and look only", stats, errors: errors.slice(0, 20) }, null, 1));
  await browser.close();
}
