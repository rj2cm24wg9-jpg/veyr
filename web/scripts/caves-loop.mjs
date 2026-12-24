// Mosshollow from outside to inside and back, played through the real prompts, map and a page reload, on a production build:
// node scripts/caves-loop.mjs --url http://127.0.0.1:4173/ --out <folder> [--w 844 --h 390 --touch]
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";
import { CAVE_BY_ID } from "../src/game/data/caves.ts";
import { VEINS } from "../src/game/data/mining.ts";
import { toWorld } from "../src/game/data/zones.ts";

const out = arg("out", "scripts/mp/.build/caves");
mkdirSync(out, { recursive: true });
const t0 = Date.now();
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: +arg("w", 800), height: +arg("h", 450), quality: "low", touch: process.argv.includes("--touch") });
const { V, page } = h;
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}s ${ok ? "ok  " : "FAIL"} ${what}`); };
const shot = (n) => page.screenshot({ path: `${out}/loop-${n}.png` });
const state = () => V("state");
const count = async (def) => (await state()).items.reduce((n, s) => s.startsWith(def + ":") ? n + Number(s.split(":")[1]) : n, 0);
const waitZone = (z) => page.waitForFunction((z) => window.__veyr.state().zone === z && window.__veyr.state().mode === "play", z, { timeout: 120_000 });
const c = CAVE_BY_ID.cave_mosshollow, wall = VEINS.find((v) => v.id === c.vein);
const wallBroken = async () => (await V("veins")).find((v) => v.id === wall.id).broken;
/** Stands `d` metres before the mouth, looking in. */
const before = async (d) => {
  const w = toWorld(c.host, c.x - Math.sin(c.yaw) * d, c.z - Math.cos(c.yaw) * d);
  await V("loadZone", c.host);
  for (let k = 0; k < 2; k++) { await V("teleport", w.x, w.z, c.host); await V("soloPlace"); await h.settle(3); }
  await V("face", c.yaw, 0.15);
  await h.settle(4);
};
/** Walks forward on the W key until the prompt matches. */
const walkTo = async (re, ms = 40_000) => {
  await page.keyboard.down("w");
  const ok = await page.waitForFunction((s) => new RegExp(s).test(window.__veyr.prompt() ?? ""), re, { timeout: ms, polling: 50 }).then(() => true, () => false);
  await page.keyboard.up("w");
  await h.settle(2);
  return ok;
};
/** Opens the map from its button and reads its pins and the cave journal as a player sees them. */
const readMap = async (name) => {
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => /map/i.test(b.getAttribute("aria-label") || ""))?.click());
  await page.waitForSelector(".vm-chart-pin", { state: "attached", timeout: 30_000 });
  const m = await page.evaluate(() => {
    const row = document.querySelector('[data-cave="cave_mosshollow"]');
    row?.scrollIntoView({ block: "center" });
    return {
      land: document.querySelector(".vm-chart-name")?.textContent,
      pins: [...document.querySelectorAll(".vm-chart-pin.cave")].map((b) => b.getAttribute("aria-label")),
      row: row ? [...row.children].map((x) => x.textContent).join(" | ") : null,
      here: !!row?.classList.contains("here"),
    };
  });
  if (name) {
    await shot(name + "-journal");
    await page.evaluate(() => document.querySelector(".vm-chart-pin.cave")?.scrollIntoView({ block: "center" }));
    await shot(name + "-pins");
  }
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.offsetParent && /close/i.test(b.getAttribute("aria-label") || ""))?.click());
  await page.waitForFunction(() => window.__veyr.state().mode === "play", null, { timeout: 30_000 });
  return m;
};
try {
  await h.enter("Delver");
  await V("god", true);
  await V("setHour", 12);
  await before(3);
  let m = await readMap();
  check(m.row === null && !m.pins.some((p) => p.includes(c.name)), "a hidden cave is on neither the map nor the journal before you have been in");

  // the wall
  check(/ore wall/i.test(await V("prompt")), `the wall offers itself ("${await V("prompt")}")`);
  await shot("1-wall");
  await V("interact"); await h.settle(3);
  check(!(await wallBroken()), "bare hands do not break it");
  await V("give", "wpn_stone_pick", 1);
  await V("interact"); await h.settle(3);
  check(!(await wallBroken()), "a stone pick skates off it");
  await V("give", "wpn_copper_pick", 1);
  const quartz = await count("mat_dusk_quartz");
  await V("interact");
  await page.waitForTimeout(700);
  await shot("2-broken");
  check(await wallBroken(), "a copper pick breaks it");
  const loot = await count("mat_dusk_quartz");
  check(loot === quartz + 2, `it pays its ore once (${loot} dusk quartz)`);

  // in on foot, through where the wall stood
  await before(8);
  check(await walkTo("^Enter Moss Hollow"), `you can walk up through the gap ("${await V("prompt")}")`);
  await shot("3-open-mouth");
  await V("interact");
  await waitZone(c.id); await h.settle(10);
  check((await state()).zone === c.id, "the mouth takes you in");
  await shot("4-inside");
  m = await readMap("5-in-cave");
  check(!!m.row && m.here, `the journal lists it, and that you are there ("${m.row}")`);

  // out and in again by the real doors
  const leave = async () => {
    const w = toWorld(c.id, 0, 1);
    await V("teleport", w.x, w.z, c.id); await V("soloPlace"); await h.settle(4);
    const p = String(await V("prompt"));
    await V("interact"); await waitZone(c.host); await h.settle(6);
    return p;
  };
  check(!!(await leave()), "the way out leads back to the overworld");
  m = await readMap("6-overworld");
  check(m.pins.some((p) => p.includes(c.name)), `the overworld map marks it by name (${m.pins.join("; ")})`);
  check(!!m.row && !m.here, "the journal keeps it after you leave");
  await before(3);
  check(/^Enter Moss Hollow/.test(await V("prompt")), "the wall stays down and the mouth offers itself again");
  await V("interact"); await waitZone(c.id); await h.settle(6);
  check(true, "you can go in a second time");

  // saved while inside
  const bag = (await state()).items.slice().sort().join();
  await page.waitForTimeout(3000);
  await h.enter("Delver");
  await V("god", true);
  const s = await state();
  check(s.mode === "play" && !(await V("ground", s.x, s.z)).blocked && s.hp > 0, `after a reload you wake standing free, in ${s.zone} at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
  check(await wallBroken(), "after a reload the wall is still broken");
  check(s.items.slice().sort().join() === bag, `after a reload the bag is the same (${s.items.filter((i) => /quartz|pick/.test(i)).join(", ")})`);
  if (s.zone !== c.host) { await leave(); }
  m = await readMap("7-after-reload");
  check(m.pins.some((p) => p.includes(c.name)) && !!m.row, "after a reload the map and the journal still have it");
  await before(3);
  await V("setHour", 12); await h.settle(3);
  check(/^Enter Moss Hollow/.test(await V("prompt")), `after a reload the mouth is still open ("${await V("prompt")}")`);
  await shot("8-mouth-after-reload");
  await V("interact"); await waitZone(c.id);
  check((await count("mat_dusk_quartz")) === loot, "and the wall does not pay twice");
  check(!h.errors.length, `no page errors (${h.errors.slice(0, 3).join("; ")})`);
} catch (e) {
  check(false, String(e).split("\n")[0]);
  await shot("crash").catch(() => {});
}
await h.browser.close();
console.log(bad ? `${bad} failed` : "all ok");
process.exit(bad ? 1 : 0);
