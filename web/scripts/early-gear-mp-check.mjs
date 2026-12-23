// EARLY-GEAR-01, two players: what one wears and holds is what the other sees on them, through every change and a rejoin.
// Runs against a temporary local realm; no outside requests.
//   npm run mp:build && node scripts/early-gear-mp-check.mjs [--shots <folder>]
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", "");
const fails = [];
const stack = await startStack();
stack.url += (stack.url.includes("?") ? "&" : "?") + "bench=1";
const browser = await launch();
const session = { stack, browser, players: [], size: [960, 540], renderEvery: 12 };
try {
  const a = await newPlayer(session, "Fen");
  const b = await newPlayer(session, "Rowan", { code: a.code });
  for (const p of [a, b]) await p.V("god", true);
  await a.teleport("over", -40, 32);
  await b.teleport("over", -40, 30);
  await a.V("face", 0, 0.1, Math.PI * 0.85);
  await b.V("face", 0, 0.1, 0);
  await b.V("camDistance", 1.6);
  const seen = async () => (await b.V("gear")).peers.Fen;
  const sees = async (what, test, name) => {
    let last;
    const r = await until(async () => { last = await seen(); return !!last && test(last); }, { timeout: 40000, every: 300 });
    const ok = r === true || !!r?.ok;
    console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok ? "" : ` (${JSON.stringify(last)})`}`);
    if (!ok) fails.push(what);
    if (!shots || !name) return;
    await b.V("renderMin", 1);
    await b.frames(4);
    await b.page.screenshot({ path: join(shots, `${name}.png`) });
    await b.V("renderMin", 12);
  };
  const wear = async (def) => { await stack.dev("give", { char: a.char, def, n: 1, equip: true }); await a.V("refresh"); };

  await sees("Rowan sees Fen in Village Wool with empty hands", (s) => s.skin && s.cloth === "wool" && s.weapon === "wpn_fists" && !s.plates, "mp-1-wool");
  await wear("wpn_stone_knife");
  await sees("the Stone Knife in Fen's right hand", (s) => s.weapon === "wpn_stone_knife" && s.hand === "right", "mp-2-knife");
  await wear("wpn_stone_pick");
  await sees("swapped for the Stone Pick", (s) => s.weapon === "wpn_stone_pick" && s.hand === "right", "mp-3-pick");
  await wear("arm_leather_chest");
  await sees("the first leather over the wool, pick still in hand", (s) => s.skin && s.cloth === "leather" && !s.plates && s.weapon === "wpn_stone_pick" && s.hand === "right", "mp-4-leather");
  await wear("wpn_iron_sword");
  await sees("a modelled sword replaces its stand-in", (s) => s.held.startsWith("held:") && s.hand === "right", "mp-5-sword");
  await wear("wpn_hunting_bow");
  await sees("a bow in the left hand", (s) => s.weapon === "wpn_hunting_bow" && s.hand === "left", "mp-6-bow");
  await wear("arm_cloth");
  await wear("wpn_stone_knife");
  await sees("back in wool with the knife", (s) => s.skin && s.cloth === "wool" && s.weapon === "wpn_stone_knife");
  await a.closeTab();
  await a.reopen();
  await sees("and the same after Fen leaves and comes back", (s) => s.skin && s.cloth === "wool" && s.weapon === "wpn_stone_knife" && s.hand === "right");
  const errors = [...a.errors, ...b.errors];
  if (errors.length) { console.log("FAIL page errors", errors.slice(0, 3)); fails.push("errors"); }
} finally {
  await browser.close();
  stack.stop();
}
console.log(fails.length ? `${fails.length} FAILED` : "ALL OK");
process.exit(fails.length ? 1 : 0);
