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
  const both = (what, timeout) => until(async () => { const s = await Promise.all([a, b].map(banter)); return s.every(what) && s; }, { timeout, every: 250 });
  check((await both((x) => x, 30000)).ok, "speech is there for both");
  // by the stall, in the middle of the morning: the realm pulls the hour back, so it is set again every frame.
  // A frame drawn in software takes far longer than the game time it stands for, so few are drawn.
  for (const [p, x] of [[a, 5], [b, 6.6]]) {
    await p.V("god", true);
    await p.V("renderMin", 90);
    await p.page.evaluate(() => { const hold = () => { window.__veyr.setHour(10); requestAnimationFrame(hold); }; hold(); });
    await p.teleport("over", x, -8);
  }

  // both may start one of their own in the same instant, each before the other's word arrives: then they are let finish, and it is tried again
  let same = null;
  for (let go = 0; go < 3 && !same; go++) {
    const [one, two] = (await both((x) => x.scene, 60000)).value || [];
    if (one && one.scene === two.scene) same = one.scene;
    else {
      console.log(`     ${one ? `both started one at once (${one.scene}, ${two.scene})` : "nobody has said anything yet"}: again`);
      await both((x) => !x.scene, 60000);
    }
  }
  check(same, "they overhear the same people, on the same subject", same);
  const said = await both((x) => x.scene === same && x.line >= 0, 60000);
  check(same && said.ok, "and both hear it said", said.value ? said.value.map((x) => x.line) : null);
  if (shots) for (const p of [a, b]) {
    await p.V("renderMin", 1);
    await p.frames(4);
    await p.page.screenshot({ path: join(shots, `${p === a ? "rowan" : "fen"}.png`) });
    await p.V("renderMin", 90);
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
