// What a frame in a hand-dug tunnel costs at phone Low, one build against another, on the same machine in the same minute.
//   node scripts/dig-cost.mjs --a http://127.0.0.1:5174/ --b http://127.0.0.1:5173/ [--frames 30] [--out dir]
// Both builds (made with VITE_MP_TEST=1, which keeps the hook that hands out a pick) dig the same tunnel in the same world,
// first person in a phone's viewport, and are then frozen; frames are drawn one at a time, a build in turn, each timed until
// the picture is finished. On a machine with no GPU this is a software renderer: a ratio between two builds, or between two
// views, and never a frame rate (Docs/perf/README.md).
import assert from "node:assert/strict";
import { arg, open } from "./lib/harness.mjs";

const frames = +arg("frames", 30), out = arg("out", ""), EAST = Math.PI / 2;
const load = async (name, url) => {
  const h = await open({ url, width: 844, height: 390, touch: true, seed: 31, serviceWorkers: "block", query: "?bench=1&weather=zone&tier=low",
    storage: { "veyrmarch.view": JSON.stringify({ first: true, bob: 0 }) } });
  await h.ctx.addInitScript(() => {
    // a world's rock comes from its id: the same numbers give both builds the same world
    let s = 97;
    const byte = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 16 & 255;
    crypto.getRandomValues = (a) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < b.length; i++) b[i] = byte(); return a; };
    crypto.randomUUID = () => { const b = [...crypto.getRandomValues(new Uint8Array(16))].map((v) => v.toString(16).padStart(2, "0")).join(""); return `${b.slice(0, 8)}-${b.slice(8, 12)}-4${b.slice(13, 16)}-8${b.slice(17, 20)}-${b.slice(20)}`; };
    const real = performance.now.bind(performance), raf = requestAnimationFrame.bind(window);
    let queue = [], at = null;
    performance.now = () => at ?? real();
    window.requestAnimationFrame = (f) => (at === null ? raf((t) => (at === null ? f(t) : queue.push(f))) : queue.push(f));
    window.__freeze = (on) => { at = on ? real() : null; if (!on) { const now = queue; queue = []; for (const f of now) raf(f); } };
    window.__frame = () => {
      const gl = document.querySelector("canvas").getContext("webgl2"), t = real();
      at += 1000 / 60;
      const now = queue; queue = [];
      for (const f of now) f(at);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); // waits for the drawing to be done
      return real() - t;
    };
  });
  const { page, V, settle } = h;
  await h.enter("Quarrier");
  await V("god", true);
  await V("setHour", 15);
  await V("renderMin", 60);
  await V("teleport", -70, 20, "over");
  await settle(4);
  const row = await page.evaluate(() => {
    const { groundIs } = window.__veyr, top = Math.floor(window.__veyr.state().y);
    const whole = (i, l, low, high) => { for (let j = low; j <= high; j++) if (!groundIs(i, j, l)) return false; return true; };
    for (let l = 14; l < 30; l++) { let ok = whole(-70, l, top - 9, top - 3); for (let i = -69; ok && i < -64; i++) ok = whole(i, l, top - 9, top - 6); if (ok) return l; }
    return null;
  });
  assert.ok(row !== null, "solid ground to dig in");
  await V("homesteadTestFund", [["wpn_iron_pick", 1]]);
  await V("teleport", -70, row, "over");
  await page.keyboard.press("Digit1");
  await settle(4);
  const cut = async (pitch) => {
    await V("face", EAST, pitch);
    await settle(3);
    const { target, blocks } = await V("dug");
    if (!target) return;
    await V("press", "workDown");
    await page.waitForFunction((n) => window.__veyr.dug().blocks.length > n, blocks.length, { timeout: 90000 });
    await V("press", "workUp");
    await settle(3);
  };
  for (const pitch of [1.4, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 1.5]) await cut(pitch);
  for (let i = 0; i < 4; i++) {
    for (const pitch of [0.05, 0.6]) await cut(pitch);
    const goal = Math.floor((await V("state")).x) + 1.6;
    await page.keyboard.down("KeyW");
    await page.waitForFunction((x) => window.__veyr.state().x > x, goal, { timeout: 60000 }).catch(async () => {
      const { x, y, z, mode } = await V("state"), { target, blocks } = await V("dug");
      throw new Error(`${name} could not walk to ${goal}: ${JSON.stringify({ x, y, z, mode, target, blocks })}`);
    });
    await page.keyboard.up("KeyW");
    await settle(3);
  }
  const s = await V("state");
  assert.ok((await V("dug")).under, "in the tunnel");
  console.log(name, "in the tunnel at", s.x.toFixed(2), s.y.toFixed(2), s.z.toFixed(2));
  return { name, row, ...h };
};
const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const builds = await Promise.all([load("a", arg("a")), load("b", arg("b"))]);
const shape = async ({ V }) => JSON.stringify((await V("dug")).blocks);
assert.equal(await shape(builds[0]), await shape(builds[1]), "both builds dug the same blocks");
for (const [view, yaw, pitch, up] of [["wall at arm's length", EAST, 0.1], ["back along the tunnel", -EAST, 0.1], ["open ground above", EAST, 0.1, true]]) {
  for (const { page, V, settle, name, row } of builds) {
    await V("renderMin", 1);
    if (up) await V("teleport", -80, row, "over");
    await V("face", yaw, pitch);
    await settle(4);
    const { passes } = await V("dug");
    console.log(view, name, "main", JSON.stringify(passes.main), "shadow", JSON.stringify(passes.shadow));
    if (out) await page.screenshot({ path: `${out}/cost-${name}-${view.split(" ")[0]}.png`, timeout: 90000 });
    await page.evaluate(() => window.__freeze(true));
    await page.waitForTimeout(500);
  }
  const ms = { a: [], b: [] };
  for (let i = 0; i < frames + 4; i++) for (const { page, name } of i % 2 ? builds : [...builds].reverse()) {
    const t = await page.evaluate(() => window.__frame());
    if (i > 3) ms[name].push(t); // the first few settle
  }
  // each pair was drawn back to back, so whatever else the machine was doing fell on both
  console.log(`${view}: a ${mid(ms.a).toFixed(1)} ms, b ${mid(ms.b).toFixed(1)} ms; b against a, pair by pair: ${mid(ms.b.map((t, i) => t / ms.a[i])).toFixed(3)} (b slower in ${ms.b.filter((t, i) => t > ms.a[i]).length} of ${frames})`);
  for (const { page, V } of builds) { await page.evaluate(() => window.__freeze(false)); await V("renderMin", 60); }
}
for (const { browser } of builds) await browser.close();
