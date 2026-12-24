// The spoil tub as a solid thing, in the real game: walks a player into the parked tub, both heaps and the buffer stop, stands in
// the way of the rolling tub, and mines the seam beside it; with --sound, renders a whole tip through the game's own audio
// engine to a WAV.
//   node scripts/seam-solid.mjs --url http://127.0.0.1:5173/ --out shots [--phone] [--tier medium] [--sound]        needs a Vite dev server
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arg, open } from "./lib/harness.mjs";

const phone = process.argv.includes("--phone"), out = arg("out", "seam-solid"), tier = arg("tier", "low"), tag = phone ? "phone-" : "";
mkdirSync(out, { recursive: true });
const { browser, page, V, settle, enter, errors } = await open({
  url: arg("url", "http://127.0.0.1:5173/"), width: phone ? 844 : 960, height: phone ? 390 : 540, touch: phone, dpr: +arg("dpr", 1), seed: 31,
  query: `?bench=1&weather=zone&tier=${tier}&seed=31`,
});
const t0 = Date.now(), log = (...a) => console.log(tag || "desk", `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
const where = () => page.evaluate(async () => {
  const [{ railAt, TIPS }, s] = [await import("/src/game/world/seam-line.ts"), window.__veyr.state()];
  return { x: s.x, z: s.z, tip: railAt(TIPS[1].z), near: railAt(TIPS[0].z), nearZ: TIPS[0].z, stop: railAt(85.2), at74: railAt(74) };
});
const keys = async (key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); await settle(4); };
const shot = async (name) => { await V("renderMin", 1); await settle(3); await page.screenshot({ path: join(out, `${tag}${name}.png`) }); await V("renderMin", 24); log(name); };
try {
  if (process.argv.includes("--sound")) {
    // an empty page of the same site: the title screen drawing itself would starve the audio clock
    const blank = arg("url", "http://127.0.0.1:5173/") + "blank";
    await page.route(blank, (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
    await page.goto(blank);
    const wav = await page.evaluate(async () => {
      const S = 25, RATE = 44100, ctx = new OfflineAudioContext(2, S * RATE, RATE);
      window.AudioContext = function () { return ctx; };
      ctx.resume = ((go) => function () { return go.call(ctx).catch(() => {}); })(ctx.resume);
      const [{ Audio }, { tubSound }, { roll }, { gaze }] = await Promise.all(["/src/game/engine/audio.ts", "/src/game/world/seam-sound.ts", "/src/game/world/seam-tub.ts", "/src/game/world/seam-rock.ts"].map((u) => import(u)));
      const audio = new Audio();
      audio.setVolume("ambience", 0); audio.setVolume("music", 0); // the tub alone
      audio.unlock();
      await new Promise((r) => setTimeout(r, 6000)); // the recorded takes come in behind it
      gaze.set(-0.5, 0, 0.85);
      audio.setListener({ x: 3, y: 2.4, z: 66 }, { x: -0.5, y: 0, z: 0.85 }, { x: 0, y: 1, z: 0 });
      const at = { x: 0, y: 0, z: 50 }, says = tubSound({ audio, players: () => [{ x: 3, y: 0.8, z: 66 }] }, at), dt = 1 / 30;
      let v = 0, goal = 66.4, tipping = -1, t = 0;
      const marks = [];
      const frame = () => {
        t += dt;
        // two blows of a pick on the seam, for a measure of how loud the tub is
        if (t > 20 && t - dt <= 20 || t > 21 && t - dt <= 21) { audio.gather("mat_iron_ore", { pos: { x: 1, y: 1, z: 68 } }); marks.push([t, "a pick blow"]); }
        if (at.z !== goal || v) { const was = at.z; [at.z, v] = roll(at.z, v, goal, dt); says.roll(was, at.z, v, tipping > 3.2 ? 0 : goal === 71.2 ? 1 : 0.8); if (at.z === goal) marks.push([t, "stops at " + goal]); }
        else if (goal === 66.4 && t > 7.5) { says.land(5); marks.push([t, "a load lands"]); goal = 71.2; at.hold = t + 1.5; }
        else if (goal === 71.2) { if (tipping < 0) marks.push([t, "tips"]); says.tip(Math.max(0, tipping), Math.max(0, tipping) + dt); tipping = Math.max(0, tipping) + dt; if (tipping > 3.2) { goal = 60; marks.push([t, "goes back"]); } }
      };
      for (let s = dt; s < S - 0.1; s += dt) void ctx.suspend(s).then(() => { frame(); ctx.resume(); });
      const buf = await ctx.startRendering(), l = buf.getChannelData(0), r = buf.getChannelData(1), pcm = new Int16Array(l.length * 2);
      const loud = Array.from({ length: S * 2 }, (_, i) => { let e = 0; for (let k = 0; k < RATE / 2; k++) e += l[i * RATE / 2 + k] ** 2 + r[i * RATE / 2 + k] ** 2; return Math.round(10 * Math.log10(e / RATE + 1e-9)); });
      let peak = 0;
      for (let i = 0; i < l.length; i++) { peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i])); pcm[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767; }
      let text = ""; const bytes = new Uint8Array(pcm.buffer);
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return { pcm: btoa(text), peak, loud, marks, rate: RATE };
    });
    const pcm = Buffer.from(wav.pcm, "base64"), head = Buffer.alloc(44);
    head.write("RIFF", 0); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
    head.writeUInt32LE(wav.rate, 24); head.writeUInt32LE(wav.rate * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.length, 40);
    writeFileSync(join(out, "seam-tip.wav"), Buffer.concat([head, pcm]));
    log("peak", wav.peak.toFixed(2), "level each half second, dB:", wav.loud.join(" "));
    log(wav.marks.map(([t, w]) => `${t.toFixed(1)}s ${w}`).join(", "));
    assert.ok(wav.peak > 0.05 && wav.peak < 1, "heard, and not clipped");
    await browser.close();
    process.exit(0);
  }
  await enter("Quarrier");
  await V("god", true);
  await V("renderMin", 24);
  await page.evaluate(() => localStorage.setItem("veyrmarch.tub." + (localStorage.getItem("veyrmarch.char") ?? "local"), JSON.stringify({ z: 74, loads: ["gold", "silver"], heap: ["iron", "gold", "sapphire", "graveiron"], upper: ["copper", "tin", "stone", "copper"] })));
  await V("loadZone", "mine");
  await V("teleport", 17004, 70, "mine");
  await settle(8);
  for (let i = 0; i < 40; i++) { const foe = (await V("mobs"))[0]; if (!foe) break; await V("hitMob", foe.k, 9999); await page.waitForTimeout(100); }
  const p = await where();
  // straight at each of them for long enough to be well past it; a pace to the side, there is a way round
  const against = async (name, x, z, yaw, keep, view = 4) => {
    await V("teleport", x, z, "mine"); await V("face", yaw, 0.35); await V("camDistance", view); await settle(6);
    // the whole way is watched: it may slide off to one side, but never comes nearer than its own width
    await page.evaluate(() => { window.__way = []; window.__watch = setInterval(() => { const s = window.__veyr.state(); window.__way.push([s.x, s.z]); }, 16); });
    await keys("w", 1600);
    const at = await where(), way = await page.evaluate(() => { clearInterval(window.__watch); return window.__way; });
    log(name, `from ${(x - 17000).toFixed(2)}, ${z.toFixed(2)} to ${(at.x - 17000).toFixed(2)}, ${at.z.toFixed(2)}`);
    await shot(name);
    keep((ox, oz) => Math.min(...way.map(([x, z]) => Math.hypot(x - ox, z - oz))), way);
  };
  await against("1-buffer-stop", 17000 + p.stop.x, 83, 0, (_, way) => { const far = Math.max(...way.map(([, z]) => z)); log("got to z", far.toFixed(2)); assert.ok(far > 84 && far < 84.75); });
  const mid = [17000 + p.tip.x - 2.25 * Math.cos(p.tip.yaw), 71.2 + 2.25 * Math.sin(p.tip.yaw)];
  await against("2-heap", mid[0] + 3, mid[1], -Math.PI / 2, (near) => { const d = near(...mid); log("nearest the middle of the heap", d.toFixed(2)); assert.ok(d > 1.3 && d < 1.8); });
  await against("3-tub", 17000 + p.at74.x + 2.4, 74, -Math.PI / 2, (near) => { const d = near(17000 + p.at74.x, 74); log("nearest the middle of the tub", d.toFixed(2)); assert.ok(d > 0.79 && d < 1.3); });
  const near = [17000 + p.near.x + 2.25 * Math.cos(p.near.yaw), p.nearZ - 2.25 * Math.sin(p.near.yaw)];
  await against("5-near-heap", near[0], near[1] - 3, 0, (closest) => { const d = closest(...near); log("nearest the middle of the near heap", d.toFixed(2)); assert.ok(d > 1.3 && d < 1.8); });
  // back against the stop, looking up the gallery: the camera stays inside the mine, as it would with nothing there
  await V("teleport", 17000 + p.stop.x, 84.5, "mine"); await V("face", Math.PI, 0.3); await V("camDistance", 5.4); await page.waitForTimeout(3000); // it eases into place
  const { eye, open, hung } = await page.evaluate(async () => {
    const three = performance.getEntriesByType("resource").find((r) => /\/deps\/three\.js/.test(r.name)).name;
    const { mineInside } = await import("/src/game/world/mineLayout.ts"), T = await import(three);
    // the game keeps its scene to itself: take the one the cave is in as it is next drawn
    const was = T.Object3D.prototype.updateMatrixWorld;
    const cave = await new Promise((done) => { T.Object3D.prototype.updateMatrixWorld = function (f) { if (this.isScene) { const c = this.getObjectByName("cave-dressing"); if (c) done(c); } return was.call(this, f); }; });
    T.Object3D.prototype.updateMatrixWorld = was;
    // how much of the view has a stalactite nearer than the player
    const { eye } = window.__veyr.perspective(), s = window.__veyr.state(), cam = new T.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 100), ray = new T.Raycaster();
    cam.position.set(...eye); cam.lookAt(s.x, s.y + 1.55, s.z); cam.updateMatrixWorld();
    ray.layers.enableAll();
    let hung = 0;
    for (let i = -7; i <= 7; i++) for (let j = -4; j <= 4; j++) {
      ray.setFromCamera(new T.Vector2(i / 7.5, j / 4.5), cam);
      ray.far = 0.7 * Math.hypot(eye[0] - s.x, eye[1] - s.y - 1.2, eye[2] - s.z);
      if (ray.intersectObject(cave, false).length) hung++;
    }
    return { eye, open: mineInside(eye[0] - 17000, eye[2]), hung: hung / 135 };
  });
  log("camera at z", eye[2].toFixed(2), "behind stalactites", (hung * 100).toFixed(1) + "%");
  assert.ok(open && eye[2] > 80, "the camera is in the rock");
  assert.ok(hung < 0.02, "the camera is up among the stalactites");
  await shot("4-back-to-the-stop");
  assert.deepEqual(errors, []);
  log("PASS");
} finally { await browser.close(); }
process.exit(0);
