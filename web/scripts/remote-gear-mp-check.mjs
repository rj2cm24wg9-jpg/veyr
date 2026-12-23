// Two players: everything one has equipped is what the other sees on them. Each piece alone, all together, taken off again, and
// after a reload and a rejoin. The wearer's own drawn body is the reference: the other client must draw the same bones plated,
// the same cloth, the same thing in the same hand and the same shield arm. Temporary local realm; no outside requests.
//   npm run mp:build && node scripts/remote-gear-mp-check.mjs [--shots <folder>] [--part shield|pieces|weapons|rejoin|photos] [--quality high]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", "");
if (shots) mkdirSync(shots, { recursive: true });
const part = arg("part", "");
const quality = arg("quality", "low"); // the looking player's; the wearer stays on Low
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
const KEYS = ["code", "skin", "cloth", "plates", "on", "weapon", "hand", "held", "shields"];
try {
  // Rowan wears; Fen looks
  const b = await newPlayer(session, "Rowan");
  const open = browser.newContext.bind(browser);
  browser.newContext = async (o) => {
    const ctx = await open(o);
    await ctx.addInitScript((q) => { try { localStorage.setItem("veyrmarch.quality", q); } catch {} }, quality);
    return ctx;
  };
  const a = await newPlayer(session, "Fen", { code: b.code });
  for (const p of [a, b]) await p.V("god", true);
  await b.teleport("over", -41, 32);
  await a.teleport("over", -40, 30.2);
  await b.V("face", 0, 0.1, Math.PI * 0.62);
  await a.V("face", 0, 0.05, 0);
  await a.V("camDistance", 1.4);
  await a.V("setHour", 12);
  let last;
  /** Fen sees exactly what Rowan has on, and `want` of it holds. */
  const sees = async (what, want, name) => {
    const r = await until(async () => {
      const [self, peer] = await Promise.all([b.V("gear").then((g) => g.self), a.V("gear").then((g) => g.peers.Rowan)]);
      last = { self, peer };
      return !!self && !!peer && KEYS.every((k) => self[k] === peer[k]) && want(peer);
    }, { timeout: 40000, every: 300 });
    check(r === true || !!r?.ok, what, JSON.stringify(last));
    if (!shots || !name) return;
    await a.V("renderMin", 1);
    await a.frames(4);
    await a.page.screenshot({ path: join(shots, `${name}.png`) });
    await a.V("renderMin", 12);
  };
  const wear = async (...defs) => { for (const def of defs) await stack.dev("give", { char: b.char, def, n: 1, equip: true }); await b.V("refresh"); };
  const off = async (...defs) => { for (const def of defs) await stack.dev("strip", { char: b.char, def }); await b.V("refresh"); };
  const bare = (s) => s.skin && !s.plates && !s.cloth && !s.shields && s.weapon === "wpn_fists" && s.code === "-----";
  const has = (s, re) => re.test(s.on);
  const PIECES = [["head", /\bHead\b/], ["chest", /Spine/], ["hands", /Hand|ForeArm/], ["legs", /Leg/], ["feet", /Foot/]];
  const full = (s) => s.shields === 1 && s.hand === "right" && PIECES.every(([, re]) => has(s, re));

  await off("arm_cloth");
  await sees("nothing on: bare hands, no armour", bare, "0-bare");
  if (part === "photos") {
    await wear("arm_stump_shield");
    await sees("a shield with no armour", (s) => s.shields === 1 && s.code === "-----", "1-shield-no-armour");
    await wear("wpn_iron_sword", ...PIECES.map(([slot]) => `arm_steel_${slot}`));
    await sees("full steel, sword and shield", full, "4-full-steel");
  }
  if (!part || part === "shield") {
    await wear("arm_stump_shield");
    await sees("a shield with no armour and no weapon", (s) => s.shields === 1 && s.code === "-----" && s.weapon === "wpn_fists", "1-shield-no-armour");
    await wear("wpn_stone_knife");
    await sees("a knife with it, still no armour", (s) => s.shields === 1 && s.hand === "right");
    await off("arm_stump_shield");
    await sees("shield taken off, knife stays", (s) => s.shields === 0 && s.hand === "right");
    await off("wpn_stone_knife");
    for (const def of ["arm_oak_shield", "arm_home_buckler", "arm_iron_shield", "arm_steel_kite", "arm_gi_shield", "arm_home_band_shield", "arm_home_bronze_shield", "arm_home_silver_shield"]) {
      await wear(def);
      await sees(`${def} alone`, (s) => s.shields === 1 && s.code === "-----");
    }
    await off("arm_home_silver_shield");
    await sees("and off again", bare);
  }
  if (!part || part === "pieces") {
    const before = (await a.V("perf")).geos;
    for (const [slot, re] of PIECES) {
      await wear(`arm_iron_${slot}`);
      await sees(`iron ${slot} alone`, (s) => s.plates && has(s, re) && !s.shields, `2-iron-${slot}`);
      await off(`arm_iron_${slot}`);
      await sees(`iron ${slot} off`, bare);
    }
    await wear("arm_cloth");
    await sees("village wool alone", (s) => s.cloth === "wool" && !s.plates);
    await wear("arm_leather_chest", "arm_stump_shield");
    await sees("leather chest with a shield", (s) => s.cloth === "leather" && s.shields === 1);
    await off("arm_leather_chest", "arm_stump_shield");
    await sees("both off", bare);
    // thirteen bodies have been made and thrown away by now
    const after = (await a.V("perf")).geos;
    check(after - before <= 6, `changing gear leaves no bodies behind in graphics memory (${before} geometries, then ${after})`);
  }
  if (!part || part === "weapons") {
    await wear("wpn_iron_sword");
    await sees("a sword alone", (s) => s.hand === "right" && !s.plates, "3-sword");
    await wear("wpn_hunting_bow", "arm_oak_shield");
    await sees("a bow in the left hand with a shield on the arm", (s) => s.hand === "left" && s.shields === 1);
    await wear("wpn_iron_sword", ...PIECES.map(([slot]) => `arm_steel_${slot}`));
    await sees("full steel, sword and shield", full, "4-full-steel");
    await off("arm_steel_head", "arm_steel_hands");
    await sees("helm and gauntlets off, the rest stays", (s) => s.shields === 1 && s.hand === "right" && !has(s, /\bHead\b/) && has(s, /Spine/) && has(s, /Foot/));
    await off("arm_oak_shield", "wpn_iron_sword", ...PIECES.map(([slot]) => `arm_steel_${slot}`));
    await sees("all of it off", bare);
  }
  if (!part || part === "rejoin") {
    await wear("arm_iron_shield");
    await sees("a shield alone before the reload", (s) => s.shields === 1 && s.code === "-----");
    await b.closeTab();
    await b.reopen();
    await sees("the same after Rowan reloads", (s) => s.shields === 1 && s.code === "-----", "5-shield-after-reload");
    await wear("wpn_iron_sword", ...PIECES.map(([slot]) => `arm_iron_${slot}`));
    await sees("full iron, sword and shield", full);
    await b.closeTab();
    const left = await until(async () => !(await a.V("gear")).peers.Rowan, { timeout: 60000, every: 500 });
    check(left === true || !!left?.ok, "Rowan leaves the realm");
    await b.reopen();
    await sees("and rejoins in the same full iron", full, "6-full-after-rejoin");
    await a.closeTab();
    await a.reopen();
    await a.V("god", true);
    await sees("Fen reloads and sees it too", full);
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
