// EN-02 gameplay check (veyrmarch.ff.perception): a foe that can neither see nor hear the one it chases gives up within
// about 8 s and goes home, after searching where it last knew them to be; without the flag it keeps on.
//   node scripts/foe-search-check.mjs --url http://127.0.0.1:4173/ [--flag 0]
// A still player stands in a closed 10 m room of unseen test walls; chasing bandits are set down outside it, where they
// can neither reach, see nor (the player being still) hear them. Needs the benchmark hooks (?bench=1).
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
  await V("teleport", -80, 180, "over");
  await V("setWeather", "clear");
  await V("setHour", 12);
  await settle(20);
  const s0 = await V("state");
  const [px, pz] = [s0.x, s0.z];
  for (const [x, z, w, d] of [[px, pz - 5.5, 12, 1], [px, pz + 5.5, 12, 1], [px - 5.5, pz, 1, 12], [px + 5.5, pz, 1, 12]]) await V("testWall", x, z, w, d);
  const before = new Set((await V("mobs")).map((m) => m.key));
  await V("spawnTest", "bandit", 4, 10);
  const t0 = (await V("state")).time;
  let gaveUp = null;
  let ring = [];
  let end = 0;
  // watch for 20 s of game time
  while (end - t0 < 20) {
    await V("setHour", 12);
    await settle(5);
    ring = (await V("mobs")).filter((m) => !before.has(m.key) && m.k === "bandit");
    end = (await V("state")).time;
    if (gaveUp === null && ring.length && ring.every((m) => m.st === "return" || m.st === "idle")) gaveUp = end - t0;
  }
  const s1 = await V("state");
  console.log(`  after ${(end - t0).toFixed(1)} s: ${ring.map((m) => `${m.st}(${Math.hypot(m.x - px, m.z - pz).toFixed(1)} m, lost ${m.lost.toFixed(1)})`).join(" ")}; gave up at ${gaveUp?.toFixed(1) ?? "never"}`);
  check(ring.length === 4, "the test foes were set down");
  check(Math.hypot(s1.x - px, s1.z - pz) < 1 && s1.hp > 0, "the player stood still in the room");
  if (on) check(gaveUp !== null && gaveUp >= 7.5 && gaveUp <= 13, `unseen and unheard, every bandit gave up after about 8 s (${gaveUp?.toFixed(1)} s)`);
  else check(gaveUp === null, "flag off: the bandits keep on, as before");

  // slipping away: bandits chase a player who then stands still 24 m off, beyond the 19.5 m a roused bandit keeps
  // track to; a searching bandit goes to where it last knew them, so it never closes on them, and gives up
  await V("teleport", 200, 180, "over");
  await settle(20);
  const a = await V("state");
  const before2 = new Set((await V("mobs")).map((m) => m.key));
  await V("spawnTest", "bandit", 4, 6);
  await settle(10);
  await V("teleport", a.x + 24, a.z, "over");
  const b = await V("state");
  const t1 = b.time;
  let nearest = Infinity;
  let gaveUp2 = null;
  let ring2 = [];
  let end2 = t1;
  while (end2 - t1 < 16) {
    await V("setHour", 12);
    await settle(5);
    ring2 = (await V("mobs")).filter((m) => !before2.has(m.key) && m.k === "bandit");
    end2 = (await V("state")).time;
    for (const m of ring2) nearest = Math.min(nearest, Math.hypot(m.x - b.x, m.z - b.z));
    if (gaveUp2 === null && ring2.length && ring2.every((m) => m.st === "return" || m.st === "idle")) gaveUp2 = end2 - t1;
  }
  console.log(`  slipped away: nearest bandit came ${nearest.toFixed(1)} m; ${ring2.map((m) => m.st).join(" ")}; gave up at ${gaveUp2?.toFixed(1) ?? "never"}`);
  if (on) check(nearest > 12 && gaveUp2 !== null, `bandits search where the player was, never close in (nearest ${nearest.toFixed(1)} m) and give up (${gaveUp2?.toFixed(1)} s)`);
  else check(nearest < 8, `flag off: bandits run straight to the player as before (nearest ${nearest.toFixed(1)} m)`);
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} catch (e) {
  console.log("FAIL exception: " + (e?.stack ?? e));
  fails.push("exception");
} finally {
  await h.browser.close();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
