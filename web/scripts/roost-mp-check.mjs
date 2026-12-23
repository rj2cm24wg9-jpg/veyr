// EN-02 two-player check of the Mire's crow roost. The crows follow the realm's hour and nothing about them is sent, so the
// check moves the realm's clock (the hour in its heartbeat answers) and both players must see the same evening, night and
// morning. One walking past must put them up for both. Runs against a temporary local realm; no outside requests.
//   npm run mp:build && node scripts/roost-mp-check.mjs
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";

const fails = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) fails.push(what);
};
const stack = await startStack();
stack.url += (stack.url.includes("?") ? "&" : "?") + "bench=1";
const browser = await launch();
const session = { stack, browser, players: [], size: [640, 360], renderEvery: 12 };
let clock = 17;
const roost = (p) => p.V("roost");
const wide = { timeout: 75000, every: 300 };
const both = async (ps, test) => (await Promise.all(ps.map(async (p) => (await until(async () => test(await roost(p)), wide)).ok))).every(Boolean);

try {
  const a = await newPlayer(session, "Fen");
  const b = await newPlayer(session, "Rowan", { code: a.code });
  const ps = [a, b];
  for (const p of ps) {
    await p.page.route("**/rpc/vm_heartbeat", async (route) => {
      const res = await route.fetch();
      const body = await res.json().catch(() => null);
      if (body?.data && typeof body.data.hour === "number") body.data.hour = clock;
      await route.fulfill({ response: res, json: body });
    });
    await p.V("god", true);
    await p.V("setWeather", "clear");
  }
  check((await a.teleport("mire", -4, 126)).ok && (await b.teleport("mire", -6, 122)).ok, "both stand on the Old Causeway");
  check(await both(ps, (r) => r.phase === "day" && r.mood === "away" && !r.shown), "by day neither sees a crow");
  clock = 19.45;
  check(await both(ps, (r) => r.phase === "dusk"), "the realm's clock turns to dusk for both");
  check(await both(ps, (r) => r.mood === "settled" && r.down === 14 && r.shown), "both see fourteen crows settle");
  const [ra, rb] = [await roost(a), await roost(b)];
  check(ra.at.every((q, i) => Math.hypot(...q.map((v, k) => v - rb.at[i][k])) < 0.1), "on the same branches");
  await b.teleport("mire", -13.5, 96);
  check(await both(ps, (r) => r.mood === "coming"), "Rowan walks past: they go up for both");
  await b.teleport("mire", -6, 122);
  check(await both(ps, (r) => r.mood === "settled"), "and settle again for both");
  clock = 22;
  check(await both(ps, (r) => r.mood === "asleep" && !r.shown), "at night both have them asleep, undrawn");
  clock = 6.2;
  check(await both(ps, (r) => r.mood === "leaving" && r.shown), "at dawn both see them burst out");
  check(await both(ps, (r) => r.mood === "away" && !r.shown), "and both see the last of them gone");
  for (const p of ps) check(p.errors.length === 0, `${p.name}: no page errors (${p.errors.slice(0, 2).join("; ")})`);
} catch (e) {
  console.log("FAIL exception: " + (e?.stack ?? e));
  fails.push("exception");
} finally {
  await browser.close();
  stack.stop();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
