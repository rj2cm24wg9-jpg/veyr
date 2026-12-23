// Two rooms side by side, open to the south, seen from outside at night: each fire lights its own room and a wall keeps it there.
// --ground instead: a campfire on the bare ground beside a wall, for the grass round it and the hands before it.
//   node scripts/homestead-firelight.mjs [--ground] --url http://127.0.0.1:4184/ --out <dir> [--touch] [--tier low|high]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "homestead-firelight"), touch = process.argv.includes("--touch"), tier = arg("tier", "low"), label = (touch ? "phone-" : "desktop-") + tier;
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4184/"), width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, quality: tier, seed: 41, serviceWorkers: "block",
  query: `?bench=1&weather=zone&tier=${tier}&fixed=1&hold=1&batchSteps=1`, storage: { "veyrmarch.view": JSON.stringify({ first: true, bob: 0 }) } });
const { V, page } = h;
const NODRAW = 1e6, X = 12, Z = -49.4, FIRE = [11, -46], WALL = [12, -46];
/** Ground points in the fire's own room and clear of the fire, straight behind the wall, and at the back of the other room. */
const GROUND = process.argv.includes("--ground"), POINTS = { own: [9.5, -46], behind: [13, -46], far: [14.6, -45.6] };
const step = (n) => page.evaluate((k) => window.__veyr.step(k), n);
const until = async (fn, a, what) => { for (let n = 0; n < 200; n++) { if (await page.evaluate(fn, a)) return; await step(3); await page.waitForTimeout(20); } throw new Error(`never: ${what}; the builder says ${await page.locator(".vm-build-status").allInnerTexts()}`); };
const press = async (key, n) => { if (touch) await page.locator(".vm-build-actions button").nth(n).tap(); else await page.keyboard.press(key); await step(3); };
const look = async (x, z, drop = 1.55) => { await V("face", Math.atan2(x - X, z - Z), Math.atan2(drop, Math.hypot(x - X, z - Z))); await step(3); };
let built = 0, turned = 0, removing = false;
const building = async (on) => {
  if (on === !!await page.locator(".vm-builder").count()) return;
  removing = false; // the builder forgets salvage mode when it is opened
  if (!on) await page.locator(".vm-builder button[aria-label='Exit build mode']").evaluate((b) => b.click());
  else if (touch) await page.locator(".vm-home-toggle").first().tap({ force: true });
  else await page.keyboard.press("KeyB");
  await until((on) => !!document.querySelector(".vm-builder") === on, on, "build mode " + on);
};
const count = (n) => until((k) => document.querySelector(".vm-builder")?.dataset.pieceCount === String(k), n, n + " pieces");
const says = (t) => until((t) => document.querySelector(".vm-build-status")?.textContent.includes(t), t, t);
async function place(name, x, z, turn = 0) {
  await building(true);
  await page.locator(".vm-build-picker button").filter({ hasText: new RegExp(`^${name}$`) }).evaluate((b) => b.click()); // also leaves salvage mode
  removing = false;
  for (; turned % 4 !== turn; turned++) await press("KeyR", 0);
  await look(x, z);
  await says("Ready to place");
  await press("KeyE", 2);
  await count(++built);
}
async function salvage(x, z, drop) {
  await building(true);
  if (!removing) await press("KeyX", 1);
  removing = true;
  await look(x, z, drop);
  await says("Ready to salvage");
  await press("KeyE", 2);
  await count(--built);
}
/** The same view every time, without the HUD: its picture, its draws, and the colour of the floor at each point. */
async function see(name, hour = 23) {
  await building(false);
  await V("setHour", hour);
  await look(12, -45.6, 1.1);
  // fog, exposure and the carried lantern settle by the wall clock, and the saved world keeps setting its own hour meanwhile
  const hold = (n) => page.evaluate(async ([n, hour]) => { for (let i = 0; i < n; i++) { window.__veyr.setHour(hour); await window.__veyr.step(1); } }, [n, hour]);
  let was = [];
  for (let still = 0, n = 0; still < 5; n++) {
    assert.ok(n < 200, "the light never settles");
    await hold(3);
    await page.waitForTimeout(60);
    const l = await V("lights"), now = [l.sun, l.hemi, l.exp, l.lantern / 10];
    still = now.every((v, i) => Math.abs(v - was[i]) < 0.002) ? still + 1 : 0;
    was = now;
  }
  await V("renderMin", 1);
  for (let n = 0; ; n++) { // a heartbeat may still slip in before the frame that is drawn
    await hold(3);
    if (Math.abs((await V("lights")).sun - was[0]) < 0.002) break;
    assert.ok(n < 20, "the drawn frame never has the hour asked for");
  }
  const style = await page.addStyleTag({ content: "body *{visibility:hidden!important}canvas{visibility:visible!important}" });
  const png = await page.screenshot({ path: `${out}/${label}-${name}.png`, timeout: 90000 });
  await style.evaluate((s) => s.remove());
  const m = (await V("benchFrame")).passes.main, at = {};
  const home = (await V("attribution", 2000)).heaviest.filter((r) => r.pass === "main" && r.owner === "homestead").reduce((n, r) => n + r.calls, 0);
  for (const [k, [x, z]] of Object.entries(POINTS)) at[k] = await V("homesteadScreen", x, z);
  if (GROUND) at.hand = { x: page.viewportSize().width / 2 - 0.78 * page.viewportSize().height, y: 0.87 * page.viewportSize().height };
  await V("renderMin", NODRAW);
  const seen = await page.evaluate(async ([src, at]) => {
    const img = new Image(); img.src = src; await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d"), k = img.width / innerWidth;
    return Object.fromEntries(Object.entries(at).map(([name, p]) => {
      if (!(p.x > 8 && p.y > 8 && p.x < innerWidth - 8 && p.y < innerHeight - 8)) throw new Error(`${name} is out of the picture`);
      c.drawImage(img, (p.x - 6) * k, (p.y - 4) * k, 12 * k, 8 * k, 0, 0, 1, 1);
      return [name, [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)]];
    }));
  }, ["data:image/png;base64," + png.toString("base64"), at]);
  console.log(label, name, JSON.stringify({ ...seen, home, calls: m.calls, tris: m.tris }));
  return { ...seen, home, calls: m.calls, tris: m.tris };
}
const enter = async () => { page.setDefaultTimeout(30000); await h.enter("Keeper"); page.setDefaultTimeout(90000); await V("setHour", 15); await V("renderMin", NODRAW); await V("teleport", X, Z, "over"); await step(3); };
const near = (a, b, within, what) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) <= within, `${what}: ${a} against ${b}`));
try {
  await page.addInitScript((n) => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(n); clearInterval(t); } }, 30); }, NODRAW);
  await enter();
  await V("god", true);
  await V("homesteadTestFund", [["mat_wood", 60], ["mat_stone", 40], ["mat_coal", 6], ["mat_copper", 4], ["mat_plank", 4], ["mat_iron", 2], ["mat_glass", 1]]);
  await step(6);
  if (GROUND) {
    await place("Wall", ...WALL, 1);
    const dark = await see("g-dark"), noonDark = await see("g-noon-dark", 12.5);
    await place("Campfire", ...FIRE);
    const lit = await see("g-campfire");
    await see("g-dusk", 19.5);
    const noon = await see("g-noon", 12.5);
    await salvage(...FIRE, 1.3);
    const gone = await see("g-gone");
    assert.ok(lit.own[0] > dark.own[0] + 20 && lit.own[0] > lit.own[2] * 1.5, `the ground is lit, and warmly: ${dark.own} to ${lit.own}`);
    assert.ok(lit.hand[0] > dark.hand[0] + 20 && lit.hand[0] > lit.hand[2] * 1.2, `so are the hands: ${dark.hand} to ${lit.hand}`);
    near(lit.behind, dark.behind, 4, "not the ground behind the wall");
    assert.equal(lit.home, dark.home + 1, "only the campfire itself is drawn");
    assert.ok(noon.own[0] - noonDark.own[0] < 20 && noon.hand[0] - noonDark.hand[0] < 20, `faint by day: ${noonDark.own} ${noonDark.hand} to ${noon.own} ${noon.hand}`);
    for (const k of ["own", "hand"]) near(gone[k], dark[k], 4, k + " is dark again without it");
    assert.deepEqual(h.errors, []);
    console.log("ok ", label, "ground");
    process.exitCode = 0;
    await h.browser.close();
    process.exit();
  }
  for (const x of [9, 11, 13, 15]) await place("Wall", x, -45);
  for (const x of [9, 11, 13, 15]) await place("Floor", x, -46);
  await place("Wall", ...WALL, 1);
  // noon first: the very first night picture is taken before the higher tiers have settled into the dark
  const noonDark = await see("0-noon", 12.5);
  await see("0-settle"); // the first picture of the night after noon still reads lighter on the higher tiers
  const dark = await see("0-dark");
  assert.ok(Math.max(...dark.own, ...dark.behind, ...dark.far) < 45, "both rooms are dark at 23:00 before a fire is built");
  for (const [name, drop] of [["Torch post", 0.65], ["Lantern post", 0.65], ["Stone Furnace", 0.8], ["Home Forge", 0.8], ["Campfire", 1.3]]) {
    const id = name.toLowerCase().replace(" ", "-");
    await place(name, ...FIRE, 2); // the furnace's mouth to the south, towards the player
    const lit = await see(`1-${id}`);
    assert.ok(lit.own[0] > dark.own[0] + 20 && lit.own[0] > lit.own[2] * 1.5, `${name} lights its room, and warmly: ${dark.own} to ${lit.own}`);
    near(lit.behind, dark.behind, 4, name + " does not reach behind the wall");
    near(lit.far, dark.far, 4, name + " does not reach the back of the next room");
    assert.ok(dark.home > 0 && lit.home === dark.home + 1, `only the piece itself is drawn: ${dark.home} to ${lit.home}`);
    if (name === "Campfire") break; // the brightest stays for the rest
    await salvage(...FIRE, drop);
    near((await see(`1-${id}-gone`)).own, dark.own, 4, name + " salvaged leaves the room dark");
  }
  await see("2-dusk", 19.5);
  const noon = await see("2-noon", 12.5);
  assert.ok(noon.own[0] - noonDark.own[0] < 20, `by day it is a faint patch: ${noonDark.own} to ${noon.own}`);
  const solid = await see("3-wall");
  await salvage(...WALL, 0.9);
  await place("Doorway", ...WALL, 1);
  const door = await see("3-doorway");
  assert.ok(door.behind[0] > solid.behind[0] + 12, `a doorway lets it through: ${solid.behind} to ${door.behind}`);
  await page.waitForTimeout(5000); // the save is written 1.5 s after the last change
  await page.reload();
  await enter();
  const again = await see("4-reloaded");
  for (const k of Object.keys(POINTS)) near(again[k], door[k], 14, k + " after a reload"); // the flames breathe by up to 8 percent
  assert.deepEqual(h.errors, []);
  console.log("ok ", label);
} catch (e) { await page.screenshot({ path: `${out}/${label}-zz-failure.png` }).catch(() => {}); throw e; } finally { await h.browser.close(); }
