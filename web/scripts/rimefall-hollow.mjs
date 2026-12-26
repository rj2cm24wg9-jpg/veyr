// Past the Stilled Fall on foot: up the crawl to the Warm Hollow, its cache and journal page, the light home, and a page reload, on a production build:
// node --experimental-strip-types scripts/rimefall-hollow.mjs --url http://127.0.0.1:4173/ --out <folder>   (phone, touch, Low, damage on)
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";
import { caveWalker } from "./lib/caveWalk.mjs";
import { CAVE_BY_ID } from "../src/game/data/caves.ts";
import { CAVE_SKETCHES, HOLLOW_WAY, RIME_WAY, STILLED_FALL } from "../src/game/data/caveSketch.ts";

const out = arg("out", "scripts/mp/.build/rimefall-hollow");
mkdirSync(out, { recursive: true });
const t0 = Date.now();
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: +arg("w", 844), height: +arg("h", 390), quality: "low", touch: true, query: "?bench=1&seed=7&tier=low" });
const { V, page } = h;
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}s ${ok ? "ok  " : "FAIL"} ${what}`); };
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const sketch = CAVE_SKETCHES.find((s) => s.id === "warmhollow"), c = CAVE_BY_ID[sketch.cave];
const { X, SWORD, state, fights, awake, walk, journal, resume } = caveWalker(h, c.id, shot);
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
  // the way ends at the edge of the ring: step in to the cache, as anyone would who wants it
  { const [x, z] = HOLLOW_WAY[4], d = Math.hypot(f.x - x, f.z - z); await walk([[f.x + (x - f.x) / d, f.z + (z - f.z) / d]]); }
  await V("face", Math.atan2(f.x - HOLLOW_WAY[4][0], f.z - HOLLOW_WAY[4][1]), 0.05);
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
