// AI-03 gameplay check: under an open night sky the dead notice you further off and people nearer; by day the reverse.
//   node scripts/foe-night-check.mjs --url http://127.0.0.1:4173/
// A ring of idle foes is set down about the player at a range between their night and day reach, and a few frames
// later the check counts how many have noticed. Needs the benchmark hooks (?bench=1) and a fixed
// 1/60 s step (?fixed=1), so the clock does not run hours on between software-rendered frames; test foes never reach the realm.
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const h = await open({ url, width: 960, height: 540, quality: "low", query: "?bench=1&fixed=1" });
const { V, settle } = h;
const setHour = (hr) => V("setHour", hr);
const fails = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) fails.push(what);
};
// far-apart open spots in Hearthfen & the Giant Forest, one per trial, so an earlier ring does not walk into a later one
const SPOTS = [[-80, 180], [200, 180], [200, -40], [60, 120]];
let spot = 0;

/** Sets down `n` idle `kind` at range `r` under `hour`, and returns the share that noticed the player. */
async function trial(kind, r, hour, n = 6) {
  const [x, z] = SPOTS[spot++];
  await V("teleport", x, z, "over");
  await V("setWeather", "clear");
  await setHour(hour);
  await settle(10);
  const before = new Set((await V("mobs")).map((m) => m.key));
  await V("spawnTest", kind, n, r, true);
  let noticed = 0;
  let ring = [];
  for (let i = 0; i < 4; i++) {
    await setHour(hour);
    await settle(10);
    ring = (await V("mobs")).filter((m) => !before.has(m.key) && m.k === kind);
    noticed = Math.max(noticed, ring.filter((m) => m.st !== "idle" && m.st !== "return").length);
  }
  const w = await V("weather");
  const share = noticed / Math.max(1, ring.length);
  console.log(`  ${kind} at ${r} m, hour ${hour}: dark ${w.sky?.dark?.toFixed(2)}, ${noticed}/${ring.length} noticed (${ring.map((m) => m.st).join(" ")})`);
  return { share, ring: ring.length, dark: w.sky?.dark ?? -1 };
}

try {
  await h.enter("Warden");
  await V("god", true);
  // a bandit sees 13 m by day and about 9 m by night; a skeleton 14 m by day and about 18 m by night
  const banditDay = await trial("bandit", 11, 12);
  const banditNight = await trial("bandit", 11, 0.5);
  const skelDay = await trial("skeleton", 16, 12);
  const skelNight = await trial("skeleton", 16, 0.5);
  check(banditDay.ring > 0 && skelDay.ring > 0, "the test foes were set down");
  check(banditDay.dark < 0.2 && banditNight.dark > 0.6 && skelDay.dark < 0.2 && skelNight.dark > 0.6, "the clock held for every trial");
  check(banditDay.share >= 0.5, `by day a bandit 11 m off notices you (${banditDay.share.toFixed(2)})`);
  check(banditNight.share <= 0.2, `by night a bandit 11 m off does not (${banditNight.share.toFixed(2)})`);
  check(skelDay.share <= 0.2, `by day a skeleton 16 m off does not notice you (${skelDay.share.toFixed(2)})`);
  check(skelNight.share >= 0.5, `by night a skeleton 16 m off does (${skelNight.share.toFixed(2)})`);
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} catch (e) {
  console.log("FAIL exception: " + (e?.stack ?? e));
  fails.push("exception");
} finally {
  await h.browser.close();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
