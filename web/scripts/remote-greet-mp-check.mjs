// Two players meet: the other one's name fades in as they come near enough to talk and out again beyond it, and they wave, once,
// with a free hand and only when they have one. All of it is read from what Fen's own page draws. Temporary local realm; no outside requests.
//   npm run mp:build && node scripts/remote-greet-mp-check.mjs [--armoured] [--shots <folder>] [--port 8787]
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
    /** Rowan as Fen's page has them: how high the higher hand is over the head, which hand, and how plainly the name shows. */
    window.__peer = () => {
      const p = window.__veyr?.online()?.peers[0];
      if (!p) return null;
      let head = null, best = 2;
      for (const scene of window.__scenes) scene.traverse((o) => {
        if (o.name !== "mixamorigHead") return;
        const e = o.matrixWorld.elements, d = Math.hypot(e[12] - p.x, e[14] - p.z);
        if (d < best) { best = d; head = o; }
      });
      if (!head) return null;
      let body = head;
      while (body.parent && !body.getObjectByName("mixamorigLeftHand")) body = body.parent;
      body.updateWorldMatrix(true, true); // the game itself does this only for frames it draws
      const up = (n) => body.getObjectByName(n).matrixWorld.elements[13] - head.matrixWorld.elements[13];
      const l = up("mixamorigLeftHand"), r = up("mixamorigRightHand");
      const plate = document.querySelector(".vm-plate"), name = plate.querySelector("span");
      const shown = plate.style.display === "none" ? 0 : Number(getComputedStyle(plate).opacity) * Number(getComputedStyle(name).opacity);
      return { l, r, name: Math.round(shown * 100) / 100 };
    };
    /** Follows every frame until stopped: each hand's highest, the swings of the raised one, and pictures if wanted. */
    window.__follow = (pics) => {
      const w = (window.__w = { on: true, l: -9, r: -9, up: 0, last: 0, waves: 0, pics: [] });
      const step = () => {
        if (!w.on) return;
        const g = window.__peer();
        if (g) {
          w.l = Math.max(w.l, g.l); w.r = Math.max(w.r, g.r);
          const high = Math.max(g.l, g.r) > 0.1;
          if (high && !w.last) w.waves++;
          w.last = high;
          if (high) w.up++;
          if (pics && high && w.pics.length < 16) w.pics.push(document.querySelector("canvas").toDataURL("image/jpeg", 0.92));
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
  // inside Hearthfen's wall, where no wolf walks between the two
  const well = (await b.V("anchors")).well;
  const X = well.x + 3.6, Z = well.z;
  await b.teleport("over", X, Z); // away from where Fen will arrive, or they would have met already
  // --armoured: Rowan wears iron, so is drawn as the hero skin over the game's own skeleton
  if (process.argv.includes("--armoured")) {
    await stack.dev("give", { char: b.char, def: "arm_iron_chest", n: 1, equip: true });
    await b.V("refresh");
  }
  const a = await newPlayer(session, "Fen", { code: b.code });
  await a.V("god", true);
  await a.V("setHour", 12);
  await a.page.keyboard.press("v");
  /** Fen stands d metres off, looking at Rowan; Rowan looks back, or away */
  const meet = async (d, turn = 0) => {
    await b.V("face", turn, 0.1, turn);
    await a.page.waitForTimeout(600);
    await a.teleport("over", X, Z + d);
    await a.V("face", Math.PI, 0.1, Math.PI);
  };
  const follow = (pics = false) => a.page.evaluate((p) => window.__follow(p), pics);
  const stop = () => a.page.evaluate(() => { window.__w.on = false; const { l, r, waves, up, pics } = window.__w; return { l: +l.toFixed(2), r: +r.toFixed(2), waves, up, pics }; });
  const tell = ({ pics, ...w }) => w;
  const peer = () => a.page.evaluate(() => window.__peer());
  const name = async (what, d, want) => {
    let g;
    const r = await until(async () => { g = await peer(); return !!g && want(g.name); }, { timeout: 9000, every: 150 });
    check(r.ok, what, { metres: d, name: g?.name });
  };
  const snap = async (n) => {
    if (!shots) return;
    await a.V("renderMin", 1);
    await a.frames(4);
    await a.page.screenshot({ path: join(shots, `${n}.png`) });
    await a.V("renderMin", 12);
  };

  await meet(26);
  await until(async () => !!(await peer()), { timeout: 20000, every: 200 });
  await name("far off there is no name", 26, (o) => o < 0.05);
  await snap("1-far");
  await meet(12.5);
  await name("nearer it is half there", 12.5, (o) => o > 0.25 && o < 0.75);

  await follow();
  await meet(5.5, Math.PI);
  await a.page.waitForTimeout(2500);
  let w = await stop();
  check(w.waves === 0, "someone turned away does not wave", tell(w));
  await name("the name is plain near by", 5.5, (o) => o > 0.95);

  await b.page.keyboard.down("f"); // a guard held up: the hands are certainly busy, and no stamina runs out
  await meet(4);
  await follow();
  await a.page.waitForTimeout(2200);
  w = await stop();
  check(w.l < 0.1, "busy hands do not wave", tell(w));
  if (shots) await a.V("renderMin", 1);
  await follow(!!shots);
  await b.page.keyboard.up("f");
  await a.page.waitForTimeout(shots ? 7000 : 5000);
  w = await stop();
  check(w.waves === 1 && w.l > 0.15 && w.r < 0.1, "face to face and at rest they wave once, with the free left hand", tell(w));
  w.pics.forEach((p, i) => writeFileSync(join(shots, `2-wave-${String(i).padStart(2, "0")}.jpg`), Buffer.from(p.split(",")[1], "base64")));
  if (shots) await a.V("renderMin", 12);
  await snap("3-after");

  await follow();
  await meet(12);
  await a.page.waitForTimeout(700);
  await meet(4);
  await a.page.waitForTimeout(2500);
  w = await stop();
  check(w.waves === 0, "a step away and back is not a new meeting", tell(w));

  await meet(26);
  await name("and beyond talking distance the name is gone again", 26, (o) => o < 0.05);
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
