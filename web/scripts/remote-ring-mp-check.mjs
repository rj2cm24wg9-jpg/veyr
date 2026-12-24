// Two players in Hearthfen: a soft amber ring lies under the other one with a notch the way they face, is small and soft up close,
// widens and brightens further off so it still reads, then is gone, and turns ember red when they are down. Read from the watcher's own scene as it is drawn.
// Temporary local realm; no outside requests.
//   npm run mp:build && node scripts/remote-ring-mp-check.mjs [--shots <folder>] [--port 8787]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", "");
if (shots) mkdirSync(shots, { recursive: true });
const port = Number(arg("port", "8787"));
const fails = [];
const check = (ok, what, more) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}  ${JSON.stringify(more ?? "")}`);
  if (!ok) fails.push(what);
};
const stack = await startStack({ realmPort: port, webPort: port - 4613 });
stack.url += (stack.url.includes("?") ? "&" : "?") + "bench=1";
const browser = await launch();
const open = browser.newContext.bind(browser);
browser.newContext = async (o) => {
  const ctx = await open(o);
  await ctx.addInitScript(() => {
    window.__scenes = [];
    window.__THREE_DEVTOOLS__ = new EventTarget();
    window.__THREE_DEVTOOLS__.addEventListener("observe", (e) => e.detail.isScene && window.__scenes.push(e.detail));
    window.__ring = () => {
      const p = window.__veyr?.online()?.peers[0];
      let ring = null, count = 0;
      for (const scene of window.__scenes) scene.traverse((o) => { if (o.name === "peer-ring") { ring = o; count++; } });
      if (!p || !ring) return null;
      return { count, shown: ring.visible, off: Math.hypot(ring.position.x - p.x, ring.position.z - p.z), y: ring.position.y, yaw: ring.rotation.y,
        opacity: Math.round(ring.material.opacity * 100) / 100, scale: Math.round(ring.scale.x * 100) / 100, colour: ring.material.color.getHexString(), tris: ring.geometry.getAttribute("position").count / 3 };
    };
  });
  return ctx;
};
const session = { stack, browser, players: [], size: [844, 390], renderEvery: 12 };

try {
  const b = await newPlayer(session, "Rowan");
  await b.V("god", true);
  const well = (await b.V("anchors")).well;
  const X = well.x + 3.6, Z = well.z;
  await b.teleport("over", X, Z);
  const a = await newPlayer(session, "Fen", { code: b.code });
  await a.V("god", true);
  await a.V("setHour", 12);
  await a.page.keyboard.press("v");
  /** Fen stands d metres off looking at Rowan; the reading is taken from frames actually drawn */
  const from = async (d) => {
    await a.teleport("over", X, Z + d);
    await a.V("face", Math.PI, 0.24, Math.PI);
    await a.V("renderMin", 1);
    await a.frames(8);
  };
  const read = async (name) => {
    let g;
    await until(async () => { g = await a.page.evaluate(() => window.__ring()); return !!g; }, { timeout: 15000, every: 200 });
    if (shots && name) await a.page.screenshot({ path: join(shots, `${name}.png`) });
    await a.V("renderMin", 12);
    return g;
  };
  await b.V("face", 0, 0.1, 0); // towards Fen
  await from(4);
  const near = await read("1-near");
  check(near?.count === 1 && near.shown && near.off < 0.1, "one ring lies under the other player", near);
  check(near?.colour === "ffb257" && near.opacity > 0.6 && near.opacity < 0.75 && near.scale === 1, "warm amber, small and soft up close", near);
  check(Math.abs(near?.yaw ?? 9) < 0.15, "its notch points the way they face, towards us", near);
  await b.V("face", Math.PI / 2, 0.1, Math.PI / 2);
  await from(4.2);
  const side = await read("2-turned");
  check(Math.abs((side?.yaw ?? 9) - Math.PI / 2) < 0.15, "and turns with them", side);
  await from(18);
  const mid = await read("3-mid");
  check(!!mid && mid.opacity > 0.85 && mid.scale > 1.9, "wider and brighter at 18 m, so it still reads", mid);
  await from(29);
  const thin = await read("3b-thinning");
  check(!!thin && thin.opacity > 0.1 && thin.opacity < 0.7, "then thins", thin);
  await from(40);
  const far = await read("");
  check(!!far && far.opacity < 0.02, "and is gone far off", far);
  await b.V("god", false);
  const fell = await until(async () => { if ((await b.net()).dead) return true; await b.V("takeBlow", 9999, "test"); return (await b.net()).dead; }, { timeout: 12000, every: 250 });
  await from(6);
  await a.page.waitForTimeout(800);
  const down = await read("4-down");
  check(fell.ok && down?.colour === "d9533a" && down.opacity > 0.75, "a downed friend's ring turns ember red", down);
  await from(40);
  const downFar = await read("");
  check(!!downFar && downFar.opacity > 0.15, "and can still be found from further off", downFar);
  const errors = [...a.errors, ...b.errors];
  check(!errors.length, "no page errors", errors.slice(0, 3));
} catch (e) {
  check(false, "exception", String(e?.stack ?? e));
} finally {
  await browser.close();
  stack.stop();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
