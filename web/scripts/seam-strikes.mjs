// The ore seams, played in Single Player: strike copper until it breaks, see the ore leap out and be paid, watch the
// heap sprout, have it return and strike it again, all in Lanternvein; then a loose rock above ground. HEADLESS: counts are counts, never frame rate.
//   node scripts/seam-strikes.mjs --url http://127.0.0.1:5173/ --out shots [--phone] [--dpr 2] [--before] [--film] [--ores]
// --phone also reloads the page on a half-mined seam. --film takes only a blow, the break and the return, a frame every 50 ms of the seam's own time.
// --ores takes only a blow and the break on coal, iron, grave iron and ruby, side by side.
// --before takes the same views on a build from before this change. Needs a Vite dev server (it arranges a pick).
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const phone = process.argv.includes("--phone"), before = process.argv.includes("--before");
const ores = process.argv.includes("--ores");
const filming = process.argv.includes("--film");
const out = arg("out", "seam-shots"), tag = (before ? "before-" : "") + (phone ? "phone-" : "");
mkdirSync(out, { recursive: true });
const { browser, ctx, page, V, settle, enter, errors } = await open({
  url: arg("url", "http://127.0.0.1:5173/"), width: phone ? 844 : 960, height: phone ? 390 : 540, touch: phone, dpr: +arg("dpr", 1), seed: 31,
  query: "?bench=1&weather=zone&tier=low&seed=31",
});
page.setDefaultTimeout(90000);
// the drawing clock can be held, so a moment that lasts half a second can be photographed on a software renderer
await ctx.addInitScript(() => {
  const real = performance.now.bind(performance), date = Date.now.bind(Date);
  window.__real = real; window.__hold = null; window.__later = 0;
  performance.now = () => window.__hold ?? real();
  Date.now = () => date() + window.__later;
});
const t0 = Date.now();
const log = (...a) => console.log(tag || "desk", `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
const until = (fn, a) => page.waitForFunction(fn, a, { polling: 30 });
const hold = (ms) => page.evaluate((ms) => { window.__hold = ms === null ? null : window.__at + ms; }, ms);
const count = async (def) => (await V("state")).items.reduce((n, s) => (s.startsWith(def + ":") ? n + Number(s.split(":")[1]) : n), 0);
const seam = async (id) => (await V("mining")).nodes.find((s) => s.id === id);
const sql = (text, args) => page.evaluate(async ([text, args]) => {
  const { Realm } = await import("/src/net/realm.ts");
  await (await Realm.openSolo()).backend.exec(text, args);
}, [text, args]);
const shot = async (name, hour = 10) => {
  await V("renderMin", 1);
  await page.evaluate((h) => { clearInterval(window.__hour); window.__hour = setInterval(() => window.__veyr.setHour(h), 30); }, hour);
  await settle(3);
  await page.screenshot({ path: join(out, `${tag}${name}.png`), timeout: 120000 });
  await page.evaluate(() => clearInterval(window.__hour));
  const { passes } = await V("excavation").catch(() => ({}));
  await V("renderMin", 24);
  log(name, passes ? JSON.stringify(passes.main) : "");
};
const stand = async (zone, s, dx, dz) => {
  await V("teleport", s.x + dx, s.z + dz, zone);
  await V("face", Math.atan2(-dx, -dz), 0.24);
  await V("camDistance", 5);
  await V("soloPlace");
  await settle(6);
};
const strike = async (id) => {
  const { left } = await seam(id);
  await until(() => window.__veyr.state().action === "none" && /^Mine /.test(window.__veyr.prompt() ?? ""));
  await V("interact");
  await until(([id, left]) => { const ok = window.__veyr.mining().nodes.find((n) => n.id === id).left < left; if (ok) window.__at = window.__real(); return ok; }, [id, left]);
  return (await seam(id)).left;
};
const film = async (name, ms) => {
  await V("renderMin", 1);
  await page.evaluate(() => { clearInterval(window.__hour); window.__hour = setInterval(() => window.__veyr.setHour(10), 30); });
  for (let t = 0; t <= ms; t += 50) {
    await hold(t);
    await settle(2);
    await page.screenshot({ path: join(out, `film-${name}-${String(t).padStart(4, "0")}.jpg`), type: "jpeg", quality: 88, clip: { x: 200, y: 30, width: 520, height: 400 } });
  }
  await page.evaluate(() => clearInterval(window.__hour));
  await V("renderMin", 24);
  await hold(null);
  log("filmed", name);
};
try {
  await enter("Quarrier");
  log("in play");
  await V("god", true);
  await V("renderMin", 24);
  await until(() => window.__veyr.mining().available);
  const { char } = await V("net");
  await sql("select vm_add_item($1::uuid, $2, 1)", [char, "wpn_stone_pick"]);
  await sql("select vm_equip_def($1::uuid, $2)", [char, "wpn_stone_pick"]);
  await V("refresh");
  const wallAt = async (id) => { const w = await seam(id); await stand("mine", w, -Math.sign(w.x - 17004) * 2.6, -1); };
  const descend = async () => { await V("loadZone", "mine"); await V("teleport", 17004, 12, "mine"); await settle(6); };
  await descend();
  if (ores) {
    await sql("select vm_add_item($1::uuid, $2, 1)", [char, "wpn_soulbreaker_pick"]);
    await sql("select vm_equip_def($1::uuid, $2)", [char, "wpn_soulbreaker_pick"]);
    await V("refresh");
    for (const ore of ["coal", "iron", "graveiron", "ruby"]) {
      const it = `seam_mine_${ore}_0`;
      await wallAt(it);
      await strike(it);
      for (const ms of [130, 450]) { await hold(ms); await shot(`ore-${ore}-blow-${ms}`); }
      await hold(null);
      while (await strike(it) > 0);
      await hold(300);
      await shot(`ore-${ore}-break`);
      await hold(null);
      await page.waitForTimeout(1800);
    }
    assert.deepEqual(errors, []);
    log("PASS");
    await browser.close();
    process.exit(0);
  }
  const id = "seam_mine_copper_0";
  // from across the gallery and a little aside, so the seam is not behind the player
  const aside = async () => {
    await hold(null);
    const w = await seam(id), side = Math.sign(w.x - 17004);
    await stand("mine", w, -side * 4.2, -1.2);
    await V("face", Math.atan2(side * 4.2, 1.2) + side * 0.3, 0.2);
    await settle(3);
  };
  await wallAt(id);
  await shot("1-whole");
  assert.equal(await strike(id), 3);
  if (filming) await film("1-blow", 1100);
  await hold(130);
  await shot("2a-blow-lands");
  await hold(220);
  await shot("2-first-blow");
  await hold(null);
  assert.equal(await strike(id), 2);
  if (phone && !before) {
    await page.waitForTimeout(2000);
    await aside();
    await shot("3h-half-mined");
    await V("beat");
    await enter("Quarrier");
    await until(() => window.__veyr.mining().available);
    await V("god", true);
    await V("renderMin", 24);
    await descend();
    await aside();
    assert.equal((await seam(id)).left, 2, "still half mined after the reload");
    await shot("3h-half-mined-after-reload");
    await wallAt(id);
  }
  assert.equal(await strike(id), 1);
  await page.waitForTimeout(2000);
  await shot("3-one-blow-left");
  await aside();
  await shot("3b-wound");
  await wallAt(id);
  const had = await count("mat_copper");
  assert.equal(await strike(id), 0);
  if (filming) await film("2-break", 1800);
  for (const ms of [140, 280, 420]) { await hold(ms); await shot(`4a-break-${ms}`); }
  await hold(800);
  await shot("4-yield");
  assert.equal(await count("mat_copper"), had + 3);
  await aside();
  for (const [name, s] of [["5-spent", 2.8], ["5-sprout-2", 32], ["5-sprout-5", 88], ["5-sprout-8", 146]]) { await hold(s * 1000); await shot(name); }
  await hold(null);
  await wallAt(id);
  await hold(80000);
  await shot("5-sprouting");
  if (!before && !phone && !filming) {
    // 80 seconds on: the realm's row and the note of the break are both moved back, then the page is really reloaded
    await sql("update vm_mine_state set regrow_at = regrow_at - interval '80 seconds' where character_id = $1::uuid", [char]);
    await page.evaluate((id) => {
      const k = "veyrmarch.seams." + localStorage.getItem("veyrmarch.char"), notes = JSON.parse(localStorage.getItem(k));
      notes[id] -= 80000;
      localStorage.setItem(k, JSON.stringify(notes));
    }, id);
    await V("beat");
    await enter("Quarrier");
    await until(() => window.__veyr.mining().available);
    await V("god", true);
    await V("renderMin", 24);
    await descend();
    await wallAt(id);
    assert.equal((await seam(id)).left, 0, "still broken after the reload");
    await shot("5b-after-reload");
  }
  // the realm's own clock is moved on, not the rule: the row falls due, and the client's copy of it with it
  await sql("update vm_mine_state set regrow_at = now() where character_id = $1::uuid", [char]);
  await hold(null);
  await page.evaluate(() => { window.__later = 151000; });
  await until((id) => window.__veyr.mining().nodes.find((n) => n.id === id).left === 4, id);
  await settle(2); // the rock is told on the next frame
  await page.evaluate(() => { window.__at = window.__real(); });
  if (filming) { await film("3-return", 1300); log("PASS"); await browser.close(); process.exit(0); }
  await hold(350);
  await shot("6-returning");
  await hold(620);
  await shot("6a-returning-later");
  await hold(1300);
  await shot("6b-returned");
  await hold(null);
  await page.waitForTimeout(1500);
  assert.equal(await strike(id), 3, "the returned seam can be struck again");
  log("returned and struck again");
  await wallAt("seam_mine_amethyst_0");
  await shot("7-gem-wall");
  if (!phone) {
    await V("loadZone", "over");
    await V("teleport", -9, 43, "over");
    await settle(6);
    await stand("over", await seam("seam_over_stone_1"), 0.7, -2.4);
    assert.equal(await strike("seam_over_stone_1"), 2);
    await page.waitForTimeout(2000);
    await shot("8-loose-rock");
    assert.equal(await strike("seam_over_stone_1"), 1);
    await page.waitForTimeout(2000);
    // the same side, a step to the left of it, with the player clear of the wound
    await V("face", Math.atan2(-0.7, 2.4) - 0.35, 0.2);
    await settle(3);
    await shot("8b-loose-wound");
    await V("face", Math.atan2(-0.7, 2.4), 0.24);
    await settle(3);
    while (await strike("seam_over_stone_1") > 0);
    await hold(88000);
    await shot("9-loose-rock-sprouting");
    await hold(null);
  }
  assert.deepEqual(errors, []);
  log("PASS");
} catch (e) {
  await page.screenshot({ path: join(out, `${tag}fail.png`), timeout: 60000 }).catch(() => {});
  log("FAIL", String(e.stack).slice(0, 700), await V("prompt").catch(() => ""), errors.slice(0, 4));
  process.exitCode = 1;
} finally { await browser.close(); }
