// Steed check (single player): refused below its level, called at it, faster than running, thrown by a blow,
// refused indoors, and cheap to draw. Screenshots of the rider at the given size.
// node scripts/steed.mjs --url http://127.0.0.1:4173/ --out ./shots --tag steed [--w 1280 --h 720] [--touch 1]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open, OX } from "./lib/harness.mjs";
const url = arg("url", "http://127.0.0.1:4173/"), out = arg("out", "./shots"), tag = arg("tag", "steed");
const W = +arg("w", 1280), H = +arg("h", 720), touch = arg("touch", "0") === "1";
mkdirSync(out, { recursive: true });
const { browser, page, V, settle, enter, errors } = await open({ url, width: W, height: H, quality: arg("quality", "low"), touch });
const fails = [];
const check = (ok, what) => { console.log((ok ? "ok   " : "FAIL ") + what); if (!ok) fails.push(what); };
const walk = async (frames, shift) => {
  const s0 = await V("state");
  await V("face", 0);
  if (shift) await page.keyboard.down("ShiftLeft");
  await page.keyboard.down("KeyW");
  await settle(frames);
  await page.keyboard.up("KeyW");
  if (shift) await page.keyboard.up("ShiftLeft");
  const s1 = await V("state");
  return Math.hypot(s1.x - s0.x, s1.z - s0.z) / ((s1.time - s0.time) || 1);
};
try {
  await enter("Rider");
  await V("god", false);
  // wake from the cold open in the clearing, then stand on the open meadow south of it
  await V("teleport", 0, 40, "over");
  for (let i = 0; i < 300; i++) { const s = await V("state"); if (s.hp > 50 && s.mode === "play" && Math.abs(s.z - 40) > 5) break; await page.waitForTimeout(200); }
  await V("setHour", 11);
  await V("teleport", 6, 24, "over");
  await settle(10);
  await V("press", "steed");
  await settle(30);
  check(!(await V("steed")).riding, "level 1: no steed answers");
  await V("setLevel", 5);
  await settle(4);
  if (touch) check(await page.locator(".vm-steed").count() === 1, "touch button shown at level 5");
  const run = await walk(60, true);
  await V("press", "steed");
  await settle(5);
  check((await V("steed")).calling, "whistle: the steed is coming");
  for (let i = 0; i < 60 && !(await V("steed")).ready; i++) await settle(5);
  await settle(40);
  const st = await V("steed");
  check(st.riding && st.ready, "in the saddle");
  await V("face", 2.6);
  await settle(20);
  await page.screenshot({ path: join(out, `${tag}-${W}x${H}-mounted.png`) });
  const gallop = await walk(60, true);
  console.log("speed afoot (run)", run.toFixed(2), "m/s; galloping", gallop.toFixed(2), "m/s");
  check(gallop > run * 1.4, "a gallop is much faster than a run");
  const perf = await V("perf");
  console.log("perf while riding", JSON.stringify(perf));
  await V("face", 1.2);
  await page.keyboard.down("KeyW"); await page.keyboard.down("ShiftLeft");
  await settle(12);
  await page.screenshot({ path: join(out, `${tag}-${W}x${H}-gallop.png`) });
  await page.keyboard.up("KeyW"); await page.keyboard.up("ShiftLeft");
  await V("steed", "throw");
  await settle(4);
  check(!(await V("steed")).riding, "a blow throws the rider");
  await settle(80);
  await V("press", "steed"); await settle(60);
  check((await V("steed")).riding, "called again once the fight cools");
  await V("press", "attackDown"); await V("press", "attackUp"); await settle(4);
  check(!(await V("steed")).riding, "a swing gets you down first");
  await V("loadZone", "castle"); await page.waitForTimeout(300);
  await V("teleport", OX.castle, 40, "castle"); await settle(10);
  await V("press", "steed"); await settle(60);
  check(!(await V("steed")).riding, "indoors: refused");
} catch (e) { errors.push("harness: " + e.message); }
await browser.close();
const real = errors.filter((e) => !/favicon|realm|supabase|Failed to load resource/i.test(e));
console.log(JSON.stringify({ fails, errors: real }));
process.exit(fails.length || real.length ? 1 : 0);
