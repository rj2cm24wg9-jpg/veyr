// Two players on the local realm: one makes Isolde, the other Aldric, both through the real character screen. Each must see the
// other as the person they chose, in the armour they wear, moving and fighting; and again after the other has left and come back.
// Temporary local realm; no outside requests.
//   npm run mp:build && node scripts/remote-person-mp-check.mjs [--shots <folder>] [--quality medium] [--port 8787]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", ""), quality = arg("quality", "low");
if (shots) mkdirSync(shots, { recursive: true });
const port = Number(arg("port", "8787"));
const fails = [];
const check = (ok, what, more) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}  ${JSON.stringify(more ?? "")}`);
  if (!ok) fails.push(what);
};
const stack = await startStack({ realmPort: port, webPort: port - 4613 });
stack.url += (stack.url.includes("?") ? "&" : "?") + "bench=1"; // the automatic quality drop stays off
const browser = await launch();
const open = browser.newContext.bind(browser);
let choice = "";
browser.newContext = async (o) => {
  const ctx = await open(o);
  await ctx.addInitScript(([tier, pick]) => {
    try { localStorage.setItem("veyrmarch.quality", tier); localStorage.setItem("veyrmarch.platform", "desktop"); } catch {}
    // the person is chosen by a press on their name, the moment the character screen is there
    new MutationObserver(() => {
      const b = document.querySelector(`.vm-people button[aria-label^="${pick}"]`);
      if (b && b.getAttribute("aria-pressed") !== "true") { b.click(); window.__picked = pick; }
    }).observe(document, { childList: true, subtree: true });
    window.__scenes = [];
    window.__THREE_DEVTOOLS__ = new EventTarget();
    window.__THREE_DEVTOOLS__.addEventListener("observe", (e) => e.detail.isScene && window.__scenes.push(e.detail));
    /** The other player of this name as this page draws them: who they are, what they wear, and where their hands and feet are. */
    window.__seen = (name) => {
      const p = window.__veyr?.online()?.peers.find((q) => q.name === name);
      if (!p) return null;
      let best = null, near = 0.6;
      for (const scene of window.__scenes) scene.traverse((o) => {
        if (o.name !== "real-skin" || !o.userData.person) return;
        o.updateWorldMatrix(true, false);
        const e = o.matrixWorld.elements, d = Math.hypot(e[12] - p.x, e[14] - p.z);
        if (d < near) { near = d; best = o; }
      });
      if (!best) return null;
      best.updateWorldMatrix(true, true);
      const at = (n) => { const e = best.getObjectByName("mixamorig" + n)?.matrixWorld.elements; return e ? [e[12] - p.x, e[13], e[14] - p.z] : null; };
      const meshes = [];
      best.traverse((o) => { if (o.isSkinnedMesh && o.visible) meshes.push(o.geometry.index.count / 3); });
      // what they hold and what is on their arm hangs on the bones beside the skin
      const held = {};
      best.parent.traverse((o) => { if (o.name === "peer-held" || o.name === "peer-shield") { let n = 0; o.traverse((m) => { if (m.isMesh) n += (m.geometry.index ?? m.geometry.attributes.position).count / 3; }); held[o.name.slice(5)] = n; } });
      return { person: best.userData.person, ...held, drawn: meshes.length, tris: meshes.reduce((a, b) => a + b, 0), hand: at("RightHand"), foot: at("LeftFoot"), x: p.x, z: p.z };
    };
    /** Follows them for a while: how far a foot and a hand travel against the body. */
    window.__watch = (name, ms) => new Promise((done) => {
      const t0 = performance.now(), box = { hand: [9, -9, 9, -9, 9, -9], foot: [9, -9, 9, -9, 9, -9] };
      const step = () => {
        const s = window.__seen(name);
        if (s) for (const k of ["hand", "foot"]) s[k]?.forEach((v, i) => { box[k][i * 2] = Math.min(box[k][i * 2], v); box[k][i * 2 + 1] = Math.max(box[k][i * 2 + 1], v); });
        if (performance.now() - t0 < ms) requestAnimationFrame(step);
        else done(Object.fromEntries(["hand", "foot"].map((k) => [k, Math.max(...[0, 1, 2].map((i) => box[k][i * 2 + 1] - box[k][i * 2]))])));
      };
      step();
    });
  }, [quality, choice]);
  return ctx;
};
const session = { stack, browser, players: [], size: shots ? [1280, 720] : [844, 390], renderEvery: 12 };
const STEEL = ["arm_steel_head", "arm_steel_chest", "arm_steel_hands", "arm_steel_legs", "arm_steel_feet"];

try {
  const equip = async (p, ...defs) => { for (const def of defs) await stack.dev("give", { char: p.char, def, n: 1, equip: true }); await p.V("refresh"); };
  const snap = async (p, name) => {
    if (!shots) return;
    await p.V("renderMin", 1);
    await p.frames(6);
    await p.page.screenshot({ path: join(shots, `${name}.png`) });
    await p.V("renderMin", 12);
  };
  choice = "Isolde";
  const a = await newPlayer(session, "Maren");
  check((await a.page.evaluate(() => window.__picked)) === "Isolde", "Isolde is chosen on the character screen");
  await a.V("god", true);
  const well = (await a.V("anchors")).well, X = well.x + 3.6, Z = well.z;
  await a.teleport("over", X - 0.8, Z);
  choice = "Aldric";
  const b = await newPlayer(session, "Tobin", { code: a.code });
  await b.V("god", true);
  await b.teleport("over", X + 0.9, Z + 1.7);
  const seen = async (p, name, want) => {
    let s;
    const r = await until(async () => { s = await p.page.evaluate((n) => window.__seen(n), name); return !!s && want.test(s.person); }, { timeout: 60000, every: 250 });
    return { ok: r.ok, s };
  };
  const look = async (p, q) => { // p turns to q, and the camera with them
    const [s, t] = [await p.state(), await q.state()], yaw = Math.atan2(t.x - s.x, t.z - s.z);
    await p.V("face", yaw, 0.12, yaw);
  };

  let r = await seen(a, "Tobin", /^aldric -----/);
  check(r.ok, "Maren sees Tobin as Aldric, in his own clothes", r.s);
  r = await seen(b, "Maren", /^isolde -----/);
  check(r.ok, "Tobin sees Maren as Isolde, in her own clothes", r.s);
  for (const p of [a, b]) await p.V("setHour", 13);
  await look(a, b); await look(b, a);
  await snap(a, "1-maren-sees-aldric"); await snap(b, "1-tobin-sees-isolde");

  await equip(b, ...STEEL, "wpn_iron_sword", "arm_iron_shield");
  r = await seen(a, "Tobin", /^aldric sssss/);
  check(r.ok, "Tobin puts on steel, and Maren sees it", r.s);
  // the sword is the model its owner holds, but on Low, where it stays the simple one; the shield is its file on every tier
  const arms = await until(async () => { r.s = await a.page.evaluate((n) => window.__seen(n), "Tobin"); return r.s?.shield > 500 && (quality === "low" ? r.s.held > 0 && r.s.held < 2000 : r.s.held > 2000); }, { timeout: 60000, every: 250 });
  check(arms.ok, "with sword and shield in hand", r.s);
  // the finer blade comes as a file, a moment later; on Low nobody else's is to be fetched at all
  if (quality === "low") {
    await a.page.waitForTimeout(4000);
    const fetched = await a.page.evaluate(() => performance.getEntriesByType("resource").map((e) => e.name.split("/").pop()).filter((n) => /^shared_weapon_/.test(n)));
    r.s = await a.page.evaluate((n) => window.__seen(n), "Tobin");
    check(r.s?.held > 0 && r.s.held < 2000 && !fetched.some((n) => /longsword/.test(n)), "and the sword stays the simple one", { ...r.s, fetched });
  }
  await equip(a, "arm_leather_chest", "arm_leather_legs", "wpn_iron_spear");
  r = await seen(b, "Maren", /^isolde -l-l-/);
  check(r.ok, "Maren wears leather on body and legs alone, and Tobin sees just that", r.s);
  await snap(a, "2-maren-sees-steel"); await snap(b, "2-tobin-sees-leather");

  // moving and fighting, as the other one sees it
  const watch = (p, name, ms) => p.page.evaluate(([n, t]) => window.__watch(n, t), [name, ms]);
  const still = await watch(a, "Tobin", 1500);
  await b.page.keyboard.down("w");
  const walked = await watch(a, "Tobin", 2500);
  await b.page.keyboard.up("w");
  check(walked.foot > 0.2 && walked.foot > still.foot * 2, "a run is seen as a run: the feet move", { still, walked });
  await b.page.waitForTimeout(800);
  const blow = watch(a, "Tobin", 2500);
  for (let i = 0; i < 3; i++) { await b.V("swing", false); await b.page.waitForTimeout(700); }
  const struck = await blow;
  check(struck.hand > 0.4, "a blow is seen as a blow: the sword hand moves", struck);

  // left and come back: the same person in the same steel
  const back = b.page.url();
  await b.page.goto("about:blank");
  await until(async () => !(await a.online()).peers.some((p) => p.name === "Tobin" && p.live), { timeout: 30000 });
  await b.page.goto(back);
  await b.enter();
  await b.teleport("over", X + 0.9, Z + 1.7);
  r = await seen(a, "Tobin", /^aldric sssss/);
  check(r.ok, "Tobin comes back as Aldric, still in steel", r.s);
  const own = await b.V("person");
  check(quality === "low" ? own === "aldric sssss light" : own === "aldric sssss", "and is Aldric in steel in their own game", own);
  await look(a, b); await look(b, a);
  await snap(a, "3-maren-after-return");

  const errors = [...a.errors, ...b.errors];
  check(!errors.length, "no page errors", errors.slice(0, 3));
} catch (e) {
  check(false, "exception", String(e?.stack ?? e));
} finally {
  await browser.close();
  stack.stop();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
