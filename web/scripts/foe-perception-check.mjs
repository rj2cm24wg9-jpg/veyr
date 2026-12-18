// EN-02 gameplay check (veyrmarch.ff.perception): a foe sees ahead and hears all round by noise, so a still player
// can stand behind one unnoticed at a range where one in front of it is seen; close by, it senses you from any side.
//   node scripts/foe-perception-check.mjs --url http://127.0.0.1:4173/ [--flag 0]
// With --flag 0 (the flag off, as players have it until it is accepted) a foe notices anyone inside its reach, as before.
// Rings of idle bandits are set down about a still player, facing in or out, and a few frames later the check counts
// how many noticed. Needs the benchmark hooks (?bench=1) and a fixed 1/60 s step (?fixed=1); test foes never reach the realm.
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const on = arg("flag", "1") !== "0";
const h = await open({ url, width: 960, height: 540, quality: "low", query: "?bench=1&fixed=1", storage: { "veyrmarch.ff.perception": on ? "1" : "0" } });
const { V, settle } = h;
const fails = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) fails.push(what);
};
// far-apart open spots in Hearthfen & the Giant Forest, one per trial, so an earlier ring does not walk into a later one
const SPOTS = [[-80, 180], [200, 180], [200, -40], [60, 120]];
let spot = 0;

/** Sets down `n` idle bandits at range `r` facing `face`, and returns the share that noticed the still player. */
async function trial(r, face, n = 6) {
  const [x, z] = SPOTS[spot++];
  await V("teleport", x, z, "over");
  await V("setWeather", "clear");
  await V("setHour", 12);
  await settle(10);
  const before = new Set((await V("mobs")).map((m) => m.key));
  await V("spawnTest", "bandit", n, r, true, face);
  let noticed = 0;
  let ring = [];
  for (let i = 0; i < 4; i++) {
    await settle(10);
    ring = (await V("mobs")).filter((m) => !before.has(m.key) && m.k === "bandit");
    noticed = Math.max(noticed, ring.filter((m) => m.st !== "idle" && m.st !== "return").length);
  }
  const share = noticed / Math.max(1, ring.length);
  console.log(`  bandits at ${r} m facing ${face}: ${noticed}/${ring.length} noticed (${ring.map((m) => m.st).join(" ")})`);
  return { share, ring: ring.length };
}

try {
  await h.enter("Warden");
  await V("god", true);
  // a bandit's reach is 13 m by day; a still player is heard only within about a quarter of it
  const front = await trial(8, "in");
  const back = await trial(8, "out");
  const close = await trial(2.5, "out");
  check(front.ring > 0 && back.ring > 0 && close.ring > 0, "the test foes were set down");
  check(front.share >= 0.5, `bandits facing a still player 8 m off see them (${front.share.toFixed(2)})`);
  if (on) check(back.share <= 0.2, `bandits facing away 8 m off do not hear a still player (${back.share.toFixed(2)})`);
  else check(back.share >= 0.5, `flag off: bandits facing away 8 m off notice the player as before (${back.share.toFixed(2)})`);
  check(close.share >= 0.5, `bandits 2.5 m off sense a player behind them (${close.share.toFixed(2)})`);
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} catch (e) {
  console.log("FAIL exception: " + (e?.stack ?? e));
  fails.push("exception");
} finally {
  await h.browser.close();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
