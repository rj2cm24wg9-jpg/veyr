// The way down to the Shift Below, on the player's own realm: held down by Bram's roots; he is beaten by real blows; then the
// trail sign at his door, the lamps, the bells, the cage, a retreat, the treadle and its gold, being caught, and the same after a reload.
// --loop: from a clean lift to Mara in Hearthfen, the Journal, and riding the lift both ways, before and after a reload.
// --beat: its rhythm alone, by touch on a phone: watched once from outside the ring, crossed in the green, at rest; and what standing in the red costs.
// --crank: pinned overhead from the crank, by touch, walked straight under, and pinned again from the far side.
// --axle: out of the red, in at once, three blows by the button while the axle glows, and out again before the cage, broken loose, slams down; and one blow too late.
// --caught: hit by the ordinary fall and by the cage broken loose: seen coming, told what it cost and what to do; and then done properly.
// --roll: a roll by the button through the slam, inside the red: unhurt, told why; the axle struck on the next fall, and a roll out of the red for the gold.
// --sign: only the trail sign against the quest text; --counts: only the draws.
//   npx vite preview --host 127.0.0.1 --port 5191 --strictPort &   node scripts/shift-approach/approach.mjs --url http://127.0.0.1:5191/ --out <dir> [--profile mobile|landscape] [--tier high]
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { OX, arg, open } from "../lib/harness.mjs";
import { mineCenter } from "../../src/game/data/mining.ts";
import { GROVE, TRAIL, TRAIL_SIZE, TRAIL_SUNK, WAKE_S, toShrine } from "../../src/game/world/warden-line.ts";
import { DEEP_STEP, DIAL, LANDING, LINE, MOUTH_STEP, CRANKS, SHAFT, TREADLE } from "../../src/game/world/shift-approach-run.ts";

const out = arg("out", "/tmp/shift-approach"), tier = arg("tier", "low"), profile = arg("profile", "desktop"), mobile = profile !== "desktop", side = profile === "landscape";
mkdirSync(out, { recursive: true });
const h = await open({
  url: arg("url", "http://127.0.0.1:5191/"), width: side ? 844 : mobile ? 390 : 1280, height: side ? 390 : mobile ? 844 : 720, dpr: mobile ? 2 : 1, touch: mobile, quality: tier, serviceWorkers: "block",
  query: `?bench=1&tier=${tier}&seed=11&fixed=1&hold=1&batchSteps=1`,
});
const { page, V } = h, name = `${profile}-${tier}`;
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
/** How the camera rests behind you as you walk (Game.ts eases a lower one up to this). */
const REST = 0.3;
/** The board and lamp of the trail sign on the screen, against the quest and the compass, on the way out from where he fell. */
const clear = async (beaten = true) => {
  const g = (await V("ground", TRAIL.x, TRAIL.z)).y - TRAIL_SUNK, seen = [];
  const spots = [...(beaten ? [{ x: GROVE.x - 8, z: GROVE.z - 1.5 }] : []), ...[1, 3, 4.5, 6].map((d) => toShrine(WAKE_S - d))];
  for (const p of spots) for (const pitch of [0.22, REST]) {
    await V("teleport", p.x, p.z, "over"); await V("face", Math.atan2(TRAIL.x - p.x, TRAIL.z - p.z), pitch); await step(30);
    await V("face", Math.atan2(TRAIL.x - p.x, TRAIL.z - p.z), pitch); await draw();
    const s = await V("state"), v = await V("perspective"), lock = await V("lock");
    const feet = (await V("ground", s.x, s.z)).y + 1.55, w = mobile ? 390 : 1280, tall = mobile ? 844 : 720;
    const right = [-Math.cos(lock.camYaw), Math.sin(lock.camYaw)], side = mobile ? 0 : 0.405;
    const f = [s.x + right[0] * side - v.eye[0], feet - v.eye[1], s.z + right[1] * side - v.eye[2]], n = Math.hypot(...f);
    const flat = Math.hypot(f[0], f[2]), F = f.map((q) => q / n), R = [-f[2] / flat, 0, f[0] / flat], U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]];
    const k = tall / 2 / Math.tan((v.fovNow * Math.PI) / 360), box = { l: 1e9, r: -1e9, t: 1e9, b: -1e9 };
    for (const u of [-0.32, 0.32]) for (const h of [1.05, 2.0]) {
      const d = [TRAIL.x + Math.cos(TRAIL.yaw) * u * TRAIL_SIZE - v.eye[0], g + h * TRAIL_SIZE - v.eye[1], TRAIL.z - Math.sin(TRAIL.yaw) * u * TRAIL_SIZE - v.eye[2]];
      const dot = (q) => d[0] * q[0] + d[1] * q[1] + d[2] * q[2], x = w / 2 + (dot(R) / dot(F)) * k, y = tall / 2 - (dot(U) / dot(F)) * k;
      box.l = Math.min(box.l, x); box.r = Math.max(box.r, x); box.t = Math.min(box.t, y); box.b = Math.max(box.b, y);
    }
    const hud = await page.evaluate(() => [...document.querySelectorAll(".vm-objective, .vm-compass")].map((e) => { const q = e.getBoundingClientRect(); return { l: q.left, r: q.right, t: q.top, b: q.bottom }; }));
    assert.ok(hud.length >= 2, "the quest and the compass are up");
    seen.push({ away: +Math.hypot(TRAIL.x - s.x, TRAIL.z - s.z).toFixed(1), pitch, top: Math.round(box.t), under: Math.round(Math.max(...hud.map((q) => q.b))), hit: hud.some((q) => q.l < box.r && q.r > box.l && q.t < box.b && q.b > box.t) });
  }
  console.log(name, "the trail sign, top edge and foot of the quest text:", seen.map((q) => `${q.away} m ${q.top}/${q.under}${q.hit ? " HIT" : ""}`).join(", "));
  assert.ok(seen.every((q) => !q.hit), "the quest text covers the sign");
};
const DOWN = { x: mineCenter(26) - 1, z: 26 };
const mine = async (open, pic) => {
  await V("loadZone", "mine"); await stand(0.8, 4, DOWN, 0.02); await V("god", true); await step(6);
  if (open) assert.ok(await says(/The cable is running/, 60), "the cue as you come in");
  await page.waitForTimeout(1500); await step(60); await face(DOWN, 0.02); if (pic) await shot(pic);
};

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
    const m = (await V("mobs")).filter((q) => q.z < 90)[0];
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
  assert.ok(await says(/Cross while the ring is green/, 30), "told what to do next");
  await step(30); await face(LANDING, 0.12);
  if (pictures) await shot(tag + "-3-landed");
  if (pictures) { await V("teleport", OX.mine - 1.6, 56.6, "mine"); await step(6); await face(TREADLE, 0.3); await step(6); await face(TREADLE, 0.3); await shot(tag + "-3b-treadle"); await stand(0.3, LANDING.z - 5); }
  const a = await walk(LANDING, 200);
  assert.ok(Math.hypot(a.x - LANDING.x, a.z - LANDING.z) > 1, "the cage is solid");
  await V("interact"); assert.ok(await says(/still warm/, 30), "looked into");
  if (pictures) await shot(tag + "-4-look");
  // the treadle: it goes up under your weight, and gold runs up the line
  await walk(TREADLE, 300);
  assert.ok(await says(/The drum takes your weight/, 90), "wound up by standing there");
  await face(LANDING, 0.12); if (pictures) { await step(40); await face(LANDING, 0.12); await shot(tag + "-5-treadle"); }
  assert.ok(await says(/A clean lift/, 260), "a clean lift");
  await step(18); await face(LANDING, 0.1); if (pictures) await shot(tag + "-6-gold");
  await step(200); if (pictures) { await stand(mineCenter(22) - 1, 22, { x: 3.6, z: 8 }, -0.02); await step(4); await shot(tag + "-7-gold-mouth"); }
  // and round again, this time leaving over the line
  await stand(0.6, LANDING.z - 6.6); await walk(LANDING, 200, (a) => Math.hypot(a.x - LANDING.x, a.z - LANDING.z) < 5);
  assert.ok(await says(/Three bells/, 60), "it rings once more"); await fall();
  // gone, hauled up; then caught under it on purpose
  await walk({ x: mineCenter(49), z: 49 }, 400, (a) => Math.hypot(a.x - LANDING.x, a.z - LANDING.z) > SHAFT.leave + 0.6);
  assert.ok(await says(/Up it goes again/, 200), "hauled up once you are over the line");
  if (pictures) { await face(LANDING, 0.12); await step(60); await face(LANDING, 0.12); await shot(tag + "-8-hauled"); }
  await step(320);
  await stand(LANDING.x, LANDING.z, { x: LANDING.x, z: 66 }); 
  const [lost, left] = await fall();
  assert.ok(lost >= 1 && lost <= SHAFT.dmg, `a knock, not a death: ${lost}, leaving ${left}`);
  await stand(TREADLE.x, TREADLE.z); assert.ok(await says(/The drum takes your weight/, 90), "wound up again");
  assert.ok(!(await says(/A clean lift/, 300)), "no gold for a round somebody was struck in");
  return `gold for a clean lift; a knock for ${lost.toFixed(0)}, and no gold`;
};
/** Rides it, from where they stand, and checks they were carried and put down at `to`. */
const rides = async (label, to, pic) => {
  assert.ok(await says(label, 60), "offered: " + label); if (pic) await shot(pic + "-offer");
  const { y } = await V("state"); await V("interact"); await step(10);
  let top = -1e9, low = 1e9, n = 0;
  for (; n < 400; n += 6) {
    await V("step", 6); const s = await V("state"), a = await at(), d = Math.hypot(a.x - to.x, a.z - to.z);
    if (d < 0.6) break;
    assert.ok(Math.hypot(a.x - LANDING.x, a.z - LANDING.z) < 0.6, "in the cage: " + JSON.stringify(a));
    top = Math.max(top, s.y); low = Math.min(low, s.y);
    if (pic && n === 102) await shot(pic + "-ride");
  }
  const a = await at(); assert.ok(Math.hypot(a.x - to.x, a.z - to.z) < 0.8, "put down where they should be: " + JSON.stringify(a));
  assert.ok(top - low > 2, `lifted, not only moved: ${(top - low).toFixed(1)} m`);
  await step(30); if (pic) await shot(pic + "-out");
  return `${(top - low).toFixed(1)} m in ${(n / 60).toFixed(1)} s`;
};
/** Both ways, with a walk of their own in between. */
const bothWays = async (pic) => {
  await stand(DIAL.x - 0.9, DIAL.z - 1.6, DIAL); await step(200);
  const down = await rides(/Ride the lift down/, DEEP_STEP, pic && pic + "-1-down");
  await step(60); await face(LANDING, 0.12);
  return `down ${down}, up ${await rides(/Ride the lift up/, MOUTH_STEP, pic && pic + "-2-up")}`;
};
const kept = () => page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith("veyrmarch.shiftLift.")).map(([, v]) => v));
const openBook = async () => {
  const b = page.getByRole("button", { name: "Journal", exact: true });
  if (!(await b.first().isVisible().catch(() => false))) { await V("press", "pause"); await page.waitForTimeout(600); }
  await b.first().click(); await page.locator('[role=dialog][aria-label="Journal"]').waitFor({ timeout: 20000 }); await page.waitForTimeout(400);
};
const book = async (pic) => {
  await openBook(); const row = page.locator(".vm-quest", { hasText: "A Clean Lift" });
  await row.scrollIntoViewIfNeeded(); const t = (await row.innerText()).replace(/\s+/g, " "); await page.screenshot({ path: join(out, `${name}-${pic}.png`) });
  await V("press", "close"); await page.waitForTimeout(300); return t;
};
const loop = async () => {
  await wolves(); await stand(DIAL.x - 0.9, DIAL.z - 1.6, DIAL); await step(200);
  assert.ok(await says(/Read the lift/, 30), "nobody has said it can be ridden"); assert.ok(!/Ride the lift/.test(await text()));
  await stand(0.3, LANDING.z - 5); assert.ok(await says(/Cross while the ring is green/, 300), "it lands");
  await walk(TREADLE, 300); assert.ok(await says(/A clean lift[^]*Mara, at Hearthfen/, 400), "and sends them to Mara");
  await face(LANDING, 0.1); await shot("l-0-lifted"); assert.deepEqual(await kept(), ["lifted"]);
  // home, and the smith
  await V("teleport", 6, 12, "over"); await V("setHour", 11); await V("beat"); await step(60); await page.waitForTimeout(5000); await step(30);
  assert.ok(/Tell Mara the lift runs/.test(await text()), "the line under the objective"); await shot("l-1-hearthfen");
  assert.match(await book("l-2-journal"), /A Clean Lift.*Tell Mara the lift runs.*step 1 of 2/);
  let heard = false;
  for (let n = 0; n < 12 && !heard; n++) {
    const m = await V("npc", "mara"); assert.ok(m, "Mara is about");
    await V("teleport", m.x - 1.3, m.z + 0.6, "over"); await V("face", Math.atan2(1.3, -0.6), 0.12); await step(8); await draw(); await V("interact"); await page.waitForTimeout(2500);
    for (let k = 0; k < 6 && (await V("state")).mode === "talk" && !(heard = /not a trap/.test(await text())); k++) { await V("press", "talk"); await page.waitForTimeout(1800); }
    if (!heard) { console.log("not yet:", (await V("state")).mode); await V("press", "close"); await page.waitForTimeout(400); }
  }
  assert.ok(heard, "Mara hears of it"); await page.waitForTimeout(2500); await page.screenshot({ path: join(out, `${name}-l-3-mara.png`) }); // the world holds still while they talk assert.deepEqual(await kept(), ["told"]);
  await page.getByText("I'll ride it.").click(); await page.waitForTimeout(500); assert.equal((await V("state")).mode, "play");
  assert.match(await book("l-4-journal"), /Ride the lift at Lanternvein.*step 2 of 2/);
  await mine(false); await step(260); console.log(name, "ridden:", await bothWays("l-5")); assert.deepEqual(await kept(), ["ridden"]);
  await page.reload(); await h.enter("Winder"); await V("god", true); await page.waitForTimeout(1500); assert.deepEqual(await kept(), ["ridden"]);
  await mine(true); await wolves(); console.log(name, "ridden after a reload:", await bothWays());
  await openBook(); assert.ok(await page.locator(".vm-quest.done", { hasText: "A Clean Lift" }).count(), "done in the Journal"); await V("press", "close");
};
/** The stick held forward, or let go. A desktop has its key. */
const push = async (on) => {
  if (!mobile) return on ? page.keyboard.down("KeyW") : page.keyboard.up("KeyW");
  const cdp = (push.cdp ??= await page.context().newCDPSession(page)), q = await page.evaluate(() => { const b = document.querySelector(".vm-stick").getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  if (!on) return cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [q] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: q.x, y: q.y - 48 }] });
};
const beat = async () => {
  await wolves(); await V("god", false); await V("heal");
  const start = { x: 0.6, z: LANDING.z - 7.6 }, hp = async () => (await at()).hp, till = async (re, max) => { let n = 0; for (; n < max; n += 6) { if (re.test(await text())) return n; await V("step", 6); await page.waitForTimeout(15); } throw new Error("never said " + re); };
  await stand(start.x, start.z); await step(200); await V("heal"); const full = await hp();
  // up to it, no further than the first bell asks
  await push(true); let near;
  for (let n = 0; n < 300; n += 3) { await V("step", 3); await face(LANDING, 0.2); near = await at(); if (/Three bells/.test(await text())) break; }
  await push(false); await step(12); near = await at();
  const gap = Math.hypot(near.x - LANDING.x, near.z - LANDING.z); assert.ok(gap > SHAFT.r + 1.5, `the bells ring well before the ring is reached: ${gap.toFixed(1)} m`);
  await step(72); await face(LANDING, 0.3); await shot("t-1-red");
  await till(/Cross while the ring is green/, 200); assert.equal(await hp(), full, "watched from outside, it costs nothing");
  await step(18); await face(LANDING, 0.3); await shot("t-2-green");
  await step(330); await face(LANDING, 0.3); await shot("t-3-rising");
  await step(440); assert.equal(await hp(), full, "and the whole round of it, neither does the next");
  await face(LANDING, 0.3); await shot("t-4-green-again");
  // over: round the cage, by the side with the rails
  await push(true); let steps = 0;
  for (const q of [{ x: LANDING.x + 1.9, z: LANDING.z - 1.6 }, { x: LANDING.x + 1.9, z: LANDING.z + 0.8 }, { x: LANDING.x + 0.4, z: LANDING.z + 3.6 }]) {
    for (let n = 0; ; n += 3) { const a = await at(); if (Math.hypot(a.x - q.x, a.z - q.z) < 0.6) break; assert.ok(n < 240, `stuck at ${JSON.stringify(a)}`); await face(q, 0.3); await V("step", 3); steps += 3; }
  }
  await push(false); await till(/Across, between the bells/, 60); assert.equal(await hp(), full, "over it unhurt");
  await face(LANDING, 0.3); await step(12); await face(LANDING, 0.3); await shot("t-5-across");
  await step(400); assert.ok(!/Three bells/.test(await text()), "at rest"); await V("step", 6); assert.equal(await hp(), full);
  // off, back, and this time under it
  await stand(mineCenter(49), 49); await step(420); await stand(LANDING.x + 0.4, LANDING.z - 1.8, { x: LANDING.x, z: 70 }, 0.4); await V("heal");
  await step(100); await shot("t-6-in-the-red"); const was = await hp(); await step(90); const lost = Math.round(was - (await hp()));
  assert.ok(lost >= 1 && lost <= SHAFT.dmg, "a knock: " + lost);
  console.log(name, "the beat:", JSON.stringify({ rangFrom: +gap.toFixed(1), overIn: +(steps / 60).toFixed(1), window: SHAFT.rest + SHAFT.rise, lost }));
};
const crank = async () => {
  await wolves(); await V("god", false);
  await stand(0.6, LANDING.z - 7.6); await step(200); await V("heal"); const full = (await at()).hp;
  const go = async (q, near = 0.5, pitch = 0.3) => { await push(true); for (let n = 0; ; n += 3) { const a = await at(); if (Math.hypot(a.x - q.x, a.z - q.z) < near) break; assert.ok(n < 300, `stuck at ${JSON.stringify(a)}, going to ${JSON.stringify(q)}`); await face(q, pitch); await V("step", 3); } await push(false); };
  await go({ x: 0.4, z: LANDING.z - 4.4 }); assert.ok(await says(/Cross while the ring is green/, 300), "seen to fall once");
  await go(CRANKS[1], 1.1); assert.ok(await says(/Look at the crank/, 30), "it can be asked about"); await V("interact"); assert.ok(await says(/It stops the drum/, 30));
  await step(300); await face(LANDING, 0.3); await shot("c-1-crank");
  assert.ok(await says(/Pinned\. It hangs there/, 400), "pinned"); await step(20); await face(LANDING, 0.3); await shot("c-2-pinned");
  const from = { x: LANDING.x + 0.2, z: LANDING.z - 3 }; await go(from); await go({ x: LANDING.x, z: LANDING.z + 3.4 }, 0.5, 0.1);
  assert.ok(await says(/Across, between the bells/, 60), "straight under it"); await face(LANDING, 0.3); await step(6); await shot("c-3-under");
  await go({ x: CRANKS[0].x + 0.7, z: CRANKS[0].z + 0.5 }); await face(LANDING, 0.3);
  assert.ok(await says(/Three bells/, 1000), "it wears off, and they ring"); await step(30); await face(LANDING, 0.3); await shot("c-4-far-crank");
  assert.ok(await says(/Pinned\. It hangs there/, 200), "and from this side too");
  assert.equal((await at()).hp, full, "not a scratch");
  await step(60); await draw(); const s = await V("perf"); console.log(name, "the crank:", `${s.calls}/${s.tris}`);
};
const axle = async () => {
  await wolves(); await V("god", false); await V("give", "wpn_grave_blade", 1); await page.keyboard.press("Digit1");
  await stand(LANDING.x + 0.4, LANDING.z - 6.8); await step(200); await V("heal"); const full = (await at()).hp;
  const go = async (q, near) => { await push(true); for (let n = 0; ; n += 3) { const a = await at(); if (Math.hypot(a.x - q.x, a.z - q.z) < near) break; assert.ok(n < 240, `stuck at ${JSON.stringify(a)}`); await face(LANDING, 0.25); await V("step", 3); } await push(false); };
  const swing = async () => { if (mobile) await page.locator('[aria-label="Attack"], .vm-attack').first().tap(); else await page.keyboard.press("KeyJ"); };
  const back = async () => { await push(true); for (let n = 0; n < 200; n += 3) { const a = await at(); if (Math.hypot(a.x - LANDING.x, a.z - LANDING.z) > SHAFT.r + 0.6) break; await face({ x: LANDING.x + 0.4, z: LANDING.z - 9 }, 0.25); await V("step", 3); } await push(false); };
  await go(LANDING, SHAFT.r + 0.7); await says(/Cross while the ring is green/, 300);
  await go(LANDING, 1.75); await step(170); await swing(); assert.ok(await says(/Cold iron/, 60), "too late: it says so"); await back(); await face(LANDING, 0.25);
  assert.ok(await says(/Strike its axle while it glows/, 900), "the next time, told what to do"); await V("step", 1); await face(LANDING, 0.25); await shot("x-1-glow");
  await go(LANDING, 1.75); let took = 0;
  for (const [i, re] of [/Struck true\. Twice more/, /Struck true\. Once more/, /It breaks loose/].entries()) {
    let ok = false;
    for (let n = 0; n < 90 && !ok; n += 3) { if (n % 12 === 0) await swing(); await V("step", 3); took += 3; await page.waitForTimeout(12); ok = re.test(await text()); }
    assert.ok(ok, `blow ${i + 1}`); if (i !== 1) { await shot(`x-${i + 2}-blow`); took += 2; }
  }
  await back(); await face(LANDING, 0.25); await step(14); await face(LANDING, 0.25); await step(2); await shot("x-5-out"); assert.ok(await says(/Gold runs up the line/, 200), "clear of it, and paid in gold");
  await step(10); await shot("x-6-gold"); assert.equal((await at()).hp, full, "in and out unhurt");
  await step(600); assert.equal((await at()).hp, full); await draw(); const s = await V("perf");
  console.log(name, "the axle: three blows in", (took / 60).toFixed(1), "s;", `${s.calls}/${s.tris}`);
};
const hp = async () => (await at()).hp;
const off = async () => { const a = await at(); return Math.hypot(a.x - LANDING.x, a.z - LANDING.z); };
const go = async (near) => { await push(true); for (let n = 0; (await off()) > near; n += 3) { assert.ok(n < 240, "stuck"); await face(LANDING, 0.25); await V("step", 3); } await push(false); };
const getOut = async () => { await push(true); for (let n = 0; n < 240 && (await off()) < SHAFT.r + 0.6; n += 3) { await face({ x: LANDING.x + 0.4, z: LANDING.z - 9 }, 0.25); await V("step", 3); } await push(false); await face(LANDING, 0.25); };
const blows = async () => {
  for (let n = 0; n < 200; n += 3) { if (n % 12 === 0) { if (mobile) await page.locator('[aria-label="Attack"], .vm-attack').first().tap(); else await page.keyboard.press("KeyJ"); } await V("step", 3); await page.waitForTimeout(12); if (/It breaks loose/.test(await text())) return; }
  throw new Error("never broke loose: " + (await text()).slice(0, 300));
};
/** Armed, whole, and outside the red with the wolves gone. */
const ready = async () => {
  await wolves(); await V("god", false); await V("give", "wpn_grave_blade", 1); await page.keyboard.press("Digit1");
  await stand(LANDING.x + 0.4, LANDING.z - 6.8); await step(200); await V("heal");
};
/** Caught on purpose: once by the ordinary fall, once by the cage broken loose; told each time what happened and what to do; and then done properly. */
const caught = async () => {
  await ready();
  /** steps on, a little at a time, until it costs health: what it cost */
  const hit = async (pic) => {
    const was = await hp(); let n = 0;
    for (; n < 420; n += 2) { await V("step", 2); const lost = was - (await hp()); if (lost > 0.5) { await shot(pic + "-hit"); await V("step", 24); await shot(pic + "-after"); console.log(name, pic, "cost", Math.round(lost), "at", (await off()).toFixed(2), "m:", (await text()).split("\n").filter((s) => /aught|loose|jammed|Cold|bells/.test(s)).join(" | ")); return lost; } }
    throw new Error("it never fell");
  };
  await go(1.9); let lost = await hit("c-1-fall"); assert.ok(lost >= 1 && lost <= SHAFT.dmg); assert.ok(await says(/Caught/, 12), "told so"); await getOut();
  assert.ok(await says(/Strike its axle while it glows/, 900)); await go(1.75); await blows(); await V("step", 40); await face(LANDING, 0.25); await shot("c-2-red");
  lost = await hit("c-3-slam"); assert.ok(lost >= 1 && lost <= SHAFT.dmg); assert.ok(await says(/Caught/, 12), "and again"); await getOut(); const left = await hp();
  assert.ok(await says(/Stand clear, and strike the axle as it lands/, 700), "it rings again of itself, and says what to do"); await shot("c-4-bells");
  assert.ok(await says(/Strike its axle while it glows/, 300), "and can be struck again"); await go(1.75); await blows(); await getOut();
  assert.ok(await says(/Gold runs up the line/, 200), "clear of it this time"); assert.ok((await hp()) >= left - 0.5); await step(20); await shot("c-5-gold");
  // left to rest, it says how to have it back
  await go(1.75); await V("step", 30); if (mobile) await page.locator('[aria-label="Attack"], .vm-attack').first().tap(); else await page.keyboard.press("KeyJ");
  assert.ok(await says(/Wind it up at the treadle, and it falls again/, 60)); await shot("c-6-cold"); await stand(TREADLE.x, TREADLE.z); assert.ok(await says(/The drum takes your weight/, 90));
  await step(200); await stand(LANDING.x + 0.4, LANDING.z - 4); assert.ok(await says(/Three bells/, 90), "wound up, it falls again"); console.log(name, "caught twice, 10 health each; then loose, clear, and wound up again");
};
/** The last moment, by the dodge button: rolled out of the red, which is as good as walking; and rolled into the cage, still in the red: unhurt, told why, and struck on the next fall. */
const roll = async () => {
  await ready(); const full = await hp();
  const loose = async () => { assert.ok(await says(/Strike its axle while it glows/, 900)); await go(1.75); await blows(); await V("step", Math.round((SHAFT.loose.tell + SHAFT.loose.drop) * 60) - 12); };
  /** rolls that way, and steps on until the cage is down: what it says then */
  const dodge = async (to, pic) => {
    await face(to, 0.25); await push(true); await V("step", 1);
    if (mobile) { // the other thumb, with the stick still held
      const mid = (q) => page.evaluate((c) => { const b = document.querySelector(c).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, q), s = await mid(".vm-stick");
      await push.cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: s.x, y: s.y - 48, id: 0 }, { ...(await mid(".vm-dodge")), id: 1 }] });
    } else await page.keyboard.press("Space");
    await V("step", 2); await push(false); await shot(pic);
    for (let n = 0; n < 40; n++) { const q = (await text()).match(/(It missed you|Rolled through it|Clear of it|Caught)[^\n]*/); if (q) { console.log(name, pic, (await off()).toFixed(2), "m off, health", await hp(), "of", full + ":", q[0]); assert.equal(await hp(), full, "unhurt"); return q[0]; } await V("step", 1); await page.waitForTimeout(15); }
    throw new Error("it never landed");
  };
  await go(SHAFT.r + 0.7); await says(/Cross while the ring is green/, 400);
  await loose(); assert.match(await dodge(LANDING, "r-1-roll"), /Rolled through it! On the next fall, strike and get clear/); assert.ok((await off()) < SHAFT.r);
  await V("step", 4); await shot("r-2-slam"); await step(36); await shot("r-3-why"); assert.ok(!/Look in the cage/.test(await text()), "nothing else to press"); await getOut();
  assert.ok(await says(/Up it goes, to fall again\. Wait outside the ring/, 500), "seen, not only heard"); await step(30); await shot("r-4-up");
  assert.ok(await says(/Stand clear, and strike the axle as it lands/, 400), "what to do, as it rings again"); await shot("r-5-bells");
  await loose(); assert.match(await dodge({ x: LANDING.x, z: LANDING.z - 9 }, "r-6-out"), /Clear of it! Gold runs up the line/); await face(LANDING, 0.25); await step(10); await shot("r-7-gold");
  console.log(name, "rolled through the slam unhurt; struck it on the next fall, rolled out of the red, and gold");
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
  if (process.argv.includes("--sign")) { await V("teleport", toShrine(4).x, toShrine(4).z, "over"); await V("beat"); await page.waitForTimeout(6000); await step(60); await clear(false); }
  else if (process.argv.includes("--counts")) {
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

    if (process.argv.includes("--roll")) { await mine(true); await roll(); } else if (process.argv.includes("--caught")) { await mine(true); await caught(); } else if (process.argv.includes("--axle")) { await mine(true); await axle(); } else if (process.argv.includes("--crank")) { await mine(true); await crank(); } else if (process.argv.includes("--beat")) { await mine(true); await beat(); console.log(name, JSON.stringify(await counts())); } else if (process.argv.includes("--loop")) { await mine(true); await loop(); } else {
    // the way on, from where he fell: the miners' sign beyond the door has its lamp lit
    await V("teleport", GROVE.x - 8, GROVE.z - 1.5, "over"); await V("setHour", 18.6); await step(12);
    for (let n = 0; n < 3; n++) { await V("face", Math.atan2(TRAIL.x - GROVE.x + 8, TRAIL.z - GROVE.z + 1.5), REST); await draw(); await page.waitForTimeout(2300); }
    await shot("a-0-trail");
    await clear();
    await V("teleport", TRAIL.x + Math.sin(TRAIL.yaw) * 3.4 - 0.9, TRAIL.z + Math.cos(TRAIL.yaw) * 3.4, "over"); await step(6);
    { const s = await V("state"); await V("face", Math.atan2(TRAIL.x - s.x, TRAIL.z - s.z), 0.06); } await shot("a-0-sign");

    await mine(true, "a-0-mouth");
    console.log(name, "after Bram:", await visit("a", true));
    await page.reload(); await h.enter("Winder"); await V("god", true); await page.waitForTimeout(1500);
    await mine(true);
    console.log(name, "after a reload:", await visit("b", false));
    console.log(name, "after Bram", JSON.stringify(await counts()));
    }
  }
  assert.deepEqual(h.errors, []);
  console.log(name, "ok");
} catch (e) { await page.screenshot({ path: join(out, name + "-failed.png") }).catch(() => {}); console.log(JSON.stringify(await V("state").catch(() => null))?.slice(0, 400)); throw e; } finally { await h.browser.close(); }
