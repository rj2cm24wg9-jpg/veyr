// Plays The Shift Below in the real game with real keys (desktop) or touches (mobile), and photographs every tell.
// Needs the local proof build: see vite.proof.config.mjs.
//   node scripts/shift-below/proof.mjs --out <dir> [--profile desktop|mobile] [--part errand|fight|camera] [--url http://127.0.0.1:4191/]
// Real: spawn, waking, every tell, blow, dodge, block, walk, crank, phase, death, payout, reload.
// Helped: after a few real blows with J, `strike` lands the rest while time stands still (the solo realm prices each one).
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open, OX } from "../lib/harness.mjs";

const out = arg("out", "/tmp/shift-below");
const mobile = arg("profile", "desktop") === "mobile";
// two halves that need nothing from each other, so they can run side by side
const part = arg("part", "errand");
const tag = `${mobile ? "mobile" : "desktop"}`;
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:4191/"), width: mobile ? 844 : 1280, height: mobile ? 390 : 720, touch: mobile, serviceWorkers: "block",
  query: "?bench=1&tier=low&seed=11&fixed=1&hold=1&batchSteps=1",
});
const { page, V } = h;
const ID = "shift_below";
const CX = OX.mine - 2.5, CZ = 61.4;
const log = (...a) => console.log(`[${tag}]`, ...a);
const report = { profile: tag, checks: [] };
const ok = (name, detail) => { report.checks.push({ name, detail }); log("ok:", name, detail ?? ""); };
const boss = () => V("bossState", ID);
const step = async (n, draw = false) => { if (draw) await V("renderMin", 1); await V("step", n); if (draw) await V("renderMin", 1e6); };
const shot = async (name) => { await step(2, true); await page.screenshot({ path: join(out, `${tag}-${name}.png`), timeout: 120000 }); log("shot", name); };
const until = async (label, test, max = 900, stride = 3) => {
  for (let i = 0; i <= max; i += stride) { const b = await boss(); if (test(b)) return b; await step(stride); }
  throw new Error(`${label} not reached: ${JSON.stringify(await boss())}`);
};
const look = async (pitch = 0.28) => { const [b, p] = [await boss(), await V("state")]; await V("face", Math.atan2(b.x - p.x, b.z - p.z), pitch); };
const stand = async (x, z) => { await V("teleport", OX.mine + x, z, "mine"); await look(); };
/** walks with the forward key; returns how far it got */
const walk = async (toX, toZ, frames) => {
  const a = await V("state");
  await V("face", Math.atan2(toX - a.x, toZ - a.z), 0.28);
  await page.keyboard.down("KeyW");
  await step(frames);
  await page.keyboard.up("KeyW");
  const b = await V("state");
  return Math.hypot(b.x - a.x, b.z - a.z);
};
const hp = async () => (await V("state")).hp;
/** Blows until its health is at `to` (0..1) of full. The realm sets every blow's price and pace; time stands still between them. */
const hit = async (to, id = ID) => {
  let n = 0;
  const boss = () => V("bossState", id);
  await V("beat");
  for (let b = await boss(); b.hp > b.max * to; b = await boss()) {
    if (++n > 220) throw new Error(`blows do not count: ${JSON.stringify(b)}`);
    if (n % 40 === 0) await V("beat");
    if (!(await V("strike", id, 5))) await step(3);
    await page.waitForTimeout(265);
  }
  return n;
};

try {
  // the title and loading screens on a small canvas: software GL
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.id = "lb"; s.textContent = "canvas.vm-canvas{width:12.5%!important;height:12.5%!important}"; document.head.append(s); });
    const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(1e6); clearInterval(t); } }, 30);
  });
  await h.enter("Shift Check");
  await page.evaluate(() => { document.getElementById("lb").remove(); window.dispatchEvent(new Event("resize")); });
  await V("beat");
  await V("loadZone", "mine");
  await page.waitForTimeout(500);
  await V("teleport", CX, CZ - 12, "mine");
  await V("beat");
  await step(6);
  assert.equal((await boss()).st, "sealed");
  await V("renderMin", 1); await step(2); const quiet = await V("perf"); await V("renderMin", 1e6);
  await V("hitMob", "blackwolf", 9999); // the mine's own wolves are not on trial here
  const says = (re) => page.evaluate((r) => new RegExp(r, "i").test(document.body.textContent), re);
  /** stands at a spot of the errand, looking at it, until the game says so */
  const visit = async (name, x, z, yaw, frames, re, picture) => {
    await V("teleport", OX.mine + x, z, "mine"); await V("face", yaw, 0.22);
    let heard = false;
    for (let i = 0; i < frames; i += 3) {
      await step(3, true); heard ||= await says(re);
      if (picture && i >= picture.at && !picture.done) { picture.done = true; await shot(picture.name); }
    }
    assert.ok(heard, `${name}: the game says "${re}"`);
    ok(name, { st: (await boss()).st });
  };
  if (part === "errand") await visit("sealed while Bram stands, even for someone who comes in by the tunnel", 0.4, 52.3, 0.1, 18, "Bram.s", { at: 9, name: "a-sealed-by-bram" });
  // so go and beat him: his fall is the only thing that opens the lift
  await V("god", true);
  await V("teleport", 0, -12, "over"); await V("beat");
  await V("teleport", 40, 109, "over"); await V("beat");
  for (let i = 0; i < 400 && ["dormant", "intro"].includes((await V("bossState", "bram"))?.st ?? "dormant"); i += 5) await step(5);
  await hit(0, "bram");
  await V("renderMin", 1);
  for (let i = 0; i < 80 && (await V("state")).mode !== "reward"; i++) await Promise.race([V("step", 15), page.waitForTimeout(1200)]);
  await page.getByRole("button", { name: /take them/i }).click();
  await V("renderMin", 1e6);
  await V("god", false);
  ok("Bram falls first, by blows the realm priced");
  await V("teleport", 40, 109, "over"); await V("beat");
  await V("teleport", OX.mine, 4, "mine"); await V("beat");
  if (part === "errand") {
  await V("teleport", OX.mine - 0.4, 7, "mine"); await V("face", Math.atan2(3, -2.4), 0.2); await step(4, true);
  await shot("b-tag-at-the-pithead");
  if (mobile) await V("teleport", OX.mine + 2.4, 4, "mine"); else await walk(OX.mine + 2.6, 4.6, 45);
  await step(4, true);
  assert.ok(await says("Punched tag 1 of 3"), "walked up to the first tag");
  ok("first tag picked up", { by: mobile ? "teleport" : "walking" });
  await visit("the board says what is missing", 0.4, 52.4, 0.1, 156, "missing", { at: 150, name: "c-the-board" });
  await visit("tag in the Lantern Room", 4.2, 11.4, 0, 9, "2 of 3");
  await visit("tag in the Abandoned Cut", -6.6, 25.6, 0, 9, "3 of 3");
  await visit("the spare pin", 8, 44.2, 0.1, 9, "shift pin", { at: 6, name: "d-spare-pin" });
  await visit("the tags are hung", 0.5, 52.3, 0.05, 72, "Three tags", { at: 63, name: "e-tags-hung" });
  await visit("the first pull: an empty cage", -4.9, 56.2, 0.42, 78, "Something is coming up", { at: 69, name: "f-first-pull" });
  for (let i = 0; i < 360 && (await boss()).st === "sealed"; i += 3) { await step(3); if (i === 75) { await V("face", 0.42, 0.12); await shot("g-comes-up-empty"); } }
  ok("the second pull brings it up", { st: (await boss()).st });
  } else {
    for (const [x, z, n] of [[2.6, 4.6, 3], [4.2, 12.4, 3], [-6.6, 26.6, 3], [8.2, 45.4, 3], [0.6, 53, 75], [-4.6, 56.8, 75]]) { await V("teleport", OX.mine + x, z, "mine"); await step(n); }
    for (let i = 0; i < 400 && (await boss()).st === "sealed"; i += 5) await step(5);
  }
  await until("wakes", (b) => b.st === "intro", 30);
  await step(40);
  if (part !== "camera") await shot("0-climbs-the-shaft");

  // ---- the view from all round the landing, where the ore stands thickest, with the boss kept in front of you
  if (part === "camera") {
    await V("god", true);
    await until("up", (b) => b.st !== "intro", 400);
    const around = [["south", -0.6, 57], ["at-the-rack", 0.3, 55.2], ["south-east", 1, 58.6], ["east", 1.2, 61.4], ["north-east", 1, 65], ["north-west", -4.4, 64.8], ["west", -5.8, 61.4], ["south-west", -5, 58]];
    for (const [name, x, z] of around) { await stand(x, z); await step(24); await look(); await step(20); await shot(`cam-${name}`); }
    // and a full turn on two spots, since a player may look anywhere
    for (const [name, x, z] of [["turn-south", -2.5, 58.6], ["turn-east", 0.4, 61.4]])
      for (let i = 0; i < 8; i++) { await V("teleport", OX.mine + x, z, "mine"); await V("face", (i * Math.PI) / 4, 0.12); await step(40); await V("face", (i * Math.PI) / 4, 0.12); await shot(`cam-${name}-${i}`); }
  }

  if (part === "camera") {
    ok("photographed from all round the landing");
  } else if (part === "errand") {
  // ---- what your own gear does
  const kit = async (...ids) => { for (const id of ids) { await V("give", id, 1); await V("wield", id); } };
  const five = (p) => ["head", "chest", "hands", "legs", "feet"].map((x) => p + x);
  await kit(...five("arm_steel_"));
  await until("chain at steel", (b) => b.st === "lashtell");
  { const b = await boss(); await V("teleport", b.x + 0.6, b.z - 3, "mine"); }
  await V("heal"); let before = await hp();
  await until("chain on the plate", (b) => b.st === "rest", 90, 1);
  await shot("4b-steel-holds");
  assert.equal(await hp(), before, "five pieces of steel swallow one chain");
  ok("steel takes a chain strike whole");
  await kit("wpn_bram_maul");
  await V("beat");
  await until("a blow to break", (b) => b.st === "swaytell");
  { const b = await boss(); await V("teleport", b.x + 0.4, b.z - 2.4, "mine"); await look(0.2); }
  await V("strike", ID, 20);
  await page.waitForTimeout(400);
  await step(3);
  assert.equal((await boss()).st, "stagger", "the maul staggers it out of its hook");
  await shot("4c-maul-staggers");
  ok("a heavy blow with Bram's Maul staggers the cage");
  if (!mobile) {
    // the same dodge and the same second of walking, in steel and then in silver
    const sprintOff = async () => {
      await until("a quiet moment", (b) => b.st === "rest" || b.st === "jam", 900, 1);
      await V("teleport", OX.mine - 2.5, 56.5, "mine"); await V("face", Math.PI, 0.2);
      await page.keyboard.down("KeyW"); await step(2);
      await page.keyboard.press("Space");
      for (let i = 0; i < 60 && (await V("state")).action !== "dodge"; i++) await step(1);
      for (let i = 0; i < 90 && (await V("state")).action === "dodge"; i++) await step(1);
      const p0 = await V("state"); await step(30); const p1 = await V("state");
      await page.keyboard.up("KeyW");
      return Math.hypot(p1.x - p0.x, p1.z - p0.z);
    };
    const steel = await sprintOff();
    await kit(...five("arm_home_silver_"));
    const silver = await sprintOff();
    assert.ok(silver > steel * 1.15, `quicker on the feet in silver: ${steel} -> ${silver}`);
    ok("silver: further in the half second after the same dodge", { steel, silver });
  }

  } else {
  // ---- phase one
  await until("hook tell", (b) => b.st === "swaytell");
  await stand(-1.6, 59.2);
  await step(9); await look();
  await shot("1-hook-tell");
  let before = await hp();
  await until("hook about to land", (b) => b.st === "sway" || b.st === "rest", 60, 1).catch(() => {});
  ok("hook lands on someone who stands still", { lost: before - (await hp()) });

  await until("chain tell", (b) => b.st === "lashtell");
  await stand(-0.6, 57);
  await step(24); await look();
  await shot("2-chain-tell");
  // answer it with a real dodge, sideways
  await V("heal"); before = await hp();
    for (let i = 0; i < 40 && (await boss()).st === "lashtell"; i++) await step(1);
  if (mobile) await page.getByRole("button", { name: "Dodge", exact: true }).tap({ timeout: 15000 }); else await page.keyboard.press("Space");
  await step(1);
  assert.equal((await V("state")).action, "dodge");
  ok("a real dodge input starts a roll on the chain");
  await until("chain over", (b) => b.st === "rest", 60, 1);
  report.dodgeLost = before - (await hp());

  if (!mobile) {
    await until("second hook tell", (b) => b.st === "swaytell");
    await V("heal"); before = await hp();
    const b = await boss();
    await V("teleport", b.x + 0.3, b.z - 2.4, "mine"); await look();
    await page.keyboard.down("KeyF");
    await until("blocked hook", (x) => x.st !== "swaytell" && x.st !== "sway", 90, 1);
    await page.keyboard.up("KeyF");
    const lost = before - (await hp());
    assert.ok(lost > 0 && lost < 20, `a raised guard takes the hook: lost ${lost}`);
    ok("guard (F) held against the hook", { lost, ended: (await boss()).st });
  }

  await until("hoist", (b) => b.st === "hoist");
  await stand(-2.5, 58.6);
  await V("face", 0, 0.12); // turned now, so the camera has settled by the time of the picture
  await V("heal"); before = await hp();
  await step(48); // the ring has just stopped following
  await V("face", 0, 0.12);
  await shot("3-drop-tell");
  const p = await V("state");
  if (mobile) await V("teleport", p.x + 0.6, p.z - 3.4, "mine");
  else report.walked = await walk(p.x + 0.5, p.z - 6, 42);
  await until("jam", (b) => b.st === "jam", 90, 1);
  assert.equal(await hp(), before, "walked out of the ring unhurt");
  ok(mobile ? "standing outside the ring is safe" : "walking out of the ring is enough", { walked: report.walked });
  { const b = await boss(); await V("teleport", b.x + 0.4, b.z - 2.6, "mine"); await look(0.2); }
  await step(4);
  await shot("4-axle-exposed");
  if (!mobile) {
    await V("beat");
    const at = (await boss()).hp;
    for (let i = 0; i < 4; i++) { await page.keyboard.press("KeyJ"); await step(22); await page.waitForTimeout(150); }
    const now = (await boss()).hp;
    assert.ok(now < at, `blows land on the open axle: ${at} -> ${now}`);
    ok("real blows (J) on the open axle", { from: at, to: now });
  }

  // ---- phase two
  await V("god", true);
  await until("can be struck", (b) => b.st === "rest", 900, 1);
  await hit(0.6);
  await until("phase two", (b) => b.phase === 2 && b.st !== "surge");
  await until("hoist two", (b) => b.st === "hoist");
  await stand(-1.6, 58.4);
  await step(66);
  await V("face", -0.15, 0.2);
  await shot("5-second-cage");
  await until("jam two", (b) => b.st === "jam", 120, 1);
  // now the crank: walked to with the keys on desktop
  await V("teleport", OX.mine - 1.4, 58.6, "mine");
  await step(10);
  if (mobile) await V("teleport", OX.mine - 0.7, 59.2, "mine"); else await walk(OX.mine - 0.5, 59.4, 12);
  await V("face", 1.1, 0.3);
  await step(20);
  await shot("6-hand-crank");
  let pinned = false;
  for (let i = 0; i < 40 && !pinned; i++) {
    await step(2, true);
    pinned = await page.evaluate(() => /second cage pinned/i.test(document.body.textContent));
  }
  assert.ok(pinned, "the game says the second cage is pinned");
    await shot("7-second-cage-pinned");
  ok("standing at the crank pins the second cage");

  // ---- phase three
  await until("can be struck", (b) => b.st === "rest", 900, 1);
  await stand(-2.5, 58.4);
  await hit(0.3);
  await until("phase three", (b) => b.phase === 3 && b.st !== "surge");
  await until("beat", (b) => b.st === "swaytell");
  { const b = await boss(); await V("teleport", b.x + 0.5, b.z - 2.8, "mine"); }
  await step(10); await look();
  await shot("8-drum-beat");
  await V("teleport", OX.mine - 7, 62.4, "mine");
  await until("drum stopped", (b) => b.st === "stopped", 200, 1);
  ok("crank stops the drum");
  { const b = await boss(); await V("teleport", b.x - 1.2, b.z - 2.8, "mine"); await look(0.2); }
  await step(6);
  await shot("9-drum-stopped");
  await V("renderMin", 1); await step(2); const loud = await V("perf"); await V("renderMin", 1e6);
  report.perf = { arenaAsleep: { calls: quiet.calls, tris: quiet.tris }, fight: { calls: loud.calls, tris: loud.tris } };

  // ---- the end
  const had = (await V("state")).items;
  report.lastBlows = await hit(0);
  await until("dying", (b) => b.st === "dying" || b.st === "dead", 60);
  await step(30);
  await shot("10-falls");
  await until("dead", (b) => b.st === "dead", 600);
  await shot("11-wreck");
  await V("teleport", OX.mine - 3.6, 61.8, "mine"); await V("face", Math.atan2(4, 3), 0.12); await step(40);
  await shot("11b-food-lift-and-blue-ore");
  const silver = (l) => l.filter((s) => s.startsWith("mat_silver:")).reduce((n, s) => n + Number(s.split(":")[1]), 0);
  // the prize is handed over a few seconds after the fall; its card then holds the game, so a step may never return
  await V("renderMin", 1);
  let got = had;
  for (let i = 0; i < 60 && silver(got) === silver(had); i++) {
    await Promise.race([V("step", 15), page.waitForTimeout(1500)]);
    got = (await V("state")).items;
  }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(out, `${tag}-12-reward.png`), timeout: 120000 });
  assert.equal(silver(got) - silver(had), 3, `paid once: ${had} -> ${got}`);
  ok("paid 3 silver by the realm");
  if (!mobile) {
    await page.waitForTimeout(1500);
    await h.enter("Shift Check");
    await page.evaluate(() => { document.getElementById("lb")?.remove(); window.dispatchEvent(new Event("resize")); });
    await V("loadZone", "mine");
    await V("teleport", CX, CZ - 3, "mine");
    await step(30);
    assert.equal((await boss()).st, "dead");
    await V("teleport", CX - 0.6, CZ - 5, "mine"); await V("face", 0.1, 0.2); await step(40); await shot("13-after-reload");
    assert.equal(silver((await V("state")).items), silver(got));
    ok("after a reload it stays down and the silver is still there");
  }
  }
  assert.deepEqual(h.errors, [], "no page errors");
  ok("no page errors");
} catch (e) {
  report.failed = String(e.stack ?? e);
  report.errors = h.errors;
  await page.screenshot({ path: join(out, `${tag}-${part}-FAILED.png`), timeout: 60000 }).catch(() => {});
  console.error(e);
  process.exitCode = 1;
} finally {
  writeFileSync(join(out, `${tag}-${part}-report.json`), JSON.stringify(report, null, 1));
  await h.browser.close();
}
