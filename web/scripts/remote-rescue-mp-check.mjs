// Two players through a rescue, as each of them sees it: down ("Needs help", red, readable from 18 m), helped ("Tending" on the
// helper), up again (a gold swell of the ring), then nothing. Temporary local realm; no outside requests.
//   npm run mp:build && node scripts/remote-rescue-mp-check.mjs [--shots <folder>] [--port 8787] [--size 1280x720]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", "");
if (shots) mkdirSync(shots, { recursive: true });
const port = Number(arg("port", "8787"));
const size = arg("size", "844x390").split("x").map(Number);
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
const session = { stack, browser, players: [], size, renderEvery: 12 };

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
  /** the tag over the other player and the ring under them, as `p` has them */
  const read = (p) => p.page.evaluate(() => {
    const e = document.querySelector(".vm-doing");
    const ring = window.__ring();
    const shown = !!e && e.style.display !== "none" && e.parentElement.style.display !== "none";
    const box = shown ? e.getBoundingClientRect() : null;
    const onScreen = !!box && box.width > 0 && box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth;
    return { onScreen, tag: shown ? e.textContent : "", opacity: shown ? Number(e.style.opacity || 1) : 0, edge: e?.style.borderColor, colour: ring?.colour, scale: ring?.scale, ring: ring?.opacity };
  });
  const look = async (dz) => {
    await a.teleport("over", X, Z + dz);
    await a.V("face", Math.PI, 0.2, Math.PI);
    await a.V("renderMin", 1);
    await a.frames(6);
    await a.V("renderMin", 12);
  };
  const snap = async (p, name) => {
    if (!shots) return;
    await p.V("renderMin", 1);
    await p.frames(3);
    await p.page.screenshot({ path: join(shots, `${name}.png`) });
    await p.V("renderMin", 12);
  };
  const reach = async (p, ok) => {
    let got;
    const r = await until(async () => { got = await read(p); return ok(got); }, { timeout: 20000, every: 150 });
    return [r.ok, got];
  };

  await b.V("face", 0, 0.1, 0);
  await look(18);
  check((await read(a)).tag === "", "nothing is said of a partner standing about", await read(a));
  await b.V("god", false);
  await until(async () => { if ((await b.net()).dead) return true; await b.V("takeBlow", 9999, "test"); return (await b.net()).dead; }, { timeout: 12000, every: 250 });
  await look(18);
  let [ok, got] = await reach(a, (g) => g.tag === "Needs help" && g.colour === "d9533a");
  check(ok && got.onScreen && got.opacity > 0.9 && got.ring > 0.8 && got.scale > 1.9, "from 18 m: \"Needs help\" and a wide red ring", got);
  await snap(a, "1-needs-help");
  await a.teleport("over", X, Z + 1.6);
  await a.V("face", Math.PI, 0.45, Math.PI);
  const offered = await until(async () => /Revive/i.test(String(await a.V("prompt"))), { timeout: 20000, every: 200 });
  check(offered.ok, "close by, the revive is offered", await a.V("prompt"));
  // watch both screens frame by frame through the pull
  for (const p of [a, b]) await p.page.evaluate(() => {
    const w = (window.__seen = { on: true, tags: [], swell: 0, gold: false });
    const step = () => {
      if (!w.on) return;
      const e = document.querySelector(".vm-doing"), ring = window.__ring();
      const t = e && e.style.display !== "none" ? e.textContent : "";
      if (w.tags[w.tags.length - 1] !== t) w.tags.push(t);
      if (t === "Up again" && ring) { w.swell = Math.max(w.swell, ring.scale); w.gold ||= ring.colour === "ffe6b0"; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  await a.V("interact");
  await a.V("face", Math.PI, 0.08, Math.PI); // the pull is under way: look up and watch them
  [ok, got] = await reach(a, (g) => g.tag === "Up again");
  check(ok && got.onScreen, "the watcher sees them come up: \"Up again\", on screen", got);
  // at once: a re-render takes longer here than the words stay up
  if (shots) await a.page.screenshot({ path: join(shots, "2-up-again.png") });
  [ok, got] = await reach(a, (g) => g.tag === "" && g.colour === "ffb257");
  check(ok && got.scale < 1.3, "then it settles: no tag, the ring small and amber again", got);
  await snap(a, "3-settled");
  const [seenA, seenB] = await Promise.all([a, b].map((p) => p.page.evaluate(() => { window.__seen.on = false; return window.__seen; })));
  check(seenA.gold && seenA.swell > 1.1, "the ring turned gold and swelled as they rose", seenA);
  check(seenB.tags.includes("Tending"), "and the one on the ground saw their helper \"Tending\"", seenB.tags);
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
