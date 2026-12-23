// The ore seams, played in Single Player: strike copper until it breaks, see the ore leap out and be paid, watch the
// heap sprout, have it return and strike it again, all in Lanternvein; then a loose rock above ground. HEADLESS: counts are counts, never frame rate.
//   node scripts/seam-strikes.mjs --url http://127.0.0.1:5173/ --out shots [--phone] [--dpr 2] [--before] [--film] [--ores] [--loop] [--tub [--deep] [--eyes]]
// --phone also reloads the page on a half-mined seam. --film takes four strikes, the break, the sweep and the return at true speed: the whole game steps 1/60 s a frame, a picture every other frame (seam-*.mp4, needs ffmpeg).
// --ores takes only a blow and the break on coal, iron, grave iron and ruby, side by side.
// --loop films the round: sound a rock, break it, walk where it points, work that one out, and see the first renew (seam-round.mp4 and stills).
// --tub films the spoil tub: two seams broken into a tub three loads full, which is tipped at the near tip and comes back (seam-tub.mp4); with --deep, the same at the deep one (seam-deep-tub.mp4), --eyes in first person.
// --before takes the same views on a build from before this change. Needs a Vite dev server (it arranges a pick).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const phone = process.argv.includes("--phone"), before = process.argv.includes("--before");
const ores = process.argv.includes("--ores");
const looping = process.argv.includes("--loop");
const tubbing = process.argv.includes("--tub"), deep = process.argv.includes("--deep");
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
  window.__virtual = null;
  performance.now = () => window.__hold ?? window.__virtual ?? real();
  // while filming, frames come only when asked for, 1/60 s apart, so everything in the game keeps its true speed
  const raf = requestAnimationFrame.bind(window);
  let queue = [];
  window.requestAnimationFrame = (f) => (window.__virtual === null ? raf((t) => (window.__virtual === null ? f(t) : queue.push(f))) : queue.push(f));
  window.__tick = (n) => { for (; n > 0; n--) { window.__virtual += 1000 / 60; const now = queue; queue = []; for (const f of now) f(window.__virtual); } };
  window.__roll = (on) => { window.__virtual = on ? real() : null; if (!on) { const now = queue; queue = []; for (const f of now) raf(f); } };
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
/** Films `seconds` of the game; `each` runs before every picture and may act. */
const film = async (name, seconds, each = async () => {}) => {
  await V("renderMin", 1);
  await page.evaluate(() => window.__roll(true));
  await page.waitForTimeout(400); // the last real frame hands over to the queue
  const n = Math.round(seconds * 30);
  for (let i = 0; i < n; i++) {
    if (await each(i / 30)) break;
    await page.evaluate(() => window.__tick(2));
    await page.screenshot({ path: join(out, `film-${name}-${String(i).padStart(4, "0")}.jpg`), type: "jpeg", quality: 90 });
  }
  await page.evaluate(() => window.__roll(false));
  await V("renderMin", 24);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "30", "-i", join(out, `film-${name}-%04d.jpg`), "-pix_fmt", "yuv420p", "-crf", "20", join(out, `seam-${name}.mp4`)]);
  log("filmed", name, n, "pictures");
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
  if (tubbing) {
    // the deep line with --deep: the same round at the bottom of the mine, tipped in sight on a heap one tip high
    const [first, second, beside, was, pick, side, film_, shot_] = deep
      ? ["seam_mine_gold_1", "seam_mine_graveiron_1", "seam_mine_silver_2", { z: 67.4, loads: ["silver", "blackiron", "gold"], heap: ["iron"] }, "wpn_soulbreaker_pick", -1, "deep-tub", "t2-deep"]
      : [id, "seam_mine_stone_1", "seam_mine_copper_1", { z: 9.7, loads: ["stone", "tin", "copper"], heap: [], upper: ["tin"] }, "wpn_stone_pick", -1, "tub", "t1-beside-a-left-wall"];
    const note = () => page.evaluate(() => JSON.parse(localStorage.getItem(`veyrmarch.tub.${localStorage.getItem("veyrmarch.char") ?? "local"}`)));
    // three loads in it already, as a reload would find it
    await V("beat");
    await page.evaluate((was) => localStorage.setItem(`veyrmarch.tub.${localStorage.getItem("veyrmarch.char") ?? "local"}`, JSON.stringify(was)), was);
    await enter("Quarrier");
    await V("god", true);
    await V("renderMin", 24);
    await until(() => window.__veyr.mining().available);
    // the save is a snapshot written behind the game, so a reload this soon can come up from before the pick was given
    const kept = await count(pick);
    log("pick after the reload:", kept);
    if (!kept) await sql("select vm_add_item($1::uuid, $2, 1)", [char, pick]);
    await sql("select vm_equip_def($1::uuid, $2)", [char, pick]);
    await V("refresh");
    await descend();
    const look = async (z) => {
      const st = await V("state");
      const [x, tz] = await page.evaluate(async (z) => { const { berth } = await import("/src/game/world/seam-tub.ts"), { railAt } = await import("/src/game/world/seam-line.ts"); return [17000 + railAt(berth(z)).x, berth(z)]; }, z);
      await V("face", Math.atan2(x - st.x, tz - st.z), 0.3);
    };
    if (process.argv.includes("--eyes")) await page.keyboard.press("v", { delay: 60 });
    // no wolf walks through the picture
    for (let i = 0; i < 40; i++) { const foe = (await V("mobs"))[0]; if (!foe) break; await V("hitMob", foe.k, 9999); await page.waitForTimeout(100); }
    const near = await seam(beside);
    await stand("mine", near, 2.3, 0.4);
    await strike(near.id);
    await page.waitForTimeout(8000); // it rolls up in its own time
    await shot(shot_);
    const a = await seam(first), b = await seam(second);
    await stand("mine", b, 2.2 * side, 0.3);
    while (await strike(b.id) > 1);
    await stand("mine", a, 2.2 * side, 0.3);
    while (await strike(a.id) > 1);
    await page.waitForTimeout(6000);
    let stage = "first", since = 0;
    await film(film_, 32, async (t) => {
      const st = await V("state");
      const go = async (next) => { stage = next; since = t; log(t.toFixed(1) + "s", next, JSON.stringify(await note())); };
      const swing = async () => { if (st.action === "none" && /^Mine /.test((await V("prompt")) ?? "")) await V("interact"); };
      if (stage === "first") { if ((await seam(a.id)).left) await swing(); else { await look(a.z); await go("load"); } }
      else if (stage === "load") { if (t - since > 2.6) {
        // nothing may be waited for while filming: the frames come only when asked for
        await V("teleport", b.x + 2.2 * side, b.z + 0.3, "mine"); await V("face", Math.atan2(-2.2 * side, -0.3), 0.24); await go("second");
      } }
      else if (stage === "second") { if ((await seam(b.id)).left) { if (t - since > 0.8) await swing(); } else { await look(b.z); await go("full"); } }
      else if (stage === "full" && t - since > 3.2) {
        if (deep) { await V("teleport", 16999, 69, "mine"); await V("camDistance", 4); await V("face", Math.atan2(0, 1), 0.3); } // up the line from the tip, as it comes in
        else { await V("teleport", 17007.4, 14.8, "mine"); await V("camDistance", 4); await V("face", Math.atan2(-2.6, 4.6), 0.3); } // the tip from the seam just broken
        await go("away");
      }
      return stage === "away" && t - since > 9;
    });
    assert.equal(stage, "away");
    assert.deepEqual((await note()).loads, [], "it was tipped");
    assert.equal((await note())[deep ? "heap" : "upper"].length, 2, "on the heap");
    assert.deepEqual(errors, []);
    log("PASS");
    await browser.close();
    process.exit(0);
  }
  if (looping) {
    // the seam that answered the last sounding, read from the game's own module
    const answer = () => page.evaluate(async () => {
      const { call } = await import("/src/game/world/seam-rock.ts"), v = call.value;
      return window.__veyr.mining().nodes.find((n) => Math.hypot(n.x - v.x, n.z - v.y) < 0.1) ?? null;
    });
    const nearest = async (from, tier) => {
      const TIER = { stone: 2, copper: 2, tin: 2 };
      return (await V("mining")).nodes.filter((n) => n.id !== from.id && n.left > 0 && TIER[n.ore] <= tier).sort((a, b) => Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z))[0];
    };
    let at = await seam(id), stage = "sound", since = 0, pace = 0;
    const first = at, seen = [];
    const heard = async () => { const said = await answer(); seen.push([said, await nearest(at, 2)]); return said; };
    await film("round", 40, async (t) => {
      const st = await V("state"), left = (await seam(at.id)).left;
      const swing = async () => { if (t > 0.5 && st.action === "none" && /^Mine /.test((await V("prompt")) ?? "")) await V("interact"); };
      const go = (next) => { stage = next; since = t; log(t.toFixed(1) + "s", next, at.id); };
      if (stage === "sound") { if (left === at.hits) await swing(); else go("look"); }
      else if (stage === "look") {
        if (t - since > 1 && !pace) { pace = 1; log("while sounding", JSON.stringify((await V("excavation")).passes.main)); }
        if (t - since > 3.2) { await heard(); go("break"); }
      }
      else if (stage === "break") { if (left > 0) await swing(); else go("gather"); }
      else if (stage === "gather") { if (t - since > 1.6) { at = await heard(); go("walk"); } }
      else if (stage === "walk") {
        const dx = at.x - st.x, dz = at.z - st.z;
        await V("face", Math.atan2(dx, dz), 0.24);
        if (Math.hypot(dx, dz) > 2.3) await page.keyboard.down("KeyW"); else { await page.keyboard.up("KeyW"); go("work"); }
      }
      else if (stage === "work") { if (left > 0) await swing(); else go("done"); }
      return stage === "done" && t - since > 3;
    });
    await page.keyboard.up("KeyW");
    assert.equal(stage, "done", "the round was finished on film");
    await heard();
    assert.equal(seen.length, 3);
    for (const [said, near] of seen) assert.equal(said?.id, near?.id, "each sounding pointed to the nearest seam the pick can break");
    assert.notEqual(at.id, first.id);
    assert.equal((await seam(at.id)).left, 0);
    log("PASS");
    await browser.close();
    process.exit(0);
  }
  if (filming) {
    const paid = await count("mat_copper");
    await film("strikes", 14, async (t) => {
      const { left } = await seam(id), st = await V("state");
      if (left > 0 && t > 0.5 && st.action === "none" && /^Mine /.test((await V("prompt")) ?? "")) await V("interact");
    });
    assert.equal((await seam(id)).left, 0, "broken on film");
    assert.equal(await count("mat_copper"), paid + 3);
    // the seam returns when the realm's clock says so: move this page's clock on, and film the return
    await page.evaluate(() => { window.__later = 151000; });
    await film("return", 2.5);
    assert.equal((await seam(id)).left, 4, "whole again on film");
    assert.deepEqual(errors, []);
    log("PASS");
    await browser.close();
    process.exit(0);
  }
  await shot("1-whole");
  assert.equal(await strike(id), 3);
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
  if (!before && !phone) {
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
    // look the way it points: its nearest neighbour is across the water
    const from = await seam("seam_over_stone_1"), to = await seam("seam_over_stone_0"), me = await V("state");
    await hold(6000);
    await V("face", Math.atan2(to.x - me.x, to.z - me.z), 0.3);
    await settle(3);
    await shot("8c-sounded-over-water");
    await V("face", Math.atan2(from.x - me.x, from.z - me.z), 0.24);
    await settle(3);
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
