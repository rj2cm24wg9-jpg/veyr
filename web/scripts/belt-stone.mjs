// The waystone by the Green Gate, on the local realm with real clients: a mossy stone while Cookie stands; once she is down his
// name burns and the way to him is chalked on it; reading it sends the player back, by sparks along the road and by the
// objective, until they come to his stones; and when he has fallen there are flowers at its foot.
//   npm run mp:build && node --experimental-strip-types scripts/belt-stone.mjs --players 1|2 --out shots
// Set up, not played: the story so far, both falls, and the jump from the bridge to the paw board. The reading and walks are played.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";
import { STONE } from "../src/game/systems/beltStone.ts";
import { FORK } from "../src/game/systems/bramRoad.ts";
import { PATH_SHRINE } from "../src/game/world/layout.ts";

const count = Number(arg("players", "1")), out = arg("out", ""), port = Number(arg("port", "9040"));
const size = arg("size", "844x390").split("x").map(Number), quality = arg("quality", "low"), hour = Number(arg("hour", "18"));
const t0 = Date.now(), log = (...a) => console.error("STONE", `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
if (out) mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: port, webPort: port + 1 }), browser = await launch();
let failed = false;
try {
  const session = { browser, stack, players: [], renderEvery: 3, size, quality };
  const P = [await newPlayer(session, "Warden")];
  const { code, world } = await P[0].net();
  for (const flag of ["slab", "nursery", "gate"]) await stack.dev("flag", { world, flag });
  for (let i = 1; i < count; i++) P.push(await newPlayer(session, "Friend" + i, { code }));
  const errors = [], each = (f) => Promise.all(P.map(f));
  const listen = () => { const said = (window.__said = []), tick = () => { const w = document.querySelector(".vm-toast")?.textContent; if (w && said.at(-1) !== w) said.push(w); requestAnimationFrame(tick); }; tick(); };
  const visit = async (p) => {
    await p.closeTab();
    await p.reopen();
    await p.V("setQuality", quality).catch(() => {});
    await p.V("god", true);
    await p.page.evaluate((h) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => raf((t) => { window.__veyr?.setHour?.(h); cb(t); }); }, hour);
  };
  await each(async (p) => {
    p.page.on("pageerror", (e) => errors.push(e.message));
    await p.ctx.addInitScript(listen);
    await stack.dev("story", { char: p.char, done: ["q_bell", "q_cookie", "q_gate"], xp: 2400 });
    await visit(p);
  });
  const shot = async (p, i, name) => { if (out) { await p.page.screenshot({ path: join(out, `stone-${count}p${i + 1}-${name}.png`), timeout: 120000 }); log("shot", name, "hour", (await p.V("weather"))?.hour?.toFixed?.(2)); } };
  const stone = async (p) => (await p.V("bramRoad")).stone, said = (p) => p.page.evaluate(() => window.__said), goal = (p) => p.page.evaluate(() => document.body.innerText);
  const face = async (p, x, z, pitch) => { const s = await p.state(); await p.V("face", Math.atan2(x - s.x, z - s.z), pitch); await p.frames(4); };
  const upTo = async (p, i) => {
    await p.teleport("over", 88, i * 1.4);
    assert.ok((await until(async () => (await stone(p)).shown, { timeout: 40000 })).ok, "it stands by the road");
    const s = await stone(p), to = { x: s.x + Math.sin(s.yaw + i * 0.6) * 2.5, z: s.z + Math.cos(s.yaw + i * 0.6) * 2.5 };
    await p.clearModals();
    return { s, to };
  };
  const stand = async (p, s, to) => {
    // off the end of the bridge first: its rail stands between
    assert.ok((await p.walkTo(96.5, 0.4, { near: 1.2, timeout: 60000 })).ok, `off the bridge: ${JSON.stringify(await p.state().then(({ x, z }) => ({ x, z })))}`);
    assert.ok((await until(async () => (await p.walkTo(to.x, to.z, { near: 0.6, timeout: 20000 })).ok, { timeout: 60000 })).ok, "walks up to it");
    await face(p, s.x, s.z, 0.04);
    await p.V("aim", s.x, s.z);
    assert.ok((await until(async () => (await p.V("prompt")) === STONE.label, { timeout: 15000 })).ok, `asked to read it: ${await p.V("prompt")}`);
  };
  const hears = async (p, line, why) => assert.ok((await until(async () => (await said(p)).includes(line), { timeout: 90000 })).ok, `${why}: ${JSON.stringify((await said(p)).slice(-4))}`);

  // while Cookie stands
  await each(async (p, i) => {
    const { s, to } = await upTo(p, i);
    assert.deepEqual([s.mood, s.chalk, s.rest, s.sent], ["dark", false, false, null]);
    await stand(p, s, to);
    await shot(p, i, "1-mossy");
    await p.V("interact");
    await hears(p, STONE.dark[0], "an old stone");
    assert.ok(!(await goal(p)).includes(STONE.goal.text), "and nobody is sent anywhere by it");
  });
  await stack.dev("flag", { world, flag: "cookie" });
  await each(async (p, i) => {
    assert.ok((await until(async () => { const s = await stone(p); return s.mood === "stands" && s.chalk && s.name > 0.5; }, { timeout: 60000 })).ok, "the name burns, and the way is chalked");
    const { s, to } = await upTo(p, i);
    await face(p, s.x, s.z, 0.02);
    await shot(p, i, "2-from-the-road");
    let most = 0;
    assert.ok((await until(async () => { most = Math.max(most, (await stone(p)).name); return most > 1; }, { timeout: 120000, every: 80 })).ok, `it burns brighter on the gate's notes: ${most}`);
    await stand(p, s, to);
    await p.V("interact");
    await hears(p, STONE.stands[0], "the name is read");
    await shot(p, i, "3-his-name");
    await hears(p, STONE.stands[1], "and the chalk under it");
    const r = await stone(p);
    assert.ok(r.flown >= 6 && r.sent === "back", `sparks run back along the road: ${JSON.stringify(r)}`);
    assert.ok((await until(async () => new RegExp(STONE.goal.text, "i").test(await goal(p)), { timeout: 20000 })).ok, "and the objective says where");
    // back the way it points: over the bridge
    assert.ok((await p.walkTo(96.5, i ? 1 : 0, { near: 1, timeout: 40000 })).ok, "steps back on to the road");
    const over = await p.walkTo(74, i ? 1 : 0, { near: 2, sprint: true, timeout: 150000 });
    assert.ok(over.ok, `walks back over the bridge: ${JSON.stringify([over, await p.state().then(({ x, z, mode }) => ({ x, z, mode }))])}`);
    await face(p, 40, 2, 0);
    await shot(p, i, "4-back-over-the-bridge");
    // it is remembered over a reload
    await visit(p);
    await p.teleport("over", FORK.x - 0.5, FORK.z - 5 + i);
    await p.clearModals();
    assert.ok((await until(async () => new RegExp(STONE.goal.text, "i").test(await goal(p)), { timeout: 30000 })).ok, "still followed after a reload");
    for (const [x, z] of PATH_SHRINE.filter(([x], k) => k % 3 === 0 && k > 0 && x < 24)) assert.ok((await p.walkTo(x, z + (i ? 0.8 : 0), { near: 1.6, sprint: true, timeout: 40000 })).ok, "up the grove road");
    assert.ok((await until(async () => (await stone(p)).sent === "there", { timeout: 30000 })).ok, `it lets go at his stones: ${JSON.stringify([await stone(p), await p.state().then(({ x, z }) => ({ x, z }))])}`);
    assert.ok((await until(async () => !new RegExp(STONE.goal.text, "i").test(await goal(p)), { timeout: 20000 })).ok, "and the quests have the objective again");
  });

  // some day after Bram's fall
  await stack.dev("flag", { world, flag: "bram" });
  await each(async (p, i) => {
    await visit(p);
    const { s, to } = await upTo(p, i);
    assert.ok((await until(async () => { const r = await stone(p); return r.mood === "fallen" && r.rest; }, { timeout: 30000 })).ok, "flowers at its foot");
    await stand(p, s, to);
    await shot(p, i, "5-at-rest");
    await p.V("interact");
    await hears(p, STONE.fallen[0], "it says so");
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
