// EN-02 gameplay check: a deer is pulled down, crows gather over it, settle, burst up as the player walks in, and leave once
// the carcass is dressed through the real prompt. Also prints draw calls and triangles with and without them.
//   node scripts/crows-check.mjs --url http://127.0.0.1:4173/ [--shots <folder>] [--size 960x540] [--quality low]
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
const KEY = arg("key", "d4");
const flock = async () => (await V("crows")).find((f) => f.key === KEY);
// runs the crows ahead in game time, so a slow software renderer does not decide how long this takes
const wait = async (test, seconds = 60) => {
  for (let t = 0; t < seconds; t++) {
    const f = await flock();
    if (test(f)) return f ?? true;
    await V("crowTime", 1);
  }
  return null;
};
const hide = async () => (await V("state")).items.filter((s) => s.startsWith("mat_leather:")).reduce((a, s) => a + Number(s.split(":")[1]), 0);

try {
  await patientEnter(h, `${url}?bench=1&fixed=1`, "Fen");
  await V("god", true);
  await V("setWeather", "clear");
  await h.view("over", 0, 60, 0, 12);
  const d = (await V("wild", "over")).find((m) => m.key === KEY);
  // stand 20 m off, looking at it
  const stand = async (r) => {
    await V("teleport", d.x, d.z - r, "over");
    await V("face", 0, 0.02);
    await settle(6);
  };
  check(await V("fell", KEY), "a deer is pulled down as a wolf would do it");
  Object.assign(d, (await V("wild", "over")).find((m) => m.key === KEY));
  check(d.carcass, "its carcass lies there to be dressed");
  await stand(20);
  check(!(await flock()), "no crows at first");
  await shot("1-before");
  const up = await wait((f) => f && f.near < 7 && f.up < 6);
  check(up?.mood === "wheel" && up.up > 2 && up.up < 6, `crows wheel over it (${up?.up.toFixed(1)} m up)`);
  await settle(3);
  // only the crows' own draw is switched, in a settled view, so nothing else can move the count
  const cost = {};
  for (const on of [false, true, false, true]) {
    await V("crowDraw", on);
    await settle(3);
    cost[on] = (await V("perfSample")).passes.main;
  }
  console.log(`  same view without crows ${cost.false.calls} calls / ${cost.false.tris} tris, with ${cost.true.calls} / ${cost.true.tris}`);
  check(cost.true.calls - cost.false.calls <= 1, "they cost at most one draw call");
  await shot("2-wheeling");
  const fed = await wait((f) => f?.mood === "feed" && f.down === 5);
  check(!!fed, "left alone, all five settle and feed");
  await stand(9.5);
  await shot("3-feeding");
  await V("teleport", d.x, d.z - 6, "over");
  await settle(4);
  const burst = await flock();
  await V("crowTime", 0.6);
  await settle(2);
  await shot("4-burst");
  check(burst?.mood === "wheel" && burst.startled, "they burst up as the player walks in");
  await V("teleport", d.x, d.z - 1.6, "over");
  await settle(20);
  const had = await hide();
  const prompt = (await V("perspective")).prompt;
  check(/Dress the deer/.test(prompt ?? ""), `the prompt offers the kill (${prompt})`);
  await page.keyboard.press("KeyE");
  for (let i = 0; i < 40 && (await V("wild", "over")).find((m) => m.key === KEY)?.carcass; i++) await settle(15);
  check(!(await V("wild", "over")).find((m) => m.key === KEY)?.carcass, "the carcass is dressed");
  await settle(6);
  check((await hide()) > had, `and pays its hide (${had} to ${await hide()})`);
  check((await wait((f) => !f || f.mood === "leave")) !== null, "the crows leave");
  await settle(3);
  await shot("5-dressed");
  check((await wait((f) => !f)) !== null, "and are gone");
  check(h.errors.length === 0, `no page errors (${h.errors.slice(0, 3).join(" | ")})`);
} catch (e) {
  console.log("FAIL exception: " + (e?.stack ?? e));
  fails.push("exception");
} finally {
  await h.browser.close();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
