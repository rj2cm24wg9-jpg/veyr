// EN-02 gameplay check: one evening, night and morning at the Mire's roost, seen from the Old Causeway. Crows come in at dusk,
// settle on real branches, go up when the player walks past, sleep without a draw call, and scatter at dawn.
//   node scripts/roost-check.mjs --url http://127.0.0.1:4173/ [--shots <folder>] [--size 960x540] [--quality low]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";
import { patientEnter } from "./lib/patient-enter.mjs";

const url = arg("url", "http://127.0.0.1:4173/");
const shots = arg("shots", "");
const [width, height] = arg("size", "960x540").split("x").map(Number);
if (shots) mkdirSync(shots, { recursive: true });
const h = await open({ url: "x", width, height, quality: arg("quality", "low") });
const { V, page, settle } = h;
const fails = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) fails.push(what);
};
const shot = (n) => (shots ? page.screenshot({ path: join(shots, `${n}.png`) }) : null);
const roost = () => V("roost");
const TREE = [-24, 94.6];
/** on the causeway, looking at the trees */
const stand = async (x, z) => {
  await V("teleport", 9000 + x, z, "mire");
  await V("face", Math.atan2(TREE[0] - x, TREE[1] - z), -0.05);
  await settle(3);
};
const hour = async (n) => {
  await V("setHour", n);
  await settle(2);
};
// runs the crows ahead in game time, so a slow software renderer does not decide how long this takes
const until = async (mood, seconds = 60) => {
  for (let t = 0; t < seconds && (await roost()).mood !== mood; t++) await V("crowTime", 1);
  await settle(2);
  return roost();
};
const calls = async () => (await V("perfSample")).passes.main.calls;

try {
  // High under software rendering takes minutes to load
  await patientEnter(h, `${url}?bench=1&fixed=1`, "Fen", 540000);
  await V("god", true);
  await V("setWeather", "clear");
  await h.view("mire", 0, 130, Math.PI, 17);
  await stand(-4, 126);
  let r = await roost();
  check(r.mood === "away" && !r.shown, "no crows at the trees by day");
  await hour(19.3);
  await shot("1-before");
  await hour(19.45);
  await V("crowTime", 9);
  await settle(2);
  r = await roost();
  check(r.mood === "coming" && r.birds === 14 && r.shown, `at dusk fourteen crows come in (${r.birds})`);
  await shot("2-coming");
  r = await until("settled");
  check(r.mood === "settled" && r.down === 14, `they settle on the branches (${r.down} perched)`);
  check(r.at.every(([, y]) => y > 6), "high in the tree");
  await shot("3-settled");
  const cost = {};
  for (const on of [false, true, false, true]) {
    await V("crowDraw", on);
    await settle(3);
    cost[on] = await calls();
  }
  check(cost.true - cost.false <= 1, `perched in view they cost at most one draw (${cost.false} without, ${cost.true} with)`);
  await stand(-13.5, 96);
  r = await roost();
  check(r.mood === "coming", "walking past on the causeway puts them up");
  await V("crowTime", 1.5);
  await settle(2);
  await shot("4-startled");
  await stand(-4, 126);
  r = await until("settled");
  check(r.mood === "settled", "they settle again once the player has passed");
  await hour(21.5);
  r = await until("asleep", 40);
  check(r.mood === "asleep" && !r.shown, "at full dark they tuck in, and nothing is drawn");
  const night = {};
  for (const on of [false, true]) {
    await V("crowDraw", on);
    await settle(3);
    night[on] = await calls();
  }
  check(night.true === night.false, `asleep they cost no draw call (${night.false} and ${night.true})`);
  await shot("5-night");
  await hour(6.2);
  r = await until("leaving", 5);
  await V("crowTime", 2.2);
  await settle(1);
  check(r.mood === "leaving" && r.shown, "at dawn they burst out");
  await shot("6-dawn");
  r = await until("away", 30);
  check(r.mood === "away" && !r.shown, "scatter, and are gone for the day");
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} catch (e) {
  console.log("FAIL exception: " + (e?.stack ?? e));
  fails.push("exception");
} finally {
  await h.browser.close();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
