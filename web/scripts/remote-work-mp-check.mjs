// Two players: when one works, the other sees the job, from the first stroke to the weapon back in hand. Rowan chops and forages
// (and, with --part craft, makes something at a bench and a fire) through the ordinary inputs; Fen's client must draw the right
// tool and pose, one burst of chips for each stroke, and nothing afterwards. Temporary local realm; no outside requests.
//   npm run mp:build && node scripts/remote-work-mp-check.mjs [--part craft] [--shots <folder>] [--quality high] [--port 8787]
// --part craft needs a build with Docs/architecture/held/remote-crafting-game-ts.patch applied.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", "");
if (shots) mkdirSync(shots, { recursive: true });
const quality = arg("quality", "low");
const part = arg("part", "field");
const port = Number(arg("port", "8787"));
const fails = [];
const check = (ok, what, more = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : " " + more}`);
  if (!ok) fails.push(what);
};
const stack = await startStack({ realmPort: port, webPort: port - 4613 });
stack.url += (stack.url.includes("?") ? "&" : "?") + "bench=1";
const browser = await launch();
const session = { stack, browser, players: [], size: [844, 390], renderEvery: 12 };
try {
  const b = await newPlayer(session, "Rowan");
  const make = browser.newContext.bind(browser);
  browser.newContext = async (o) => {
    const ctx = await make(o);
    await ctx.addInitScript((q) => { try { localStorage.setItem("veyrmarch.quality", q); } catch {} }, quality);
    return ctx;
  };
  const a = await newPlayer(session, "Fen", { code: b.code });
  for (const p of [a, b]) await p.V("god", true);
  await a.V("setHour", 12);
  await a.page.keyboard.press("v"); // first person: Fen's own back is not in the way
  const seen = async () => (await a.V("gear")).peers.Rowan;
  const give = async (def, n = 1, equip = false) => {
    await stack.dev("give", { char: b.char, def, n, equip });
    await b.V("refresh");
  };
  await give("wpn_iron_sword", 1, true);
  await until(async () => (await seen())?.tool === "wpn_iron_sword", { timeout: 30000, every: 200 });
  check((await seen())?.tool === "wpn_iron_sword", "Fen sees Rowan's sword in hand");

  const watch = () => a.page.evaluate(() => {
    const got = (window.__workShots = []);
    const s = (window.__workSeen = { jobs: new Set(), drawing: 0 });
    window.__workWatch = true;
    const look = () => {
      if (!window.__workWatch) return;
      const r = window.__veyr.gear().peers.Rowan;
      if (r?.work) {
        s.jobs.add([r.work, r.pose, r.tool].join(" "));
        s.drawing = Math.max(s.drawing, r.blows.drawing);
        if (got.length < 9) got.push(document.querySelector("canvas").toDataURL("image/jpeg", 0.9));
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  const stop = () => a.page.evaluate(() => { window.__workWatch = false; return { shots: window.__workShots, jobs: [...window.__workSeen.jobs], drawing: window.__workSeen.drawing }; });

  /** Rowan at (x, z) facing `yaw`, Fen a little behind and to one side; `act` starts the job. */
  const job = async (what, name, at, want, act, prompt, exact = true) => {
    await b.teleport("over", at.x, at.z);
    await b.V("face", at.yaw, 0.1, at.yaw);
    await a.teleport("over", at.x + at.side[0], at.z + at.side[1]);
    const look = Math.atan2(-at.side[0] + (at.look?.[0] ?? 0), -at.side[1] + (at.look?.[1] ?? 0));
    await a.V("face", look, 0.12, look);
    if (prompt) await until(async () => prompt.test(String(await b.V("prompt"))), { timeout: 20000, every: 150 });
    const before = (await seen()).blows;
    await watch(); // few frames drawn, many stepped: software rendering takes longer over one frame than a short job lasts
    await act();
    await until(async () => (await seen()).blows.work > before.work, { timeout: 25000, every: 60 });
    await until(async () => { const r = await seen(); return !r.work && !r.blows.drawing && r.tool === "wpn_iron_sword"; }, { timeout: 25000, every: 100 });
    const got = await stop();
    const r = await seen();
    const n = r.blows.work - before.work;
    check(got.jobs.includes(want) && (exact ? n === 1 : n >= 1) && r.blows.slash === before.slash && !r.work && r.tool === "wpn_iron_sword" && !r.blows.drawing, what, JSON.stringify({ got: got.jobs, n, after: [r.work, r.tool, r.blows] }));
    console.log(`     ${got.jobs.join(", ")}; ${n} burst(s), at most ${got.drawing} extra draw(s)`);
    // the pictures are of the same job done again, every frame drawn, until one shows the worker's pose
    for (let k = 0; shots && k < 2; k++) {
      await until(async () => (await b.V("state")).action === "none", { timeout: 9000, every: 60 });
      await a.V("renderMin", 1);
      await watch();
      await act();
      await until(() => a.page.evaluate(() => window.__workShots.length > 4), { timeout: 7000, every: 60 });
      await a.V("renderMin", 12);
      const pics = (await stop()).shots;
      pics.filter((s) => s.length > 9000).forEach((s, i) => writeFileSync(join(shots, `${name}-${k}${i}.jpg`), Buffer.from(s.split(",")[1], "base64")));
    }
  };
  const press = () => b.V("interact");
  const near = async (kind, id) => (await b.V("nodes", kind)).find((n) => n.id === id);

  if (part === "craft") {
    for (const [def, n] of [["mat_flint", 9], ["mat_wood", 6], ["mat_fibre", 3], ["mat_meat", 3]]) await give(def, n);
    const craft = (label) => async () => {
      await b.V("press", "bag");
      await b.page.locator("[class*=tabs]").getByRole("button", { name: /^Craft/ }).first().evaluate((e) => e.click());
      await b.page.getByRole("button", { name: new RegExp("^Craft " + label) }).first().evaluate((e) => e.click());
      await b.page.waitForTimeout(1200);
      await b.V("press", "close");
    };
    await job("at the workbench: a hammer, facing the bench, then the sword again", "3-bench", { x: 6.6, z: 12.4, yaw: Math.PI, side: [1.9, 0.4], look: [0, 0.3] }, "build hammer hammer", craft("Stone Pick"), null, false);
    await job("at the cooking fire: a ladle, then the sword again", "4-cook", { x: -11, z: 51.4, yaw: Math.PI, side: [1.9, 0.4], look: [0, 0.3] }, "stir sweep ladle", craft("Roast Meat"), null, false);
  } else {
    const tree = await near("wood", "wood_1");
    await job("a tree is chopped with an axe, then the sword is back", "1-chop", { x: tree.x - 1.3, z: tree.z, yaw: Math.PI / 2, side: [-0.4, 2.9], look: [0.6, 0] }, "chop heavy wpn_stone_hatchet", press, /^Chop/);
    const reed = await near("fibre", "fibre_1");
    await job("fibre is gathered with bare hands, then the sword is back", "2-forage", { x: reed.x - 0.9, z: reed.z, yaw: Math.PI / 2, side: [0.2, 2.5], look: [0.4, 0] }, "forage gather ", press, /^Gather/);
  }
  const errors = [...a.errors, ...b.errors];
  check(!errors.length, "no page errors", errors.slice(0, 3).join(" | "));
} catch (e) {
  check(false, "exception", String(e?.stack ?? e));
} finally {
  await browser.close();
  stack.stop();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
