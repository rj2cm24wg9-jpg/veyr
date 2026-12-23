// EN-02 two-player check: crows are drawn by each client over the carcasses it knows about, with nothing sent. So both players
// must see them gather over the same kill, both must see them burst up when one walks in, and both must see them leave once
// that player has dressed it. Runs against a temporary local realm; no outside requests.
//   npm run mp:build && node scripts/crows-mp-check.mjs
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";

const fails = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) fails.push(what);
};
const KEY = "d4";
const stack = await startStack();
stack.url += (stack.url.includes("?") ? "&" : "?") + "bench=1";
const browser = await launch();
const session = { stack, browser, players: [], size: [640, 360], renderEvery: 12 };
const deer = async (p) => (await p.V("wild", "over")).find((m) => m.key === KEY);
const flock = async (p) => (await p.V("crows")).find((f) => f.key === KEY);
const both = (ps, test, o) => Promise.all(ps.map(async (p) => (await until(async () => test(await flock(p)), o)).ok));

try {
  const a = await newPlayer(session, "Fen");
  const b = await newPlayer(session, "Rowan", { code: a.code });
  for (const p of [a, b]) {
    await p.V("god", true);
    await p.V("setWeather", "clear");
    await p.V("setHour", 12);
  }
  const d = await deer(a);
  check((await a.teleport("over", d.x + 26, d.z)).ok, "Fen stands in the forest");
  check((await until(async () => (await a.online()).runner)).ok, "Fen runs its animals");
  check((await b.teleport("over", d.x + 26, d.z + 4)).ok, "Rowan stands beside Fen");
  await a.V("fell", KEY);
  check((await until(async () => (await deer(b))?.carcass)).ok, "a kill on Fen's side lies dead for Rowan too");
  const wide = { timeout: 60000, every: 300 };
  check((await both([a, b], (f) => f?.mood === "wheel", wide)).every(Boolean), "both see crows gather over it");
  check((await both([a, b], (f) => f?.mood === "feed" && f.down === 5, wide)).every(Boolean), "both see them settle to feed");
  const at = await deer(b);
  await b.teleport("over", at.x + 1.4, at.z);
  check((await both([a, b], (f) => f?.mood === "wheel", wide)).every(Boolean), "Rowan walks in: both see them go up");
  check((await until(async () => /Dress the deer/.test((await b.V("perspective")).prompt ?? ""))).ok, "Rowan is offered the kill");
  await b.page.keyboard.press("KeyE");
  check((await until(async () => !(await deer(b))?.carcass && !(await deer(a))?.carcass, wide)).ok, "dressed for both");
  check((await both([a, b], (f) => !f || f.mood === "leave", wide)).every(Boolean), "both see the crows leave");
  for (const p of [a, b]) check(p.errors.length === 0, `${p.name}: no page errors (${p.errors.slice(0, 2).join("; ")})`);
} catch (e) {
  console.log("FAIL exception: " + (e?.stack ?? e));
  fails.push("exception");
} finally {
  await browser.close();
  stack.stop();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
