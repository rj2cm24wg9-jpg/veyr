// A bedroll in the corner of a small house, in first person: previewed, turned, placed, made home (its candle lights the room), woken in, reloaded and salvaged;
// then the house is closed round a new one, walked into at night, slept in until morning and seen again by its candle.
//   node scripts/homestead-bedroll.mjs --url http://127.0.0.1:4184/ --out <dir> [--touch] [--tier low|high]
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const out = arg("out", "homestead-bedroll"), touch = process.argv.includes("--touch"), tier = arg("tier", "low"), label = (touch ? "phone-" : "desktop-") + tier;
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4184/"), width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, quality: tier, seed: 41, serviceWorkers: "block",
  query: `?bench=1&weather=zone&tier=${tier}&fixed=1&hold=1&batchSteps=1`, storage: { "veyrmarch.view": JSON.stringify({ first: true, bob: 0 }) } });
const { V, page } = h;
const NODRAW = 1e6, X = 11, Z = -48.2, BED = [11, -46];
const step = (n) => page.evaluate((k) => window.__veyr.step(k), n);
const shot = async (name) => { await V("renderMin", 1); await step(3); await page.screenshot({ path: `${out}/${label}-${name}.png`, timeout: 90000 }); const m = (await V("benchFrame")).passes.main; await V("renderMin", NODRAW); return { calls: m.calls, tris: m.tris }; };
/** Mean red, green and blue of a patch of the picture: the wall behind the bed, and the grass outside. */
const WALL = [0.42, 0.18, 0.12, 0.1], GRASS = [0.42, 0.8, 0.12, 0.05], ROOM = [0.3, 0.3, 0.4, 0.4];
const glow = async (name, at = WALL) => page.evaluate(async ([src, [x, y, w, d]]) => {
  const img = new Image(); img.src = src; await img.decode();
  const c = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
  c.drawImage(img, img.width * x, img.height * y, img.width * w, img.height * d, 0, 0, 1, 1);
  return [...c.getImageData(0, 0, 1, 1).data.slice(0, 3)];
}, ["data:image/png;base64," + readFileSync(`${out}/${label}-${name}.png`, "base64"), at]);
const until = async (fn, a, what) => { for (let n = 0; n < 200; n++) { if (await page.evaluate(fn, a)) return; await step(3); await page.waitForTimeout(20); } throw new Error(`never: ${what}; the builder says ${await page.locator(".vm-build-status").allInnerTexts()}, the prompt ${await V("prompt")}`); };
const press = async (key, n) => { if (touch) await page.locator(".vm-build-actions button").nth(n).tap(); else await page.keyboard.press(key); await step(3); };
const says = (t) => until((t) => document.querySelector(".vm-build-status")?.textContent.includes(t), t, t);
const count = (n) => until((k) => document.querySelector(".vm-builder")?.dataset.pieceCount === String(k), n, n + " pieces");
const bag = async (def) => (await V("state")).items.reduce((n, i) => i.startsWith(def + ":") ? n + Number(i.split(":")[1]) : n, 0);
const holds = async (wood, fibre) => assert.deepEqual([await bag("mat_wood"), await bag("mat_fibre")], [wood, fibre]);
const look = async (x, z, drop = 1.55) => { await V("face", Math.atan2(x - X, z - Z), Math.atan2(drop, Math.hypot(x - X, z - Z))); await step(3); };
/** The realm's own clock, so a heartbeat cannot turn the night back to day between a picture and its reading. */
const clock = async (hour) => { await V("worldClockTest", hour); await step(3); };
const stand = async (hour = 15) => { await clock(hour); await V("renderMin", NODRAW); await V("teleport", X, Z, "over"); await look(...BED); };
const toggle = async () => { if (touch) await page.locator(".vm-home-toggle").first().tap({ force: true }); else await page.keyboard.press("KeyB"); await page.locator(".vm-builder").waitFor(); };
const leave = async () => { await page.locator(".vm-builder button[aria-label='Exit build mode']").evaluate((b) => b.click()); await step(4); };
const enter = async () => { page.setDefaultTimeout(30000); await h.enter("Sleeper"); page.setDefaultTimeout(90000); await page.addStyleTag({ content: ".vm-home-cue, .vm-home-night, .vm-home-morning { display: none }" }); /* the pictures here measure light: nothing of the homestead's over it */ await stand(); };
/** The save is written 1.5 s after the last change (solo-save.ts); leave it time to finish on a busy machine. */
const reload = async () => { await page.waitForTimeout(5000); await page.reload(); await enter(); };
const pick = async (name) => { await page.locator(".vm-build-picker button").filter({ hasText: new RegExp(`^${name}$`) }).evaluate((b) => b.click()); await step(2); };
let built = 0;
const place = async (x, z, drop) => { if (x !== undefined) await look(x, z, drop); await says("Ready to place"); await press("KeyE", 2); await count(++built); };
try {
  await page.addInitScript((n) => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(n); clearInterval(t); } }, 30); }, NODRAW);
  await enter();
  await V("god", true);
  await V("homesteadTestFund", [["mat_wood", 30], ["mat_fibre", 2]]);
  await step(6);
  await toggle();
  // the corner of a house: two walls behind, one at the side, two floors
  await pick("Wall");
  for (const x of [9, 11]) await place(x, -45);
  await press("KeyR", 0);
  await place(12, -46);
  await pick("Floor");
  for (const x of [9, 11]) await place(x, -46);
  const [wood, fibre] = [await bag("mat_wood"), await bag("mat_fibre")];
  await look(...BED);
  const bare = await shot("1-before");
  await pick("Bedroll");
  await says("Ready to place");
  await shot("2-ghost");
  await press("KeyR", 0);
  await shot("3-ghost-turned");
  for (let i = 0; i < 2; i++) await press("KeyR", 0); // the pillow against the wall
  await place();
  await holds(wood - 2, fibre - 2);
  await leave();
  const placed = await shot("4-placed");
  console.log("ok  previewed, turned and placed for 2 wood and 2 fibre");
  await until(() => window.__veyr.prompt()?.includes("Set home respawn"), null, "the prompt");
  await clock(23);
  await shot("4b-placed-night");
  const dark = await glow("4b-placed-night"), sun0 = (await V("lights")).sun;
  await clock(19.5);
  await shot("4c-placed-dusk");
  if (touch) await page.locator(".vm-prompt").first().tap({ force: true }); else await page.keyboard.press("KeyE");
  await until(() => /Home respawn set/.test(document.body.innerText), null, "home set");
  await shot("5a-home-dusk");
  await clock(15);
  const home = await shot("5-home");
  await clock(23);
  await shot("6-home-night");
  const lit = await glow("6-home-night"), sun1 = (await V("lights")).sun;
  console.log("wall above the bed at 23:00, 0-255: before", dark, "with the home candle", lit);
  const [out0, out1] = [await glow("4b-placed-night", GRASS), await glow("6-home-night", GRASS)];
  // the candle reaches the grass outside the open front, so the second picture's night is read from the sun itself
  assert.ok(Math.max(sun0, sun1) < 0.2 && Math.max(...out0) < 40, `it is night outside in both pictures: sun ${sun0} / ${sun1}, unlit grass ${out0}`);
  assert.ok(out1[0] > out0[0] + 10 && out1[0] > out1[2] * 1.5, `the candle warms the ground in front of the bed: ${out0} to ${out1}`);
  assert.ok(lit[0] > dark[0] + 25 && lit[0] > lit[2] * 1.5, "the candle lights the wall, and warmly");
  await reload();
  await clock(23);
  await shot("7-reloaded");
  await V("god", false);
  await V("teleport", X - 12, Z - 6, "over");
  let blow = await V("takeBlow", 99999, "wolf");
  if (!blow.dead) { await step(200); await until(() => window.__veyr.state().mode === "play" && window.__veyr.state().hp > 0, null, "the opening's rescue"); blow = await V("takeBlow", 99999, "wolf"); }
  await until(() => /Your homestead/.test(document.querySelector('[data-death-box="wake"]')?.textContent ?? ""), null, "the death card naming the homestead");
  await until(() => { const b = [...document.querySelectorAll(".vm-dead-card button, .vm-dead button")][0]; if (b && !b.disabled) b.click(); return window.__veyr.state().hp > 0; }, null, "waking");
  await step(30);
  const woke = await V("state");
  assert.ok(Math.hypot(woke.x - BED[0], woke.z - BED[1]) < 1.5, `woke at ${woke.x},${woke.z}`);
  console.log("ok  made home, still home after a reload, and falling elsewhere wakes the player there");
  await V("god", true);
  await stand();
  const [w, f] = [await bag("mat_wood"), await bag("mat_fibre")];
  await toggle();
  await press("KeyX", 1);
  await look(BED[0], BED[1], 1.2);
  await says("Ready to salvage");
  assert.match(await page.locator(".vm-build-pricing").innerText(), /Wood \+1[\s\S]*Fibre \+1/);
  await shot("8-salvage");
  await press("KeyE", 2);
  await count(built - 1);
  await holds(w + 1, f + 1);
  await leave();
  await shot("9-salvaged");
  await reload();
  await toggle();
  await count(built - 1);
  await holds(w + 1, f + 1);
  console.log("ok  salvaged for half, and it stays gone after another reload");

  // close the room round a new bedroll: the far wall, the roof, then a wall and a doorway on the near side
  await V("homesteadTestFund", [["mat_wood", 30], ["mat_stone", 2], ["mat_fibre", 2]]);
  await step(6);
  const pieces = () => V("homesteadPieces");
  built = (await pieces()).length;
  let turn;
  const facing = async (axis) => { for (let n = 0; turn === undefined || turn % 2 !== axis; n++) { assert.ok(n < 4, "the builder turns"); await press("KeyR", 0); if (turn === undefined) break; turn++; } };
  const put = async (name, x, z, axis) => {
    await pick(name);
    if (axis !== undefined) await facing(axis);
    await place(x, z);
    turn = (await pieces()).at(-1).turn; // the game's own count, not ours
  };
  await put("Bedroll", ...BED);
  await put("Wall", 8, -46, 1);
  for (const x of [9, 11]) await put("Flat roof", x, -46);
  await put("Wall", 9, -47, 0);
  await put("Doorway", 11, -47, 0);
  await leave();
  // in through the door on foot, at night
  await clock(23);
  await V("teleport", X, Z, "over");
  await V("face", 0, 0.25);
  await page.keyboard.down("KeyW");
  for (let n = 0; n < 60 && (await V("state")).z < -46.7; n++) await step(2);
  await page.keyboard.up("KeyW");
  const inside = await V("state");
  assert.ok(inside.z > -46.8 && inside.z < -45 && inside.x > 10 && inside.x < 12, `walked in through the doorway: ${inside.x},${inside.z}`);
  const night = async () => { const at = await V("worldClockTest"); assert.ok(at > 18 || at < 6, `it is night: ${at}`); };
  await night();
  // the exposure eases towards a new hour, so let it arrive before the picture
  const nightShot = async (name) => { await clock(23); await step(180); await shot(name); const sun = (await V("lights")).sun; assert.ok(sun < 0.2, `night in ${name}: sun ${sun}`); return glow(name, ROOM); };
  // across the room towards the bed and the wall behind it: the same view before and after it is home
  const across = () => V("face", Math.atan2(BED[0] - inside.x, BED[1] - inside.z), 0.45);
  await across();
  const before = await nightShot("10-inside-night");
  // and down at the bed itself
  await V("face", Math.atan2(BED[0] - inside.x, BED[1] - inside.z), Math.atan2(1.55, Math.hypot(BED[0] - inside.x, BED[1] - inside.z)));
  await step(3);
  await until(() => window.__veyr.prompt()?.includes("Sleep until morning"), null, `the bed at night; prompt ${await V("prompt")}`);
  await V("god", false);
  const hurt = await V("takeBlow", 30, "wolf");
  await step(30);
  const sleep = async () => { if (touch) await page.locator(".vm-prompt").first().tap({ force: true }); else await page.keyboard.press("KeyE"); await step(3); };
  await sleep();
  await until(() => /Not while something is hunting you/.test(document.body.innerText), null, "no sleep in a fight");
  await step(600); // ten quiet seconds: the hunt is over
  const low = (await V("state")).hp;
  assert.ok(!hurt.dead && low > 0 && low < (await V("hungerTest")).maxHp, `hurt, not dead: ${low}`);
  await sleep();
  await until(() => /Morning, under your own roof\. Mended\./.test(document.body.innerText), null, "waking");
  await step(30);
  const hour = await V("worldClockTest"), mended = (await V("state")).hp;
  assert.ok(hour >= 6.6 && hour < 7.5, `woke in the morning: ${hour}`);
  assert.equal(mended, (await V("hungerTest")).maxHp, `mended: ${low} to ${mended}`);
  await V("god", true);
  await shot("11-woke");
  await across();
  const after = await nightShot("12-home-inside-night");
  console.log("room at 23:00, 0-255: before the bed was home", before, "by the home candle", after);
  assert.ok(after[0] > before[0] + 10 && after[0] > after[2] * 1.5, `the home candle lights the room, and warmly: ${before} to ${after}`);
  console.log("ok  walked in at night, slept, woke mended in the morning, and the candle lights the room");
  console.log(label, "draws, same view: room", JSON.stringify(bare), "bedroll", JSON.stringify(placed), "home bed", JSON.stringify(home));
  assert.deepEqual(h.errors, []);
} catch (e) { await shot("zz-failure").catch(() => {}); throw e; } finally { await h.browser.close(); }
