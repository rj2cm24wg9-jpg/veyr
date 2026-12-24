// Two players on a phone screen: the tag over your partner must never sit behind the objective banner. One goes down (so the
// tag stays up), the other tilts their view until it passes the banner; where it would be hidden it drops below the name.
//   npm run mp:build && node scripts/remote-banner-mp-check.mjs [--shots <folder>] [--port 8787] [--size 844x390]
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
  await a.teleport("over", tree.x - 1.6, tree.z + 3.4);
  await b.teleport("over", tree.x - 1.5, tree.z);
  await b.V("god", false);
  await until(async () => { if ((await b.net()).dead) return true; await b.V("takeBlow", 9999, "test"); return (await b.net()).dead; }, { timeout: 12000, every: 250 });
  const yaw = Math.atan2(0.1, -3.4);
  const read = () => a.page.evaluate(() => {
    const tag = document.querySelector(".vm-doing"), banner = document.querySelector(".vm-objective");
    if (!tag || !banner || tag.style.display === "none" || tag.parentElement.style.display === "none") return null;
    const box = (n) => { const r = n.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, h: r.height }; };
    const t = box(tag), o = box(banner), name = box(tag.parentElement.firstChild), plate = box(tag.parentElement);
    const meet = (p, q) => p.l < q.r && p.r > q.l && p.t < q.b - 0.5 && p.b > q.t + 0.5;
    const usual = { l: t.l, r: t.r, t: plate.t - 2 - t.h, b: plate.t - 2 }; // where it hangs when nothing is in the way
    return { text: tag.textContent, hidden: meet(t, o), onName: meet(t, name), below: t.t >= name.b - 0.5, inTheWay: meet(usual, o),
      tag: [Math.round(t.t), Math.round(t.b)], name: [Math.round(name.t), Math.round(name.b)], banner: [Math.round(o.t), Math.round(o.b)] };
  });
  const seen = [];
  // the banner is in the middle on a phone and at the left on a desktop, so turn as well as tilt
  for (const turn of [0, -0.65, 0.65]) {
    for (let pitch = -0.1; pitch <= 0.6; pitch += 0.035) {
      await a.V("face", yaw + turn, pitch, yaw + turn);
      await a.frames(4);
      await a.page.waitForTimeout(400);
      await a.frames(3);
      const got = await read();
      if (got) seen.push({ turn, pitch: Math.round(pitch * 1000) / 1000, ...got });
    }
  }
  const blocked = seen.filter((s) => s.inTheWay), open = seen.filter((s) => !s.inTheWay);
  check(blocked.length >= 2 && open.length >= 2, "the sweep takes the tag both past the banner and clear of it", { views: seen.length, blocked: blocked.length, clear: open.length });
  const hid = seen.filter((s) => s.hidden);
  check(!hid.length, "in no view is the tag behind the banner", { hidden: hid.length, first: hid[0] });
  check(blocked.every((s) => s.below), "where the banner is in the way, the tag is below the name", blocked.find((s) => !s.below) ?? blocked[0]);
  check(open.every((s) => !s.below), "where it is not, the tag stays above the name", open.find((s) => s.below) ?? open[0]);
  check(seen.every((s) => !s.onName && s.text === "Needs help"), "it never covers the name", seen.find((s) => s.onName));
  if (shots) {
    const snap = async (s, name) => {
      if (!s) return;
      await a.V("face", yaw + s.turn, s.pitch, yaw + s.turn);
      await a.V("renderMin", 1);
      await a.frames(4);
      await a.page.waitForTimeout(400);
      await a.page.screenshot({ path: join(shots, `${name}.png`) });
      await a.V("renderMin", 12);
    };
    await snap(blocked[Math.floor(blocked.length / 2)], "banner-in-the-way");
    await snap(open.find((s) => s.tag[0] > s.banner[1] + 20), "banner-clear"); // one with the tag out in the open
  }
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
