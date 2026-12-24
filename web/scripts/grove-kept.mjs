// Bram's grove after he has fallen, on the local realm with real clients: nothing appears while they stand there; whoever comes
// back finds candles, roses and his stone, reads why he held the road, and calls him back: the candles go out until he falls.
//   npm run mp:build && node --experimental-strip-types scripts/grove-kept.mjs --players 1|2 --out shots
// --part fall (the whole of it) or later (a world where he fell some other day: the walk in, the stone and its tale).
// Set up, not played: the story so far, the blows that fell Bram, no damage taken, the way out of sight. The walk in is the player's own.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";
import { TALE, TOLD } from "../src/game/systems/groveKept.ts";

const part = arg("part", "fall"), count = Number(arg("players", "1")), out = arg("out", ""), port = Number(arg("port", "8900"));
const size = arg("size", "844x390").split("x").map(Number), quality = arg("quality", "low"), hour = Number(arg("hour", "19"));
const t0 = Date.now(), log = (...a) => console.error("GROVE", `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
if (out) mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: port, webPort: port + 1 }), browser = await launch();
let failed = false;
try {
  const session = { browser, stack, players: [], renderEvery: 12, size, quality };
  const P = [await newPlayer(session, "Warden")];
  const { code, world } = await P[0].net();
  for (const flag of ["slab", "nursery", "cookie", "gate", ...(part === "later" ? ["bram"] : [])]) await stack.dev("flag", { world, flag });
  for (let i = 1; i < count; i++) P.push(await newPlayer(session, "Friend" + i, { code }));
  const errors = [], each = (f) => Promise.all(P.map(f));
  const visit = async (p) => {
    await p.closeTab();
    await p.reopen();
    await p.V("setQuality", quality).catch(() => {});
    await p.V("god", true);
    await p.page.evaluate((h) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => raf((t) => { window.__veyr?.setHour?.(h); cb(t); }); }, hour);
  };
  await each(async (p) => {
    p.page.on("pageerror", (e) => errors.push(e.message));
    await stack.dev("story", { char: p.char, done: ["q_bell", "q_cookie", "q_gate"], xp: 2400 });
    await stack.dev("give", { char: p.char, def: "wpn_steel_greatsword", n: 1, equip: true });
    await visit(p);
  });
  const shot = async (p, i, name) => { if (out) { await p.page.screenshot({ path: join(out, `grove-${count}p${i + 1}-${name}.png`), timeout: 120000 }); log("shot", name, "hour", (await p.V("weather"))?.hour?.toFixed?.(2)); } };
  const grove = async (p) => (await p.V("bramRoad")).grove, st = async (p) => (await p.V("bossState", "bram")).st;
  const face = async (p, x, z, pitch) => { const s = await p.state(); await p.V("face", Math.atan2(x - s.x, z - s.z), pitch); await p.frames(6); };
  const fell = async () => { assert.ok((await until(async () => { for (const p of P) await p.V("strike", "bram", 9999); return ["dying", "dead"].includes(await st(P[0])); }, { timeout: 90000, every: 250 })).ok, "he falls"); };

  if (part === "fall") {
    // while he stands
    await each((p, i) => p.teleport("over", 40 + (i ? 4 : -1), 107));
    assert.ok((await until(async () => (await Promise.all(P.map(st))).every((s) => s && !["dormant", "intro"].includes(s)), { timeout: 60000 })).ok, "the fight starts");
    for (const p of P) { assert.deepEqual((({ kept, shown }) => ({ kept, shown }))(await grove(p)), { kept: false, shown: false }); await p.V("renderMin", 2); }
    await fell();
  }
  await each(async (p, i) => {
    if (part === "fall") {
      await p.page.locator(".vm-reward .vm-mbtn").click({ timeout: 120000 });
      await p.page.waitForTimeout(2500);
      assert.equal((await grove(p)).kept, false, "nothing appears under their eyes");
      await p.teleport("over", 6, 100 + i);
    }
    assert.ok((await until(async () => (await grove(p)).kept, { timeout: 20000 })).ok, "it is seen to once they have gone");
    await p.clearModals();
    // back up the road on foot
    await p.teleport("over", 24, 110.6 + i);
    assert.ok((await until(async () => (await grove(p)).shown, { timeout: 30000 })).ok, "and there it is");
    assert.ok((await p.walkTo(29.6, 112.4 + i, { near: 1, timeout: 30000 })).ok, "up the road");
    await face(p, 38, 113.2, 0.12);
    await shot(p, i, "1-road");
    const at = await until(async () => (await p.walkTo(TOLD.x - 1.5 - i * 0.3, TOLD.z + 0.3 + i * 0.8, { near: 0.6, timeout: 20000 })).ok, { timeout: 40000 });
    assert.ok(at.ok, "to his stone");
    await face(p, TOLD.x, TOLD.z, 0.1);
    await p.V("aim", TOLD.x, TOLD.z);
    assert.ok((await until(async () => /Read Bram's stone/.test((await p.V("prompt")) ?? ""), { timeout: 10000 })).ok, `asked to read it: ${await p.V("prompt")}`);
    await shot(p, i, "2-stone");
    await p.V("interact");
    const read = [];
    for (let k = 0; k < TALE.lines.length; k++) {
      const want = TALE.lines[k], got = await until(async () => (await p.page.evaluate(() => document.body.innerText)).includes(want.slice(0, 40)), { timeout: 45000 }); // typed out frame by frame: slow where drawing is
      assert.ok(got.ok, `line ${k + 1} is on the screen: ${await p.V("prompt")} | ${(await p.page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(-400)}`);
      read.push(k);
      if (k === 2) await shot(p, i, "3-tale");
      await p.V("talkNext").catch(() => {});
      await p.page.waitForTimeout(150);
      if ((await p.page.evaluate(() => document.body.innerText)).includes(want.slice(0, 40))) await p.page.keyboard.press("e");
      await p.page.waitForTimeout(400);
    }
    await p.clearModals();
    await p.walkTo(33.4, 116.6 + i, { near: 1, timeout: 20000 });
    await face(p, 40, 113, 0.14);
    await shot(p, i, "4-ring");
    if (out && arg("clean", "")) {
      await p.page.evaluate(() => { let e = [...document.querySelectorAll("canvas")].sort((a, b) => b.width - a.width)[0]; while (e && e !== document.body) { for (const o of e.parentElement.children) if (o !== e) o.style.visibility = "hidden"; e = e.parentElement; } });
      for (const [n, x, z, tx, tz] of [["a", 28.5, 112, 38, 113.2], ["b", 31.5, 110, 40, 113.5], ["c", 35, 120, 41, 111]]) { await p.teleport("over", x, z); await face(p, tx, tz, 0.12); await p.page.waitForTimeout(1200); await shot(p, i, "clean-" + n); }
    }
  });
  if (part === "fall" && count === 1) {
    const p = P[0];
    await p.walkTo(34, 115, { near: 1, timeout: 20000 });
    await face(p, 40, 114);
    const lit = (await grove(p)).burning;
    assert.ok(lit > 0);
    assert.ok((await until(async () => { if (/Call Bram back/.test((await p.V("prompt")) ?? "")) await p.V("interact"); return !["dead", "dormant"].includes(await st(p)); }, { timeout: 60000, every: 500 })).ok, `he comes back: ${await p.V("prompt")}`);
    assert.ok((await until(async () => (await grove(p)).burning === 0, { timeout: 10000 })).ok, "the candles go out");
    await until(async () => (await st(p)) !== "intro", { timeout: 40000 });
    await shot(p, 0, "5-called-back");
    assert.doesNotMatch((await p.V("prompt")) ?? "", /Read/);
    await fell();
    assert.ok((await until(async () => (await grove(p)).burning > 2, { timeout: 120000 })).ok, `and are lit again when he is down: ${await st(p)} ${JSON.stringify(await grove(p))}`);
    await visit(p);
    await p.teleport("over", 33, 113);
    assert.ok((await until(async () => { const g = await grove(p); return g.shown && g.burning > 30; }, { timeout: 40000 })).ok, "kept and burning on the next visit");
  }
  assert.deepEqual(errors, [], "no page errors");
  log("PASS");
} catch (e) {
  failed = true;
  log("FAIL", e?.message ?? e, e?.stack?.split("\n").slice(1, 3).join(" ") ?? "");
} finally {
  await browser.close();
  stack.stop();
  process.exit(failed ? 1 : 0);
}
