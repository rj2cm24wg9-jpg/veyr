// The Smugglers' Cut as one errand, by somebody new to it: the shut wage box at the mouth, in on foot, the lift up, the nineteenth lamp, what the box holds, and that it is still yours after a page reload. On a production build:
// node --experimental-strip-types scripts/cut-share.mjs --url http://127.0.0.1:4173/ --out <folder>   (phone, touch, Low, damage on; --desktop 1 for 1280 x 720; --from landing to skip the walk in; --from top to skip the lift as well)
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";
import { caveWalker } from "./lib/caveWalk.mjs";
import { CAVE_BY_ID } from "../src/game/data/caves.ts";
import { CUT_LIFT, CUT_TALLY, CUT_WAY } from "../src/game/data/caveSketch.ts";
import { CUT_BOX, CUT_LAST } from "../src/game/world/cut-lamps.ts";
import { ENDS } from "../src/game/world/cut-ride.ts";

const out = arg("out", "scripts/mp/.build/cut-share"), desktop = arg("desktop", "") === "1", from = arg("from", "mouth"), HELM = "arm_delver_head";
mkdirSync(out, { recursive: true });
const t0 = Date.now(), c = CAVE_BY_ID.cave_smugglers;
const h = await open({ url: arg("url", "http://127.0.0.1:4173/"), width: desktop ? 1280 : 844, height: desktop ? 720 : 390, quality: "low", touch: !desktop, query: "?bench=1&seed=7&tier=low" });
const { V, page } = h;
let bad = 0;
const check = (ok, what) => { if (!ok) bad++; console.log(`${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}s ${ok ? "ok  " : "FAIL"} ${what}`); };
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
const { X, SWORD, state, local, fights, walk, journal, resume } = caveWalker(h, c.id, shot);
const has = (t) => page.evaluate((t) => document.body.innerText.toLowerCase().includes(t), t.toLowerCase());
const says = (t, timeout = 30_000) => page.waitForFunction((t) => document.body.innerText.toLowerCase().includes(t), t.toLowerCase(), { timeout }).then(() => true, () => false);
const look = async (x, z) => { const [a, b] = await local(); await V("face", Math.atan2(x - a, z - b), 0.05); };
const stand = async (x, z) => { for (let k = 0; k < 2; k++) { await V("teleport", X + x, z, c.id); await V("soloPlace"); await h.settle(3); } };
const press = () => page.keyboard.press("e", { delay: 120 });
let calls = 0, tris = 0, shadow = 0;
const count = async () => { const p = (await V("benchFrame")).passes; calls = Math.max(calls, p.main.calls); tris = Math.max(tris, p.main.tris); shadow = Math.max(shadow, p.shadow.tris); };
const find = async () => (await V("finds")).find((f) => f.id === CUT_BOX.id);
const helms = async () => (await state()).items.filter((i) => i.startsWith(HELM)).length;
/** Up to the box from the way through, and look at it. */
const upTo = async (name) => {
  await walk([[0.9, 4.7]]);
  await walk([[CUT_BOX.x, CUT_BOX.z]], async (x, z) => Math.hypot(x - CUT_BOX.x, z - CUT_BOX.z) < 1.25);
  await look(CUT_BOX.x, CUT_BOX.z); await page.waitForTimeout(900);
  await shot(name); await count();
};
try {
  await h.enter("Delver");
  await V("soloXp", c.level[0]);
  await V("wield", SWORD);
  if (from === "top") await page.evaluate(() => localStorage.setItem("veyrmarch.cutlift." + (localStorage.getItem("veyrmarch.char") ?? "local"), "clear"));
  await V("loadZone", c.id);
  await stand(0.4, 2.4);
  fights.max = (await state()).hp;
  if (from !== "top") {
    await look(CUT_BOX.x, CUT_BOX.z); await page.waitForTimeout(900);
    await shot("0-coming-in"); await count();
    const at = (await find()).at;
    check(at && Math.hypot(at.x - X - CUT_BOX.x, at.z - CUT_BOX.z) < 0.05, `the box is where it was put (${at && (at.x - X).toFixed(2)}, ${at?.z.toFixed(2)})`);
    await upTo("1-shut");
    check(await says("Try the lid of the wage box") && !(await has("Open the cache")), "you can try the lid, and not open it");
    // from every side you can get to, turned every way
    for (const [x, z] of [[1.6, 4.2], [2.4, 5.0], [2.9, 4.7]]) for (const turn of [0, 1.6, 3.1, 4.7]) {
      await V("teleport", X + x, z, c.id); await V("face", turn, 0.05); await h.settle(3);
      if (await has("Open the cache")) check(false, `the box offers itself while shut, from ${x}, ${z} facing ${turn}`);
    }
    await upTo("1-shut-again");
    await press();
    check(await says("comes up by the lift"), "it is shut fast, and says who it is kept for");
    check(!(await find()).got && !(await helms()), "and nothing is taken");
    await shot("2-tried");
    if (from === "mouth") {
      await walk([[0.2, 7.5]]);
      check(await walk([...CUT_WAY.slice(1, 7), [-0.9, 67.6]]), "in on foot, all the way to the gallery");
      check(fights.killed >= 2, `past what lives there (${fights.killed} beaten, never under ${Math.round(fights.low * 100)}% health)`);
    } else await stand(-1.9, 70.2);
    await walk([[-1.9, 70.2], [-4.2, 74.4], [-5.6, 76.7]]);
    await look(CUT_TALLY.x, CUT_TALLY.z);
    check(await says("Read the tally board"), "the board can be read");
    await press(); await says("stand clear of the ring");
    await walk([[-3.9, 77.4]]);
    await walk([[CUT_LIFT.x + 1.35, CUT_LIFT.z + 0.2]], async (x, z) => Math.hypot(x - CUT_LIFT.x, z - CUT_LIFT.z) < 2.08);
    check(await says("Knock three times"), "you can knock");
    await press(); await page.waitForTimeout(400);
    await V("face", Math.PI / 2, 0.05);
    const clear = says("Out in time");
    await walk([[CUT_LIFT.x + 3.4, CUT_LIFT.z + 0.2]]);
    check(await clear, "out of the ring in time, and the lamps light");
    await walk([[ENDS[0].x + 1.5, ENDS[0].z + 0.2]], async (x, z) => Math.hypot(x - ENDS[0].x, z - ENDS[0].z) < 2.08);
    await look(ENDS[0].x, ENDS[0].z);
    check(await says("Ride the lift up"), "the cage waits for you");
    const told = says("the wage box beside it unlatches", 90_000);
    const inside = async () => { const [x, z] = await local(); return Math.hypot(x - ENDS[0].x, z - ENDS[0].z) < 1.2; };
    for (let i = 0; i < 4 && !(await inside()); i++) { await page.keyboard.press("e", { delay: 150 }); await page.waitForTimeout(900); }
    check(await told, "off at the top: daylight, the last lamp, and the box unlatches");
    await count();
    check((await local())[1] < 12, "and you are at the mouth");
    await look((CUT_LAST.x + CUT_BOX.x) / 2, (CUT_LAST.z + CUT_BOX.z) / 2); await page.waitForTimeout(700);
    await shot("3-off-the-lift");
  }
  check(!(await journal()).some((p) => p.title === "The Nineteenth Share"), "its page is not in the journal yet");
  await upTo("4-unlatched");
  check(await says("Open the cache") && !(await has("Try the lid")), "now it opens");
  await press();
  check(await says("a much smaller head"), "the nineteenth share is there");
  await page.waitForTimeout(500); await shot("5-open"); await count();
  check((await find()).got && (await helms()) === 1, "and the lamp-helm is in your bag");
  await page.waitForTimeout(6000); await shot("5-open-after");
  const pages = await journal("6-journal"), mine = pages.find((p) => p.title === "The Nineteenth Share");
  check(mine?.fits, `the journal has its page, whole (${pages.map((p) => p.title).join(", ")})`);
  await V("soloPlace"); await page.waitForTimeout(3000);
  await resume();
  check((await find()).got && (await helms()) === 1, "after a reload it is still taken, and the helm still yours");
  await V("loadZone", c.id);
  await stand(0.6, 5.6);
  await upTo("7-reloaded");
  check(!(await has("Open the cache")) && !(await has("Try the lid")), "the box stands open and offers nothing twice");
  check((await journal("8-journal-reloaded")).some((p) => p.title === "The Nineteenth Share"), "and the page is still in the journal");
  check(calls <= 120 && tris <= 250_000 && !shadow, `inside the Low budget all the way (${calls} calls, ${tris} triangles, ${shadow} shadow)`);
  check(!h.errors.length, `no page errors (${h.errors.slice(0, 3).join("; ")})`);
} catch (e) {
  check(false, String(e).split("\n")[0]);
  await shot("crash").catch(() => {});
}
await h.browser.close();
console.log(bad ? `${bad} failed` : "all ok");
process.exit(bad ? 1 : 0);
