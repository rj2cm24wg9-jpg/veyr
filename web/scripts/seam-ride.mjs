// Rides the spoil tub in the real game with real keys, or touches: up, along, driven, turned back, off to one side, up again and
// the page reloaded on the way. HEADLESS: counts are counts, never frame rate.
//   node scripts/seam-ride.mjs --url http://127.0.0.1:5173/ --out shots [--phone] [--tier medium]        needs a Vite dev server
//   ... --film    one ride from the upper gallery to the last seam at true speed, first person (seam-ride.mp4)
//   npm run mp:build && node scripts/seam-ride.mjs --two --out shots    two players on the local realm: one rides, the other looks on
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const has = (f) => process.argv.includes(f), phone = has("--phone"), out = arg("out", "seam-ride"), tag = phone ? "phone-" : "";
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(tag || "desk", `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
const RAILS = "/src/game/world/seam-line.ts";

if (has("--two")) {
  const { launch, newPlayer, OX, sleep, startStack, until } = await import("./mp/driver.mjs");
  const stack = await startStack(), browser = await launch(), session = { browser, stack, players: [], renderEvery: 12, size: [720, 405] };
  let code = 1;
  try {
    const a = await newPlayer(session, "Aldith"), b = await newPlayer(session, "Bertil", { code: a.code });
    for (const p of [a, b]) { await p.V("god", true); await p.V("loadZone", "mine"); await until(async () => (await p.V("teleport", 17004, 12, "mine"), (await p.state()).zone === "mine")); }
    const note = (p) => p.page.evaluate(() => localStorage.getItem("veyrmarch.tub." + localStorage.getItem("veyrmarch.char")));
    // where the tub is parked when there is no note is the same for both
    const rail = { x: 1.6, z: 0 };
    const near = await until(async () => { for (let z = 6; z < 22; z += 1) { await a.teleport("mine", 3, z); await a.V("face", -Math.PI / 2, 0.4); await a.frames(2); if (/^Ride/.test((await a.V("prompt")) ?? "")) { rail.z = z; return true; } } return false; });
    assert.ok(near.ok, "the rider finds the tub");
    assert.ok((await b.teleport("mine", 2.6, rail.z + 21)).ok); await b.V("face", Math.PI + 0.3, 0.2); await b.V("renderMin", 2);
    const before = await note(b), from = (await a.state()).z;
    await a.V("face", 0, 0.1); await a.frames(30); await a.V("interact"); // it goes by the last picture drawn, and this client draws one in twelve
    assert.ok((await until(async () => /^Step off/.test((await a.V("prompt")) ?? ""))).ok, "up");
    const seen = []; let passed = false;
    for (let i = 0; i < 34; i++) { await sleep(150); const r = (await b.V("online")).peers[0], at = (await a.state()).z; seen.push([+at.toFixed(1), +r.z.toFixed(1)]); if (!passed && rail.z + 21 - r.z < 8.5) { passed = true; await b.page.screenshot({ path: join(out, "two-ride.png") }); } }
    log("the rider, and where the other sees them:", JSON.stringify(seen));
    const last = seen.at(-1);
    assert.ok(last[0] > from + 15, "it carried them"); assert.ok(Math.abs(last[0] - last[1]) < 6, "the other sees them go");
    assert.ok(passed, "they went by");
    // it may have halted already and set them down
    if ((await a.V("prompt"))?.startsWith("Step off")) await a.V("interact");
    await sleep(1500);
    assert.equal((await a.V("prompt"))?.startsWith("Step off") ?? false, false);
    assert.equal(await note(b), before, "the other's own tub is where it was");
    assert.deepEqual([...a.rpcFails, ...b.rpcFails], [], "the realm refused nothing");
    log("PASS"); code = 0;
  } catch (e) { console.error(e); } finally { await browser.close(); await stack.stop?.(); }
  process.exit(code);
}

const { browser, ctx, page, V, settle, enter, errors } = await open({
  url: arg("url", "http://127.0.0.1:5173/"), width: phone ? 844 : 960, height: phone ? 390 : 540, touch: phone, dpr: +arg("dpr", 1), seed: 31,
  query: `?bench=1&weather=zone&tier=${arg("tier", "low")}&seed=31`,
});
page.setDefaultTimeout(90000);
// while filming, frames come only when asked for, 1/60 s apart, so everything in the game keeps its true speed (seam-strikes.mjs)
if (has("--film")) await ctx.addInitScript(() => {
  const real = performance.now.bind(performance), raf = requestAnimationFrame.bind(window);
  let queue = [];
  window.__virtual = null;
  performance.now = () => window.__virtual ?? real();
  window.requestAnimationFrame = (f) => (window.__virtual === null ? raf((t) => (window.__virtual === null ? f(t) : queue.push(f))) : queue.push(f));
  window.__tick = (n) => { for (; n > 0; n--) { window.__virtual += 1000 / 60; const now = queue; queue = []; for (const f of now) f(window.__virtual); } };
  window.__roll = () => { window.__virtual = real(); };
});
const at = async () => { const s = await V("state"); return { x: s.x - 17000, y: s.y, z: s.z }; };
const prompt = async () => (await V("prompt")) ?? "";
const until = (re) => page.waitForFunction((re) => new RegExp(re).test(window.__veyr.prompt() ?? ""), re, { polling: 50, timeout: 20000 });
const shot = async (name) => {
  await V("renderMin", 1); await settle(2); await page.screenshot({ path: join(out, `${tag}${name}.png`) });
  const p = (await V("excavation").catch(() => null))?.passes?.main;
  await V("renderMin", 24); log(name, JSON.stringify(p));
  if (p && arg("tier", "low") === "low") assert.ok(p.calls <= 120 && p.tris <= 250000, "the Low budget");
};
const press = async () => {
  if (!phone) return page.keyboard.press("e", { delay: 60 });
  const b = await page.locator("button.vm-prompt").boundingBox();
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
};
const cdp = phone && await ctx.newCDPSession(page), DIR = { w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
const push = async (k, ms) => {
  if (!phone) { await page.keyboard.down(k); await page.waitForTimeout(ms); return page.keyboard.up(k); }
  const b = await page.locator(".vm-stick").first().boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2, touch = (type, n) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: n === null ? [] : [{ x: x + DIR[k][0] * n, y: y + DIR[k][1] * n, id: 1 }] });
  await touch("touchStart", 0); await touch("touchMove", 55); await page.waitForTimeout(ms); await touch("touchEnd", null);
};
/** In the mine, with no foes about, the tub noted there, in first person. */
const arrive = async (note) => {
  await V("god", true); await V("renderMin", 24);
  if (note) await page.evaluate((n) => localStorage.setItem("veyrmarch.tub." + (localStorage.getItem("veyrmarch.char") ?? "local"), JSON.stringify(n)), note);
  await V("loadZone", "mine"); await V("teleport", 17004, 12, "mine"); await settle(8);
  for (let i = 0; i < 40; i++) { const foe = (await V("mobs"))[0]; if (!foe) break; await V("hitMob", foe.k, 9999); await page.waitForTimeout(80); }
  if (!(await V("perspective")).first) { await page.keyboard.press("v", { delay: 60 }); await settle(3); }
};
const noted = () => page.evaluate(() => JSON.parse(localStorage.getItem("veyrmarch.tub." + (localStorage.getItem("veyrmarch.char") ?? "local"))));
const railAt = (z) => page.evaluate(async ([u, z]) => (await import(u)).railAt(z), [RAILS, z]);
/** Beside the tub parked at `z`, looking up (-1) or down (1) the gallery. */
const beside = async (z, way) => { const r = await railAt(z); await V("teleport", 17000 + r.x + 1.6, z, "mine"); await V("face", way > 0 ? r.yaw : r.yaw + Math.PI, 0.12); await settle(4); };
/** On open floor: neither in the tub nor off the ground. */
const standing = async (z) => { const p = await at(), r = await railAt(z), far = Math.hypot(p.x - r.x, p.z - z); log("stands", JSON.stringify(p), "from the tub", far.toFixed(2)); assert.ok(far > 0.8, "inside the tub"); };
const LOADS = ["tin", "copper", "iron"], MARK = { z: 24, loads: LOADS, heap: [], upper: ["tin", "iron"] };
try {
  await enter("Quarrier");
  await arrive(MARK);
  const parked = MARK.z;
  if (has("--film")) {
    const r = await railAt(parked), dir = join(out, "ride-%04d.jpg");
    await V("teleport", 17000 + r.x + 3.4, parked - 3.4, "mine"); await V("face", Math.atan2(-3.4, 3.4), 0.3); await settle(4);
    await V("renderMin", 1); await page.evaluate(() => window.__roll()); await page.waitForTimeout(400);
    let i = 0, up = -1, on = true;
    // walk up to it, get on, let it roll, push, and get down where it stops
    for (; i < 30 * 22 && on; i++) {
      const p = await prompt(), t = i / 30, since = up < 0 ? -1 : t - up;
      if (i === 15) await page.keyboard.down("w");
      if (up < 0 && t > 1.1 && /^Ride/.test(p)) { await page.keyboard.up("w"); await page.keyboard.down("e"); up = t; }
      if (since > 0.1 && since < 0.14) await page.keyboard.up("e");
      if (since > 0) { const s = await at(), a = await railAt(Math.min(83, s.z + 9)), want = Math.atan2(a.x - s.x, 9), k = Math.min(1, since / 0.7); await V("face", want * k + Math.atan2(-3.4, 3.4) * (1 - k), 0.3 - 0.16 * k); }
      if (since > 4 && since < 4.04) await page.keyboard.down("w");
      if (since > 7.5 && !/^Step/.test(p)) { await page.keyboard.up("w"); on = since < 9 || t < up + 11; }
      await page.evaluate(() => window.__tick(2));
      await page.screenshot({ path: join(out, `ride-${String(i).padStart(4, "0")}.jpg`), type: "jpeg", quality: 90 });
    }
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "30", "-i", dir, "-pix_fmt", "yuv420p", "-crf", "20", join(out, "seam-ride.mp4")]);
    log("filmed", i, "pictures, up at", up.toFixed(1), JSON.stringify(await at()));
    assert.ok(up > 0 && (await at()).z > 80);
  } else {
    await beside(parked, 1); await until("^Ride to Cart Hall"); await shot("1-beside");
    await press(); await page.waitForFunction(() => /Next stop: the Cart Hall. Iron and silver/.test(document.body.textContent), null, { polling: 30, timeout: 5000 });
    await until("^Step off · Cart Hall"); await page.waitForTimeout(900);
    // the bag holds the ride, as it holds everything in a world of one's own
    await page.keyboard.press("i", { delay: 60 }); await page.waitForFunction(() => window.__veyr.state().mode === "bag"); await page.waitForTimeout(200);
    const held = await at(); await page.waitForTimeout(1500); assert.ok(Math.abs((await at()).z - held.z) < 0.01, "held"); log("held by the bag at", held.z.toFixed(1));
    await page.keyboard.press("i", { delay: 60 }); await page.waitForFunction(() => window.__veyr.state().mode === "play");
    const a = await at(); await page.waitForTimeout(1000); const b = await at();
    log("by itself, in a second:", (b.z - a.z).toFixed(1)); assert.ok(b.z > a.z + 2);
    await shot("2-riding");
    await push("s", 3000); const back = await at(); await page.waitForTimeout(600);
    log("turned back at", back.z.toFixed(1)); assert.ok((await at()).z < back.z, "it goes back the way it came");
    await push("d", 700); await page.waitForTimeout(2500);
    assert.ok(!/^Step/.test(await prompt()), "off with a push aside");
    const { z, loads } = await noted(); await standing(z); assert.deepEqual(loads, LOADS); await shot("3-off");
    // up again in third person, off with a roll
    await page.keyboard.press("v", { delay: 60 }); await beside(z, 1); await until("^Ride"); await press(); await until("^Step off"); await page.waitForTimeout(900);
    await shot("4-from-behind");
    if (phone) await push("d", 700); else await page.keyboard.press(" ", { delay: 60 });
    await page.waitForTimeout(3000); assert.ok(!/^Step/.test(await prompt()), "off with a roll");
    await standing((await noted()).z);
    // left to itself it halts at the stop its prompt named, by the board of that name
    await page.keyboard.press("v", { delay: 60 }); await beside((await noted()).z, 1); await until("^Ride");
    const name = (await prompt()).replace(/^Ride to /, "").replace(/E$/, ""), stop = await page.evaluate(async (name) => (await import("/src/game/world/seam-halts.ts")).HALTS.find((h) => name === h.name), name);
    await press(); await until("^Step off"); await page.waitForFunction(() => !/^Step off/.test(window.__veyr.prompt() ?? ""), null, { polling: 100, timeout: 60000 }); await page.waitForTimeout(1500);
    log("halted at", name, JSON.stringify((await noted()).z)); assert.equal((await noted()).z, stop.z); await standing(stop.z);
    const post = await railAt(stop.z); await V("teleport", 17000 + post.x, stop.z - 4.5, "mine"); await V("face", stop.side * 0.3, -0.1); await settle(4); await shot("5-the-board");
    // and a reload on the way
    const again = (await noted()).z;
    await beside(again, 1); await until("^Ride"); await press(); await until("^Step off"); await page.waitForTimeout(3000);
    const was = await at();
    await page.reload(); await enter("Quarrier"); await arrive(null);
    const kept = await noted(); log("reloaded at", was.z.toFixed(1), "tub noted at", kept.z.toFixed(1));
    assert.ok(Math.abs(kept.z - was.z) < 14); assert.deepEqual(kept.loads, LOADS);
  }
  assert.deepEqual(errors, []);
  log("PASS");
} finally { await browser.close(); }
process.exit(0);
