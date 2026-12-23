// Boe on his chains, fought to the end in Single Player with the player's own keys: walk, sprint, roll, strike.
// No god mode and no test blows: the realm prices every hit, his land on the player, and the script acts only on what is on
// screen (his stance, where he stands, which posts are still up).
//   git apply web/scripts/boe-wiring.patch && (cd web && VITE_MP_TEST=1 npx vite build --outDir <dir>)
//   serve it, then: node scripts/boe-fight.mjs --url http://127.0.0.1:4173/ --only desktop|mobile|portrait --out <dir>
//   --chained plays him without ever using the posts, --before the shipped fight (no patch): neither expects them to break
import assert from "node:assert/strict";
import { arg, open } from "./lib/harness.mjs";

const only = arg("only", "desktop"), out = arg("out", "."), usePosts = !process.argv.includes("--chained") && !process.argv.includes("--before");
const label = arg("label", only);
const [width, height] = { desktop: [1280, 720], mobile: [844, 390], portrait: [390, 844] }[only];
const CX = 7000, CZ = 116, POSTS = [[-6.6, 0.6], [6.6, 0.6]].map(([x, z]) => [CX + x, CZ + z]);
const h = await open({
  url: arg("url", "http://127.0.0.1:4173/"), width, height, touch: only !== "desktop", dpr: Number(arg("dpr", 1)), seed: Number(arg("seed", 11)), serviceWorkers: "block",
  quality: arg("tier", "low"), query: `?bench=1&tier=${arg("tier", "low")}&seed=41&fixed=1&hold=1&batchSteps=1`,
});
const { page, V } = h;
await page.addInitScript(() => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(120); clearInterval(t); } }, 50); });

let me = null, boss = null, rings = [], won = false;
const up = [usePosts, usePosts];
const dist = (x, z) => Math.hypot(x - me.x, z - me.z);
const see = async (n = 5) => {
  // his rewards open over the game and stop its clock, so a step may never end: the panel is the end of the fight
  [me, boss, rings, won] = await page.evaluate(async (k) => { const v = window.__veyr, over = () => [...document.querySelectorAll("button")].some((b) => /^Take them$/i.test(b.textContent.trim())); await Promise.race([v.step(k), new Promise((ok) => { const t = setInterval(() => { if (over()) { clearInterval(t); ok(); } }, 200); })]); const bar = document.querySelector('[aria-label^="Stamina"]'); return [{ ...v.state(), stam: Number(bar?.getAttribute("aria-valuenow") ?? NaN) }, v.bossState("boe"), v.hazards(), over()]; }, n);
};
const shots = new Set();
async function shot(name) {
  if (shots.has(name)) return;
  shots.add(name);
  // a little to one side, so that the player does not stand in front of him
  await V("face", Math.atan2(boss.x - me.x, boss.z - me.z) + 0.45);
  await stand();
  await V("step", 8); await V("renderMin", 1); await V("step", 1); await page.waitForTimeout(150);
  await page.screenshot({ path: `${out}/${label}-${name}.png` });
  const perf = await V("perf");
  console.log(label, "shot", name, "calls", perf.calls, "tris", perf.tris);
  await V("renderMin", 120);
}
const down = new Set();
const key = async (k, on) => { if (on === down.has(k)) return; on ? down.add(k) : down.delete(k); await page.keyboard[on ? "down" : "up"](k); };
async function run(x, z, near = 0.5, sprint = true) {
  const there = dist(x, z) <= near;
  // round a standing post, not into it
  if (!there) for (const [i, [px, pz]] of POSTS.entries()) {
    const l = dist(x, z), dx = (x - me.x) / l, dz = (z - me.z) / l, t = (px - me.x) * dx + (pz - me.z) * dz, side = (px - me.x) * dz - (pz - me.z) * dx;
    if (up[i] && t > 0 && t < l && Math.abs(side) < 1.1) { const s = side > 0 ? -1 : 1; x = px + dz * s * 1.5; z = pz - dx * s * 1.5; break; }
  }
  if (!there) await V("face", Math.atan2(x - me.x, z - me.z));
  await key("ShiftLeft", !there && sprint && me.stam > 25);
  await key("KeyW", !there);
  return there;
}
async function stand() { await key("KeyW", false); await key("ShiftLeft", false); }
/** Runs from a spot, bending toward the middle of the den rather than into its wall. */
async function flee(x, z, far = 5) {
  let dx = me.x - x, dz = me.z - z;
  const d = Math.hypot(dx, dz) || 1;
  dx /= d; dz /= d;
  let tx = x + dx * far, tz = z + dz * far;
  if (Math.hypot(tx - CX, tz - CZ) > 11.5) { const s = Math.sign((CX - me.x) * dz - (CZ - me.z) * dx) || 1; tx = me.x + dz * s * far * 0.8 + (CX - me.x) * 0.3; tz = me.z - dx * s * far * 0.8 + (CZ - me.z) * 0.3; }
  await run(tx, tz, 0.4);
}
async function hit() {
  if (!(await run(boss.x, boss.z, 2.3))) return;
  await stand();
  await V("aim", boss.x, boss.z);
  if (me.stam > 30) await page.keyboard.press("KeyJ");
}

let ok = false;
try {
  await h.enter("Hound Friend");
  page.setDefaultTimeout(60000);
  await V("give", "wpn_steel_sword", 1);
  await V("give", "cons_draught", 5);
  await V("loadZone", "kennel");
  await V("teleport", CX, CZ - 24, "kennel");
  await V("face", 0);
  await V("step", 60);
  await V("soloPlace");
  await page.keyboard.press("Digit1");
  await page.waitForTimeout(400);
  // the level the design gives a player who reaches him
  // the realm's first answer can arrive late and empty the bag again: he is fought with the sword or not at all
  for (let i = 0; i < 5 && !(await page.evaluate(() => /Steel Sword/i.test(document.body.innerText))); i++) {
    await V("give", "wpn_steel_sword", 1);
    await V("step", 30);
    for (const k of ["Digit2", "Digit1"]) { await page.keyboard.press(k); await V("step", 20); await page.waitForTimeout(400); if (await page.evaluate(() => /Steel Sword/i.test(document.body.innerText))) break; }
  }
  assert.ok(await page.evaluate(() => /Steel Sword/i.test(document.body.innerText)), "no sword in hand");
  await V("setLevel", 8);
  await V("step", 60);
  await page.waitForTimeout(9000);
  // in past the gate, once everything has loaded
  await V("teleport", CX, CZ - 12, "kennel");
  await see();

  const seen = {}, log = { sheared: 0, loose: 0, seals: 0, hurt: 0, healed: 0 };
  let prev = boss.st, ticks = 0, hp = me.hp, frames = 0, rolled = false;
  for (; frames < 60 * 330 && boss.st !== "dead" && !won; frames += 5) {
    if (frames % 120 === 0) await V("soloPlace");
    if (boss.st !== prev) {
      seen[boss.st] = (seen[boss.st] ?? 0) + 1;
      ticks = 0; rolled = false;
      if (prev.startsWith("charge") && boss.st === "dizzy") {
        const i = POSTS.findIndex(([x, z], k) => up[k] && Math.hypot(x - boss.x, z - boss.z) < 1.7);
        if (i >= 0) { up[i] = false; log.sheared++; await shot(`4-sheared-${log.sheared}`); }
      }
      if (process.argv.includes('--trace')) console.log((frames / 60).toFixed(1), prev, boss.st, 'boe', (boss.x - CX).toFixed(1), (boss.z - CZ).toFixed(1), 'me', (me.x - CX).toFixed(1), (me.z - CZ).toFixed(1), 'stam', Math.round(me.stam), 'hp', boss.hp);
      prev = boss.st;
    }
    ticks++;
    if (process.argv.includes('--trace') && ticks % 60 === 0) console.log((frames / 60).toFixed(1), 'still', boss.st, ticks * 5 / 60, 'boe', (boss.x - CX).toFixed(1), boss.y.toFixed(1), (boss.z - CZ).toFixed(1), 'me', (me.x - CX).toFixed(1), (me.z - CZ).toFixed(1), me.mode);
    if (me.hp < hp) { log.hurt += hp - me.hp; console.log(label, "took", Math.round(hp - me.hp), "in", boss.st, "phase", boss.phase, "his hp", boss.hp); }
    hp = me.hp;
    assert.ok(me.hp > 0, "the player fell");
    if (me.hp < 60 && log.healed < 5) { log.healed++; await page.keyboard.press("KeyH"); }
    const d = dist(boss.x, boss.z), loose = usePosts && !up.some(Boolean);
    if (boss.st === "land" && loose && ticks === 8) { log.seals++; await shot("8-the-seal"); }
    const ring = rings.find((r) => dist(r.x, r.z) < r.r + 0.5);

    if (ring) await flee(ring.x, ring.z, ring.r + 1.5);
    else if (["dormant", "intro", "play", "lick", "glow"].includes(boss.st)) {
      // he comes for a pat; let him
      if (boss.st === "play" && ticks === 14) await shot("1-wagging");
      if (boss.st === "glow" && ticks === 8) await shot("2-the-collar-wakes");
      if (await run(CX, CZ - 5, 0.8)) await stand();
    } else if (boss.st === "phase") { if (boss.phase === 3 && ticks === 20) await shot("7a-ears-harden"); await stand(); }
    else if (boss.st === "chargetell" || boss.st === "charge") {
      // a post between him and us, and close
      const post = POSTS.find(([x, z], i) => up[i] && dist(x, z) < 3.6 && Math.hypot(x - boss.x, z - boss.z) < d);
      if (post) { if (boss.st === "chargetell" && ticks === 4) await shot("3-behind-the-post"); await stand(); }
      else {
        const a = Math.atan2(me.x - boss.x, me.z - boss.z), s = Math.sign((CX - me.x) * Math.cos(a) - (CZ - me.z) * Math.sin(a)) || 1;
        if (boss.st === "chargetell" && ticks < 6) await stand();
        else await run(me.x + Math.cos(a) * s * 4, me.z - Math.sin(a) * s * 4, 0.3);
        if (boss.st === "charge" && !rolled && d < 5) { rolled = true; await page.keyboard.press("Space"); }
      }
    } else if (boss.st === "niptell" || boss.st === "nip") await flee(boss.x, boss.z, 5);
    else if (boss.st === "pouncetell" || boss.st === "pounce" || boss.st === "divetell" || boss.st === "dive") {
      const track = boss.st === "divetell" ? 5 : 5;
      if (boss.st === "divetell" && ticks === 3) await shot("7b-the-dive");
      if (boss.st.endsWith("tell") && ticks <= track) await stand();
      else { await flee(boss.st.startsWith("d") ? me.x - Math.sin(me.yaw ?? 0) : boss.x, boss.st.startsWith("d") ? me.z - Math.cos(me.yaw ?? 0) : boss.z, 6); }
      if (boss.st === "pounce" && ticks === 2) await page.keyboard.press("Space");
    } else if (boss.st === "pulsetell") {
      if (ticks === 8) await shot("5-the-chains-burn");
      // off the chains: the ground between them, south of him
      if (await run(CX, Math.max(CZ - 8, boss.z - 6), 0.6)) await stand();
    } else if (boss.st === "pulse") {
      if (!rolled && ticks * 5 / 60 * 8 + 0.8 > d - 1.5) { rolled = true; await V("face", Math.atan2(boss.x - me.x, boss.z - me.z)); await page.keyboard.press("Space"); }
    } else if (["dizzy", "land", "recover", "hurt", "roll", "drop"].includes(boss.st)) {
      if (boss.st === "recover" && loose && !log.loose && log.sheared === 2) { log.loose = 1; if (seen.recover) await V("step", 20); await see(1); await shot("6-the-whistle"); }
      await hit();
    } else if (boss.st === "lift" || boss.st === "fly") { if (boss.st === "fly" && ticks === 10) await shot("7-ear-wings"); if (await run(CX, CZ - 4, 1.5, false)) await stand(); }
    else {
      // idle or fetching: put a standing post between us and wait for the charge
      const i = up.findIndex(Boolean);
      if (i >= 0) {
        const [x, z] = POSTS[i], a = Math.atan2(x - boss.x, z - boss.z);
        if (await run(x + Math.sin(a) * 2.9, z + Math.cos(a) * 2.9, 0.5, d < 3)) await stand();
      } else if (d < 3 && ticks < 8) await hit();
      else if (d < 4.6) await flee(boss.x, boss.z, 6);
      else await stand();
    }
    await see();
  }
  assert.ok(won || boss.st === "dead", "he was not beaten in time");
  await stand();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/${label}-9-he-rests.png` });
  console.log(label, JSON.stringify({ seconds: Math.round(frames / 60), hp: Math.round(me.hp), ...log, seen }));
  if (usePosts) assert.ok(log.sheared === 2 && log.loose && log.seals >= 1, "both posts, the whistle and the seal were all played");
  assert.deepEqual(h.errors, []);
  ok = true;
  console.log(label, "BOE PASS");
} catch (e) {
  console.log(label, "FAILED", e.message, JSON.stringify({ me: me && { x: me.x - CX, z: me.z - CZ, hp: me.hp }, boss }), h.errors.slice(0, 4));
  await page.screenshot({ path: `${out}/${label}-failed.png` }).catch(() => {});
}
await h.browser.close();
process.exit(ok ? 0 : 1);
