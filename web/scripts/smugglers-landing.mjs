// The Smugglers' Cut on foot from the mouth: along the lantern cable to the far landing, the lift's warning and drop, the tally board, the journal page and a page reload, on a production build:
// node --experimental-strip-types scripts/smugglers-landing.mjs --url http://127.0.0.1:4173/ --out <folder>   (phone, touch, Low, damage on; --desktop 1 for a 1280 x 720 window with keys; --from landing to start at the gallery)
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";
import { caveWalker } from "./lib/caveWalk.mjs";
import { CAVE_BY_ID } from "../src/game/data/caves.ts";
import { CUT_TOP } from "../src/game/world/cut-lamps.ts";
import { CAVE_SKETCHES, CUT_LIFT, CUT_RING, CUT_TALLY, CUT_WAY } from "../src/game/data/caveSketch.ts";

const out = arg("out", "scripts/mp/.build/smugglers-landing");
mkdirSync(out, { recursive: true });
const t0 = Date.now(), desktop = arg("desktop", "") === "1";
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: desktop ? 1280 : 844, height: desktop ? 720 : 390, quality: "low", touch: !desktop, query: "?bench=1&seed=7&tier=low" });
const { V, page } = h;
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}s ${ok ? "ok  " : "FAIL"} ${what}`); };
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const sketch = CAVE_SKETCHES.find((s) => s.id === "farlanding"), c = CAVE_BY_ID[sketch.cave];
const { X, SWORD, state, local, fights, awake, walk, journal, resume } = caveWalker(h, c.id, shot);
const says = (t, timeout = 15_000) => page.waitForFunction((t) => document.body.innerText.toLowerCase().includes(t), t.toLowerCase(), { timeout }).then(() => true, () => false);
const look = async (x, z) => { const [a, b] = await local(); await V("face", Math.atan2(x - a, z - b), 0.05); };
const budget = async (where) => {
  const p = (await V("benchFrame")).passes;
  check(p.main.calls <= 120 && p.main.tris <= 250_000 && p.shadow.tris === 0, `${where}: inside the Low budget (${p.main.calls} calls, ${p.main.tris} triangles, ${p.shadow.tris} shadow)`);
};
try {
  await h.enter("Delver");
  await V("god", true); // only until you stand in the mouth
  await V("soloXp", c.level[0]);
  await V("wield", SWORD);
  await V("loadZone", c.id);
  for (let k = 0; k < 2; k++) { await V("teleport", X, 3, c.id); await V("soloPlace"); await h.settle(3); }
  const near = arg("from", "") === "landing";
  if (near) { await V("teleport", X - 0.9, 67.6, c.id); await V("soloPlace"); await h.settle(3); }
  await V("face", 0, 0.05);
  await V("heal");
  fights.max = (await state()).hp;
  await V("god", false);
  await page.waitForTimeout(2500);
  if (!near) {
    await shot("0-mouth");
    await budget("at the mouth");
    // the lift's other end: nothing to ride until you have been to the far one
    await walk([[-0.2, 4.4]]); await look(CUT_TOP.x, CUT_TOP.z);
    check(await says("Look down the shaft") && !(await says("Ride the lift", 1500)), "at the mouth the shaft is empty, and says so");
    await shot("0-shaft");
    check(await walk(CUT_WAY.slice(1, 3)), "down the cable to the first hall");
    await look(CUT_WAY[3][0], CUT_WAY[3][1]); await page.waitForTimeout(1200);
    await shot("1-first-sign");
    check(await walk(CUT_WAY.slice(3, 5)), "past the first sign to the Old Workings");
    await look(CUT_WAY[5][0], CUT_WAY[5][1]); await page.waitForTimeout(1200);
    await shot("2-fork");
    check(!(await journal()).length, "the page is not in the journal yet");
    check(await walk([...CUT_WAY.slice(5, 7), [-0.9, 67.6]]), "through the Echoing Hall to the gallery");
    check(fights.killed >= 2, `fought through on foot (${fights.killed} beaten, at most ${fights.most} at once, never under ${Math.round(fights.low * 100)}% health)`);
  }
  const named = says(sketch.title, 120_000);
  check(await walk([[-1.9, 70.2]]) && await Promise.race([named, page.waitForTimeout(15_000).then(() => false)]), "the landing is named as it opens up");
  const hp = (await state()).hp;
  await look(CUT_LIFT.x, CUT_LIFT.z);
  let hunted = 0;
  for (let i = 0; i < 8; i++) { hunted = Math.max(hunted, (await awake()).length); await page.waitForTimeout(500); }
  await shot("3-first-sight");
  check(!hunted && (await state()).hp >= hp, `nothing hunts you while you look (${hunted} awake)`);
  await budget("at first sight");
  await walk([[-4.2, 74.4]]);
  await look(CUT_LIFT.x, CUT_LIFT.z);
  // the warning is drawn on a clock, so the shots are a strip through it
  for (let i = 0; i < 9; i++) { await shot(`4-drop-${i}`); await page.waitForTimeout(250); }
  check((await state()).hp >= hp, "the drop hurts nobody");
  await budget("under the cage");
  await walk([[-5.6, 76.7]]);
  await look(CUT_TALLY.x, CUT_TALLY.z); await page.waitForTimeout(900);
  check(await says("Read the tally board"), "the board can be read");
  await shot("5-board");
  await page.keyboard.press("e");
  check(await says("stand clear of the ring"), "it says what the knocking means");
  await shot("6-read");
  // the thing to do here: knock back, and be out of the ring when it comes down
  const fence = [CUT_LIFT.x + 1.95, CUT_LIFT.z + 0.2], clear = [CUT_LIFT.x + 3.4, CUT_LIFT.z + 0.2];
  const knock = async () => {
    // round the board and in at the open side of the fence; the rails stand further out
    if ((await local())[1] < 78) await walk([[-3.9, 77.4]]);
    await walk([[fence[0] - 0.6, fence[1]]], async (x, z) => Math.hypot(x - CUT_LIFT.x, z - CUT_LIFT.z) < 2.08);
    const ok = await says("Knock three times");
    // the prompt goes when the knock is taken; a frame here can outlast a press
    const taken = () => page.waitForFunction(() => !document.body.innerText.toLowerCase().includes("knock three times"), null, { timeout: 2500 }).then(() => true, () => false);
    for (let i = 1; i <= 3; i++) { await page.keyboard.press("e", { delay: 120 }); if (await taken()) { if (i > 1) console.log(`      (took ${i} presses)`); break; } }
    const [x, z] = await local();
    return ok && Math.hypot(x - CUT_LIFT.x, z - CUT_LIFT.z) < CUT_RING.r;
  };
  await page.waitForTimeout(1500);
  const beaten = fights.killed;
  let came = 0;
  const watch = setInterval(() => void awake().then((l) => { came = Math.max(came, l.length); }, () => {}), 700);
  check(await knock(), "you can knock from the fence");
  let full = (await state()).hp;
  await shot("7-knocked");
  check(await says("comes down on you"), "stay in the ring and it lands on you");
  let now = (await state()).hp;
  check(now < full && now > full * 0.8, `it costs a little (${Math.round(full)} to ${Math.round(now)})`);
  check(await knock(), "you can knock again once it is wound up");
  full = (await state()).hp;
  await V("face", Math.PI / 2, 0.05);
  await walk([clear]);
  await look(CUT_LIFT.x, CUT_LIFT.z);
  check(await says("Out in time"), "step out and it misses");
  await shot("8-clear");
  // what it opens: the lamps come up from the ring toward the mouth, and the board has the next step
  await look(CUT_WAY[7][0], CUT_WAY[7][1]);
  for (let i = 0; i < 4; i++) { await shot(`8-lamps-${i}`); await page.waitForTimeout(700); }
  clearInterval(watch);
  check(!came && fights.killed === beaten, `nobody comes for you from the first knock to the lit lamps (${came} awake, ${fights.killed - beaten} fought)`);
  await budget("with the lamps lit");
  now = (await state()).hp;
  check(now >= full, `and costs nothing (${Math.round(full)} to ${Math.round(now)})`);
  await walk([[-3.4, 77.2], [-5.4, 75.9]]);
  await look(CUT_TALLY.x - 1.4, CUT_TALLY.z); await page.waitForTimeout(900);
  await says("Read the tally board");
  await shot("9-board-onward");
  await page.keyboard.press("e");
  check(await says("Follow the lamps out, then east"), "the board has the next step");
  let j = await journal("9-journal");
  check(j.at(-1)?.title === sketch.title && j.every((p) => p.fits), `the journal has the page, whole on the phone (${j.map((p) => p.title).join(", ") || "no pages"})`);
  check((await walk([[-4.1, 77.5], [-4.1, 84.5]])) && (await state()).hp > 0, `on past it to the pool, on ${Math.round((await state()).hp)} of ${fights.max} health (${fights.killed} beaten, at most ${fights.most} at once)`);
  // and the way out: lamp by lamp to the mouth
  check(await walk([[-4.1, 77.5], [-1.9, 70.2], ...CUT_WAY.slice(5, 7).reverse()]), "back out along the lamps to the Old Workings");
  await look(CUT_WAY[4][0], CUT_WAY[4][1]); await page.waitForTimeout(1200);
  await shot("10-way-out");
  await budget("on the way out");
  // it is said as you come up to the last lamps, and may be gone again by the time a slow machine has you at the very mouth
  const told = says("go east", 240_000);
  check(await walk(CUT_WAY.slice(0, 5).reverse()), "and on to the mouth");
  check(await Promise.race([told, page.waitForTimeout(15_000).then(() => false)]), "where the lamps end you are told which way to go");
  await shot("11-mouth");
  await V("soloPlace");
  await page.waitForTimeout(3000);
  await resume();
  await look(CUT_WAY[1][0], CUT_WAY[1][1]); await page.waitForTimeout(1500);
  await shot("12-reloaded");
  check(await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("veyrmarch.cutlift.") && localStorage[k] === "clear")), "after a reload the lamps are still yours");
  j = await journal();
  check(j.at(-1)?.title === sketch.title, `after a reload the page is still there (${j.map((p) => p.title).join(", ") || "no pages"})`);
  check(!h.errors.length, `no page errors (${h.errors.slice(0, 3).join("; ")})`);
} catch (e) {
  check(false, String(e).split("\n")[0]);
  await shot("crash").catch(() => {});
}
await h.browser.close();
console.log(bad ? `${bad} failed` : "all ok");
process.exit(bad ? 1 : 0);
