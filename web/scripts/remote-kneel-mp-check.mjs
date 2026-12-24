// Three players: one falls, one helps them up, and the third watches. The rescuer is seen to go down on one knee and reach with
// both hands, the weapon put away, never slashing at a friend; then they stand again. All of it is read from the watcher's own
// scene, through the game's ordinary revive. Temporary local realm; no outside requests.
//   npm run mp:build && node scripts/remote-kneel-mp-check.mjs [--armoured] [--shots <folder>] [--port 8787]
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", "");
if (shots) mkdirSync(shots, { recursive: true });
const port = Number(arg("port", "8787"));
const fails = [];
const check = (ok, what, more) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}  ${JSON.stringify(more ?? "")}`);
  if (!ok) fails.push(what);
};
const stack = await startStack({ realmPort: port, webPort: port - 4613 });
stack.url += (stack.url.includes("?") ? "&" : "?") + "bench=1";
const browser = await launch();
const open = browser.newContext.bind(browser);
browser.newContext = async (o) => {
  const ctx = await open(o);
  await ctx.addInitScript(() => {
    window.__scenes = [];
    window.__THREE_DEVTOOLS__ = new EventTarget();
    window.__THREE_DEVTOOLS__.addEventListener("observe", (e) => e.detail.isScene && window.__scenes.push(e.detail));
    /** The peer of this name as drawn: hips and lower knee above their feet's ground, the higher hand, and whether anything is held. */
    window.__body = (who) => {
      const p = window.__veyr?.online()?.peers.find((q) => q.name === who);
      if (!p) return null;
      let body = null;
      for (const scene of window.__scenes) scene.traverse((o) => {
        if (body || o.name !== "mixamorigHips") return;
        for (let g = o.parent; g && !g.isScene; g = g.parent) {
          const e = g.matrixWorld.elements;
          if (Math.hypot(e[12] - p.x, e[14] - p.z) < 0.05) { body = g; if (!g.parent || g.parent.isScene || Math.hypot(g.parent.matrixWorld.elements[12] - p.x, g.parent.matrixWorld.elements[14] - p.z) > 0.05) break; }
        }
      });
      if (!body) return null;
      body.updateWorldMatrix(true, true); // the game itself does this only for frames it draws
      const at = (n) => body.getObjectByName("mixamorig" + n).matrixWorld.elements[13];
      const floor = Math.min(at("LeftToeBase"), at("RightToeBase"), at("LeftLeg"), at("RightLeg"));
      const seen = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
      let armed = false;
      for (const scene of window.__scenes) scene.traverse((o) => { if (o.name === "peer-held" && Math.hypot(o.matrixWorld.elements[12] - p.x, o.matrixWorld.elements[14] - p.z) < 1.5 && seen(o)) armed = true; });
      return { hips: at("Hips") - floor, knee: Math.min(at("LeftLeg"), at("RightLeg")) - floor, hand: Math.max(at("LeftHand"), at("RightHand")) - floor, armed };
    };
    window.__follow = (who, pics) => {
      const w = (window.__w = { on: true, low: 9, high: 0, knee: 9, hand: 0, bare: 0, down: 0, pics: [] });
      const step = () => {
        if (!w.on) return;
        const g = window.__body(who);
        if (g) {
          w.low = Math.min(w.low, g.hips);
          if (g.hips < 0.65) {
            w.down++;
            w.knee = Math.min(w.knee, g.knee);
            w.hand = Math.max(w.hand, g.hand);
            if (!g.armed) w.bare++;
            if (pics && w.pics.length < 10) w.pics.push(document.querySelector("canvas").toDataURL("image/jpeg", 0.92));
          }
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
  });
  return ctx;
};
const session = { stack, browser, players: [], size: [844, 390], renderEvery: 12 };

try {
  const b = await newPlayer(session, "Rowan");
  await b.V("god", true);
  // an unarmoured hero shows no weapon today (Docs/programme/REMOTE-WEAPON-HANDS.md), so the sword is only asked after in armour
  const armoured = process.argv.includes("--armoured");
  const equip = async (def) => { await stack.dev("give", { char: b.char, def, n: 1, equip: true }); await b.V("refresh"); };
  await equip("wpn_iron_sword");
  if (armoured) await equip("arm_iron_chest");
  // inside Hearthfen's wall, where no wolf joins in
  const well = (await b.V("anchors")).well;
  const X = well.x + 3.6, Z = well.z;
  await b.teleport("over", X - 0.9, Z);
  const c = await newPlayer(session, "Tam", { code: b.code });
  await c.V("god", true);
  await c.teleport("over", X, Z);
  const a = await newPlayer(session, "Fen", { code: b.code });
  await a.V("god", true);
  await a.V("setHour", 12);
  await a.page.keyboard.press("v");
  // from the side and a little behind the rescuer
  await a.teleport("over", X - 1.4, Z + 3.4);
  const yaw = Math.atan2(0.9, -3.4);
  await a.V("face", yaw, 0.22, yaw);

  const body = () => a.page.evaluate(() => window.__body("Rowan"));
  let stood;
  await until(async () => { stood = await body(); return !!stood && (stood.armed || !armoured); }, { timeout: 20000, every: 200 });
  check(!!stood && stood.hips > 0.75 && (stood.armed || !armoured), "the rescuer stands" + (armoured ? " with a sword in hand" : ""), stood);
  const snap = async (name) => {
    if (!shots) return;
    await a.V("renderMin", 1);
    await a.frames(4);
    await a.page.screenshot({ path: join(shots, `${name}.png`) });
    await a.V("renderMin", 12);
  };

  const fell = await c.down();
  check(fell.ok, "Tam is down");
  await a.page.waitForTimeout(1500);
  await snap("1-down");
  await b.V("face", Math.PI / 2, 0.1, Math.PI / 2);
  await until(async () => /Revive/.test(String(await b.V("prompt"))), { timeout: 15000, every: 150 });
  if (shots) await a.V("renderMin", 1);
  await a.page.evaluate(([p]) => window.__follow("Rowan", p), [!!shots]);
  await b.V("interact");
  await a.page.waitForTimeout(shots ? 6000 : 3000);
  const w = await a.page.evaluate(() => { window.__w.on = false; return window.__w; });
  const { pics, ...seen } = w;
  check(w.down > 0 && w.low < 0.65, "they are seen to go down on one knee to do it", seen);
  check(w.knee > -0.08 && w.knee < 0.2, "the knee rests on the ground, not in it", seen);
  check(w.hand < 0.95, "both hands stay low: nobody slashes at a friend", seen);
  if (armoured) check(w.bare > w.down * 0.6, "the sword is put away while they help", seen);
  pics.forEach((p, i) => writeFileSync(join(shots, `2-kneel-${String(i).padStart(2, "0")}.jpg`), Buffer.from(p.split(",")[1], "base64")));
  await a.V("renderMin", 12);
  let after;
  await until(async () => { after = await body(); return !!after && after.hips > 0.75 && (after.armed || !armoured); }, { timeout: 9000, every: 150 });
  check(!!after && after.hips > 0.75 && (after.armed || !armoured), "then they stand again" + (armoured ? ", sword in hand" : ""), after);
  const up = await until(async () => !(await c.net()).dead, { timeout: 25000 }); // three software-drawn pages make a slow game
  check(up.ok, "and Tam is on their feet", up.ok ? "" : { rowan: (await b.state()).action, prompt: await b.V("prompt") });
  const errors = [...a.errors, ...b.errors, ...c.errors];
  check(!errors.length, "no page errors", errors.slice(0, 3));
} catch (e) {
  check(false, "exception", String(e?.stack ?? e));
} finally {
  await browser.close();
  stack.stop();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
