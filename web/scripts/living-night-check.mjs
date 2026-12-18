// LIVING-02 gameplay check: prey bed down at night and shelter from a storm; by day in fair weather they feed.
//   node scripts/living-night-check.mjs --url http://127.0.0.1:4173/
import { arg, open } from "./lib/harness.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const h = await open({ url, width: 960, height: 540, quality: "low" });
const { V, settle } = h;
const setHour = (hr) => V("setHour", hr);
const fails = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) fails.push(what);
};
const prey = async () => (await V("wild", "over")).filter((m) => m.k !== "wolf" && m.alive);

/** Watches the prey for a while under one sky: the reasons they gave, and the largest share resting at once. */
async function watch(hour, weather) {
  await setHour(hour);
  await V("setWeather", weather);
  await settle(40);
  const whys = new Set();
  let most = 0;
  // a software-rendered frame can be a second or more of game time and the clock runs on, so hold the hour every few frames
  for (let i = 0; i < 150; i++) {
    await setHour(hour);
    await settle(4);
    const now = await prey();
    for (const m of now) whys.add(m.why);
    most = Math.max(most, now.filter((m) => m.ws === "rest").length / Math.max(1, now.length));
  }
  const w = await V("weather");
  console.log(`  hour ${hour} ${weather}: clock ${w.hour?.toFixed(2)}, dark ${w.sky?.dark?.toFixed(2)}, foul ${w.sky?.foul?.toFixed(2)}, resting at most ${most.toFixed(2)}`);
  return { whys, most, sky: w.sky };
}

try {
  await h.enter("Warden");
  await V("god", true);
  const all = await prey();
  check(all.length > 0, `prey animals live in the open lands (${all.length})`);
  // stand outside their sight, inside the range they are simulated in
  await V("teleport", all[0].x - 45, all[0].z, "over");
  await settle(20);
  // the fair day first: an animal that bedded down at night lies on for its whole rest (14 to 30 s), well into a day
  // watch that followed it, and would be counted against the day
  const day = await watch(12, "clear");
  const night = await watch(0.5, "clear");
  const storm = await watch(12, "storm");
  console.log(`  resting at most: day ${day.most.toFixed(2)}, night ${night.most.toFixed(2)}, storm ${storm.most.toFixed(2)}`);
  check(!day.whys.has("bedded down") && !day.whys.has("sheltering"), `on a fair day no animal beds down for the sky (${[...day.whys].join(", ")})`);
  check(night.sky?.dark > 0.6 && day.sky?.dark < 0.2, `the clock held: night dark ${night.sky?.dark?.toFixed(2)}, day dark ${day.sky?.dark?.toFixed(2)}`);
  check(night.whys.has("bedded down"), `at night prey bed down (${[...night.whys].join(", ")})`);
  check(storm.whys.has("sheltering"), `in a storm prey shelter (${[...storm.whys].join(", ")})`);
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} catch (e) {
  console.log("FAIL exception: " + (e?.stack ?? e));
  fails.push("exception");
} finally {
  await h.browser.close();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
