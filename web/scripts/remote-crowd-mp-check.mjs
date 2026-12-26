// Three players: two partners' nameplates must never print over each other. The watcher turns and tilts while the two
// stand shoulder to shoulder and then one behind the other, on their feet and fallen; once one leaves, the other's plate
// is back over their head.
//   npm run mp:build && node scripts/remote-crowd-mp-check.mjs [--shots <folder>] [--port 8787] [--size 844x390]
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

  // the plates on show, each as the boxes of its name and of its word
  const read = () => a.page.evaluate(() => [...document.querySelectorAll(".vm-plate")].filter((p) => p.style.display !== "none").map((p) => {
    const box = (n) => { const r = n.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
    const tag = p.querySelector(".vm-doing"), word = tag && tag.style.display !== "none" ? tag : null;
    return { who: p.firstChild.textContent, word: word?.textContent ?? "", boxes: [box(p.firstChild), box(p.lastChild), ...(word ? [box(word)] : [])] };
  }));
  const clash = ([p, q]) => p.boxes.some((m) => q.boxes.some((o) => m.l < o.r - 0.5 && m.r > o.l + 0.5 && m.t < o.b - 0.5 && m.b > o.t + 0.5));
  const sweep = async (what, shot) => {
    let views = 0, printed = 0, first = null;
    for (const turn of [0, -0.3, 0.3])
      for (let pitch = -0.3; pitch <= 0.36; pitch += 0.06) {
        await a.V("face", yaw + turn, pitch, yaw + turn);
        await a.frames(2);
        const plates = await read();
        if (plates.length !== 2) continue;
        views++;
        if (clash(plates)) { printed++; first ??= { turn, pitch: Math.round(pitch * 100) / 100, plates }; }
      }
    check(views > 10, `${what}: both partners' plates are on show`, views);
    check(!printed, `${what}: neither plate prints over the other`, { views: printed, of: views, first });
    if (shots && shot) {
      await a.V("face", yaw, 0.08, yaw);
      await a.V("renderMin", 1);
      await a.frames(4);
      await a.page.screenshot({ path: join(shots, `${shot}.png`) });
      await a.V("renderMin", 12);
    }
  };
  const down = async (p) => {
    await p.V("god", false);
    await until(async () => { if ((await p.net()).dead) return true; await p.V("takeBlow", 9999, "test"); return (await p.net()).dead; }, { timeout: 12000, every: 250 });
    await until(async () => (await read()).some((r) => r.who.includes(p === b ? "Rowan" : "Wren") && r.word === "Needs help"), { timeout: 15000, every: 200 });
  };

  await b.teleport("over", tree.x - 1.6, tree.z);
  await c.teleport("over", tree.x - 1.45, tree.z);
  await until(async () => (await read()).length === 2, { timeout: 45000, every: 300 });
  await a.page.waitForTimeout(3000);
  await sweep("shoulder to shoulder", "crowd-side");
  await c.teleport("over", tree.x - 1.62, tree.z - 1.8);
  await a.page.waitForTimeout(3000);
  await sweep("one behind the other", "crowd-behind");
  await down(b);
  await down(c);
  await sweep("both fallen", "crowd-down");

  // the one who gave way goes back over their own head once the other has left
  await a.V("face", yaw, 0.08, yaw);
  await a.frames(3);
  // whichever plate was made first keeps its place (the page holds them in that order) and the other gives way to it
  const [holder, yielder] = (await read()).map((p) => p.who);
  const top = async () => (await read()).find((p) => p.who === yielder)?.boxes[0].t;
  const before = await top();
  await (holder.includes("Rowan") ? b : c).page.close();
  await until(async () => (await read()).length === 1, { timeout: 45000, every: 300 });
  await a.frames(4);
  const after = await top();
  check(before !== undefined && after !== undefined, "the partner who stayed still has a plate after the other leaves", { yielder, before, after });
  check(Math.abs(after - before) > 4, "and it moves back to their own head", { before, after });
  const errors = session.players.flatMap((p) => p.errors ?? []);
  check(!errors.length, "no page errors", errors.slice(0, 3));
} finally {
  await browser.close();
  stack.stop();
}
console.log(fails.length ? `\n${fails.length} FAILED` : "\nALL OK");
process.exit(fails.length ? 1 : 0);
