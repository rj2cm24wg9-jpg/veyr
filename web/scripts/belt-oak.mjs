// The belted oak on the grove road, on the local realm with real clients: whoever walks past wakes the roots; the plate is read
// and his name said, and they go again; once Bram has fallen the belt is gone from it, hangs at his stone, and the oak is in leaf.
//   npm run mp:build && node --experimental-strip-types scripts/belt-oak.mjs --players 1|2 --out shots
// Set up, not played: the story so far, Bram's fall between the two visits. The walks and the reading are the player's own.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";
import { OAK } from "../src/game/systems/beltOak.ts";
import { FORK } from "../src/game/systems/bramRoad.ts";

const count = Number(arg("players", "1")), out = arg("out", ""), port = Number(arg("port", "8980"));
const size = arg("size", "844x390").split("x").map(Number), quality = arg("quality", "low"), hour = Number(arg("hour", "19"));
const t0 = Date.now(), log = (...a) => console.error("OAK", `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
if (out) mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: port, webPort: port + 1 }), browser = await launch();
let failed = false;
try {
  const session = { browser, stack, players: [], renderEvery: 3, size, quality };
  const P = [await newPlayer(session, "Warden")];
  const { code, world } = await P[0].net();
  for (const flag of ["slab", "nursery", "cookie", "gate"]) await stack.dev("flag", { world, flag });
  for (let i = 1; i < count; i++) P.push(await newPlayer(session, "Friend" + i, { code }));
  const errors = [], each = (f) => Promise.all(P.map(f));
  const visit = async (p) => {
    await p.closeTab();
    await p.reopen();
    await p.V("setQuality", quality).catch(() => {});
    await p.V("god", true);
    await p.page.evaluate((h) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => raf((t) => { window.__veyr?.setHour?.(h); cb(t); }); }, hour);
  };
  await each(async (p) => {
    p.page.on("pageerror", (e) => errors.push(e.message));
    await stack.dev("story", { char: p.char, done: ["q_bell", "q_cookie", "q_gate"], xp: 2400 });
    await visit(p);
  });
  const shot = async (p, i, name) => { if (out) { await p.page.screenshot({ path: join(out, `oak-${count}p${i + 1}-${name}.png`), timeout: 120000 }); log("shot", name, "hour", (await p.V("weather"))?.hour?.toFixed?.(2)); } };
  const oak = async (p) => (await p.V("bramRoad")).oak, words = (p) => p.page.evaluate(() => document.body.innerText);
  const face = async (p, x, z, pitch) => { const s = await p.state(); await p.V("face", Math.atan2(x - s.x, z - s.z), pitch); await p.frames(4); };
  const read = async (p, i, lines, name) => {
    const o = await oak(p), to = { x: o.x + Math.sin(o.yaw + i * 0.7) * 2.3, z: o.z + Math.cos(o.yaw + i * 0.7) * 2.3 };
    assert.ok((await until(async () => (await p.walkTo(to.x, to.z, { near: 0.6, timeout: 20000 })).ok, { timeout: 45000 })).ok, "up to the oak");
    await face(p, o.x, o.z, 0.06);
    await p.V("aim", o.x, o.z);
    assert.ok((await until(async () => /^Look at the (belted|old) oak$/.test((await p.V("prompt")) ?? ""), { timeout: 10000 })).ok, `asked to look: ${await p.V("prompt")}`);
    await shot(p, i, name);
    await p.V("interact");
    for (const [k, want] of lines.entries()) {
      const shown = async () => (await words(p)).includes(want.slice(0, 40));
      assert.ok((await until(shown, { timeout: 45000 })).ok, `line ${k + 1} is on the screen`); // typed out frame by frame
      await until(async () => { if (!(await shown())) return true; await p.page.keyboard.press("e"); return false; }, { timeout: 20000, every: 500 });
    }
  };

  // while he stands
  await each(async (p, i) => {
    await p.teleport("over", FORK.x + 1, FORK.z + 0.4 + i);
    assert.ok((await until(async () => (await oak(p)).shown, { timeout: 40000 })).ok, "it is there");
    const o = await oak(p);
    assert.deepEqual([o.belt, o.leaf, o.roots], [true, false, null], `belted, bare, and the road still: ${JSON.stringify({ o, at: await p.state().then(({ x, z }) => ({ x, z })) })}`);
    await p.clearModals();
    await face(p, o.x, o.z, 0.1);
    await shot(p, i, "1-from-the-turning");
    let woke = false;
    const w = Math.hypot(40 - o.x, 114 - o.z);
    assert.ok((await until(async () => { woke ||= (await oak(p)).roots !== null; if (!woke) await p.walkTo(o.x + Math.sin(o.yaw) * 4.6, o.z + Math.cos(o.yaw) * 4.6 + i * 0.5, { near: 0.7, timeout: 3000 }); return woke; }, { timeout: 60000, every: 100 })).ok, "walking up to it wakes the roots");
    await face(p, o.x + ((40 - o.x) / w) * 6, o.z + ((114 - o.z) / w) * 6, 0.16);
    await shot(p, i, "2-roots");
    assert.ok((await until(async () => (await oak(p)).roots === null, { timeout: 60000 })).ok, "and they go down again");
    await read(p, i, OAK.lines.stands, "3-belt");
    assert.ok((await until(async () => (await oak(p)).roots !== null, { timeout: 15000, every: 100 })).ok, "his name wakes them");
    await until(async () => { const r = (await oak(p)).roots; return r === null || r > 1; }, { timeout: 20000, every: 60 });
    await shot(p, i, "4-his-name");
  });

  // some day after his fall
  await stack.dev("flag", { world, flag: "bram" });
  await each(async (p, i) => {
    await visit(p);
    await p.teleport("over", FORK.x + 1, FORK.z + 0.4 + i);
    assert.ok((await until(async () => { const o = await oak(p); return o.shown && !o.belt && o.leaf; }, { timeout: 40000 })).ok, `the belt is gone and it is in leaf: ${JSON.stringify(await oak(p))}`);
    await p.clearModals();
    await read(p, i, OAK.lines.fallen, "5-after");
    assert.equal((await oak(p)).roots, null, "and nothing stirs");
    assert.equal((await p.V("bramRoad")).grove.kept, true, "his belt is at his stone");
  });
  assert.deepEqual(errors, [], "no page errors");
  log("PASS");
} catch (e) {
  failed = true;
  log("FAIL", e?.message ?? e, e?.stack?.split("\n").slice(1, 3).join(" ") ?? "");
} finally {
  await browser.close();
  stack.stop();
  process.exit(failed ? 1 : 0);
}
