// Two players: when one fights, the other sees it. Rowan swings, looses, casts and mines through the ordinary inputs; Fen's
// client must draw one slash, arrow or ember for each, and nothing between them. Temporary local realm; no outside requests.
//   npm run mp:build && node scripts/remote-blows-mp-check.mjs [--shots <folder>] [--quality high] [--port 8787]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", "");
if (shots) mkdirSync(shots, { recursive: true });
const quality = arg("quality", "low");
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
  await stack.dev("flag", { char: b.char, flag: "ember" });
  await b.closeTab();
  await b.reopen();
  const make = browser.newContext.bind(browser);
  browser.newContext = async (o) => {
    const ctx = await make(o);
    await ctx.addInitScript((q) => { try { localStorage.setItem("veyrmarch.quality", q); } catch {} }, quality);
    return ctx;
  };
  const a = await newPlayer(session, "Fen", { code: b.code });
  const place = async (zone, x, z) => {
    await b.teleport(zone, x, z);
    await a.teleport(zone, x + 1.5, z - 3.2);
    await b.V("face", -Math.PI / 2, 0.1, -Math.PI / 2);
    await a.V("face", 0, 0.12, 0);
  };
  for (const p of [a, b]) await p.V("god", true);
  await place("over", 0, 23.5);
  await a.V("camDistance", 1.6);
  await a.V("setHour", 12);
  const seen = async () => (await a.V("gear")).peers.Rowan;
  const hold = async (def) => {
    await stack.dev("give", { char: b.char, def, n: 1, equip: true });
    await b.V("refresh");
    const r = await until(async () => (await seen())?.weapon === def, { timeout: 30000, every: 200 });
    check(r === true || !!r?.ok, `Fen sees the ${def}`);
  };
  // frames of Fen's canvas in which Rowan's effects are being drawn, taken as they are drawn
  const watch = () => a.page.evaluate(() => {
    const got = (window.__blowShots = []);
    const most = (window.__blowMost = { drawing: 0, pose: new Set() });
    window.__blowWatch = true;
    const look = () => {
      if (!window.__blowWatch) return;
      const r = window.__veyr.gear().peers.Rowan;
      if (r) {
        most.pose.add(r.pose);
        if (r.blows.drawing > most.drawing) most.drawing = r.blows.drawing;
        if (r.blows.drawing && got.length < 6) got.push(document.querySelector("canvas").toDataURL("image/jpeg", 0.9));
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  const stop = () => a.page.evaluate(() => { window.__blowWatch = false; return { shots: window.__blowShots, drawing: window.__blowMost.drawing, pose: [...window.__blowMost.pose] }; });
  const free = () => until(async () => (await b.V("state")).action === "none", { timeout: 20000, every: 50 });
  /** Rowan acts; Fen must see exactly `n` more of `kind`, then nothing left on screen. */
  const blow = async (what, kind, n, act, name, least = 1, every = 1) => {
    await free();
    await b.V("heal");
    const before = (await seen()).blows;
    await a.V("renderMin", every);
    await watch();
    await act();
    await until(async () => (await seen()).blows[kind] >= before[kind] + n, { timeout: 25000, every: 60 });
    await until(() => a.page.evaluate(() => window.__blowMost.drawing > 0), { timeout: 25000, every: 60 });
    if (shots && name) await until(() => a.page.evaluate(() => window.__blowShots.length > 2), { timeout: 8000, every: 60 });
    await a.V("renderMin", 12); // software rendering steps about one frame a second when it draws each one
    await free();
    await until(async () => (await seen()).blows.drawing === 0, { timeout: 25000, every: 60 });
    const got = await stop();
    const after = (await seen()).blows;
    const other = ["slash", "arrow", "ember"].filter((k) => k !== kind).every((k) => after[k] === before[k]);
    check(after[kind] === before[kind] + n && other && got.drawing >= least && after.drawing === 0, what, JSON.stringify({ before, after, drawing: got.drawing, pose: got.pose }));
    console.log(`     at most ${got.drawing} extra meshes`);
    if (shots && name) got.shots.forEach((s, i) => writeFileSync(join(shots, `${name}-${i}.jpg`), Buffer.from(s.split(",")[1], "base64")));
  };
  const light = async () => { await b.V("press", "attackDown"); await b.V("press", "attackUp"); };
  const heavy = async () => {
    await b.V("press", "attackDown");
    await until(async () => (await b.V("state")).action === "charge", { timeout: 15000, every: 40 });
    await b.page.waitForTimeout(700);
    await b.V("press", "attackUp");
  };

  await hold("wpn_iron_sword");
  await blow("a light swing is one slash", "slash", 1, light, "1-sword");
  await blow("a heavy swing is one slash", "slash", 1, heavy, "2-heavy");
  // few frames drawn, so many are stepped: enough for the blade's trail to follow the swing
  await blow("with its blade's trail behind it", "slash", 1, heavy, "", 2, 12);
  await hold("wpn_hunting_bow");
  await blow("a loosed bow is one arrow and no slash", "arrow", 1, light, "3-arrow");
  await hold("wpn_iron_sword");
  await blow("a cast is one ember", "ember", 1, () => b.V("press", "ember"), "4-ember");

  // walking: the drawn speed settles at the walker's own and comes back to rest
  await b.page.keyboard.down("w");
  const fast = await until(async () => (await seen()).speed > 2, { timeout: 15000, every: 60 });
  await b.page.keyboard.up("w");
  const rest = await until(async () => (await seen()).speed < 0.05, { timeout: 15000, every: 60 });
  check((fast === true || !!fast?.ok) && (rest === true || !!rest?.ok), "Rowan walks and comes to rest");

  // a pick at a seam is swung overhead, as the miner sees it, though the action sent is only "gather"
  await hold("wpn_iron_pick");
  for (const p of [a, b]) await p.V("loadZone", "mine");
  await b.teleport("mine", 4, 4);
  const nodes = (await b.V("mining")).nodes;
  const seam = nodes.find((n) => n.ore === "copper" && n.left > 0) ?? nodes[0];
  await b.teleport("mine", seam.x - 17000 - 2.3, seam.z - 1.1);
  await b.V("face", Math.atan2(2.3, 1.1), 0.29);
  await a.teleport("mine", seam.x - 17000 - 2.2, seam.z - 4.4);
  await a.V("face", 0.35, 0.12, 0.35);
  await until(async () => /Mine|Split|Strike|Gather|seam/i.test(String(await b.V("prompt"))), { timeout: 15000, every: 200 });
  console.log("     prompt:", await b.V("prompt"), JSON.stringify(seam));
  const slashes = (await seen()).blows.slash;
  await a.V("renderMin", 2);
  await watch();
  await b.V("interact");
  await until(() => a.page.evaluate(() => window.__blowMost.pose.has("heavy")), { timeout: 15000, every: 60 });
  await a.page.screenshot(shots ? { path: join(shots, "5-mining.png") } : {});
  await free();
  const dug = await stop();
  await a.V("renderMin", 12);
  check(dug.pose.includes("heavy") && !dug.pose.includes("gather") && (await seen()).blows.slash === slashes, "mining is drawn as the overhead swing, with no slash", JSON.stringify(dug.pose));
  await place("over", 0, 23.5);
  await hold("wpn_iron_sword");

  // another zone: nothing is left hanging in Fen's
  const n0 = (await seen()).blows;
  await b.teleport("castle", 1200, 8);
  await until(async () => (await b.V("state")).zone === "castle", { timeout: 60000 });
  await free();
  await light();
  await b.page.waitForTimeout(2500);
  const n1 = (await seen()).blows;
  check(n1.slash === n0.slash && n1.drawing === 0, "a swing in another zone is not drawn here", JSON.stringify({ n0, n1 }));
  // Rowan leaves with an ember in the air
  await place("over", 0, 23.5);
  await free();
  await b.V("heal");
  const e0 = (await seen()).blows.ember;
  await b.V("press", "ember");
  await until(async () => (await seen()).blows.ember > e0, { timeout: 15000, every: 50 });
  await b.closeTab();
  const left = await until(async () => !(await seen()), { timeout: 60000, every: 500 });
  check(left === true || !!left?.ok, "Rowan leaves with an ember in the air");
  await a.frames(4);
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
