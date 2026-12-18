// STEVIE-01 check and screenshots: the bun arch south of Hearthfen, the walk through to Burger Land,
// Stevie waiting on the Griddle, then a single-player fight to the end (his drop, his flag, the save after).
// node scripts/stevie-shots.mjs --url http://127.0.0.1:4173/ --out ../Docs/shots/stevie --quality low
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/"), out = arg("out", "./shots"), quality = arg("quality", "low");
mkdirSync(out, { recursive: true });
const { browser, page, V, settle, enter, view, errors } = await open({ url, quality, width: 1280, height: 720 });
const shot = (n) => page.screenshot({ path: join(out, `stevie-${n}.png`), timeout: 180000 });
const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? "ok   " : "FAIL ") + m); };
try {
  await enter("Stevie Shots");
  await V("god", true);
  await V("setLevel", 12).catch(() => {});
  // 1. the entrance: the bun arch at the end of the south road, seen from the road
  await view("over", 1.5, -40, Math.PI, 12);
  await V("camDistance", 7).catch(() => {});
  await settle(10);
  await shot("1-entrance");
  // step through the arch: the portal takes us to Burger Land
  await V("teleport", 1.5, -46.5, "over");
  await settle(4);
  const t = await V("travel", "over_burger");
  ok(t?.open === true, "the bun arch is open in single player");
  for (let i = 0; i < 300 && (await V("state")).zone !== "burger"; i++) await page.waitForTimeout(200);
  ok((await V("state")).zone === "burger", "the bun arch leads to Burger Land");
  await settle(20);
  await shot("2-arrival");
  // 1b. STEVIE-02: Stevie's Grill Hands on the sauce lane
  const grill = (await V("mobs")).filter((m) => m.k === "grillhand");
  ok(grill.length >= 4, `Grill Hands work the lane (${grill.length}: ${grill.map((m) => `${(m.x - 19000).toFixed(1)},${m.z.toFixed(1)} ${m.hp}hp`).join("; ")})`);
  ok(grill.every((m) => Math.hypot(m.x - 19000, m.z - 72) > 23), "none of them stands in the Griddle");
  if (grill.length) {
    const g0 = grill.sort((p, q) => p.z - q.z)[0];
    await V("teleport", g0.x, g0.z - 6, "burger");
    await V("aim", g0.x, g0.z);
    await settle(30);
    await shot("2b-grillhand");
    const xp0 = (await V("progress").catch(() => null))?.xp;
    let hit = null;
    for (let i = 0; i < 40; i++) { hit = await V("hitMob", "grillhand", 30); if (!hit || !hit.alive) break; await page.waitForTimeout(150); }
    ok(hit && !hit.alive, `a Grill Hand can be cut down (${JSON.stringify(hit)})`);
    // the realm pays experience after it hears of the kill, so give it a moment
    let xp1 = xp0;
    for (let i = 0; i < 50 && xp0 !== undefined && xp1 !== undefined && xp1 <= xp0; i++) { await page.waitForTimeout(200); xp1 = (await V("progress").catch(() => null))?.xp; }
    if (xp0 !== undefined && xp1 !== undefined) ok(xp1 > xp0, `the kill pays experience (${xp0} -> ${xp1})`);
    ok((await V("mobs")).filter((m) => m.k === "grillhand").length === grill.length - 1, "one fewer Grill Hand on the lane");
  }
  // 1c. STEVIE-03: the Griddle stays shut while the lieutenants stand; each pit wakes in order and pays its part of the set
  const dormant = async (id) => (await V("bossState", id))?.st === "dormant";
  for (let i = 0; i < 300 && !(await V("bossState", "pete")); i++) await page.waitForTimeout(200);
  ok(!!(await V("bossState", "gus")) && !!(await V("bossState", "sal")) && !!(await V("bossState", "pete")), "Gus, Sal and Pete are in Burger Land");
  await V("teleport", 19000, 66, "burger");
  await page.waitForTimeout(5000);
  ok(await dormant("stevie"), `Stevie does not wake while his lieutenants stand (${(await V("bossState", "stevie"))?.st})`);
  await V("teleport", 19020, 30, "burger");
  await page.waitForTimeout(4000);
  ok(await dormant("sal"), `Sal does not wake before Gus falls (${(await V("bossState", "sal"))?.st})`);
  const g0 = await V("gate");
  ok(g0 && !g0.ready && !g0.stevie, `the Green Gate is not ready before Stevie (${JSON.stringify(g0)})`);
  const crew = [["gus", -20, 16, ["wpn_grease_sword", "arm_griddle_head", "arm_griddle_hands"]], ["sal", 20, 30, ["arm_griddle_chest", "arm_griddle_legs", "arm_griddle_shield"]], ["pete", -20, 46, ["wpn_charsteel_sword", "arm_griddle_feet"]]];
  for (const [id, x, z, pays] of crew) {
    await V("teleport", 19000 + x, z - 3, "burger");
    let b = null;
    for (let i = 0; i < 300; i++) { b = await V("bossState", id); if (b && b.st !== "dormant") break; await page.waitForTimeout(100); }
    ok(b && b.st !== "dormant", `${id} wakes once the ones before have fallen (${b?.st})`);
    let shotOne = false;
    for (let i = 0; i < 600; i++) {
      b = await V("bossState", id);
      if (!b || b.st === "dead" || b.st === "dying" || b.hp <= 0) break;
      await V("teleport", b.x, b.z - 1.8, "burger");
      await V("aim", b.x, b.z);
      if (!shotOne && id === "gus" && b.st !== "intro") { await settle(6); await shot("2c-gus"); shotOne = true; }
      await V("strike", id, 40);
      await page.waitForTimeout(120);
    }
    ok(!b || b.st === "dead" || b.st === "dying" || b.hp <= 0, `${id} can be beaten (${b?.st} ${Math.round(b?.hp ?? 0)})`);
    let have = [];
    for (let i = 0; i < 80; i++) {
      await page.waitForTimeout(250);
      have = (await V("state")).items.map((s) => s.split(":")[0]);
      if (pays.every((p) => have.includes(p))) break;
    }
    ok(pays.every((p) => have.includes(p)), `${id} pays ${pays.join(", ")}`);
    // the prize screen: close it as the player would, so the next pit can wake
    for (let i = 0; i < 20 && (await V("state")).mode !== "play"; i++) { await V("press", (await V("state")).mode === "reward" ? "rewardClose" : "interact"); await page.waitForTimeout(300); }
  }
  // the whole set on: the Griddle look, ready for Stevie
  for (const d of ["arm_griddle_head", "arm_griddle_chest", "arm_griddle_hands", "arm_griddle_legs", "arm_griddle_feet", "arm_griddle_shield", "wpn_charsteel_sword"]) await V("wield", d);
  await view("burger", 0, 50, Math.PI, 6);
  await V("camDistance", 4).catch(() => {});
  await settle(20);
  await shot("2d-griddle-set");
  await V("camDistance", 7).catch(() => {});

  // 2. Stevie in his arena, before the fight
  await view("burger", 0, 50, 0, 13);
  for (let i = 0; i < 300 && !(await V("bossState", "stevie")); i++) await page.waitForTimeout(200);
  await settle(20);
  await shot("3-arena");
  // 3. the fight
  await V("teleport", 19000, 64, "burger");
  for (let i = 0; i < 600; i++) { const b = await V("bossState", "stevie"); if (b && !["idle", "intro", "wait", "sleep"].includes(b.st)) break; await page.waitForTimeout(100); }
  let b = await V("bossState", "stevie");
  ok(!!b, "Stevie is in the arena");
  const max = b?.max;
  let shotFight = false;
  const until = Date.now() + +arg("fight", "600") * 1000;
  for (let i = 0; Date.now() < until && b && b.hp > 0 && b.st !== "dying" && b.st !== "dead"; i++) {
    b = await V("bossState", "stevie");
    await V("teleport", b.x, b.z - 1.6, "burger");
    await V("aim", b.x, b.z);
    await V("swing", i % 4 === 3);
    await settle(3);
    if (!shotFight && b.hp < max * 0.7) { await V("face", Math.PI); await settle(4); await shot("4-fight"); shotFight = true; }
    if (i % 40 === 0) console.log(i, b.st, "phase", b.phase, Math.round(b.hp), "/", max);
  }
  await page.waitForTimeout(6000);
  b = await V("bossState", "stevie");
  ok(!!b && b.hp < max, `Stevie takes damage (${Math.round(b?.hp ?? 0)} / ${max}, phase ${b?.phase})`);
  if (b && (b.hp <= 0 || b.st === "dead" || b.st === "dying")) {
    const st = JSON.stringify(await V("state")) + JSON.stringify(await V("progress").catch(() => ({})));
    ok(st.includes("wpn_stevie_flipper") || st.includes("stevie"), "Stevie falls, and the flipper or the flag is recorded");
    let gt = null;
    for (let i = 0; i < 40; i++) { gt = await V("gate"); if (gt?.ready) break; await page.waitForTimeout(250); }
    ok(gt?.ready === true, `with Stevie's patty the Green Gate is ready (${JSON.stringify(gt)})`);
  } else console.log("note: the fight did not finish inside --fight seconds; the kill was not checked");
  await shot("5-after");
} catch (e) { fails.push("harness: " + e.message); }
const real = errors.filter((e) => !/favicon|404/.test(e));
console.log(JSON.stringify({ fails, errors: real.slice(0, 10) }));
await browser.close();
process.exit(fails.length || real.length ? 1 : 0);
