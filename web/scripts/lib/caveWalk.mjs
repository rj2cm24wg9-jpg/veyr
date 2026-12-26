// A careful player in a cave, with damage on: walking, fighting what wakes, and reading the journal. For the cave walk checks.
import { toWorld } from "../../src/game/data/zones.ts";

/** `h` from harness.mjs open(), the cave's id, and how to take a named screenshot. */
export function caveWalker(h, cave, shot) {
  const { V, page } = h, X = toWorld(cave, 0, 0).x;
  const state = () => V("state");
  const local = async () => { const s = await state(); return [s.x - X, s.z]; };
  /** A middling sword for the level, no armour, no healing. The realm's bag sync takes a test's sword back, so it is held on to. */
  const SWORD = "wpn_steel_sword";
  const fights = { most: 0, killed: 0, low: 1, met: new Set() };
  /** Every creature in the cave that is up and after you, nearest first. */
  const awake = async () => {
    const s = await state(), x = s.x - X, z = s.z;
    if (fights.max) fights.low = Math.min(fights.low, s.hp / fights.max);
    return (await V("zoneMobs", cave)).filter((m) => m.alive && m.st !== "idle" && m.st !== "return").map((m) => ({ ...m, x: m.x - X, d: Math.hypot(m.x - X - x, m.z - z) })).sort((a, b) => a.d - b.d);
  };
  /** Fights what has come close as a careful player would: out of the way of a blow being wound up, and in when it is spent. */
  const fight = async () => {
    const end = Date.now() + 75_000, from = (await state()).frameN;
    let foes, moving = false, rolled = 0, best = Infinity, since = Date.now(), side = 1;
    const go = async (on) => { if (on !== moving) { moving = on; await page.keyboard[on ? "down" : "up"]("w"); } };
    const all = async () => (await V("zoneMobs", cave)).filter((m) => m.alive).length, before = await all();
    while ((foes = (await awake()).filter((m) => m.d < 11)).length) {
      const m = foes[0], [x, z] = await local(), s = await state();
      fights.most = Math.max(fights.most, foes.length);
      if (!fights.met.has(m.key)) { fights.met.add(m.key); console.log(`      (${m.k} ${m.key} came at ${m.x.toFixed(1)}, ${m.z.toFixed(1)}, ${m.d.toFixed(1)} m from you at ${x.toFixed(1)}, ${z.toFixed(1)})`); }
      if (!s.items.some((i) => i.startsWith(SWORD))) await V("wield", SWORD);
      if (s.hp <= 0) throw new Error(`killed by the ${m.k}`);
      if (Date.now() > end) { await shot("stuck"); throw new Error(`no end to the fight: ${foes.map((f) => `${f.k} ${f.st} ${f.hp} hp at ${f.x.toFixed(1)}, ${f.z.toFixed(1)}`).join("; ")}, you at ${x.toFixed(1)}, ${z.toFixed(1)}, ${s.frameN - from} frames`); }
      // foes come straight at you, and so does this: with a corner of rock between, both push at it for ever, so walk round
      if (m.d < 2.2 || m.d < best - 0.3) { best = m.d; since = Date.now(); }
      else if (Date.now() - since > 5000) { console.log(`      (round the rock from ${x.toFixed(1)}, ${z.toFixed(1)}, the ${m.k} ${m.d.toFixed(1)} m off)`); await go(true); await V("face", Math.atan2(m.x - x, m.z - z) + side * 1.9, 0.15); await page.waitForTimeout(1200); side = -side; best = Infinity; since = Date.now(); continue; }
      await V("face", Math.atan2(m.x - x, m.z - z), 0.15);
      if (m.st === "tell" && (m.d < 4 || m.k === "ghost") && Date.now() - rolled > 900) { rolled = Date.now(); await page.keyboard.press("k"); }
      else if (m.d < 2.2) { await go(false); await page.keyboard.press("j"); }
      else await go(true);
      if (!fights.shot && m.st === "tell" && m.d < 5) { fights.shot = true; await shot("the-fight"); }
      await page.waitForTimeout(50);
    }
    await go(false);
    fights.killed += before - await all();
  };
  /** Walks on the W key through cave-local points, turning toward each; true when the last is reached. Getting no nearer (a fight can end behind a spur of rock), it steps aside, one way and then the other. */
  const walk = async (pts, each) => {
    await page.keyboard.down("w");
    let ok = true;
    for (const [tx, tz] of pts) {
      let end = Date.now() + 60_000, best = Infinity, since = Date.now(), side = 1;
      for (;;) {
        const [x, z] = await local(), off = Math.hypot(tx - x, tz - z);
        if (off < 0.9) break;
        if (Date.now() > end) { ok = false; break; }
        if ((await awake()).some((m) => m.d < 11)) { const t = Date.now(); await page.keyboard.up("w"); await fight(); await page.keyboard.down("w"); end += Date.now() - t; best = Infinity; }
        if (off < best - 0.2) { best = off; since = Date.now(); }
        else if (Date.now() - since > 2500) { console.log(`      (stepped aside at ${x.toFixed(1)}, ${z.toFixed(1)} on the way to ${tx.toFixed(1)}, ${tz.toFixed(1)})`); await V("face", Math.atan2(tx - x, tz - z) + side * 1.9, 0.15); await page.waitForTimeout(900); side = -side; best = Infinity; since = Date.now(); continue; }
        await V("face", Math.atan2(tx - x, tz - z), 0.15);
        if (await each?.(x, z)) { await page.keyboard.up("w"); return true; }
        await page.waitForTimeout(60);
      }
    }
    await page.keyboard.up("w");
    return ok;
  };
  /** Opens the map from its button and reads the journal's pages as a player sees them. */
  const journal = async (name) => {
    await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => /map/i.test(b.getAttribute("aria-label") || ""))?.click());
    await page.waitForSelector(".vm-chart-pin", { state: "attached", timeout: 30_000 });
    const pages = await page.evaluate(() => [...document.querySelectorAll(".vm-sketch")].map((f) => {
      f.scrollIntoView({ block: "center" });
      const b = f.getBoundingClientRect(), cap = f.querySelector("figcaption");
      return { title: f.querySelector("b").textContent, fits: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight && cap.scrollWidth <= cap.clientWidth + 1 };
    }));
    await page.waitForTimeout(300);
    if (name) await shot(name);
    await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.offsetParent && /close/i.test(b.getAttribute("aria-label") || ""))?.click());
    await page.waitForFunction(() => window.__veyr.state().mode === "play", null, { timeout: 30_000 });
    return pages;
  };
  /** Reloads the page and goes on as the same character. h.enter would make a second one if the list is slow to load. */
  const resume = async () => {
    await page.reload();
    await page.waitForSelector(".vm-title");
    await h.click("^Single Player");
    const end = Date.now() + 120_000;
    while (!(await page.evaluate(() => window.__veyr?.state?.()?.mode === "play").catch(() => false))) {
      if (Date.now() > end) throw new Error("never got back into play");
      await h.click("^(Continue|Play)$");
      await page.waitForTimeout(1000);
    }
    await h.settle(4);
  };
  return { X, SWORD, state, local, fights, awake, fight, walk, journal, resume };
}
