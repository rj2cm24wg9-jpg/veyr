// Three players: with both partners out of view in the same direction, their two markers must not stack. The watcher looks
// away from them on each side; both markers must be readable, clear of each other and the objective banner, and turning the
// way either arrow points must bring that partner into view.
//   npm run mp:build && node scripts/remote-markers-mp-check.mjs [--shots <folder>] [--port 8787] [--size 844x390]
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
const session = { stack, browser, players: [], size, renderEvery: 12 };

try {
  const b = await newPlayer(session, "Rowan");
  await b.V("god", true);
  const c = await newPlayer(session, "Wren", { code: b.code });
  await c.V("god", true);
  const a = await newPlayer(session, "Fen", { code: b.code });
  await a.V("god", true);
  await a.V("setHour", 12);
  await a.page.keyboard.press("v");
  const tree = (await b.V("nodes", "wood")).find((n) => n.id === "wood_1");
  const yaw = Math.atan2(0.1, -3.4);
  await a.teleport("over", tree.x - 1.6, tree.z + 3.4);

  const here = { x: tree.x - 1.6, z: tree.z + 3.4 };
  const read = () => a.page.evaluate(() => {
    const box = (n) => { const r = n.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
    const banner = document.querySelector(".vm-objective");
    return {
      hud: [...document.querySelectorAll(".vm-vitals, .vm-party, .vm-tip, .vm-compass, .vm-tracker, .vm-home-entry, .vm-boss, .vm-cluster .vm-btn, .vm-eye")].map(box).filter((h) => h.r > h.l),
      banner: banner?.checkVisibility({ visibilityProperty: true }) ? box(banner) : null,
      cues: [...document.querySelectorAll(".vm-peer-cue")].filter((e) => e.style.display !== "none").map((e) => ({
        text: e.lastChild.textContent, turn: Number(/rotate\((-?[\d.]+)rad/.exec(e.firstChild.style.transform)?.[1]), ...box(e) })),
      plates: [...document.querySelectorAll(".vm-plate")].filter((p) => p.style.display !== "none").map((p) => ({ who: p.firstChild.textContent, ...box(p) })),
      width: innerWidth, height: innerHeight,
    };
  });
  const meet = (p, q) => p.l < q.r - 0.5 && p.r > q.l + 0.5 && p.t < q.b - 0.5 && p.b > q.t + 0.5;
  const look = async (y) => { await a.V("face", y, 0.05, y); await a.frames(3); };

  // Rowan nearer and Wren further off along the same line
  await b.teleport("over", here.x, here.z - 9);
  await c.teleport("over", here.x + 0.3, here.z - 15);
  await until(async () => { await look(yaw + Math.PI); return (await read()).cues.length === 2; }, { timeout: 45000, every: 300 });
  await a.page.waitForTimeout(3000);
  for (const [name, off] of [["behind", Math.PI], ["to the left", -Math.PI / 2], ["to the right", Math.PI / 2], ["over one shoulder", 2.3]]) {
    await look(yaw + off);
    const v = await read();
    check(v.cues.length === 2, `${name}: a marker for each partner`, v.cues.map((q) => q.text));
    if (v.cues.length !== 2) continue;
    const [p, q] = v.cues;
    check(!meet(p, q), `${name}: the markers do not print over each other`, { p, q });
    check(v.cues.every((m) => m.l >= 0 && m.t >= 0 && m.r <= v.width && m.b <= v.height), `${name}: both are wholly on screen`);
    check(!v.banner || v.cues.every((m) => !meet(m, v.banner)), `${name}: neither is behind the objective banner`, { banner: v.banner, p, q });
    check(v.cues.every((m) => !v.hud.some((h) => meet(m, h))), `${name}: neither is behind the HUD`, v.cues.map((m) => [Math.round(m.l), Math.round(m.t), v.hud.filter((h) => meet(m, h)).length]));
    if (shots) {
      await a.V("renderMin", 1);
      await a.frames(4);
      await a.page.screenshot({ path: join(shots, `markers-${name.replaceAll(" ", "-")}.png`) });
      await a.V("renderMin", 12);
    }
    // turning the way each arrow points brings that partner into view
    for (const who of ["Rowan", "Wren"]) {
      await look(yaw + off);
      const m = (await read()).cues.find((k) => k.text.startsWith(who));
      if (!m) { check(false, `${name}: ${who}'s marker is still there to follow`); continue; }
      await look(yaw + off - m.turn);
      const r = await until(async () => { const w = await read(); return w.plates.some((k) => k.who.includes(who)) && !w.cues.some((k) => k.text.startsWith(who)); }, { timeout: 8000, every: 200 });
      check(r.ok, `${name}: following ${who}'s arrow finds them`, m.turn);
    }
  }
  // one left: the other's marker takes its own place again
  await look(yaw + Math.PI);
  const both = (await read()).cues;
  await c.page.close();
  await until(async () => { await look(yaw + Math.PI); return (await read()).cues.length === 1; }, { timeout: 45000, every: 300 });
  check((await read()).cues.length === 1, "a partner who leaves takes their marker with them", both.map((q) => q.text));
  const errors = session.players.flatMap((p) => p.errors ?? []);
  check(!errors.length, "no page errors", errors.slice(0, 3));
} finally {
  await browser.close();
  stack.stop();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
