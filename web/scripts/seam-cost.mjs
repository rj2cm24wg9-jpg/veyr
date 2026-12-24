// What a seam costs to draw, one build against another, on the same machine and in the same minute.
//   node scripts/seam-cost.mjs --a http://127.0.0.1:5174/ --b http://127.0.0.1:5173/ [--frames 30] [--deep]
// --deep stands at the tip on the deep line instead, with the heap full and the tub in sight.
// Both builds stand at the same copper seam in a phone's viewport, frozen; frames are drawn one at a time, a build in turn,
// each timed until the picture is finished. On a machine with no GPU this is a software renderer: a ratio between two
// builds and nothing else, never a frame rate (Docs/perf/README.md).
import { arg, open, tap } from "./lib/harness.mjs";

const frames = +arg("frames", 30), id = "seam_mine_copper_0", deep = process.argv.includes("--deep");
const load = async (name, url) => {
  const h = await open({ url, width: 844, height: 390, touch: true, seed: 31, query: "?bench=1&weather=zone&tier=low&seed=31" });
  await h.ctx.addInitScript(() => {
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
  await V("renderMin", 24);
  await page.waitForFunction(() => window.__veyr.mining().available);
  if (deep) await page.evaluate(() => localStorage.setItem("veyrmarch.tub." + localStorage.getItem("veyrmarch.char"), JSON.stringify({ z: 74, loads: ["gold", "gold", "silver", "iron"], heap: ["iron", "gold", "sapphire", "graveiron"] })));
  await V("loadZone", "mine");
  await V("teleport", 17004, 12, "mine");
  await settle(6);
  const s = (await V("mining")).nodes.find((n) => n.id === id), dx = -Math.sign(s.x - 17004) * 2.6;
  await V("teleport", s.x + dx, s.z - 1, "mine");
  await V("face", Math.atan2(-dx, 1), 0.24);
  if (deep) { await V("teleport", 16999, 69, "mine"); await V("face", 0, 0.3); }
  await V("camDistance", 5);
  await settle(6);
  console.log(name, "at the seam");
  return { name, ...h };
};
const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const builds = [await load("a", arg("a")), await load("b", arg("b"))]; // in turn: two at once can starve each other at the menus
for (const tier of ["Low", "High"]) {
  for (const { page, V, settle, name } of builds) {
    await V("renderMin", 1);
    await tap(page, "Menu");
    await tap(page, tier);
    await tap(page, "Resume");
    await settle(4);
    const { passes } = await V("excavation"), { tier: ran, mode } = await V("bench");
    console.log(tier, name, ran, mode, "main", JSON.stringify(passes.main), "shadow", JSON.stringify(passes.shadow));
    await page.evaluate(() => window.__freeze(true));
    await page.waitForTimeout(1500);
  }
  const ms = { a: [], b: [] };
  for (let i = 0; i < frames + 4; i++) for (const { page, name } of i % 2 ? builds : [...builds].reverse()) {
    const t = await page.evaluate(() => window.__frame());
    if (i > 3) ms[name].push(t); // the first few settle
  }
  // each pair was drawn back to back, so whatever else the machine was doing fell on both
  console.log(tier, `a ${mid(ms.a).toFixed(1)} ms, b ${mid(ms.b).toFixed(1)} ms; b against a, pair by pair: ${mid(ms.b.map((t, i) => t / ms.a[i])).toFixed(3)} (b slower in ${ms.b.filter((t, i) => t > ms.a[i]).length} of ${frames})`);
  for (const { page, V } of builds) { await page.evaluate(() => window.__freeze(false)); await V("renderMin", 24); }
}
for (const { browser } of builds) await browser.close();
