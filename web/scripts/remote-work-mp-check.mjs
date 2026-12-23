// Two players: when one works, the other sees the job, from the first stroke to the weapon back in hand. Rowan chops and forages
// (with --part craft, makes something at a bench and a fire; with --part rock, works rock outside the mine; with --part care, dresses
// a carcass and pulls Fen up, then is pulled up) through the ordinary inputs; Fen's client must draw the right
// tool and pose, one burst of chips for each stroke, and nothing afterwards. Temporary local realm; no outside requests.
//   npm run mp:build && node scripts/remote-work-mp-check.mjs [--part craft|rock|care] [--realm-revive] [--shots <folder>] [--quality high] [--port 8787]
// --realm-revive turns on veyrmarch.ff.mpB for both, where a revive is a held 3 s and the realm has the last word.
// --part craft needs a build with Docs/architecture/held/remote-crafting-game-ts.patch applied.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", "");
if (shots) mkdirSync(shots, { recursive: true });
const quality = arg("quality", "low");
/** frames stepped for each one drawn while asserting: a drawn High frame outlasts a 0.62 s stroke in software */
const steps = quality === "high" ? 90 : 12;
const part = arg("part", "field");
const realmRevive = process.argv.includes("--realm-revive");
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
  const make = browser.newContext.bind(browser);
  if (realmRevive) browser.newContext = async (o) => {
    const ctx = await make(o);
    await ctx.addInitScript(() => { try { localStorage.setItem("veyrmarch.ff.mpB", "1"); } catch {} });
    return ctx;
  };
  const flagged = browser.newContext;
  const b = await newPlayer(session, "Rowan");
  browser.newContext = async (o) => {
    const ctx = await flagged.call(browser, o);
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
        if (got.length < 9) got.push(r.pose + "|" + document.querySelector("canvas").toDataURL("image/jpeg", 0.9));
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  const stop = () => a.page.evaluate(() => { window.__workWatch = false; return { shots: window.__workShots, jobs: [...window.__workSeen.jobs], drawing: window.__workSeen.drawing }; });

  /** Rowan at (x, z) facing `yaw`, Fen a little behind and to one side; `act` starts the job. */
  const job = async (what, name, where, want, act, prompt, exact = true) => {
    const place = async () => {
      const at = typeof where === "function" ? await where() : where;
      if (!at.stay) await a.teleport("over", at.x + at.side[0], at.z + at.side[1]);
      await b.teleport("over", at.x, at.z);
      await b.V("face", at.yaw, 0.1, at.yaw);
      const look = Math.atan2(-at.side[0] + (at.look?.[0] ?? 0), -at.side[1] + (at.look?.[1] ?? 0));
      await a.V("face", look, at.down ?? 0.12, look);
      if (prompt) await until(async () => prompt.test(String(await b.V("prompt"))), { timeout: 20000, every: 150 });
    };
    await place();
    const before = (await seen()).blows;
    await a.V("renderMin", steps);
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
      if (typeof where === "function") await place();
      await until(async () => (await b.V("state")).action === "none", { timeout: 9000, every: 60 });
      await a.V("renderMin", 1);
      await watch();
      await act();
      await until(() => a.page.evaluate(() => window.__workShots.length > 4), { timeout: 7000, every: 60 });
      await a.V("renderMin", steps);
      const pics = (await stop()).shots;
      pics.filter((s) => s.length > 9000).forEach((s, i) => writeFileSync(join(shots, `${name}-${k}${i}-${s.split("|")[0]}.jpg`), Buffer.from(s.split(",")[1], "base64")));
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
  } else if (part === "rock") {
    await give("wpn_stone_pick");
    for (const [kind, id, name, want, what] of [
      ["copper", "copper_2", "5-copper", "mine heavy wpn_stone_pick", "copper outside the mine is worked with a pick, the sword put by, then back"],
      ["stone", "stone_0", "6-stone", "glean gather ", "loose stone is picked up with bare hands, then the sword is back"],
    ]) {
      const n = await near(kind, id);
      await job(what, name, { x: n.x - 1.7, z: n.z, yaw: Math.PI / 2, side: [0.3, kind === "stone" ? -2.9 : 2.6], look: [0.6, 0], down: 0.2 }, want, press, /^(Mine|Gather|Pick|Take)/);
    }
  } else if (part === "care") {
    // Rowan's own screen is never looked at. Peers throw out a revive whose kneel began over 2.5 s ago (systems/net/events.ts), and
    // software rendering stretches 1.1 s past that unless this client is left to step rather than draw.
    await b.V("renderMin", 90);
    // the world's runner fells a deer, as a wolf would; both clients then have its carcass
    const herd = async () => (await a.V("wild", "over")).filter((m) => m.k === "deer");
    const kill = async () => {
      const deer = (await herd()).find((m) => m.alive);
      for (const p of [a, b]) if ((await p.net()).isRunner) await p.V("fell", deer.key);
      await until(async () => (await herd()).find((m) => m.key === deer.key)?.carcass, { timeout: 15000, every: 150 });
      const c = (await herd()).find((m) => m.key === deer.key);
      await a.frames(2); // Fen's game has taken it in, too
      return { x: c.x - 1.5, z: c.z, yaw: Math.PI / 2, side: [0.5, 2.7], look: [0.6, 0], down: 0.22 };
    };
    const dressed = async () => (await herd()).filter((m) => !m.alive && !m.carcass).length;
    const were = await dressed();
    await job("a carcass is dressed kneeling, knife in hand, then the sword is back", "7-dress", kill, "dress gather wpn_stone_knife", press, /deer|Dress|Skin/i);
    check(await until(dressed, { timeout: 8000 }).then(async () => (await dressed()) > were), "and the carcass is gone for Fen too");

    const glade = { x: 0, z: 26 };
    // ordinary blows: the camera shakes with the size of a blow, and the driver's own down() strikes for 9999
    const fell = async (p) => {
      await p.V("god", false);
      const r = await until(async () => (await p.net()).dead || (await p.V("takeBlow", 30, "test"), false), { timeout: 20000, every: 200 });
      check(r.ok, `${p === a ? "Fen" : "Rowan"} falls`);
      await p.page.waitForTimeout(700); // the last blow still carries them
      return p.V("state");
    };
    const falls = async () => {
      await a.teleport("over", glade.x, glade.z);
      const lies = await fell(a);
      await a.V("camDistance", 3.2);
      await until(async () => (await b.online()).peers.find((p) => p.name === "Fen")?.dead, { timeout: 8000 });
      return { stay: true, x: lies.x + 1.5, z: lies.z, yaw: -Math.PI / 2, side: [0, -1], down: 0.3 }; // seen from the side
    };
    const up = async () => !(await a.net()).dead;
    await job("Fen, fallen, sees Rowan kneel over them with bare hands", "8-revive", falls, "revive gather ", press, /^Revive/);
    check((await until(up, { timeout: 9000 })).ok, "and stands again");
    await b.V("renderMin", 12);
    await a.V("renderMin", 90); // and now Fen is the one who kneels
    await a.page.keyboard.press("v"); // back over the shoulder: the prompt is for whoever is near, not what is looked at
    // and the other way about: Fen pulls Rowan up and sees them rise
    if (!(await up())) await a.wake();
    await a.V("god", true);
    await b.teleport("over", glade.x, glade.z + 6);
    const rose = (await seen()).blows.rise;
    const lies = await fell(b);
    await until(async () => (await a.online()).peers.find((p) => p.name === "Rowan")?.dead, { timeout: 8000 });
    await a.teleport("over", lies.x + 1.4, lies.z);
    check((await until(async () => /^Revive/.test(String(await a.V("prompt"))), { timeout: 15000, every: 150 })).ok, "Fen is offered to revive Rowan", JSON.stringify([await a.V("prompt"), await a.V("state").then((s) => [s.x, s.z, s.mode, s.action]), (await a.online()).peers]));
    await a.V("interact");
    await until(async () => !(await b.net()).dead, { timeout: 12000 });
    check((await until(async () => (await seen()).blows.rise === rose + 1, { timeout: 6000 })).ok, "Fen pulls Rowan up and sees them rise in warm sparks, once", JSON.stringify(await seen()));
    await until(async () => !(await seen()).blows.drawing, { timeout: 30000 }); // a second of sparks, stepped at 0.05 s a frame
    check(!(await seen()).blows.drawing, "and nothing is left drawing");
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
