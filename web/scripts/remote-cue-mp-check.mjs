// Two players on Low: while your partner is out of view, a marker says which way they are, how far, and what they are doing
// (travelling, at a job, down), and it goes when you can see them. Temporary local realm; no outside requests.
//   npm run mp:build && node scripts/remote-cue-mp-check.mjs [--shots <folder>] [--port 8787] [--size 1280x720]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";

const shots = arg("shots", "");
if (shots) mkdirSync(shots, { recursive: true });
const port = Number(arg("port", "8787"));
const size = arg("size", "844x390").split("x").map(Number);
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
    window.__ring = () => {
      const p = window.__veyr?.online()?.peers[0];
      let ring = null, count = 0;
      for (const scene of window.__scenes) scene.traverse((o) => { if (o.name === "peer-ring") { ring = o; count++; } });
      if (!p || !ring) return null;
      return { count, shown: ring.visible, off: Math.hypot(ring.position.x - p.x, ring.position.z - p.z), y: ring.position.y, yaw: ring.rotation.y,
        opacity: Math.round(ring.material.opacity * 100) / 100, scale: Math.round(ring.scale.x * 100) / 100, colour: ring.material.color.getHexString(), tris: ring.geometry.getAttribute("position").count / 3 };
    };
  });
  return ctx;
};
const session = { stack, browser, players: [], size, renderEvery: 12 };

try {
  const b = await newPlayer(session, "Rowan");
  await b.V("god", true);
  const a = await newPlayer(session, "Fen", { code: b.code });
  await a.V("god", true);
  await a.V("setHour", 12);
  await a.page.keyboard.press("v");
  const tree = (await b.V("nodes", "wood")).find((n) => n.id === "wood_1");
  const X = tree.x - 1.5, Z = tree.z;
  await b.teleport("over", X, Z);
  await b.V("face", Math.PI / 2, 0.1, Math.PI / 2);
  const read = () => a.page.evaluate(() => {
    const e = document.querySelector(".vm-peer-cue");
    if (!e || e.style.display === "none") return { shown: false, text: "" };
    const r = e.getBoundingClientRect();
    // the buttons, and every panel of the HUD that paints something of its own (they let touches through, so ask the styles)
    const painted = (n) => { const c = getComputedStyle(n); return n.tagName === "BUTTON" || c.backgroundImage !== "none" || !/rgba\(.*, 0(\.[0-2]\d*)?\)$|transparent/.test(c.backgroundColor) || parseFloat(c.borderTopWidth) > 0; };
    const hit = [...document.querySelectorAll("button, #root div, #root section")].filter((n) => {
      // the timed hint popup is meant to lie over everything for its few seconds
      if (n === e || e.contains(n) || n.closest(".vm-overlay, .vm-tip") || !n.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
      const q = n.getBoundingClientRect();
      if (!q.width || q.width * q.height > innerWidth * innerHeight * 0.35) return false;
      return painted(n) && !(q.right <= r.left || q.left >= r.right || q.bottom <= r.top || q.top >= r.bottom);
    });
    return { shown: true, text: e.lastChild.textContent, turn: parseFloat(e.firstChild.style.transform.slice(7)), edge: e.style.borderColor,
      x: Math.round((r.left + r.right) / 2) / innerWidth, y: Math.round((r.top + r.bottom) / 2) / innerHeight,
      inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, covers: hit.map((n) => String(n.className).slice(0, 30)) };
  });
  /** Fen stands 20 m south of Rowan and looks the given way */
  const stand = async (yaw) => {
    await a.teleport("over", X, Z + 20);
    await a.V("face", yaw, 0.12, yaw);
    await a.V("renderMin", 1);
    await a.frames(6);
    await a.V("renderMin", 12);
  };
  const see = async (ok) => {
    let got;
    const r = await until(async () => { got = await read(); return ok(got); }, { timeout: 20000, every: 150 });
    return [r.ok, got];
  };
  const snap = async (name) => {
    if (!shots) return;
    await a.V("renderMin", 1); // wait for the world to be drawn again, or the picture is black
    await a.frames(3);
    await a.page.screenshot({ path: join(shots, `${name}.png`) });
    await a.V("renderMin", 12);
  };
  const near = (x, y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y))) < 0.25;
  const fits = (g) => g.inside && g.covers.length === 0;

  await stand(0);
  let [ok, got] = await see((g) => g.shown && near(g.turn, Math.PI));
  check(ok && /^Rowan \u00b7 (19|20|21|22) m$/.test(got.text) && got.y > 0.6 && fits(got), "behind you: the arrow points back, with the name and distance", got);
  await snap("1-behind");
  await stand(Math.PI / 2);
  [ok, got] = await see((g) => g.shown && near(g.turn, -Math.PI / 2));
  check(ok && got.x < 0.35 && fits(got), "to your left, it sits left", got);
  await stand(-Math.PI / 2);
  [ok, got] = await see((g) => g.shown && near(g.turn, Math.PI / 2));
  check(ok && got.x > 0.65 && fits(got), "to your right, it sits right", got);
  await b.V("face", 0, 0.1, 0);
  await b.page.keyboard.down("Shift");
  await b.page.keyboard.down("w");
  [ok, got] = await see((g) => g.shown && /Travelling$/.test(g.text));
  await snap("2-travelling");
  await b.page.keyboard.up("w");
  await b.page.keyboard.up("Shift");
  check(ok && fits(got), "running reads Travelling", got);
  await b.teleport("over", X, Z);
  await b.V("face", Math.PI / 2, 0.1, Math.PI / 2);
  [ok, got] = await see((g) => g.shown && !/Travelling|Chopping/.test(g.text));
  check(ok, "standing still again, it names no activity", got);
  let going = true;
  const press = (async () => { while (going) { await b.V("interact"); await a.page.waitForTimeout(500); } })();
  [ok, got] = await see((g) => g.shown && /Chopping$/.test(g.text));
  await snap("3-chopping");
  going = false;
  await press;
  check(ok && fits(got), "felling a tree behind your back reads Chopping", got);
  await b.V("god", false);
  await until(async () => { if ((await b.net()).dead) return true; await b.V("takeBlow", 9999, "test"); return (await b.net()).dead; }, { timeout: 12000, every: 250 });
  [ok, got] = await see((g) => g.shown && /Needs help$/.test(g.text));
  check(ok && /217, 83, 58/.test(got.edge) && fits(got), "down reads Needs help, edged red", got);
  await snap("4-needs-help");
  await stand(Math.PI);
  [ok, got] = await see((g) => !g.shown);
  const tag = await a.page.evaluate(() => document.querySelector(".vm-doing")?.textContent);
  check(ok && tag === "Needs help", "turn to face them and the marker gives way to the tag over them", { got, tag });
  await snap("5-in-view");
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
