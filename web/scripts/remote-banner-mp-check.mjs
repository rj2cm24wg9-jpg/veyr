// Two players: your partner's name and tag must never sit behind the objective banner. The watcher turns and tilts their view
// so the nameplate passes it, first with the partner standing (name alone), then down (tag and name); where the banner is in
// the way the whole plate hangs just under it, and elsewhere it is left where it was.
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
  const yaw = Math.atan2(0.1, -3.4);
  const read = () => a.page.evaluate(() => {
    const plate = document.querySelector(".vm-plate"), tag = plate?.querySelector(".vm-doing"), banner = document.querySelector(".vm-objective");
    if (!plate || !banner || plate.style.display === "none") return null;
    const box = (n) => { const r = n.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, h: r.height }; };
    const o = box(banner), name = box(plate.firstChild), tagged = tag.style.display !== "none", t = tagged ? box(tag) : null;
    const meet = (p) => !!p && p.l < o.r && p.r > o.l && p.t < o.b - 0.5 && p.b > o.t + 0.5;
    const top = tagged ? t.t : name.t;
    return { tagged, text: tagged ? tag.textContent : "", nameHidden: meet(name), tagHidden: meet(t), order: !tagged || t.b <= name.t + 0.5,
      held: Math.abs(top - (o.b + 2)) <= 1.5, top: Math.round(top), banner: [Math.round(o.t), Math.round(o.b)] };
  });
  /** every view of the partner as the watcher turns and tilts: the banner is in the middle on a phone, at the left on a desktop */
  const sweep = async () => {
    const seen = [];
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
    return seen;
  };
  const judge = (seen, who) => {
    const held = seen.filter((s) => s.held), free = seen.filter((s) => !s.held);
    check(held.length >= 2 && free.length >= 2, `${who}: the views take the plate both to the banner and clear of it`, { views: seen.length, held: held.length, free: free.length });
    const hid = seen.filter((s) => s.nameHidden || s.tagHidden);
    check(!hid.length, `${who}: neither name nor tag is ever behind the banner`, { hidden: hid.length, first: hid[0] });
    check(seen.every((s) => s.order), `${who}: the tag stays above the name`, seen.find((s) => !s.order));
    return { held, free };
  };
  await until(async () => !!(await read()), { timeout: 15000, every: 200 });
  judge(await sweep(), "standing");
  await b.V("god", false);
  await until(async () => { if ((await b.net()).dead) return true; await b.V("takeBlow", 9999, "test"); return (await b.net()).dead; }, { timeout: 12000, every: 250 });
  await until(async () => (await read())?.text === "Needs help", { timeout: 15000, every: 200 });
  const down = await sweep();
  const { held, free } = judge(down, "down");
  check(down.every((s) => s.text === "Needs help"), "down: the tag reads Needs help throughout", down.find((s) => s.text !== "Needs help"));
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
    await snap(held[Math.floor(held.length / 2)], "banner-in-the-way");
    await snap(free.find((s) => s.top > s.banner[1] + 20), "banner-clear"); // one with the plate out in the open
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
