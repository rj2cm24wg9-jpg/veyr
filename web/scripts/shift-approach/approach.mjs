// The way down to the Shift Below, on the player's own realm: held down by Bram's roots; he is beaten by real blows; then the
// lamps, the bells, the cage, a retreat, a second go, and the same after a reload.
//   npx vite preview --host 127.0.0.1 --port 5191 --strictPort &   node scripts/shift-approach/approach.mjs --url http://127.0.0.1:5191/ --out <dir> [--profile mobile] [--tier high]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { OX, arg, open } from "../lib/harness.mjs";
import { mineCenter } from "../../src/game/data/mining.ts";
import { GROVE } from "../../src/game/world/warden-line.ts";
import { DIAL, LANDING, LINE, SHAFT } from "../../src/game/world/shift-approach-run.ts";

const out = arg("out", "/tmp/shift-approach"), tier = arg("tier", "low"), mobile = arg("profile", "desktop") === "mobile";
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:5191/"), width: mobile ? 390 : 1280, height: mobile ? 844 : 720, dpr: mobile ? 2 : 1, touch: mobile, quality: tier, serviceWorkers: "block",
  query: `?bench=1&tier=${tier}&seed=11&fixed=1&hold=1&batchSteps=1`,
});
const { page, V } = h, name = `${mobile ? "mobile" : "desktop"}-${tier}`;
const text = () => page.evaluate(() => document.body.innerText);
await page.addInitScript(() => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(1e6); clearInterval(t); } }, 30); });
const step = async (n) => { for (; n > 0; n -= 30) await V("step", Math.min(30, n)); };
const draw = async () => { await V("renderMin", 1); await V("step", 2); await V("renderMin", 1e6); };
const shot = async (s) => { await draw(); await page.screenshot({ path: join(out, `${name}-${s}.png`), timeout: 120000 }); };
const at = async () => { const s = await V("state"); return { x: s.x - OX.mine, z: s.z, hp: s.hp, zone: s.zone }; };
const face = async (to, pitch = 0.16) => { const a = await at(); await V("face", Math.atan2(to.x - a.x, to.z - a.z), pitch); };
const stand = async (x, z, to = LANDING, pitch) => { await V("teleport", OX.mine + x, z, "mine"); await face(to, pitch); };
/** walks on the forward key until `done`, or it has had `max` steps */
const walk = async (to, max, done) => {
  await face(to); await page.keyboard.down("KeyW");
  for (let n = 0; n < max; n += 6) { await V("step", 6); await face(to); const a = await at(); if (Math.hypot(a.x - to.x, a.z - to.z) < 0.7 || (await done?.(a))) break; }
  await page.keyboard.up("KeyW"); await V("step", 6);
  return at();
};
const says = async (re, max = 240) => { for (let n = 0; n < max; n += 6) { if (re.test(await text())) return true; await V("step", 6); await page.waitForTimeout(20); } return false; };
const mine = async () => { await V("loadZone", "mine"); await stand(mineCenter(40), 40); await step(30); await page.waitForTimeout(1500); await V("god", true); };

/** The health lost from now until the cage is well down. */
const fall = async () => {
  await V("god", false); const hp = (await at()).hp;
  await step(190); const now = (await at()).hp;
  await V("god", true);
  return [Math.max(0, Math.round(hp - now)), now];
};
/** The mine's own wolves would bite in the middle of a measurement: they are put down first, by blows. */
const wolves = async () => {
  for (let n = 0; n < 160; n++) {
    const m = (await V("mobs")).filter((q) => q.z < 70)[0];
    if (!m) return;
    if (n % 4 === 0) await V("teleport", m.x + 0.8, m.z, "mine");
    await V("hitMob", m.k, 50); await V("step", 6); await page.waitForTimeout(150);
  }
  console.log("wolves left", JSON.stringify(await V("mobs")));
};

/** Reads the dial inside the mouth, walking up to it from the way in. */
const dial = async (re, pic) => {
  await stand(DIAL.x - 2, DIAL.z - 3.6, { x: DIAL.x - 0.9, z: DIAL.z }, 0.08); await step(6); if (pic) await shot(pic);
  await walk(DIAL, 150); assert.ok(Math.abs((await at()).z - DIAL.z) > 0.3, "the dial is solid");
  await V("interact"); assert.ok(await says(re, 30), "the dial reads " + re);
};

/** From the Cart Hall to the landing and back, twice. `tag` names the pictures. */
const visit = async (tag, pictures) => {
  await wolves(); await stand(mineCenter(30), 30); await step(260);
  await dial(/past the Cart Hall/, pictures && tag + "-0-dial");
  await stand(mineCenter(43.5) - 0.6, 43.5, { x: mineCenter(50) - 1, z: 50 }, 0.02);
  assert.ok(await says(/The cable is running/), "the cue on the way in");
  await step(60); await face({ x: mineCenter(50) - 1, z: 50 }, 0.02);
  if (pictures) await shot(tag + "-1-lamps");
  const near = { x: 0.3, z: LANDING.z - 5.4 };
  await stand(mineCenter(52), 52, near); await step(20);
  await walk({ x: LANDING.x, z: LANDING.z }, 400, (a) => Math.hypot(a.x - LANDING.x, a.z - LANDING.z) < SHAFT.near - 0.2);
  assert.ok(await says(/Three bells/, 60), "the tell");
  await step(40); await face(LANDING, 0.12);
  if (pictures) await shot(tag + "-2-bells");
  if (pictures) { await V("teleport", OX.mine - 1.2, LINE[5].z + 1.4, "mine"); await face(LANDING, 0.3); await shot(tag + "-2b-line"); }
  // turn back while they ring
  await walk({ x: mineCenter(48), z: 48 }, 400, (a) => Math.hypot(a.x - LANDING.x, a.z - LANDING.z) > SHAFT.leave + 0.4);
  assert.ok(await says(/The bells stop\. It waits/, 60), "called off by walking away");
  await step(200);
  // back again, and stand clear
  await walk(LANDING, 400, (a) => Math.hypot(a.x - LANDING.x, a.z - LANDING.z) < 5);
  assert.ok(await says(/Three bells/, 60), "it rings again");
  const [clear] = await fall();
  assert.equal(clear, 0, "clear of the red, nobody is hurt");
  await step(60); await face(LANDING, 0.12);
  if (pictures) await shot(tag + "-3-landed");
  const a = await walk(LANDING, 200);
  assert.ok(Math.hypot(a.x - LANDING.x, a.z - LANDING.z) > 1, "the cage is solid");
  await V("interact"); assert.ok(await says(/still warm/, 30), "looked into");
  if (pictures) await shot(tag + "-4-look");
  // gone, hauled up; then caught under it on purpose
  await walk({ x: mineCenter(49), z: 49 }, 400, (a) => Math.hypot(a.x - LANDING.x, a.z - LANDING.z) > SHAFT.leave + 0.6);
  assert.ok(await says(/Up it goes again/, 200), "hauled up once you are over the line");
  if (pictures) { await face(LANDING, 0.12); await step(60); await face(LANDING, 0.12); await shot(tag + "-5-hauled"); }
  await step(320);
  await stand(LANDING.x, LANDING.z, { x: LANDING.x, z: 66 }); 
  const [lost, left] = await fall();
  assert.ok(lost >= 1 && lost <= SHAFT.dmg, `a knock, not a death: ${lost}, leaving ${left}`);
  return `a knock for ${lost.toFixed(0)}`;
};
const counts = async () => {
  const r = {};
  for (const [k, x, z, to] of [["mouth", 0.6, 3.6, DIAL], ["hall", mineCenter(43.5) - 0.6, 43.5, LANDING], ["landing", 0.3, 55.4, LANDING], ["deep", 1, 69, LANDING]]) {
    await stand(x, z, to, 0.12); await step(12); await draw();
    const s = await V("perf"); r[k] = `${s.calls}/${s.tris}`;
  }
  return r;
};

try {
  await h.enter("Winder");
  await V("god", true); await V("beat");
  const me = await V("state");
  if (process.argv.includes("--counts")) {
    await mine(); console.log(name, "sealed or absent", JSON.stringify(await counts()));
  } else {
    await mine();
    await dial(/stiff with roots/, "0-dial");
    await stand(-1.2, LANDING.z - 6); await step(12);
    await face(LANDING, 0.12); await shot("0-sealed"); await step(240);
    const w = await walk(LANDING, 200); assert.ok(Math.hypot(w.x - LANDING.x, w.z - LANDING.z) > 1, "solid");
    await V("interact"); assert.ok(await says(/It will not move while he stands/, 30), "sealed while Bram stands");

    await V("teleport", me.x, me.z, "over"); await V("step", 10); await V("beat");
    for (let i = 1; i <= 4; i++) { await V("teleport", me.x + ((GROVE.x - me.x) * i) / 4, me.z + ((GROVE.z - 4 - me.z) * i) / 4, "over"); await V("step", 2); await page.waitForTimeout(4600); await V("beat"); }
    await V("give", "wpn_grave_blade", 1); await page.keyboard.press("Digit1"); await page.waitForTimeout(500);
    let b;
    for (let n = 0; n < 200; n++) {
      b = await V("bossState", "bram");
      if (b.st === "dying" || b.st === "dead") break;
      if (n % 5 === 0) await V("teleport", GROVE.x + Math.cos(n) * 4, GROVE.z + Math.sin(n) * 4, "over");
      await V("step", 12); await V("strike", "bram", 50); await page.waitForTimeout(200);
    }
    assert.ok(b.st === "dying" || b.st === "dead", "Bram beaten by real blows: " + JSON.stringify(b));
    let card = false;
    for (let n = 0; n < 150 && !card; n++) { await page.evaluate(() => void window.__veyr.step(20)); await page.waitForTimeout(150); if ((card = (await V("state")).mode === "reward")) await V("press", "rewardClose"); }
    assert.ok(card, "the realm paid for him"); await page.waitForTimeout(6000); await V("beat"); await page.waitForTimeout(1000);

    await mine();
    console.log(name, "after Bram:", await visit("a", true));
    await page.reload(); await h.enter("Winder"); await V("god", true); await page.waitForTimeout(1500);
    await mine();
    console.log(name, "after a reload:", await visit("b", false));
    console.log(name, "after Bram", JSON.stringify(await counts()));
  }
  assert.deepEqual(h.errors, []);
  console.log(name, "ok");
} catch (e) { await page.screenshot({ path: join(out, name + "-failed.png") }).catch(() => {}); console.log(JSON.stringify(await V("state").catch(() => null))?.slice(0, 400)); throw e; } finally { await h.browser.close(); }
