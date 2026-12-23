// The Grave King's Soulbreaker Pickaxe and the Crownbreaker Axe, played on the local realm by two real clients: he falls to the
// Warden's own blows, the pick is won and taken in hand, Holt's smithy makes the axe out of the marrow he left, both are seen in
// third and first person, mid-blow and on the back; a reload keeps the axe, and a friend looks. Needs seam.mjs --write first.
//   npm run mp:build && node scripts/king-arms/loop.mjs <folder>
//   GIVEN=1 (no fight: the king's prizes put in the bag)  HANDS=1 (friends' hands mended: a friend must see it)  PHONE=1  QUALITY=low|medium|high  BEFORE=1 (seam left out: pictures only)
// Set up, not played: the way to the king and the smithy, a strong sword for the fight, black iron and grave dust for the axe.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until as wait } from "../mp/driver.mjs";

const out = process.argv[2] ?? "/tmp/king-arms", quality = process.env.QUALITY ?? "low", before = process.env.BEFORE === "1", given = before || process.env.GIVEN === "1";
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s`, ...a);
const until = async (fn, o) => { const r = await wait(fn, o); return r.ok ? r.value : false; };
const port = Number(process.env.PORT ?? 8811);
const stack = await startStack({ realmPort: port, webPort: port + 100 });
stack.url += "&bench=1"; // labels every pass, so a count is a whole frame
const browser = await launch(), counts = {}, session = { browser, stack, players: [], renderEvery: 30, size: process.env.PHONE ? [844, 390] : [1280, 720] };
const LOOK = { soulbreaker: /^soulbreaker/, crownbreaker: /^crownbreaker/ };
let failed = false;
try {
  const p = await newPlayer(session, "Warden");
  const has = async (what, test, timeout = 30000) => { assert.ok(await until(test, { timeout, every: 250 }), what); log("ok", what); };
  const tap = (q, sel) => q.page.evaluate((x) => { const b = document.querySelector(x); b?.click(); return !!b; }, sel);
  const bag = async () => (await p.character()).items;
  const drawn = async (q, look) => (await q.V("heavy", 9000)).filter((m) => LOOK[look].test(m.name)).length;
  const shot = async (name, q = p, hour = 11) => {
    await q.V("renderMin", 1);
    const f = (await q.state()).frameN;
    await until(async () => { await q.V("setHour", hour); return (await q.state()).frameN > f + 4; }, { timeout: 90000, every: 200 });
    await q.page.screenshot({ path: join(out, name + ".png"), timeout: 120000 });
    const s = await q.V("perfSample");
    counts[name] = s.passes?.main ?? { calls: s.calls, tris: s.tris };
    log("shot", name, JSON.stringify(counts[name]));
    await q.V("renderMin", 30);
  };
  const wear = async (name, def, look) => {
    await has(`${name} is in the bag`, async () => {
      if (await tap(p, `.vm-item[aria-label*="${name}"]`)) return true;
      await p.clearModals(); // the reward card may still be up
      if ((await p.state()).mode === "play") await p.V("press", "bag");
      return false;
    });
    await p.page.waitForTimeout(400);
    await shot(look + "-1-bag");
    await has(`${name} is put on`, async () => { await tap(p, `button[aria-label="Equip ${name}"]`); return (await bag()).some((i) => i.def === def && i.equipped); });
    await p.V("press", "close");
    if (!before) await has(`${name} is in the hero's hand in its own look`, async () => (await drawn(p, look)) > 0);
  };
  await p.page.evaluate((q) => localStorage.setItem("veyrmarch.quality", q), quality);
  await stack.dev("story", { char: p.char, done: ["q_bell", "q_wolves", "q_cookie", "q_gate"], at: {}, xp: 9000 });
  await stack.dev("give", { char: p.char, def: "wpn_finlay_longsword", n: 1, equip: true });
  await p.page.reload();
  await p.enter();
  await p.V("god", true);

  const meet = async (id, zone, z) => {
    await p.teleport(zone, 0, z - 5);
    await until(() => p.V("bossState", id), { timeout: 20000 });
    await until(async () => { const b = await p.V("bossState", id); return !["dormant", "intro"].includes(b.st); }, { timeout: 60000 });
  };
  /** The hero with it, on Hearthfen's road, clear of the trees. */
  const views = async (look) => {
    const sera = await p.V("npc", "sera");
    await p.teleport("over", sera.x + 3.4, sera.z + 4.6);
    const to = Math.atan2(-3.4, -4.6) + 2.4;
    await p.V("camDistance", 2.1);
    await p.V("face", to, 0.04, to + Math.PI + 0.9);
    await shot(look + "-2-front");
    await tap(p, ".vm-eye");
    await p.V("face", to, 0.02, to);
    await shot(look + "-3-first-person");
    await tap(p, ".vm-eye");
    await p.V("face", to, 0.08, to + 0.55);
    await shot(look + "-4-behind");
    // caught mid-blow, from the side
    await p.V("face", to, 0.06, to - Math.PI / 2);
    await p.V("renderMin", 1);
    await p.V("swing", false);
    const at = (await p.state()).frameN;
    await until(async () => (await p.state()).frameN >= at + 3, { timeout: 20000, every: 20 });
    await p.page.screenshot({ path: join(out, look + "-5-blow.png"), timeout: 120000 });
    await p.V("renderMin", 30);
    return to;
  };

  if (given) {
    for (const def of ["wpn_soulbreaker_pick", "mat_king_marrow"]) await stack.dev("give", { char: p.char, def, n: 1 });
  } else {
    await meet("grave_king", "citadel", 112);
    await has("the Grave King falls to the player's own blows", async () => {
      const b = await p.V("bossState", "grave_king");
      if (!b || b.st === "dying" || b.st === "dead") return true;
      const s = await p.state();
      if (Math.hypot(b.x - s.x, b.z - s.z) > 2.4) await p.V("teleport", b.x + Math.sin(b.yaw) * 1.7, b.z + Math.cos(b.yaw) * 1.7, "citadel");
      await p.V("aim", b.x, b.z);
      await p.V("heal");
      await p.V("swing", true);
      return false;
    }, 420000);
    await has("the reward card is up", async () => (await p.state()).mode === "reward", 60000);
    await shot("soulbreaker-0-reward");
    await p.clearModals();
    await has("the pick and the marrow are won", async () => { const b = (await bag()).map((i) => i.def); return b.includes("wpn_soulbreaker_pick") && b.includes("mat_king_marrow"); });
  }
  await stack.dev("give", { char: p.char, def: "mat_black_iron", n: 3 });
  await stack.dev("give", { char: p.char, def: "mat_grave_dust", n: 2 });
  await p.page.reload();
  await p.enter();
  await p.V("god", true);
  await wear("Soulbreaker Pickaxe", "wpn_soulbreaker_pick", "soulbreaker");
  await views("soulbreaker");

  await p.teleport("kingdom", -16, 17.5);
  await has("Holt's smithy makes the Crownbreaker Axe of the king's marrow", async () => {
    if ((await bag()).some((i) => i.def === "wpn_crownbreaker_axe")) return true;
    if ((await p.state()).mode !== "bag") { await p.clearModals(); await p.V("press", "bag"); return false; }
    await p.page.evaluate(() => {
      const row = [...document.querySelectorAll(".vm-craft")].find((r) => r.innerText.includes("Crownbreaker Axe")), make = row?.querySelector("button.primary");
      if (make) { if (!make.disabled) make.click(); } else if (row) row.querySelector("button")?.click();
      else [...document.querySelectorAll("button")].find((b) => /^Craft$/i.test(b.innerText.trim()))?.click();
    });
    await p.page.waitForTimeout(600);
    return false;
  }, 60000);
  await shot("crownbreaker-1-smithy");
  await p.V("press", "close");
  await has("the marrow is used up", async () => !(await bag()).some((i) => i.def === "mat_king_marrow"));
  await has("the axe goes straight to the hero's hand", async () => (await bag()).some((i) => i.def === "wpn_crownbreaker_axe" && i.equipped));
  if (!before) await has("in its own look", async () => (await drawn(p, "crownbreaker")) > 0);
  const to = await views("crownbreaker");
  if (!before) {
    await p.page.reload();
    await p.enter();
    await has("after a reload it is still in hand", async () => (await drawn(p, "crownbreaker")) > 0);
  }
  // the friend's own screen
  const f = await newPlayer(session, "Bel", { code: p.code });
  if (quality !== "low") { await f.page.evaluate((q) => localStorage.setItem("veyrmarch.quality", q), quality); await f.page.reload(); await f.enter(); }
  const s = await p.state();
  await f.teleport("over", s.x + Math.sin(to + 0.6) * 1.9, s.z + Math.cos(to + 0.6) * 1.9);
  await p.V("face", to, 0, to);
  const sees = await until(async () => (await drawn(f, "crownbreaker")) > 0, { timeout: 20000 });
  // main leaves every friend's hands empty, whatever the weapon; claude/remote-gear-complete mends that.
  // HANDS=1 says it is in, and then this must hold
  if (process.env.HANDS && !before) assert.ok(sees, "the friend sees the axe in the Warden's hand");
  log(sees ? "ok" : "NOTE", `the friend ${sees ? "sees the axe in the Warden's hand" : "sees empty hands"}`);
  await tap(f, ".vm-eye");
  await f.V("face", to + 0.6 + Math.PI, 0.1, to + 0.6 + Math.PI);
  await shot("crownbreaker-6-friend-sees", f);
  assert.deepEqual(f.errors.filter((e) => !/favicon|Failed to load resource/.test(e)), [], "no errors for the friend");
  await f.ctx.close();
  assert.deepEqual(p.errors.filter((e) => !/favicon|Failed to load resource/.test(e)), [], "no browser errors");
  log("PASS");
} catch (e) {
  failed = true;
  console.error(e);
  const q = session.players[0];
  console.error("mode", (await q?.state().catch(() => null))?.mode, "items", (await q?.character().catch(() => null))?.items?.map((i) => i.def + (i.equipped ? "*" : "")).join(" "));
  await q?.page.screenshot({ path: join(out, "failed.png") }).catch(() => {});
} finally {
  writeFileSync(join(out, "counts.json"), JSON.stringify(counts, null, 1));
  await browser.close();
  await stack.stop();
}
process.exit(failed ? 1 : 0);
