// The Keeper of Tolls, fought to the end in Single Player with the player's own keys: walk, sprint, guard, roll, strike.
// No god mode and no test blows: the realm prices every hit, his land on the player, and the script acts only on what is
// on screen (his stance, where he stands, which pan fell last).
//   git apply web/scripts/keeper-wiring.patch && (cd web && npm run seed && VITE_MP_TEST=1 npx vite build --outDir <dir>)
//   serve it, then: node scripts/keeper-fight.mjs --url http://127.0.0.1:4173/ --only desktop|mobile|portrait --out <dir>
import assert from "node:assert/strict";
import { arg, open } from "./lib/harness.mjs";

const only = arg("only", "desktop"), out = arg("out", ".");
const [width, height] = { desktop: [1280, 720], mobile: [844, 390], portrait: [390, 844] }[only];
const CX = 3000 - 113, CZ = 16, SQUARES = [[-6.5, -4.5], [6.5, -4.5], [0, -8.5]], PAN = [5.5, 8.75];
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"), width, height, touch: only !== "desktop", dpr: Number(arg("dpr", 1)), seed: 41, serviceWorkers: "block",
  quality: arg("tier", "low"), query: `?bench=1&tier=${arg("tier", "low")}&seed=41&fixed=1&hold=1&batchSteps=1`,
});
const { page, V } = h;
await page.addInitScript(() => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(120); clearInterval(t); } }, 50); });

const shots = new Set();
async function shot(name, turnTo) {
  if (shots.has(name)) return;
  shots.add(name);
  // he is in the picture unless the shot asks for something farther off
  const [tx, tz] = turnTo && dist(...turnTo) > 5 ? turnTo : [boss.x, boss.z];
  await V("face", Math.atan2(tx - me.x, tz - me.z));
  // standing still while the camera comes round
  await stand();
  await V("step", 11); await V("renderMin", 1); await V("step", 1); await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/${only}-${name}.png` });
  const perf = await V("perf");
  console.log(only, "shot", name, "calls", perf.calls, "tris", perf.tris);
  await V("renderMin", 120);
}
const down = new Set();
const key = async (k, on) => { if (on === down.has(k)) return; on ? down.add(k) : down.delete(k); await page.keyboard[on ? "down" : "up"](k); };
let me = null, boss = null, rings = [];
const see = async (n = 5) => {
  [me, boss, rings] = await page.evaluate(async (k) => { const v = window.__veyr; await v.step(k); const bar = document.querySelector('[aria-label^="Stamina"]'); return [{ ...v.state(), stam: Number(bar?.getAttribute("aria-valuenow") ?? NaN) }, v.bossState("keeper_tolls"), v.hazards()]; }, n);
};
const dist = (x, z) => Math.hypot(x - me.x, z - me.z);
/** Runs toward a spot; true once there. */
async function run(x, z, near = 0.5, sprint = true) {
  const there = dist(x, z) <= near;
  if (!there) await V("face", Math.atan2(x - me.x, z - me.z));
  await key("KeyF", false);
  await key("ShiftLeft", !there && sprint);
  await key("KeyW", !there);
  return there;
}
async function stand() { await key("KeyW", false); await key("ShiftLeft", false); }
async function hit() {
  if (!(await run(boss.x, boss.z, 2.1))) return;
  await stand();
  await V("aim", boss.x, boss.z);
  // enough breath is kept back to guard the next combo
  if (me.stam > 45) await page.keyboard.press("KeyJ");
}

let ok = false;
try {
  await h.enter("Toll Payer");
  page.setDefaultTimeout(60000);
  await V("setHour", 16.5);
  await V("give", "wpn_steel_sword", 1);
  await V("give", "cons_draught", 5);
  await V("loadZone", "kingdom");
  await V("teleport", CX, CZ - 17, "kingdom");
  await V("face", 0);
  await V("step", 60);
  await V("soloPlace");
  await page.keyboard.press("Digit1");
  await page.waitForTimeout(400);
  // the level a player brings to chapter 4 (after the realm's own answer to the hotbar, which knows him as new)
  await V("setLevel", 8);
  // the level-up banner and its hints clear first
  await V("step", 60);
  await page.waitForTimeout(9000);
  await V("step", 600);
  await see();
  assert.equal(boss.st, "dormant");
  assert.ok(me.stam > 0, "the stamina bar can be read");
  await shot("1-yard");

  let side = -1, prev = boss.st, ticks = 0, combos = 0, circle = null, square = null, healed = 0, panLeft = { [-1]: true, 1: true };
  const seen = {}, log = { falls: 0, tipped: 0, charged: 0, pans: 0, hurt: 0 };
  let hp = me.hp, frames = 0;
  for (; frames < 60 * 400 && boss.st !== "dead"; frames += 5) {
    if (frames % 120 === 0) await V("soloPlace");
    if (boss.st !== prev) {
      seen[boss.st] = (seen[boss.st] ?? 0) + 1;
      ticks = 0;
      if (boss.st === "fall") { side = -side; log.falls++; }
      if (boss.st === "tell") combos++;
      if (boss.st === "levied") log.charged++;
      if (boss.st === "stagger" && prev === "levy") log.tipped++;
      if (boss.st === "stagger" && (prev === "thrust" || prev === "maul")) { log.pans++; panLeft[side] = false; await shot(`5-pan-broken-${log.pans}`, [CX, CZ + 8]); }
      if (boss.st === "maultell") { const d = dist(boss.x, boss.z) || 1, k = Math.min(1, 3.4 / d); circle = [boss.x + (me.x - boss.x) * k, boss.z + (me.z - boss.z) * k]; }
      if (boss.st === "levy") square = SQUARES.map(([x, z]) => [CX + x, CZ + z]).filter(([x, z]) => dist(x, z) > 4).sort((a, b) => dist(...a) - dist(...b))[0];
      prev = boss.st;
    }
    ticks++;
    if (me.hp < hp) { log.hurt += hp - me.hp; console.log(only, "took", Math.round(hp - me.hp), "in", boss.st, "phase", boss.phase, "his hp", boss.hp); }
    hp = me.hp;
    assert.ok(me.hp > 0, "the player fell");
    if (me.hp < 55 && healed < 5 && !["tell", "swing", "thrusttell"].includes(boss.st)) { healed++; await page.keyboard.press("KeyH"); }
    const ring = rings.find((r) => dist(r.x, r.z) < r.r + 0.4);

    if (boss.st === "levy") {
      if (ticks === 8) await shot("6-final-charge", [CX, CZ + 8]);
      if (await run(...square, 0.6)) await stand();
    } else if (boss.st === "weigh") {
      if (ticks === 14) await shot("3-beam", [CX, CZ + 8]);
      // the pan that is up now comes down: be on the other side of the yard
      if (await run(CX + side * 3, CZ + 1, 0.8)) await stand();
    } else if (boss.st === "maultell") {
      if (ticks === 2) await shot(boss.phase === 2 ? "4b-mace-at-the-pan" : "4-mace");
      const a = Math.atan2(me.x - circle[0], me.z - circle[1]) || 0;
      const away = [circle[0] + Math.sin(a) * 4, circle[1] + Math.cos(a) * 4];
      if (await run(...(Math.hypot(away[0] - CX, away[1] - CZ) < 10.5 ? away : [CX, CZ]), 0.4)) await stand();
      if (ticks === 9 && dist(...circle) < 3) await page.keyboard.press("Space");
    } else if (ring) {
      await shot("4c-weights");
      const a = Math.atan2(CX - ring.x, CZ - ring.z);
      await run(ring.x + Math.sin(a) * 4, ring.z + Math.cos(a) * 4, 0.4);
    } else if (["tell", "swing", "thrusttell", "thrust"].includes(boss.st)) {
      if (boss.st === "tell" && ticks === 2) await shot("2-sword");
      if (boss.st === "thrusttell" && ticks === 3) await shot("2b-lunge");
      await stand();
      await V("aim", boss.x, boss.z);
      // every other combo is met late, for the parry
      await key("KeyF", boss.st !== "tell" || combos % 2 === 0 || ticks >= 6);
    } else if (boss.st === "stalk" && boss.phase === 2 && panLeft[side]) {
      if (await run(CX + side * PAN[0], CZ + PAN[1] - 1.7, 0.7)) { await stand(); if (dist(boss.x, boss.z) < 2.6) await hit(); }
    } else if (boss.st === "intro" || boss.st === "turn" || boss.st === "dying") {
      if (boss.st === "intro") await run(CX, CZ - 5, 1); else await stand();
      if (boss.st === "turn" && ticks === 8 && boss.phase === 2) await shot("4a-loaded", [CX, CZ + 8]);
    } else if (boss.st === "dormant") await run(CX, CZ - 7, 1);
    else await hit();
    await see();
  }
  assert.equal(boss.st, "dead");
  await stand();
  await V("step", 90);
  await shot("7-paid");
  const after = await V("state");
  console.log(only, JSON.stringify({ seconds: Math.round(frames / 60), hp: Math.round(me.hp), healed, ...log, seen, level: after.level }));
  assert.ok(log.falls >= 1 && log.pans >= 1 && log.tipped >= 1, "the beam, a pan and the platform were all played");
  assert.deepEqual(h.errors, []);
  ok = true;
  console.log(only, "KEEPER PASS");
} catch (e) {
  console.log(only, "FAILED", e.message, JSON.stringify({ me: me && { x: me.x - CX, z: me.z - CZ, hp: me.hp }, boss }), h.errors.slice(0, 4));
  await page.screenshot({ path: `${out}/${only}-failed.png` }).catch(() => {});
}
await h.browser.close();
process.exit(ok ? 0 : 1);
