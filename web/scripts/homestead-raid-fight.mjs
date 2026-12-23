// Needs a test build (VITE_MP_TEST=1 npx vite build), which lets it stand the pieces up at once.
// A raid on the watchfire fought with real key presses (or taps), in steps of game time, to judge how hard it is.
//   node scripts/homestead-raid-fight.mjs --out <dir> --level 3 --weapon wpn_copper_sword [--armour arm_x,arm_y]
//     --play careful|mash|idle  [--walls ring|gap|gate] [--by-wall] [--counts]
//     --by-wall goes and stands against the wall where they are; a death is followed through to waking and lighting it again  [--touch] [--tier low|high] [--seed 41] [--shots]
// careful rolls back as the red fills (never sooner than 0.2 s after it shows), strikes in the openings; mash walks in and swings; idle stands there.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { arg, open } from "./lib/harness.mjs";

const flag = (k) => process.argv.includes("--" + k);
const out = arg("out", "homestead-raid-fight"), touch = flag("touch"), tier = arg("tier", "low"), play = arg("play", "careful"), walls = arg("walls", "");
const level = +arg("level", 1), weapon = arg("weapon", ""), armour = arg("armour", "").split(",").filter(Boolean);
const tag = arg("tag", [play, "l" + level, walls, touch ? "phone" : "", tier].filter(Boolean).join("-"));
mkdirSync(out, { recursive: true });
const h = await open({ url: arg("url", "http://127.0.0.1:4184/"), width: touch ? 844 : 1280, height: touch ? 390 : 720, touch, quality: tier, seed: +arg("seed", 41), serviceWorkers: "block",
  query: `?bench=1&weather=zone&tier=${tier}&fixed=1&hold=1&batchSteps=1` });
const { V, page } = h;
/** Game time stands still once the defender has fallen, so a step then would never finish. */
const step = (n) => page.evaluate((k) => new Promise((done) => { const t = setInterval(() => { if (window.__veyr.state().mode !== "play") { clearInterval(t); done(); } }, 60); window.__veyr.step(k).then(() => { clearInterval(t); done(); }); }), n);
const NODRAW = 1e6;
const shot = async (name) => { await V("renderMin", 1); await step(2); await page.screenshot({ path: `${out}/${tag}-${name}.png`, timeout: 120000 }); await V("renderMin", NODRAW); };
const draws = async () => { await V("renderMin", 1); await step(2); const m = (await V("benchFrame")).passes.main; await V("renderMin", NODRAW); return m; };
const act = async (sel, code) => { if (touch) await page.locator(sel).first().tap({ force: true }); else await page.keyboard.press(code); };
const held = new Set();
const hold = async (code, on) => { if (touch || on === held.has(code)) return; on ? held.add(code) : held.delete(code); await page.keyboard[on ? "down" : "up"](code); };
/** Steps game time until `fn` is true. */
const until = async (fn, seconds, what) => { for (let t = 0; t < seconds * 60; t += 10) { if (await fn()) return; await step(10); await page.waitForTimeout(4); } throw new Error("never: " + what); };
try {
  page.setDefaultTimeout(30000);
  await page.addInitScript((n) => { const t = setInterval(() => { if (window.__veyr) { window.__veyr.renderMin(n); clearInterval(t); } }, 30); }, NODRAW);
  await h.enter("Raid Fight");
  page.setDefaultTimeout(120000);
  await V("soloHour", 21);
  const at = { x: +arg("x", 9), z: +arg("z", -47) };
  await V("teleport", at.x, at.z - 1.5, "over");
  // the fire stands already, with the walls asked for round it: a square of three cells, whole or with one side open
  const pieces = [{ kind: "watchfire", turn: 0, x: at.x, z: at.z }];
  if (walls) for (const k of [-2, 0, 2]) {
    pieces.push({ kind: "palisade", turn: 0, x: at.x + k, z: at.z + 3 }, { kind: "palisade", turn: 1, x: at.x + 3, z: at.z + k }, { kind: "palisade", turn: 1, x: at.x - 3, z: at.z + k });
    if (walls === "gate" && !k) pieces.push({ kind: "gate", turn: 0, x: at.x, z: at.z - 3 });
    else if (walls === "ring" || k) pieces.push({ kind: "palisade", turn: 0, x: at.x + k, z: at.z - 3 });
  }
  await V("homesteadReload", pieces.map((p) => ({ i: p.turn ? Math.round(p.x / 2) : Math.floor(p.x / 2), j: p.kind !== "watchfire" && !p.turn ? Math.round(p.z / 2) : Math.floor(p.z / 2), ...p })));
  assert.equal((await V("homesteadPieces")).length, pieces.length, "every piece stands");
  for (const id of [weapon, ...armour].filter(Boolean)) await V("give", id, 1);
  await V("refresh");
  for (const id of [weapon, ...armour].filter(Boolean)) await V("wear", id);
  if (level > 1) { await V("soloXp", level); assert.equal((await V("fighter")).max, 100 + 9 * (level - 1)); }
  await until(() => page.evaluate((w) => !w || window.__veyr.fighter().weapon === w, weapon), 5, "armed");
  await step(30);
  await V("aim", at.x, at.z);
  await step(5);
  assert.equal(await V("prompt"), "Light the watchfire");
  const lit0 = flag("shots") ? await draws() : null;
  await act(".vm-prompt", "KeyE");
  await until(async () => !!(await V("raid")), 3, "lit");
  if (lit0) console.log(tag, "draws at the fire: unlit", JSON.stringify(lit0), "lit", JSON.stringify(await draws()));
  const R = { hp: [], waves: [], hits: 0, rolls: 0, through: 0, nearest: 99 };
  const f0 = (await V("fighter"));
  let last = f0.hp, wave = 1, seen = new Map(), t = 0, waveT = 0, wound = 0, cut = 0, done = "timeout", swing = 0, byWall = false, foeHp = 0;
  if (flag("counts")) { // the same spot and heading with the last wave in view, then with the raid gone; the earlier waves are cleared by a hook
    await V("god", true);
    for (let w = 1; w <= 3; w++) {
      await until(async () => { const r = await V("raid"); return r.wave === w && r.phase === "fight" && r.raiders.some((m) => m.alive); }, 12, "wave " + w);
      if (w < 3) for (let k = 0; k < 9 && (await V("raid")).raiders.some((m) => m.alive); k++) { const m = (await V("raid")).raiders.find((q) => q.alive); await V("hitMob", m.k, 999); await step(4); }
    }
    await until(async () => { const f = await V("fighter"); return (await V("raid")).raiders.filter((m) => m.alive && Math.hypot(m.x - f.x, m.z - f.z) < 6).length >= 3; }, 25, "wave 3 close by");
    await step(60);
    const f = await V("fighter"), foes = (await V("raid")).raiders.filter((m) => m.alive);
    const yaw = Math.atan2(foes.reduce((n, m) => n + m.x - f.x, 0), foes.reduce((n, m) => n + m.z - f.z, 0));
    const at2 = async () => { await V("teleport", f.x, f.z, "over"); await V("face", yaw, 0.25); await step(40); await V("teleport", f.x, f.z, "over"); await V("face", yaw, 0.25); await step(6); return draws(); };
    const during = await at2(), n = (await V("raid")).raiders.filter((m) => m.alive).length;
    await shot("counts-raid");
    await V("teleport", f.x, f.z + 60, "over");
    await until(async () => !(await V("raid")), 12, "left");
    const after = await at2();
    await shot("counts-quiet");
    console.log(tag, `draws like for like, ${n} raiders:`, JSON.stringify(during), "without the raid:", JSON.stringify(after));
    process.exitCode = 0;
    await h.browser.close();
    process.exit();
  }
  const limit = +arg("seconds", 240) * 60;
  for (; t < limit; t += 4) {
    const s = await page.evaluate(() => ({ r: window.__veyr.raid(), f: window.__veyr.fighter() }));
    if (s.f.hp < last - 0.5) { R.hits++; wound += last - s.f.hp; if (flag("shots") && R.hits <= 2) await shot("hurt-" + R.hits); }
    last = s.f.hp;
    if (s.f.dead) { done = "died"; break; }
    if (!s.r) { done = await page.evaluate(() => /They find no way in/.test(document.body.innerText) ? "shut out" : /Raid held/i.test(document.body.innerText) ? "held" : "ended"); break; }
    if (s.r.wave !== wave) { R.waves.push({ wave, seconds: Math.round((t - waveT) / 60), lost: Math.round(wound), hp: Math.round(s.f.hp) }); wave = s.r.wave; waveT = t; wound = 0; cut = 0; }
    const foes = s.r.raiders.filter((m) => m.alive).map((m) => ({ ...m, d: Math.hypot(m.x - s.f.x, m.z - s.f.z) })).sort((a, b) => a.d - b.d);
    for (const m of foes) { const k = m.key; if (m.st === "tell" || m.st === "active") seen.set(k, (seen.get(k) ?? 0) + 4); else seen.delete(k); }
    const n = foes[0];
    if (n && flag("by-wall") && !byWall && t - waveT > 14 * 60) { // they are up against it by now
      byWall = true;
      const side = Math.abs(n.x - at.x) > Math.abs(n.z - at.z) ? [Math.sign(n.x - at.x) * 2.3, Math.max(-2, Math.min(2, n.z - at.z))] : [Math.max(-2, Math.min(2, n.x - at.x)), Math.sign(n.z - at.z) * 2.3];
      await V("teleport", at.x + side[0], at.z + side[1], "over");
      foeHp = foes.reduce((a, m) => a + m.hp, 0);
      await step(4); t += 4; continue;
    }
    if (byWall) R.foesLost = Math.max(R.foesLost ?? 0, foeHp - foes.reduce((a, m) => a + m.hp, 0));
    const blows = Object.values(s.r.blows)[0] ?? 0;
    if (walls === "gate" && blows > (R.blows ?? 0)) { R.blows = blows; R.first ??= Math.round(t / 60); if (flag("shots") && (blows === 2 || blows === 7)) await shot("batter-" + blows); }
    if (walls === "gate" && !R.forced && (await V("homesteadPieces")).some((p) => p.open)) { R.forced = Math.round(t / 60); if (flag("shots")) { await step(20); await shot("forced"); } }
    if (n) R.nearest = Math.min(R.nearest, n.d);
    if (flag("shots") && walls === "ring" && n?.d < 4.5 && !cut) { cut = 1; await shot("at-the-wall"); }
    if (n && play !== "idle") {
      await V("face", Math.atan2(n.x - s.f.x, n.z - s.f.z), 0.25);
      const threat = foes.find((m) => m.d < 4.2 && (seen.get(m.key) ?? 0) >= 12 && (m.st === "active" || m.left < 0.13));
      const reach = s.f.reach + 0.35;
      if (play === "careful" && threat && s.f.stam > 25 && s.f.action !== "dodge") {
        await hold("KeyW", false);
        await act(".vm-dodge", "Space"); R.rolls++;
        await step(4); t += 4;
      } else if (n.d < reach) {
        await hold("KeyW", false);
        if (s.f.action === "none" && s.f.stam > (play === "careful" ? 30 : 8)) { await act(".vm-attack", "KeyJ"); swing++; }
      } else await hold("KeyW", n.d < 9 && (!walls || (walls === "gate" && !!R.forced && n.d < 4)));
      if (flag("shots") && n.d < 2.6 && cut < 2 && (s.f.action.startsWith("light") || n.st === "tell")) { cut++; await shot(`wave-${wave}-${cut}`); }
      if (flag("shots") && wave === 3 && cut === 2) { cut = 3; console.log(tag, "draws in wave 3", JSON.stringify(await draws())); }
    }
    await step(4);
  }
  if (flag("shots") && walls && !R.hits) await shot("walls");
  for (const c of [...held]) await hold(c, false);
  R.waves.push({ wave, seconds: Math.round((t - waveT) / 60), lost: Math.round(wound), hp: Math.round(last) });
  const end = await V("fighter");
  console.log(JSON.stringify({ tag, weapon, armour: f0.defence, result: done, seconds: Math.round(t / 60), hp: `${Math.round(end.hp)}/${end.max}`, blowsTaken: R.hits, rolls: R.rolls, swings: swing, foesLost: R.foesLost, gate: walls === "gate" ? { firstBlow: R.first, forced: R.forced, blowsSeen: R.blows } : undefined, nearest: +R.nearest.toFixed(2), waves: R.waves.map((w) => `${w.seconds}s -${w.lost}hp`) }));
  if (flag("shots")) await shot("end-" + done);
  if (done === "died") {
    await page.waitForTimeout(2500);
    assert.equal(await V("raid"), null, "falling ends the raid");
    if (flag("shots")) await shot("fell");
    if (touch) await page.getByRole("button", { name: /Wake/ }).tap(); else await page.keyboard.press("KeyE");
    await page.waitForFunction(() => window.__veyr.state().mode === "play", null, { timeout: 60000 });
    await V("teleport", at.x, at.z - 1.5, "over");
    await V("aim", at.x, at.z);
    await step(60);
    const w = await V("fighter");
    assert.equal(w.hp, w.max);
    assert.equal((await V("mobs")).filter((m) => Math.hypot(m.x - at.x, m.z - at.z) < 22 && /goblin|bandit|redcap|deserter/.test(m.k)).length, 0, "the raiders are gone");
    assert.equal(await V("prompt"), "Light the watchfire", "it can be tried again the same night");
    assert.equal((await V("homesteadPieces")).length, pieces.length, "nothing built was harmed");
    if (flag("shots")) await shot("woke");
    console.log(tag, "ok  fell, woke whole, raiders gone, homestead unharmed, fire can be lit again tonight");
  }
  assert.deepEqual(h.errors, []);
} catch (e) { await shot("zz-failure").catch(() => {}); throw e; } finally { await h.browser.close(); }
