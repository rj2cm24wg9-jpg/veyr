// P0-06: title → new solo character → world → a swing that hurts a wolf → open a cache → reload → position and bag restored → offline reload.
// Save-file import + Royal Kennels wake live in smoke-import.mjs (parallel CI job; measured dispatch 50875304850:
// imports alone were 11.5 of smoke's 25.2 min and depend on none of this flow's state).
//   node scripts/smoke.mjs [--url http://127.0.0.1:4173/] [--out dir]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "");
if (out) mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: 960, height: 540, quality: "low" });
const { V, page } = h;
const fails = [];
const check = (ok, what) => { console.log(`${ok ? "ok  " : "FAIL"} ${what}`); if (!ok) fails.push(what); };
const shot = (name) => (out ? page.screenshot({ path: join(out, `smoke-${name}.png`) }) : null);
try {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(arg("url", "http://127.0.0.1:4173/"));
  await page.locator(".vm-title-embers").waitFor();
  const titleStill = () => page.locator(".vm-title-painting").evaluate((el) => getComputedStyle(el).transform === "none");
  check(await titleStill(), "reduced-motion title stays still");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.waitForFunction(() => getComputedStyle(document.querySelector(".vm-title-painting")).transform !== "none");
  check(!(await titleStill()), "title parallax resumes when motion is allowed");

  // LANDSCAPE-01: the "Best played in landscape." note shows only on portrait
  // screens. The iOS Add-to-Home-Screen tip is a separate element that stays
  // visible in any orientation, so these checks target the note's own text.
  const landscapeNote = () => page.locator(".vm-title-foot", { hasText: "Best played in landscape." });
  check((await landscapeNote().count()) === 0, "landscape note hidden on a landscape screen");
  await page.setViewportSize({ width: 540, height: 960 });
  await page.goto(arg("url", "http://127.0.0.1:4173/"));
  await page.locator(".vm-title").waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll(".vm-title-foot")].some((el) => el.textContent.includes("Best played in landscape.")), null, { timeout: 30000 });
  check((await landscapeNote().count()) === 1, "landscape note shown on a portrait screen");
  await page.setViewportSize({ width: 960, height: 540 });
  await page.goto(arg("url", "http://127.0.0.1:4173/"));
  await page.locator(".vm-title").waitFor();
  check((await landscapeNote().count()) === 0, "landscape note hidden again on a landscape screen");

  await h.enter("Smoke");
  check(true, "new solo character reaches the world");
  await V("god", true);

  // a real swing: stand beside the nearest wolf, face it, press attack until its health drops
  await V("teleport", -4, 72, "over");
  await h.settle(4);
  const wolf = () => V("zoneMobs", "over").then((ms) => ms.filter((m) => m.k === "wolf" && m.alive).sort((a, b) => Math.hypot(a.x + 4, a.z - 72) - Math.hypot(b.x + 4, b.z - 72))[0]);
  const w0 = await wolf();
  check(!!w0, "a wolf is alive in the forest edge");
  let hurt = false;
  for (let i = 0; w0 && i < 12 && !hurt; i++) {
    const w = (await V("zoneMobs", "over")).find((m) => m.key === w0.key);
    if (!w || !w.alive || w.hp < w0.hp) { hurt = true; break; }
    await V("teleport", w.x, w.z - 1.3, "over");
    await V("aim", w.x, w.z);
    await V("press", "attackDown");
    await V("press", "attackUp");
    // Same 20-frame budget per swing, but stop waiting once the hit lands:
    // under SwiftShader each frame is seconds, so a full settle(20) after
    // an early hit is pure wall-clock.
    for (let f = 0; f < 10 && !hurt; f++) {
      await h.settle(2);
      const after = (await V("zoneMobs", "over")).find((m) => m.key === w0.key);
      if (!after || !after.alive || after.hp < w0.hp) hurt = true;
    }
  }
  check(hurt, "a swing damages the wolf");
  await shot("wolf");

  // a server-side bag change: open the mill cache
  const before = (await V("state")).items;
  const cache = (await V("finds")).find((f) => f.id === "c_over_mill");
  await V("teleport", cache.at.x + 1.2, cache.at.z + 1.2, "over");
  await h.settle(6);
  await V("interact");
  await page.waitForFunction(() => window.__veyr.finds().find((f) => f.id === "c_over_mill").got, null, { timeout: 60000 }).catch(() => {});
  // the bag is written by the database, which runs beside the frames (solo-db.worker.ts): wait for it, not for frames
  await page.waitForFunction((b) => JSON.stringify(window.__veyr.state().items) !== b, JSON.stringify(before), { timeout: 60000 }).catch(() => {});
  await h.settle(6);
  const bag = (await V("state")).items;
  check((await V("finds")).find((f) => f.id === "c_over_mill").got, "the mill cache opens");
  check(JSON.stringify(bag) !== JSON.stringify(before), "the cache adds to the bag");

  // save, reload, compare
  await V("teleport", 1.5, -16, "over");
  check(await V("soloPlace"), "position is written to the device's world");
  await page.waitForTimeout(8000);
  await h.enter("Smoke");
  const s = await V("state");
  check(Math.hypot(s.x - 1.5, s.z + 16) < 3, `position restored after reload (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`);
  check(JSON.stringify([...s.items].sort()) === JSON.stringify([...bag].sort()), "bag restored after reload");
  check((await V("finds")).find((f) => f.id === "c_over_mill").got, "opened cache stays open after reload");
  await shot("reloaded");
  // P0-05: with the network gone, the kept page still opens and draws in its own typefaces
  await h.ctx.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForSelector(".vm-wordmark, .vm-mbtn", { timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  const faces = await page.evaluate(() => ["Cinzel", "Alegreya Sans"].map((f) => [...document.fonts].some((x) => x.family.replace(/["']/g, "") === f && x.status === "loaded")));
  check(faces[0] && faces[1], `offline reload draws with Cinzel and Alegreya Sans (${faces.join(", ")})`);
  await shot("offline");
  await h.ctx.setOffline(false);

} catch (e) { fails.push("harness: " + e.message); console.log("FAIL harness: " + e.message); }
const errs = h.errors.filter((e) => !/net::ERR_FAILED|Failed to load resource/.test(e));
check(errs.length === 0, `no page errors${errs.length ? ": " + errs.slice(0, 3).join(" | ") : ""}`);
check(h.blocked.length === 0, `no requests to Google Fonts${h.blocked.length ? ": " + h.blocked[0] : ""}`);
await h.browser.close();
process.exit(fails.length ? 1 : 0);
