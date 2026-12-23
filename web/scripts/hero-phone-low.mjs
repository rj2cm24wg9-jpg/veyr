// CHAR-WARRIOR-01: Aldric on a phone at Low quality, seen from the front, both sides and the back.
// node scripts/hero-phone-low.mjs --url http://127.0.0.1:4173/ --out /tmp/hero-phone     (serve the build first)
import { mkdirSync } from "node:fs";
import { arg, open, tap } from "./lib/harness.mjs";

const out = arg("out", "/tmp/hero-phone"); mkdirSync(out, { recursive: true });
const url = arg("url", "http://127.0.0.1:4173/");
const h = await open({ url, width: 844, height: 390, dpr: 2, touch: true, quality: "low" });
const { page, V, settle } = h;
let failed = 0;
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) failed++; };
try {
  await page.goto(url);
  await page.waitForSelector(".vm-title");
  await tap(page, /^Single Player/); await tap(page, /^New Character/);
  await page.waitForSelector(".vm-heroes");
  await page.evaluate(() => document.querySelectorAll(".vm-hero-roster button")[0].click());
  await page.fill(".vm-heroes input", "Aldric");
  await tap(page, /^Create$/);
  await page.waitForSelector(".vm-select");
  await tap(page, /^Play$/);
  const playing = () => page.evaluate(() => window.__veyr?.state?.().mode === "play").catch(() => false);
  for (let i = 0; i < 200 && !(await playing()); i++) { await h.click("^(Continue|Play|New World|Create)"); await page.waitForTimeout(1000); }
  check(await playing(), "Aldric enters the world");
  const plate = page.waitForResponse((r) => /shared_hero_warrior_plate\.glb/.test(r.url()) && r.ok(), { timeout: 120000 }).then(() => true, () => false);
  await V("god", true);
  const AT = [1.5, -12];   // open path south of the well
  // wield is local to this client: the realm's own copy of the character can replace it, so gear and place are proved at every shot
  const GEAR = ["arm_steel_chest", "wpn_home_silver_sword", "arm_steel_kite"];
  // the Block button is dim unless a shield is equipped
  const shieldOn = () => page.evaluate(() => { const b = document.querySelector(".vm-block"); return !!b && !b.classList.contains("is-dim"); });
  const worn = async () => { const { items, x, z } = await V("state"); return Math.hypot(x - AT[0], z - AT[1]) < 2 && GEAR.every((g) => items.some((i) => i.startsWith(g + ":"))) && await shieldOn(); };
  let lost = 0;
  const wear = async () => { await V("teleport", ...AT); for (const id of GEAR) await V("wield", id); await settle(20); await page.waitForTimeout(2500); await settle(10); };
  await wear();
  check(await plate, "the plate body loads");
  check((await page.evaluate(() => localStorage.getItem("veyrmarch.quality"))) === "low", "quality is Low");
  await V("camDistance", 2.6);
  for (const [name, turn] of [["front", Math.PI], ["right", Math.PI / 2], ["left", -Math.PI / 2], ["back", 0]]) {
    for (let i = 0; i < 4 && !(await worn()); i++) { lost++; await wear(); }
    await V("face", turn, 0.1, 0); await settle(20);
    await page.screenshot({ path: `${out}/phone-low-${name}.png` });
    check(await worn(), `${name}: the steel chest, sword and shield are still on, in the open, after the shot`);
  }
  console.log("gear replaced by the realm and put on again:", lost);
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} finally { await h.browser.close(); }
process.exit(failed ? 1 : 0);
