// VOICE-02: two friends in Hearthfen overhear the same conversation. Whoever's game starts it tells the other's which it is, by name;
// no sound is sent, and each hears it from where they stand. Temporary local realm; no outside requests.
//   npm run mp:build && node scripts/voice-mp-check.mjs [--port 8787] [--shots <folder>]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", ""), port = Number(arg("port", "8787"));
if (shots) mkdirSync(shots, { recursive: true });
const fails = [];
const check = (ok, what, more) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}  ${JSON.stringify(more ?? "")}`);
  if (!ok) fails.push(what);
};
const stack = await startStack({ realmPort: port, webPort: port - 4613 });
const browser = await launch();
const session = { stack, browser, players: [], size: [844, 390], renderEvery: 12 };
const banter = async (p) => (await p.V("speech"))?.banter;

try {
  const a = await newPlayer(session, "Rowan");
  const b = await newPlayer(session, "Fen", { code: a.code });
  // by the stall, in the middle of the morning: the realm pulls the hour back, so it is set again every frame
  for (const [p, x] of [[a, 5], [b, 6.6]]) {
    await p.V("god", true);
    await p.page.evaluate(() => { const hold = () => { window.__veyr.setHour(10); requestAnimationFrame(hold); }; hold(); });
    await p.teleport("over", x, -8);
  }
  check((await until(async () => (await banter(a)) && (await banter(b)), { timeout: 30000 })).ok, "speech is there for both");

  const both = await until(async () => { const s = [await banter(a), await banter(b)]; return s.every((x) => x.scene) && s; }, { timeout: 90000, every: 250 });
  const [one, two] = both.value ?? [];
  check(both.ok && one.scene === two.scene, "they overhear the same people, on the same subject", { Rowan: one, Fen: two });
  const said = await until(async () => { const s = [await banter(a), await banter(b)]; return s.every((x) => x.line >= 0) && s; }, { timeout: 90000, every: 250 });
  check(said.ok, "and both hear it said", said.value?.map((x) => x.line));
  if (shots) for (const p of [a, b]) {
    await p.V("renderMin", 1);
    await p.frames(4);
    await p.page.screenshot({ path: join(shots, `${p === a ? "rowan" : "fen"}.png`) });
    await p.V("renderMin", 12);
  }
  const [heardA, heardB] = await Promise.all([a, b].map((p) => p.V("speech")));
  check(heardA.lines === heardB.lines, "with the same recordings to hand", heardA.lines);
} catch (e) {
  fails.push(e.message);
  console.log(`FAIL ${e.message}`);
}
await browser.close();
stack.stop();
console.log(fails.length ? `\n${fails.length} failed` : "\nall ok");
process.exit(fails.length ? 1 : 0);
