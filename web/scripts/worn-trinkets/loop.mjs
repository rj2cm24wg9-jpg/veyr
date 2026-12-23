// The red collar's reward, played on the local realm by one real client: Boe falls to the player's own blows and Smacko
// is won, the collar goes home to Elspeth, she gives his bell, it is worn from the bag, shows on the belt, swings, and is
// still there after a reload. Then the three jewels. Needs seam.mjs --write first. Set up, not played: the road to Boe.
//   npm run mp:build && node scripts/worn-trinkets/loop.mjs <folder>
//   PHONE=1  QUALITY=low|medium|high  BEFORE=1 (seam left out: pictures only)  FROM=bell (skips the fight and Elspeth)
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until as wait } from "../mp/driver.mjs";

const out = process.argv[2] ?? "/tmp/trinkets", quality = process.env.QUALITY ?? "low", before = process.env.BEFORE === "1", fromBell = process.env.FROM === "bell";
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s`, ...a);
const until = async (fn, o) => { const r = await wait(fn, o); return r.ok ? r.value : false; };
const stack = await startStack({ realmPort: 8791, webPort: 4178 });
stack.url += "&bench=1"; // labels every pass, so a count is a whole frame
const browser = await launch(), counts = {};
let failed = false;
try {
  const p = await newPlayer({ browser, stack, players: [], renderEvery: 30, size: process.env.PHONE ? [844, 390] : [1280, 720] }, "Warden");
  const has = async (what, test, timeout = 30000) => { assert.ok(await until(test, { timeout, every: 250 }), what); log("ok", what); };
  const tap = (sel) => p.page.evaluate((q) => { const b = document.querySelector(q); b?.click(); return !!b; }, sel);
  const bag = async () => (await p.character()).items;
  const drawn = async (name) => (await p.V("heavy", 9000)).filter((m) => m.name === name).length;
  const shot = async (name, hour = 11) => {
    await p.V("renderMin", 1);
    const f = (await p.state()).frameN;
    await until(async () => { await p.V("setHour", hour); return (await p.state()).frameN > f + 4; }, { timeout: 90000, every: 200 });
    await p.page.screenshot({ path: join(out, name + ".png"), timeout: 120000 });
    const s = await p.V("perfSample");
    counts[name] = s.passes?.main ?? { calls: s.calls, tris: s.tris };
    log("shot", name, JSON.stringify(counts[name]));
    await p.V("renderMin", 30);
  };
  const wear = async (name, def) => {
    await p.V("press", "bag");
    await has(`${name} is in the bag`, () => tap(`.vm-item[aria-label*="${name}"]`));
    await p.page.waitForTimeout(400);
    if (def === "trk_hound_bell") await shot("3-bag");
    await has(`${name} is put on`, async () => { await tap(`button[aria-label="Equip ${name}"]`); return (await bag()).some((i) => i.def === def && i.equipped); });
    await p.V("press", "close");
    if (!before && def.startsWith("trk_")) await has(`${name} shows on the hero`, async () => (await drawn("worn:" + def)) === 1);
  };
  await p.page.evaluate((q) => localStorage.setItem("veyrmarch.quality", q), quality);
  await stack.dev("story", { char: p.char, done: ["q_bell", "q_wolves", "q_cookie", "q_gate"], at: { q_collar: fromBell || before ? 4 : 3 }, xp: 6000 });
  await stack.dev("give", { char: p.char, def: "wpn_iron_sword", n: 1, equip: true });
  if (fromBell || before) for (const def of ["wpn_smacko", "trk_hound_bell"]) await stack.dev("give", { char: p.char, def, n: 1, equip: def === "wpn_smacko" });
  await p.page.reload();
  await p.enter();
  await p.V("god", true);

  if (!fromBell && !before) {
    await p.teleport("kennel", 0, 104);
    await has("Boe wakes", async () => { const b = await p.V("bossState", "boe"); return b && !["dormant", "intro"].includes(b.st); }, 60000);
    await has("Boe falls to the player's own blows", async () => {
      const b = await p.V("bossState", "boe");
      if (b.st === "dying" || b.st === "dead") return true;
      const s = await p.state();
      if (Math.hypot(b.x - s.x, b.z - s.z) > 2.4) await p.V("teleport", b.x + Math.sin(b.yaw) * 1.7, b.z + Math.cos(b.yaw) * 1.7, "kennel");
      await p.V("aim", b.x, b.z);
      await p.V("heal");
      await p.V("swing", true);
      return false;
    }, 300000);
    await has("Smacko and the red collar are won", async () => { const d = (await bag()).map((i) => i.def); return d.includes("wpn_smacko") && d.includes("key_red_collar"); }, 60000);
    await p.teleport("kingdom", 0, 0);
    const e = await p.V("npc", "elspeth");
    await p.V("teleport", e.x + 1.2, e.z + 0.8, "kingdom");
    await stack.dev("place", { char: p.char, x: e.x + 1.2, z: e.z + 0.8, zone: "kingdom" });
    await p.V("beat");
    await has("Elspeth takes the collar and gives his bell", async () => {
      if ((await p.state()).mode === "talk") await p.V("press", "talk");
      else { const a = await p.V("npc", "elspeth"); await p.V("aim", a.x, a.z); await p.V("interact"); }
      const d = (await bag()).map((i) => i.def);
      return d.includes("trk_hound_bell") && !d.includes("key_red_collar");
    }, 90000);
    await until(async () => { if ((await p.state()).mode !== "talk") return true; await p.V("press", "talk"); return false; }, { timeout: 30000, every: 150 });
    await wear("Smacko", "wpn_smacko");
  }
  if (!before) await has("Smacko is drawn in its own look", async () => (await p.V("heavy", 9000)).some((m) => /^smacko/.test(m.name)));

  // pictures on Hearthfen's road, clear of the trees
  const sera = await p.V("npc", "sera");
  await p.teleport("over", sera.x + 3.4, sera.z + 4.6);
  const to = Math.atan2(-3.4, -4.6) + 2.4;
  await p.V("camDistance", 2.4);
  await p.V("face", to, 0.08, to + 0.5);
  await shot("1-no-trinket");
  await wear("Elspeth's Hound Bell", "trk_hound_bell");
  await p.V("face", to, 0.08, to + 0.5);
  await shot("4-bell-behind");
  await p.V("face", to, 0.06, to + Math.PI - 0.7);
  await shot("5-bell-front");
  if (!before && quality === "low") { // above Low the scenery is still arriving between these two pictures
    const same = counts["1-no-trinket"].calls === counts["4-bell-behind"].calls;
    log(same ? "ok" : "NOTE", `draws without a trinket ${counts["1-no-trinket"].calls}, with one ${counts["4-bell-behind"].calls}`);
  }
  await tap(".vm-eye");
  await p.V("face", to, 0.02, to);
  await shot("6-smacko-first-person");
  await tap(".vm-eye");

  await p.page.reload();
  await p.enter();
  if (!before) await has("after a reload the bell is still on the belt", async () => (await drawn("worn:trk_hound_bell")) === 1);
  await p.V("camDistance", 1.7);
  for (const [n, name, def] of [[7, "Sapphire Amulet", "trk_home_sapphire_amulet"], [8, "Ruby Amulet", "trk_home_ruby_amulet"], [9, "Amethyst Ring", "trk_home_amethyst_ring"]]) {
    if (before && n !== 7) continue;
    await stack.dev("give", { char: p.char, def, n: 1 });
    await p.page.reload();
    await p.enter();
    await p.V("camDistance", 1.7);
    await wear(name, def);
    await p.V("face", to, 0.02, to + Math.PI - 0.3);
    await shot(`${n}-${def.slice(9)}`);
    if (n === 9) { await tap(".vm-eye"); await p.V("face", to, 0.02, to); await shot("10-ring-first-person"); }
  }
  assert.deepEqual(p.errors.filter((e) => !/favicon|Failed to load resource/.test(e)), [], "no browser errors");
  log("PASS");
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  writeFileSync(join(out, "counts.json"), JSON.stringify(counts, null, 1));
  await browser.close();
  await stack.stop();
}
process.exit(failed ? 1 : 0);
