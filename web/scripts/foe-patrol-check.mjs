// EN-02 gameplay check (veyrmarch.ff.perception): a guard at rest walks a beat about its post; without the flag it
// idles within a few metres of it as before.
//   node scripts/foe-patrol-check.mjs --url http://127.0.0.1:4173/ [--flag 0]
// Idle soldiers are set down 40 m from the player, beyond their notice, and watched for 30 s of game time. Needs the
// benchmark hooks (?bench=1); test foes never reach the realm.
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const on = arg("flag", "1") !== "0";
const h = await open({ url, width: 960, height: 540, quality: "low", query: "?bench=1", storage: { "veyrmarch.ff.perception": on ? "1" : "0" } });
const { V, settle } = h;
const fails = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) fails.push(what);
};

try {
  await h.enter("Warden");
  await V("god", true);
  await V("teleport", 60, 120, "over");
  await V("setWeather", "clear");
  await V("setHour", 12);
  await settle(20);
  const before = new Set((await V("mobs")).map((m) => m.key));
  await V("spawnTest", "soldier", 6, 40, true);
  const home = new Map((await V("mobs")).filter((m) => !before.has(m.key)).map((m) => [m.key, [m.x, m.z]]));
  const far = new Map();
  const t0 = (await V("state")).time;
  let end = t0;
  let ring = [];
  while (end - t0 < 30) {
    await V("setHour", 12);
    await settle(5);
    ring = (await V("mobs")).filter((m) => home.has(m.key));
    for (const m of ring) {
      const [hx, hz] = home.get(m.key);
      far.set(m.key, Math.max(far.get(m.key) ?? 0, Math.hypot(m.x - hx, m.z - hz)));
    }
    end = (await V("state")).time;
  }
  const dists = [...far.values()];
  const walked = dists.filter((v) => v > 6).length;
  console.log(`  after ${(end - t0).toFixed(1)} s: furthest from post ${dists.map((v) => v.toFixed(1)).join(" ")} m; states ${ring.map((m) => m.st).join(" ")}`);
  check(ring.length === 6 && ring.every((m) => m.st === "idle"), "six soldiers stayed at rest, unaware of the player");
  if (on) check(walked >= 4, `at least four of six walked their beat, over 6 m from their post (${walked})`);
  else check(dists.every((v) => v <= 5), "flag off: every soldier kept within 5 m of its post, as before");
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} catch (e) {
  console.log("FAIL exception: " + (e?.stack ?? e));
  fails.push("exception");
} finally {
  await h.browser.close();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
