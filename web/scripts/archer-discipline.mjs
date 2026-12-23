// DISC-02 browser check (HEADLESS SwiftShader): the Archer Discipline is open; its Techniques open with arrows
// landed (Deadeye) and the level; the journal takes them into focus; and Steady Draw changes a real shot: a full
// draw at a foe 14 m off falls short without it and lands with it. Quick Nock is played for real: a foe swings, the
// player rolls through it with the Dodge key (or, with --touch, the Dodge button), and the next arrow is a critical.
// Needs the test hooks: the Vite dev server, or a VITE_MP_TEST=1 build (npm run mp:build) on vite preview.
//   node scripts/archer-discipline.mjs --url http://127.0.0.1:5173/ --out archer-shots [--touch] [--only draw|nock]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", process.env.HOME + "/archer-shots");
mkdirSync(out, { recursive: true });
const touch = process.argv.includes("--touch"), tag = touch ? "phone" : "desktop";
const url = arg("url", "http://127.0.0.1:5173/");
const { browser, page, V, settle, enter, errors } = await open({ url, width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, serviceWorkers: "block", query: "?bench=1&tier=low&seed=42", seed: 42 });
page.setDefaultTimeout(60000);
const shot = (name) => page.screenshot({ path: join(out, `${tag}-${name}.png`), timeout: 120000 });
const tech = () => V("techniques");
const pressTechnique = (name) => page.locator(".vm-technique", { hasText: name }).evaluate((e) => e.click());
const openDisciplines = async () => {
  if (!(await page.locator(".vm-technique").count())) {
    await page.getByRole("button", { name: "Journal", exact: true }).evaluate((e) => e.click());
    await page.getByRole("button", { name: /^Disciplines/ }).evaluate((e) => e.click());
  }
  await page.locator(".vm-technique").first().waitFor();
};
const closePanel = async () => { await page.keyboard.press("Escape"); await page.waitForTimeout(300); };

/**
 * Arrows, level and focus as the check needs them. The realm keeps the true count of arrows landed and its next
 * answer replaces the hook's, so this is set again right before each shot.
 */
async function hold(...names) {
  const ids = names.map((n) => n.toLowerCase().replace(" ", ""));
  const t = await tech();
  if (!ids.every((id) => t.open.includes(id))) { await V("tally", "bo", 160); await V("setLevel", 20); }
  const cur = (await tech()).focus;
  if (cur.length === ids.length && ids.every((id) => cur.includes(id))) return;
  await openDisciplines();
  for (const [id, name] of [["steadydraw", "Steady Draw"], ["quicknock", "Quick Nock"]])
    if ((await tech()).focus.includes(id) !== ids.includes(id)) await pressTechnique(name);
  await page.waitForFunction((n) => window.__veyr.techniques().focus.length === n, ids.length, { timeout: 15000 });
  await closePanel();
}

const CRITTERS = /rabbit|deer|bird|crow|hen|chicken|fish|sheep|cow/;
/** Loose full draws at a foe `dist` metres off, with `focus` held; a shot counts only if the foe kept its distance. */
async function fullDrawAt(dist, focus) {
  for (let i = 0; i < 8; i++) {
    const st = await V("state");
    const foes = (await V("mobs")).filter((m) => !CRITTERS.test(m.k));
    assert.ok(foes.length, "a foe in this zone");
    const m = foes.sort((a, b) => Math.hypot(a.x - st.x, a.z - st.z) - Math.hypot(b.x - st.x, b.z - st.z))[i % Math.min(4, foes.length)];
    // approach from the side of the foe that faces the zone's middle, so the spot is open ground
    const l = Math.hypot(m.x, m.z) || 1;
    await V("teleport", m.x - (m.x / l) * dist, m.z - (m.z / l) * dist);
    await hold(...focus);
    const r = await page.evaluate(async ([kind, x, z]) => {
      const v = window.__veyr;
      const near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
      const find = (p) => v.mobs().filter((q) => q.k === kind).sort((a, b) => near(a, p) - near(b, p))[0];
      const a = find({ x, z });
      if (!a) return null;
      v.aim(a.x, a.z);
      const focus = v.techniques().focus;
      const gap = near(a, v.state());
      v.swing(true);
      let last = a;
      const until = performance.now() + 4000;
      while (performance.now() < until) {
        await new Promise((r) => requestAnimationFrame(r));
        const q = find(last);
        if (!q || near(q, last) > 3) return { kind, focus, gap, end: near(last, v.state()), lost: a.hp };
        last = q;
        if (q.hp < a.hp) return { kind, focus, gap, end: near(q, v.state()), lost: a.hp - q.hp };
      }
      return { kind, focus, gap, end: near(last, v.state()), lost: 0 };
    }, [m.k, m.x, m.z]);
    if (r) console.log(`  shot ${i + 1}: ${r.kind} at ${r.gap.toFixed(1)} m (${r.end.toFixed(1)} m after), focus ${r.focus.join("+") || "none"}, took ${r.lost}`);
    if (r && Math.min(r.gap, r.end) > 13.2 && Math.max(r.gap, r.end) < 15.5 && r.focus.includes("steadydraw") === focus.includes("Steady Draw")) return r;
  }
  throw new Error("no foe kept its distance for a fair shot");
}

const FOE = "deserter";
/** Stand up to a foe and roll as its blow falls, a little earlier or later each try, until one goes through us. */
async function rollThrough(again = false) {
  if (!again) await V("teleport", 52, 37, "over");
  if (!(await V("online")).mobs.some((m) => m.key?.startsWith("bench-"))) await V("spawnTest", FOE, 1);
  await V("god", false); // the test god is never struck, so nothing could be rolled through
  let late = 0;
  for (let tries = 1; tries <= 16; tries++) {
    const res = await page.evaluate(async ([wait, touch]) => {
      const v = window.__veyr, foe = () => v.online().mobs.find((m) => m.key?.startsWith("bench-"));
      const frame = () => new Promise((r) => requestAnimationFrame(r));
      const until = performance.now() + 12000;
      while (foe()?.st === "tell" && performance.now() < until) await frame();
      while (foe()?.st !== "tell") { if (!foe() || performance.now() > until) return false; await frame(); }
      const t = v.state().time;
      while (v.state().time - t < wait) await frame();
      const f = foe();
      v.aim(f.x, f.z);
      if (touch) void window.tapDodge(); // a real touch on the Dodge button
      else window.dispatchEvent(new KeyboardEvent("keydown", { code: "Space", bubbles: true }));
      const pressed = v.state().time;
      let lag = null;
      for (let i = 0; i < 40; i++) {
        await frame();
        if (lag === null && v.state().action === "dodge") lag = v.state().time - pressed;
        if (v.techniques().nocked) return { ok: true };
      }
      return { ok: false, lag };
    }, [Math.max(0, 0.44 + (tries % 5) * 0.06 - late), touch]);
    if (!touch) await page.evaluate(() => window.dispatchEvent(new KeyboardEvent("keyup", { code: "Space", bubbles: true })));
    if (touch && res && res.lag) late = res.lag; // how long a touch takes to become a roll here
    if (res && res.ok) { await V("god", true); return { kind: FOE, tries }; }
  }
  throw new Error("no roll went through a blow");
}
/** One quick arrow at the staged foe. */
const loose = () => page.evaluate(async () => {
  const v = window.__veyr, foe = () => v.online().mobs.find((m) => m.key?.startsWith("bench-"));
  while (v.state().action !== "none") await new Promise((r) => requestAnimationFrame(r));
  const a = foe(), was = v.techniques().nocked;
  v.aim(a.x, a.z);
  v.swing(false);
  for (let i = 0; i < 90; i++) { await new Promise((r) => requestAnimationFrame(r)); const b = foe(); if (!b || b.hp < a.hp) return { was, after: v.techniques().nocked, lost: a.hp - (b?.hp ?? 0) }; }
  return { was, after: v.techniques().nocked, lost: 0 };
});

try {
  await enter("Archer Check");
  if (touch) {
    // two thumbs: the stick pushed towards the foe, then the Dodge button (a roll with the stick at rest goes backwards)
    const cdp = await page.context().newCDPSession(page);
    const mid = async (q) => { const b = await page.locator(q).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    const send = (type, ...touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    let at, dodge;
    await page.exposeFunction("tapDodge", async () => {
      at ??= { ...(await mid(".vm-stick")), id: 1 };
      dodge ??= { ...(await mid(".vm-dodge")), id: 2 };
      const up = { ...at, y: at.y - 45 };
      await send("touchStart", at);
      await send("touchMove", up);
      await send("touchStart", up, dodge);
      await send("touchEnd");
    });
  }
  await V("god", true);
  await settle(20);

  // 1. Arrows landed without the level open nothing; with the level, both Archer Techniques open
  await V("arrowsTest", 160); // in the save as well, so the realm's own answers agree with it
  await V("tally", "bo", 160);
  assert.deepEqual((await tech()).open, [], "Deadeye without the level");
  await V("setLevel", 20);
  let t = await tech();
  assert.deepEqual(t.open.filter((id) => id === "steadydraw" || id === "quicknock").sort(), ["quicknock", "steadydraw"]);
  console.log("HEADLESS: 160 arrows landed (Deadeye II) + level 20 opens Steady Draw and Quick Nock");

  // 2. the journal shows the Archer Discipline open and takes both into focus (two slots at level 20)
  await openDisciplines();
  await pressTechnique("Steady Draw");
  await pressTechnique("Quick Nock");
  await page.waitForFunction(() => window.__veyr.techniques().focus.length === 2);
  assert.deepEqual((await tech()).focus, ["steadydraw", "quicknock"]);
  await page.locator(".vm-technique", { hasText: "Steady Draw" }).scrollIntoViewIfNeeded();
  await shot("01-archer-discipline-in-focus");
  console.log("HEADLESS: Steady Draw and Quick Nock in focus from the journal");
  await closePanel();

  const only = arg("only", ""); // --only draw or --only nock runs one half
  // 3. a full draw at 14 m: beyond a Hunting Bow's 12 m without Steady Draw, inside its 16 m with it
  await V("give", "wpn_hunting_bow", 1);
  await V("wield", "wpn_hunting_bow");
  await settle(4);
  if (only !== "nock") {
    // (the miss comes first: the journal will not change focus in the middle of a fight, and a hit starts one)
    const without = await fullDrawAt(14, ["Quick Nock"]);
    const withDraw = await fullDrawAt(14, ["Steady Draw", "Quick Nock"]);
    await shot("02-steady-draw-lands");
    assert.ok(withDraw.lost > 0, "Steady Draw carries a full draw to 14 m");
    assert.equal(without.lost, 0, "a Hunting Bow's full draw does not reach 14 m on its own");
  }

  if (only !== "draw") {
    // 4. Quick Nock: roll through a real blow, and the next arrow, only that one, is a certain critical
    const nock = await rollThrough();
    const readied = await loose();
    console.log(`HEADLESS: rolled through a ${nock.kind}'s blow on try ${nock.tries}; the readied arrow took ${readied.lost} (still readied after: ${readied.after})`);
    await shot("03-quick-nock-critical");
    assert.ok(readied.was && !readied.after, "the readied arrow is spent when loosed");
    // the same first arrow of a string, with nothing readied; luck may make one of them a critical, not all
    const plain = [];
    for (let i = 0; i < 3; i++) { await page.waitForTimeout(2500); plain.push(await loose()); }
    console.log("  arrows with nothing readied took " + plain.map((p) => p.lost).join(", "));
    assert.ok(plain.every((p) => !p.was), "nothing is readied without a roll");
    const base = Math.min(...plain.map((p) => p.lost).filter(Boolean));
    assert.ok(readied.lost >= base * 1.4, "the readied arrow is a critical");
    await rollThrough(true);
    await shot("04-quick-nock-readied");
  }

  const bad = errors.filter((e) => !/favicon|fonts\.|ERR_FAILED|net::/.test(e));
  assert.deepEqual(bad, [], "no page errors");
  console.log("DISC-02 browser check passed. Shots in " + out);
} catch (e) {
  await shot("zz-failure").catch(() => {});
  console.error(e);
  console.error("page errors:", errors.slice(0, 10));
  process.exitCode = 1;
} finally {
  await browser.close();
}
