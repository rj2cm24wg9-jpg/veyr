// The gate's three notes and the toy pines, on the local realm with real clients: upright and silent while Cookie stands; once
// Cookie is down the notes are played and the pines lean Bram's way; the player follows, down to his board; the gate itself
// tells of it too; and when Bram has fallen they stand up and it is quiet.
//   npm run mp:build && node --experimental-strip-types scripts/gate-song.mjs --players 1|2 --out shots
// Set up, not played: the story so far, and both falls. The walk down the hill is the player's own.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until } from "./mp/driver.mjs";
import { arg } from "./lib/harness.mjs";
import { FORK } from "../src/game/systems/bramRoad.ts";
import { NOTES, REST, SONG_LINES } from "../src/game/systems/gateSong.ts";
import { GATE, PATH_MAIN } from "../src/game/world/layout.ts";

const count = Number(arg("players", "1")), out = arg("out", ""), port = Number(arg("port", "9000"));
const size = arg("size", "844x390").split("x").map(Number), quality = arg("quality", "low"), hour = Number(arg("hour", "18"));
const t0 = Date.now(), log = (...a) => console.error("SONG", `${Math.round((Date.now() - t0) / 1000)}s`, ...a);
if (out) mkdirSync(out, { recursive: true });
const stack = await startStack({ realmPort: port, webPort: port + 1 }), browser = await launch();
let failed = false;
try {
  const session = { browser, stack, players: [], renderEvery: 3, size, quality };
  const P = [await newPlayer(session, "Warden")];
  const { code, world } = await P[0].net();
  for (const flag of ["slab", "nursery"]) await stack.dev("flag", { world, flag });
  for (let i = 1; i < count; i++) P.push(await newPlayer(session, "Friend" + i, { code }));
  const errors = [], each = (f) => Promise.all(P.map(f));
  // what the browser is really asked to sound, and every word shown
  const listen = () => {
    window.__tones = [];
    const make = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      const o = make.call(this), set = o.frequency.setValueAtTime.bind(o.frequency);
      o.frequency.setValueAtTime = (v, t) => { window.__tones.push(v); return set(v, t); };
      return o;
    };
    const said = (window.__said = []), tick = () => { const w = document.querySelector(".vm-toast")?.textContent; if (w && said.at(-1) !== w) said.push(w); requestAnimationFrame(tick); };
    tick();
  };
  const visit = async (p) => {
    await p.closeTab();
    await p.reopen();
    await p.V("setQuality", quality).catch(() => {});
    await p.V("god", true);
    await p.page.evaluate((h) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (cb) => raf((t) => { window.__veyr?.setHour?.(h); cb(t); }); }, hour);
    await p.page.mouse.click(5, 5); // sound needs a touch
  };
  await each(async (p) => {
    p.page.on("pageerror", (e) => errors.push(e.message));
    await p.ctx.addInitScript(listen);
    await stack.dev("story", { char: p.char, done: ["q_bell"], at: { q_cookie: 3 }, xp: 900 });
    await visit(p);
  });
  const shot = async (p, i, name) => { if (out) { await p.page.screenshot({ path: join(out, `song-${count}p${i + 1}-${name}.png`), timeout: 120000 }); log("shot", name, "hour", (await p.V("weather"))?.hour?.toFixed?.(2)); } };
  const pines = async (p) => (await p.V("bramRoad")).pines, said = (p) => p.page.evaluate(() => window.__said);
  const tones = (p) => p.page.evaluate((notes) => window.__tones.filter((v) => notes.includes(v)), NOTES);
  // looking down the hill, whatever has come up to fight
  const look = async (p) => { await p.clearModals(); for (let k = 0; k < 3; k++) { await p.V("face", Math.PI, -0.06); await p.frames(2); } };
  const down = async (p, i) => { await p.teleport("over", i ? 2 : -0.5, 157); await p.frames(4); await look(p); };

  // while Cookie stands
  await each(async (p, i) => {
    await down(p, i);
    assert.ok((await until(async () => (await pines(p)).shown, { timeout: 40000 })).ok, "the pines stand on the hill");
    await p.frames(30);
    const s = await pines(p);
    assert.ok(s.n >= 6, `${s.n} of them`);
    assert.ok(Math.abs(s.lean) < 0.01 && !s.notes, `upright and silent: ${JSON.stringify([s.lean, s.notes])}`);
    if (!i) log(`${s.n} pines, ${s.tris} triangles`);
    await look(p);
    await shot(p, i, "1-before");
  });
  await stack.dev("flag", { world, flag: "cookie" });
  await each(async (p, i) => {
    let most = 0;
    assert.ok((await until(async () => { const s = await pines(p); most = Math.max(most, s.lean); return s.notes >= 3 && s.lean > 0.85; }, { timeout: 200000, every: 80 })).ok, `three notes, and they lean: ${most} ${JSON.stringify(await pines(p))}`);
    await look(p);
    assert.ok((await pines(p)).lean > 0.8, "held while it is looked at");
    await shot(p, i, "2-leaning");
    const heard = await tones(p);
    assert.deepEqual(heard.slice(0, 3), [...NOTES], `the notes are really sounded, in order: ${heard}`);
    const words = await said(p), a = words.findIndex((w) => /lanterns are catching/.test(w)), b = words.indexOf(SONG_LINES.hill);
    assert.ok(a >= 0 && b > a, `told of the lanterns, then of the notes: ${JSON.stringify(words)}`);
    // game seconds, which pass slowly on a drawing board made of software
    const settled = await until(async () => { const s = await pines(p); return !s.singing && Math.abs(s.lean - REST) < 0.06; }, { timeout: 100000, every: 80 });
    assert.ok(settled.ok, `and settle, still leaning his way: ${JSON.stringify([await pines(p), await p.state().then(({ x, z, mode }) => ({ x, z, mode }))])}`);
    // follow them down
    const before = (await pines(p)).notes;
    let seen = false;
    for (const [x, z] of PATH_MAIN.filter(([, z]) => z < 155 && z > 107).reverse().filter((_, k) => k % 6 === 0)) {
      assert.ok((await p.walkTo(x + (i ? 0.9 : -0.3), z, { near: 1.6, sprint: true, timeout: 40000 })).ok, "walks down the hill");
      if (!seen && z < 150) { seen = true; await look(p); await shot(p, i, "3-following"); }
    }
    const s = await p.state();
    assert.ok(Math.hypot(s.x - FORK.x, s.z - FORK.z) < 14, "to the turning");
    assert.ok((await until(async () => (await pines(p)).notes >= before + 3, { timeout: 60000 })).ok, "it sings again on the way");
    await p.teleport("over", GATE.x - 14, 1 + i * 1.5);
    assert.ok((await until(async () => (await said(p)).includes(SONG_LINES.gate), { timeout: 60000 })).ok, "the gate tells of it too");
  });

  // some day after Bram's fall
  await stack.dev("flag", { world, flag: "bram" });
  await each(async (p, i) => {
    await visit(p);
    await down(p, i);
    assert.ok((await until(async () => (await pines(p)).shown, { timeout: 40000 })).ok, "still there");
    await p.frames(60);
    const s = await pines(p);
    assert.ok(Math.abs(s.lean) < 0.01 && !s.notes && !(await tones(p)).length, `upright again and quiet: ${JSON.stringify([s.lean, s.notes])}`);
    await look(p);
    await shot(p, i, "4-after");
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
