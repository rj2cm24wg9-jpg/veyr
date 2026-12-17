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
  await view("over", 1.5, -38, Math.PI, 12);
  await shot("1-entrance");
  // walk through the arch: the portal takes us to Burger Land
  await V("teleport", 1.5, -47.5, "over");
  for (let i = 0; i < 300 && (await V("state")).zone !== "burger"; i++) await page.waitForTimeout(200);
  ok((await V("state")).zone === "burger", "the bun arch leads to Burger Land");
  await settle(20);
  await shot("2-arrival");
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
  for (let i = 0; i < 1600 && b && b.hp > 0 && b.st !== "dying" && b.st !== "dead"; i++) {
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
  ok(!b || b.hp <= 0 || b.st === "dead" || b.st === "dying", "Stevie falls");
  const st = await V("state");
  ok(JSON.stringify(st).includes("wpn_stevie_flipper") || JSON.stringify(await V("progress").catch(() => ({}))).includes("stevie"), "the flipper or the flag is recorded");
  await shot("5-after");
} catch (e) { fails.push("harness: " + e.message); }
const real = errors.filter((e) => !/favicon|404/.test(e));
console.log(JSON.stringify({ fails, errors: real.slice(0, 10) }));
await browser.close();
process.exit(fails.length || real.length ? 1 : 0);
