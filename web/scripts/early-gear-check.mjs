// EARLY-GEAR-01: the first things a new player owns are worn, held, listed, taken off, swapped and saved. Plays the loop
// through the real bag buttons in a fresh single player save, then reloads the page and looks again.
//   node scripts/early-gear-check.mjs --url http://127.0.0.1:4173/ [--shots <folder>] [--size 1280x720] [--touch]
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";
import { patientEnter } from "./lib/patient-enter.mjs";

const url = arg("url", "http://127.0.0.1:4173/"), shots = arg("shots", "");
const [width, height] = arg("size", "1280x720").split("x").map(Number);
const fails = [];
const check = (ok, what, got) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${ok || got === undefined ? "" : ` (${JSON.stringify(got)})`}`);
  if (!ok) fails.push(what);
};
const g = await open({ url, width, height, touch: process.argv.includes("--touch"), query: "?bench=1&fixed=1" });
const { page, V, settle } = g;
const self = async () => (await V("gear")).self;
const until = async (what, test, ms = 60000) => {
  let last;
  for (const t0 = Date.now(); Date.now() - t0 < ms; await page.waitForTimeout(250)) if (test((last = await self()))) return check(true, what);
  check(false, what, last);
};
const shot = async (name) => { if (shots) { await settle(6); await page.screenshot({ path: join(shots, `${name}.png`) }); } };
const labels = () => page.$$eval("button[aria-label]", (bs) => bs.map((b) => b.getAttribute("aria-label")));
const press = async (label) => { await page.locator(`button[aria-label="${label}"]`).first().dispatchEvent("click", {}, { timeout: 15000 }); await settle(3); };
const tab = async (name) => { await g.click(`^${name}`); await settle(3); };
/** the bag key toggles, so press it only when that changes something */
const bag = async (on) => { if (((await V("state")).mode === "bag") !== on) { await V("press", on ? "bag" : "close"); await settle(3); } };
/** opens the bag, picks the item and presses its button */
const bagDo = async (verb, item) => {
  await bag(true);
  await tab("Backpack");
  await page.locator(`.vm-grid button[aria-label^="${item}"]`).first().dispatchEvent("click", {}, { timeout: 15000 });
  await settle(3);
  await press(`${verb} ${item}`);
};
/** How green the cloak is on screen (mean green minus red, 0-255), seen from behind: the wool must be visibly undyed. */
const greenness = async () => {
  await V("face", 0, 0.1, 0);
  await settle(6);
  const png = (await page.screenshot({ clip: { x: width * 0.42 - 14, y: height * 0.66, width: 28, height: height * 0.1 } })).toString("base64");
  const v = await page.evaluate(async (b64) => {
    const im = new Image();
    im.src = "data:image/png;base64," + b64;
    await im.decode();
    const c = Object.assign(document.createElement("canvas"), { width: im.width, height: im.height }).getContext("2d");
    c.drawImage(im, 0, 0);
    const d = c.getImageData(0, 0, im.width, im.height).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i + 1] - d[i];
    return sum / (d.length / 4);
  }, png);
  await V("face", 0, 0.1, Math.PI * 0.85);
  return v;
};
const stand = async () => { await g.view("over", -40, 30, 0, 12); await V("camDistance", 2.6); await V("face", 0, 0.1, Math.PI * 0.85); };

try {
  await patientEnter(g, url + "?bench=1&fixed=1", "Fen");
  await stand();
  await until("a new character wakes in Village Wool, drawn on the body, with empty hands", (s) => s.skin && s.cloth === "wool" && s.code === "-c---" && s.weapon === "wpn_fists" && !s.held);
  await shot("1-wool");
  const inWool = await greenness();
  await bag(true);
  await tab("Backpack");
  check((await labels()).some((l) => /^Village Wool.*equipped/i.test(l)), "the bag lists the wool as equipped", (await labels()).filter((l) => /Wool/.test(l)));
  await tab("Equipment");
  check((await labels()).includes("Chest: Village Wool"), "the equipment sheet shows it on the chest");
  await shot("2-sheet");

  await bagDo("Take off", "Village Wool");
  await tab("Equipment");
  check((await labels()).includes("Chest: Empty"), "taken off, the chest slot is empty");
  await bag(false);
  await until("and the body shows no wool", (s) => s.skin && !s.cloth && s.code === "-----");
  await shot("3-off");
  const without = await greenness();
  check(without - inWool > 15, `the wool looks different on screen (green over red: ${inWool.toFixed(0)} in wool, ${without.toFixed(0)} without)`);
  await bagDo("Equip", "Village Wool");
  await bag(false);
  await until("put back on, the body shows it again", (s) => s.skin && s.cloth === "wool");

  for (const [i, id, name] of [[4, "wpn_stone_knife", "Stone Knife"], [5, "wpn_stone_pick", "Stone Pick"]]) {
    await V("give", id, 1);
    await V("refresh");
    await bagDo("Equip", name);
    await tab("Equipment");
    check((await labels()).includes(`Main: ${name}`), `the sheet shows the ${name} in the main hand`);
    await bag(false);
    await until(`the ${name} is in the right hand`, (s) => s.weapon === id && s.hand === "right");
    check((await page.innerText("body")).includes(name), `the HUD names the ${name}`);
    await shot(`${i}-${id}`);
    await V("face", 0, 0.1, 1.2);
    await V("swing", false);
    await settle(3);
    check((await self()).hand === "right", `the ${name} stays in the hand through a swing`);
    if (shots) await page.screenshot({ path: join(shots, `${i}-${id}-swing.png`) });
    await settle(20);
    await V("face", 0, 0.1, Math.PI * 0.85);
  }
  await bagDo("Take off", "Stone Pick");
  await bag(false);
  await until("the pick put away leaves empty hands", (s) => s.weapon === "wpn_fists" && !s.held);
  await bagDo("Equip", "Stone Knife");
  await V("give", "arm_leather_chest", 1);
  await V("refresh");
  await bagDo("Equip", "Leather Jerkin");
  await bag(false);
  await until("the first leather goes over the wool", (s) => s.skin && s.cloth === "leather" && !s.plates && s.code === "-l---");
  await shot("6-leather");
  await bag(true);
  await tab("Backpack");
  check((await labels()).includes("Village Wool"), "the replaced wool is back in the bag, not worn", (await labels()).filter((l) => /Wool/.test(l)));
  await bagDo("Equip", "Village Wool");
  await bag(false);
  await until("swapped back to wool", (s) => s.skin && s.cloth === "wool");
  await bagDo("Take off", "Village Wool");
  await bag(false);
  await page.waitForTimeout(3000);

  await patientEnter(g, url + "?bench=1&fixed=1", "Fen");
  await stand();
  await until("after a reload the knife is still held and the wool still off", (s) => s.skin && s.weapon === "wpn_stone_knife" && s.hand === "right" && s.code === "-----");
  await shot("7-reloaded");
  check(g.errors.length === 0, "no page errors", g.errors.slice(0, 3));
} finally {
  await g.browser.close();
}
console.log(fails.length ? `${fails.length} FAILED` : "ALL OK");
process.exit(fails.length ? 1 : 0);
