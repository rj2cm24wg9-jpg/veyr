// What another player in full gear costs to draw: renderer counts with none, then with one in full steel, sword and shield.
// Counts, not frame rate.   node scripts/remote-gear-cost.mjs --url http://127.0.0.1:4173/ [--quality low|high] [--shot file.png]
import { arg, open } from "./lib/harness.mjs";
import { patientEnter } from "./lib/patient-enter.mjs";
const quality = arg("quality", "low");
const h = await open({ url: "x", width: 844, height: 390, quality });
const { V, page, settle } = h;
let bad = 0;
page.on("requestfailed", (r) => console.log("request failed", r.url().slice(0, 140), r.failure()?.errorText));
try {
  await patientEnter(h, `${arg("url", "http://127.0.0.1:4173/")}?bench=1&fixed=1`, "Fen", 540000);
  await V("god", true);
  await h.view("over", -40, 30, 0, 12);
  await V("camDistance", 1.4);
  await settle(6);
  const count = async () => { await settle(6); const p = (await V("perfSample")).passes; return Object.fromEntries(Object.entries(p).filter(([, v]) => v?.calls).map(([k, v]) => [k, [v.calls, v.triangles ?? v.tris]])); };
  const look = { body: 1, skin: 1, hair: 1, hairColor: 1, coat: 0 };
  const said = {};
  await page.waitForTimeout(6000);
  said["none"] = await count();
  said["none again"] = await count();
  for (const n of [1, 2]) {
    await V("ghost", look, "sssss", "wpn_iron_sword");
    await page.waitForTimeout(6000);
    said[`${n} in full steel, sword and shield`] = await count();
  }
  await V("ghost", look, "-----", "wpn_fists");
  await page.waitForTimeout(6000);
  said["and 1 unarmoured with a shield"] = await count();
  for (const [k, v] of Object.entries(said)) console.log(quality, k, JSON.stringify(v));
  if (arg("shot", "")) await page.screenshot({ path: arg("shot", "") });
  if (h.errors.length) { bad = 1; console.log("errors", h.errors.slice(0, 3)); }
} catch (e) { bad = 1; console.log("FAIL", e?.stack ?? e); } finally { await h.browser.close(); }
console.log(bad ? "FAILED" : "OK");
process.exit(bad);
