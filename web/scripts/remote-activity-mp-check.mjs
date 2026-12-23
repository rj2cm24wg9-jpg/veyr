// Two players on Low: while one works or fights, the other sees an icon and a word above their name (chopping, gathering,
// mining, fighting, needs help), clear of the name and health bar, which thins with distance like the ring under them, fades
// when they stop and is dropped when they walk off. Real jobs at real nodes; temporary local realm.
//   npm run mp:build && node scripts/remote-activity-mp-check.mjs [--shots <folder>] [--port 8787] [--size 844x390]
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
  const give = async (def) => { await stack.dev("give", { char: b.char, def, n: 1, equip: true }); await b.V("refresh"); };
  const a = await newPlayer(session, "Fen", { code: b.code });
  await a.V("god", true);
  await a.page.keyboard.press("v");
  const tag = () => a.page.evaluate(() => {
    const e = document.querySelector(".vm-doing");
    if (!e) return null;
    const seen = e.style.display !== "none" && e.parentElement.style.display !== "none";
    const box = (n) => n.getBoundingClientRect();
    const t = box(e), name = box(e.parentElement.firstChild), hp = box(e.parentElement.lastChild);
    const over = (q) => q.height > 0 && !(q.right <= t.left || q.left >= t.right || q.bottom <= t.top + 0.5 || q.top >= t.bottom - 0.5);
    return { seen, text: e.textContent, opacity: Number(e.style.opacity || 1), height: Math.round(t.height), icon: e.querySelector("svg")?.childElementCount ?? 0,
      // the label must look like a label, not pick up the name's styling and its "down" note
      plain: getComputedStyle(e.lastChild, "::after").content === "none",
      above: t.bottom <= name.top + 0.5, covers: over(name) || over(hp), hpShown: hp.height > 0 };
  });
  const snap = async (name) => {
    if (!shots) return;
    await a.V("renderMin", 1); // wait for the world to be drawn again, or the picture is black
    await a.frames(3);
    await a.page.screenshot({ path: join(shots, `${name}.png`) });
    await a.V("renderMin", 12);
  };
  const clear = (g) => g.icon > 0 && g.above && !g.covers && g.plain;
  const look = async (from) => {
    const to = Math.atan2(-from[0], -from[1]);
    await a.V("face", to, 0.16, to);
    await a.V("renderMin", 1);
    await a.frames(5);
    await a.V("renderMin", 12);
  };
  /** Rowan keeps at the job until Fen's page shows a tag; what it said, and a picture of it */
  const work = async (what, want, prompt, name) => {
    const ready = await until(async () => prompt.test(String(await b.V("prompt"))), { timeout: 20000, every: 150 });
    if (!ready.ok) return check(false, what + " (no prompt)", await b.V("prompt"));
    let got, going = true;
    const press = (async () => { while (going) { await b.V("interact"); await a.page.waitForTimeout(500); } })();
    const r = await until(async () => { got = await tag(); return !!got?.seen && got.text === want && got.opacity > 0.9; }, { timeout: 15000, every: 150 });
    if (r.ok) await snap(name);
    going = false;
    await press;
    check(r.ok && got.opacity > 0.9 && got.height > 10 && clear(got), what, got);
    const gone = await until(async () => { got = await tag(); return !got?.seen; }, { timeout: 15000, every: 200 });
    check(gone.ok, "and the tag goes when they stop", got);
  };

  await a.V("setHour", 12);
  const node = async (kind, id) => (await b.V("nodes", kind)).find((n) => !id || n.id === id);
  const stand = async (n, side) => {
    await a.teleport("over", n.x + side[0], n.z + side[1]);
    await b.teleport("over", n.x - 1.5, n.z);
    await b.V("face", Math.PI / 2, 0.1, Math.PI / 2);
    await look([side[0] + 1.5, side[1]]);
  };
  const tree = await node("wood", "wood_1");
  const used = new Set([tree.id]);
  /** a standing tree not yet worked, the nearest first, with Rowan at it and Fen placed; null if none offers to be felled */
  const freshTree = async (side) => {
    const rest = (await b.V("nodes", "wood")).filter((n) => !used.has(n.id)).sort((p, q) => Math.hypot(p.x - tree.x, p.z - tree.z) - Math.hypot(q.x - tree.x, q.z - tree.z));
    for (const n of rest.slice(0, 6)) {
      used.add(n.id);
      await stand(n, side);
      if ((await until(async () => /^Chop/.test(String(await b.V("prompt"))), { timeout: 4000, every: 150 })).ok) return n;
    }
    return null;
  };
  await stand(tree, [-1.6, 3.4]);
  check(!(await tag())?.seen, "no tag on someone standing idle", await tag());
  await work("felling a tree reads Chopping", "Chopping", /^Chop/, "1-chopping");
  // the same work seen from further off
  const second = (await freshTree([-1.6, 3.4])) ?? tree;
  await a.teleport("over", second.x - 1.5, second.z + 29);
  await look([0, 29]);
  let far;
  let going = true;
  const press = (async () => { while (going) { await b.V("interact"); await a.page.waitForTimeout(500); } })();
  // read it once it has finished easing in: two readings alike
  await until(async () => { const was = far; await a.frames(4); far = await tag(); return !!far?.seen && far.opacity < 0.9 && was?.opacity === far.opacity; }, { timeout: 30000, every: 100 });
  going = false;
  await press;
  check(!!far?.seen && far.opacity > 0.05 && far.opacity < 0.8, "far off it has thinned with the ring", far);

  const flint = (await node("flint")) ?? (await node("fibre"));
  await stand(flint, [-1.6, 3.4]);
  await work("picking by hand reads Gathering", "Gathering", /^(Gather|Pick)/, "2-gathering");

  await give("wpn_iron_pick");
  await b.V("loadZone", "mine");
  await b.teleport("mine", 4, 4);
  let seams = [];
  await until(async () => (seams = (await b.V("mining")).nodes ?? []).length > 0, { timeout: 20000, every: 300 });
  const seam = seams.find((n) => n.ore === "copper" && n.left > 0) ?? seams[0];
  await a.V("loadZone", "mine");
  await b.teleport("mine", seam.x - 17000 - 2.3, seam.z - 1.1);
  const yaw = Math.atan2(2.3, 1.1);
  await b.V("face", yaw, 0.1, yaw);
  await a.teleport("mine", seam.x - 17000 - 4.6, seam.z - 2.3);
  await look([-2.3, -1.2]);
  await work("striking a seam reads Mining", "Mining", /Mine|Split|Strike/i, "3-mining");

  // the rest in the open, four paces apart
  await b.V("loadZone", "over");
  await a.V("loadZone", "over");
  await stand(tree, [-1.6, 3.4]);
  await b.V("god", false);
  await b.V("takeBlow", 25, "test"); // so that the health bar is there to be kept clear of
  await b.V("god", true);
  let got;
  let going2 = true;
  const swing = (async () => { while (going2) { await b.page.keyboard.press("j"); await a.page.waitForTimeout(600); } })();
  let r = await until(async () => { got = await tag(); return !!got?.seen && got.text === "Fighting" && got.opacity > 0.9 && got.hpShown; }, { timeout: 15000, every: 150 });
  // every value the tag's opacity passes through from before the last swing, read on the watcher's own frames
  await a.page.evaluate(() => {
    window.__fade = [];
    const tick = () => { const e = document.querySelector(".vm-doing"); if (e) window.__fade.push(e.style.display === "none" ? 0 : Number(e.style.opacity)); if (window.__fade.length < 3000) requestAnimationFrame(tick); };
    tick();
  });
  going2 = false;
  await swing;
  check(r.ok && clear(got), "swinging a weapon reads Fighting, clear of the name and the health bar", got);
  r = await until(async () => { got = await tag(); return !got?.seen; }, { timeout: 15000, every: 200 });
  const between = await a.page.evaluate(() => window.__fade.filter((o) => o > 0.02 && o < 0.95).length);
  check(r.ok && between > 0, "it fades out, not snapping off, once the fight is over", { between });
  if (shots) {
    // Its own swings for the picture, one from a fresh spot each try, as each carries the fighter a pace forward. The
    // watcher draws every frame for the shot, which is slow.
    await a.V("renderMin", 1);
    const up = async () => { const g = await tag(); return !!g?.seen && g.text === "Fighting" && g.opacity > 0.9; };
    // the shot can take longer than a fight stays up, so keep them swinging on the spot all through it
    let going = true;
    const keep = (async () => {
      while (going) {
        await b.teleport("over", tree.x - 1.5, tree.z);
        await b.V("face", Math.PI / 2, 0.1, Math.PI / 2);
        await b.page.keyboard.press("j");
        await a.page.waitForTimeout(500);
      }
    })();
    let pictured = false;
    for (let k = 0; k < 6 && !pictured; k++) {
      if (!(await until(up, { timeout: 8000, every: 100 })).ok) continue;
      await a.page.screenshot({ path: join(shots, "4-fighting.png") });
      pictured = await up();
    }
    going = false;
    await keep;
    check(pictured, "the fighting tag is in its picture", await tag());
    await a.V("renderMin", 12);
  }

  // walking off in the middle of a job drops the tag at once, before the job's own time is up
  await freshTree([-1.6, 3.4]);
  let going3 = true;
  const chop = (async () => { while (going3) { await b.V("interact"); await a.page.waitForTimeout(500); } })();
  r = await until(async () => { got = await tag(); return !!got?.seen && got.text === "Chopping"; }, { timeout: 15000, every: 150 });
  going3 = false;
  await chop;
  await b.V("face", 0, 0.1, 0);
  const from = await b.V("state"), seen0 = (await a.V("state")).frameN;
  await b.page.keyboard.down("Shift");
  await b.page.keyboard.down("w");
  // keep running until the tag has gone, however long the pages take to draw
  let to = from;
  const off = await until(async () => { to = await b.V("state"); got = await tag(); return !got?.seen; }, { timeout: 40000, every: 150 });
  const frames = { rowan: to.frameN - from.frameN, fen: (await a.V("state")).frameN - seen0 };
  const ran = Math.round(Math.hypot(to.x - from.x, to.z - from.z) * 10) / 10;
  await b.page.keyboard.up("w");
  await b.page.keyboard.up("Shift");
  check(r.ok && off.ok, "walking off drops it", { chopping: r.ok, dropped: off.ok, ran, frames, ...got });
  await stand(tree, [-1.6, 3.4]);
  await b.V("god", false);
  await until(async () => { if ((await b.net()).dead) return true; await b.V("takeBlow", 9999, "test"); return (await b.net()).dead; }, { timeout: 12000, every: 250 });
  r = await until(async () => { got = await tag(); return !!got?.seen && got.text === "Needs help" && got.opacity > 0.9; }, { timeout: 15000, every: 150 });
  if (r.ok) await snap("5-needs-help");
  check(r.ok && clear(got), "down reads Needs help", got);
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
