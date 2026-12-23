// Past the Stilled Fall on foot: up the crawl to the Warm Hollow, its cache and journal page, the light home, and a page reload, on a production build:
// node --experimental-strip-types scripts/rimefall-hollow.mjs --url http://127.0.0.1:4173/ --out <folder>   (phone, touch, Low, damage on)
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";
import { CAVE_BY_ID } from "../src/game/data/caves.ts";
import { CAVE_SKETCHES, HOLLOW_WAY, RIME_WAY, STILLED_FALL } from "../src/game/data/caveSketch.ts";
import { toWorld } from "../src/game/data/zones.ts";

const out = arg("out", "scripts/mp/.build/rimefall-hollow");
mkdirSync(out, { recursive: true });
const t0 = Date.now();
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: +arg("w", 844), height: +arg("h", 390), quality: "low", touch: true, query: "?bench=1&seed=7&tier=low" });
const { V, page } = h;
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}s ${ok ? "ok  " : "FAIL"} ${what}`); };
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const state = () => V("state");
const sketch = CAVE_SKETCHES.find((s) => s.id === "warmhollow"), c = CAVE_BY_ID[sketch.cave];
const X = toWorld(c.id, 0, 0).x;
const local = async () => { const s = await state(); return [s.x - X, s.z]; };
/** A middling sword for the level, no armour, no healing. The realm's bag sync takes a test's sword back, so it is held on to. */
const SWORD = "wpn_steel_sword";
const fights = { most: 0, killed: 0, low: 1 };
/** Every creature in the cave that is up and after you, nearest first. */
const awake = async () => {
  const s = await state(), x = s.x - X, z = s.z;
  if (fights.max) fights.low = Math.min(fights.low, s.hp / fights.max);
  return (await V("zoneMobs", c.id)).filter((m) => m.alive && m.st !== "idle" && m.st !== "return").map((m) => ({ ...m, x: m.x - X, d: Math.hypot(m.x - X - x, m.z - z) })).sort((a, b) => a.d - b.d);
};
/** Fights what has come close as a careful player would: out of the way of a blow being wound up, and in when it is spent. */
const fight = async () => {
  const end = Date.now() + 75_000;
  let foes, moving = false, rolled = 0;
  const go = async (on) => { if (on !== moving) { moving = on; await page.keyboard[on ? "down" : "up"]("w"); } };
  const all = async () => (await V("zoneMobs", c.id)).filter((m) => m.alive).length, before = await all();
  while ((foes = (await awake()).filter((m) => m.d < 11)).length) {
    const m = foes[0], [x, z] = await local(), s = await state();
    fights.most = Math.max(fights.most, foes.length);
    if (!s.items.some((i) => i.startsWith(SWORD))) await V("wield", SWORD);
    if (s.hp <= 0) throw new Error(`killed by the ${m.k}`);
    if (Date.now() > end) break;
    await V("face", Math.atan2(m.x - x, m.z - z), 0.15);
    if (m.st === "tell" && (m.d < 4 || m.k === "ghost") && Date.now() - rolled > 900) { rolled = Date.now(); await page.keyboard.press("k"); }
    else if (m.d < 2.2) { await go(false); await page.keyboard.press("j"); }
    else await go(true);
    if (!fights.shot && m.st === "tell" && m.d < 5) { fights.shot = true; await shot("2-the-fight"); }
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
      else if (Date.now() - since > 2500) { await V("face", Math.atan2(tx - x, tz - z) + side * 1.9, 0.15); await page.waitForTimeout(900); side = -side; best = Infinity; since = Date.now(); continue; }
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
/** the character on screen, and how many there are */
const who = () => page.evaluate(() => Object.keys(localStorage).filter((k) => /codex/i.test(k)).length + " journals, " + (document.body.innerText.match(/Delver( II)?/i)?.[0] ?? "nobody"));
const says = (t) => page.waitForFunction((t) => document.body.innerText.toLowerCase().includes(t), t.toLowerCase(), { timeout: 15_000 }).then(() => true, () => false);
const budget = async (where) => {
  const p = (await V("benchFrame")).passes;
  check(p.main.calls <= 120 && p.main.tris <= 250_000 && p.shadow.tris === 0, `${where}: inside the Low budget (${p.main.calls} calls, ${p.main.tris} triangles, ${p.shadow.tris} shadow)`);
};
const mine = async () => { const s = await state(), f = (await V("finds")).find((v) => v.id === sketch.find); return { got: f.got, x: f.at.x - X, z: f.at.z, bag: s.bag ?? s.inventory }; };
try {
  await h.enter("Delver");
  await V("god", true); // only until the fall is in front of you
  await V("soloXp", c.level[0]);
  await V("wield", SWORD);
  await V("loadZone", c.id);
  const bank = RIME_WAY.at(-1);
  for (let k = 0; k < 2; k++) { await V("teleport", X + bank[0], bank[1], c.id); await V("soloPlace"); await h.settle(3); }
  await V("face", Math.atan2(STILLED_FALL.x - bank[0], STILLED_FALL.z - bank[1]), 0.05);
  await V("heal");
  fights.max = (await state()).hp;
  await V("god", false);
  // the discovery is yours to look at: nothing comes for you while the light climbs the fall
  let hunted = 0;
  for (let i = 0; i < 16; i++) { hunted = Math.max(hunted, (await awake()).length); await page.waitForTimeout(500); }
  await shot("0-the-view");
  check(!hunted && (await state()).hp === fights.max, `nothing hunts you while you look at the fall (${hunted} awake, ${Math.round((await state()).hp)} of ${fights.max} health)`);
  let j = await journal();
  check(!j.some((p) => p.title === sketch.title), "the page is not in the journal yet");
  check(await walk([[-1.4, 85.5], HOLLOW_WAY[1]]), "past the fall and over the bank");
  await V("face", 0, 0.1); await page.waitForTimeout(1500);
  await shot("1-frost-goes-on");
  check(await walk([HOLLOW_WAY[2], [-4.8, 93.7]]), "into the shaft");
  await V("face", Math.atan2(HOLLOW_WAY[3][0] - HOLLOW_WAY[2][0], HOLLOW_WAY[3][1] - HOLLOW_WAY[2][1]), 0.05); await page.waitForTimeout(1800);
  await shot("2-warm-crack");
  await budget("in the shaft");
  check(await walk([HOLLOW_WAY[3], [-12, 92.4]]), "into the crawl");
  await page.waitForTimeout(700);
  await shot("3-crawl");
  check(await walk([HOLLOW_WAY[4]]) && await says(sketch.title), `the hollow is named as you step in`);
  let f = await mine();
  await V("face", Math.atan2(f.x - HOLLOW_WAY[4][0], f.z - HOLLOW_WAY[4][1]), 0.05); await page.waitForTimeout(1500);
  await shot("4-hollow");
  await budget("in the hollow");
  check(!f.got && await says("Open the cache"), "the cache can be opened");
  check(fights.killed >= 1 && fights.most === 1, `every fight on the way was with one foe (${fights.killed} beaten, at most ${fights.most} at once, never under ${Math.round(fights.low * 100)}% health)`);
  await page.keyboard.press("e");
  await page.waitForTimeout(900);
  await shot("5-opened");
  f = await mine();
  check(f.got, "it opens");
  await page.waitForTimeout(2500);
  j = await journal("6-journal");
  check(j.at(-1)?.title === sketch.title && j.every((p) => p.fits), `the journal has the page, whole on the phone (${j.map((p) => p.title).join(", ")})`);
  await V("face", Math.atan2(HOLLOW_WAY[3][0] - HOLLOW_WAY[4][0], HOLLOW_WAY[3][1] - HOLLOW_WAY[4][1]), 0.05); await page.waitForTimeout(900);
  await shot("7-home-a"); await page.waitForTimeout(900); await shot("7-home-b");
  check(await walk([...HOLLOW_WAY].reverse().slice(1).concat([[-1.4, 84.5], [bank[0], bank[1]]])), "followed the light back to the pool");
  await V("face", Math.atan2(RIME_WAY.at(-2)[0] - bank[0], RIME_WAY.at(-2)[1] - bank[1]), 0.05); await page.waitForTimeout(1500);
  await shot("8-way-home"); await page.waitForTimeout(900); await shot("9-way-home");
  check((await state()).hp > 0, `back alive, on ${Math.round((await state()).hp)} of ${fights.max} health`);
  await V("soloPlace");
  await page.waitForTimeout(3000);
  await resume();
  j = await journal();
  check((await V("finds")).find((v) => v.id === sketch.find).got && j.at(-1)?.title === sketch.title, `after a reload the cache stays open and the page is still there (${await who()}: ${j.map((p) => p.title).join(", ") || "no pages"})`);
  check(!h.errors.length, `no page errors (${h.errors.slice(0, 3).join("; ")})`);
} catch (e) {
  check(false, String(e).split("\n")[0]);
  await shot("crash").catch(() => {});
}
await h.browser.close();
console.log(bad ? `${bad} failed` : "all ok");
process.exit(bad ? 1 : 0);
