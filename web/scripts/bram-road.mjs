// The road from Cookie to Bram, played on the local realm by a real client: Cookie is down and the Green Gate open (the
// local server's /dev helpers); from there every talk, turn, lock, quest step and save is the game's own. Bram falls by the
// realm's boss calls (his fight has its own test, bram-fight.mjs). A second player then joins the finished world.
//   npm run mp:build && node scripts/bram-road.mjs
// BRAM_SHOTS=<dir> takes pictures (BRAM_SIZE=1280x720, BRAM_QUALITY=medium); BRAM_PORT moves both servers for a parallel run.
import assert from "node:assert/strict";
import { OX, launch, newPlayer, startStack, until as untilRaw } from "./mp/driver.mjs";
import { OATH_BUCKLE, OATH_HANDS, OATH_STONE } from "../src/game/data/oath-hands.ts";

const T0 = Date.now();
const log = (...a) => console.error(`BRAM ${((Date.now() - T0) / 1000).toFixed(0)}s`, ...a);
const until = async (fn, o) => { const r = await untilRaw(fn, o); return r.ok ? r.value : false; };
const shots = process.env.BRAM_SHOTS, quality = process.env.BRAM_QUALITY ?? "low";
const size = (process.env.BRAM_SIZE ?? "844x390").split("x").map(Number);
const port = Number(process.env.BRAM_PORT ?? 8787);
const stack = await startStack({ realmPort: port, webPort: port + 1000 });
const browser = await launch();
let failed = false;
try {
  const session = { browser, stack, players: [], renderEvery: 30, size };
  const open = async (name, opts) => {
    const p = await newPlayer(session, name, opts);
    if (quality !== "low") await p.page.evaluate((q) => localStorage.setItem("veyrmarch.quality", q), quality);
    // the counters show themselves in a corner; the pictures are taken without that panel
    if (shots) await p.page.evaluate(() => localStorage.setItem("veyrmarch.perfhud", "1"));
    return p;
  };
  const drive = (p) => {
    // the forest's wolf bites while software rendering crawls: this is a test of the road, not of the wolf
    const go = p.teleport.bind(p);
    // a reload is one page: the driver's reopen() leaves the old tab playing the same character
    p.reload = async () => { await p.closeTab(); return p.reopen(); };
    p.teleport = async (...at) => { await p.V("god", true); return go(...at); };
    const quest = async () => (await p.character()).quests.q_bram;
    const step = (s, what) => until(async () => { const q = await quest(); return q && (q.done || q.s >= s) ? q : false; }, { timeout: 25000, every: 250 }).then((q) => assert.ok(q, what));
    const mode = async () => (await p.state()).mode;
    const words = () => p.page.evaluate(() => {
      const line = document.querySelector(".vm-talk p");
      // the line types itself out: its label has it whole, else it is read once "Tap to continue" shows
      return line?.getAttribute("aria-label") ?? (document.querySelector(".vm-talk-more")?.textContent ? line?.textContent ?? "" : "");
    });
    /** reads a conversation to its end; `stop` leaves it open once a line matches */
    async function read(stop) {
      const heard = [];
      await until(async () => {
        if ((await mode()) !== "talk") return true;
        const w = await words();
        if (!w) return false;
        if (heard.at(-1) !== w) heard.push(w);
        if (stop?.test(w)) return true;
        await p.V("press", "talk");
        return false;
      }, { timeout: 40000, every: 200 });
      return heard.join(" / ");
    }
    const goal = async (re) => {
      let o;
      const t = Date.now();
      const ok = await until(async () => re.test((o = await p.V("objective")).text), { timeout: 40000 });
      const st = await p.state();
      assert.ok(ok, `the tracker says ${re} (it says "${o?.text} | ${o?.sub}", step ${o?.quests.q_bram?.s}, ${st.mode} at ${st.zone} ${st.x.toFixed(0)},${st.z.toFixed(0)}, ${st.hp} hp)`);
      if (Date.now() - t > 2500) log("slow tracker", re, Date.now() - t, "ms");
      return o;
    };
    /** presses on through whatever is being said until a line matches */
    const hear = (re, what) => until(async () => {
      const w = await words();
      if (re.test(w)) return true;
      if (w && (await mode()) === "talk") await p.V("press", "talk");
      return false;
    }, { timeout: 30000, every: 250 }).then((ok) => assert.ok(ok, what));
    async function use(zone, x, z) {
      await p.teleport(zone, x, z);
      await p.V("interact");
    }
    async function shot(name, zone, x, z, yaw, { stay = false, dist = null } = {}) {
      if (!shots) return null;
      if (!stay) await p.teleport(zone, x, z);
      if (yaw !== undefined) await p.V("face", yaw);
      await p.V("camDistance", dist);
      await p.V("setHour", 17.2);
      await p.V("renderMin", 1);
      await p.frames(14, 60000);
      const count = async () => {
        const passes = Object.entries((await p.V("perfSample"))?.passes ?? {});
        const sum = (k) => passes.reduce((n, [, x]) => n + x[k], 0);
        return { main: passes.find(([n]) => n === "main")?.[1].calls ?? 0, calls: sum("calls"), tris: sum("tris"), passes: passes.map(([n, x]) => `${n} ${x.calls}`).join(", ") };
      };
      const perf = await count();
      await p.page.addStyleTag({ content: ".vm-perfhud{display:none!important}" });
      await p.page.screenshot({ path: `${shots}/${name}.png` });
      await p.V("oathgrove", true);
      await p.frames(6, 60000);
      const without = await count();
      await p.V("oathgrove", false);
      await p.V("renderMin", 30);
      log("shot", name, `${perf.calls} calls, ${perf.tris} tris (${perf.passes}); without the road's own props ${without.calls}, ${without.tris}`);
      return { ...perf, without };
    }
    /** finds the Castellan on his round of the hall and its porch (world/zones/kingdom_npcs.ts) */
    async function voss() {
      const round = [[2, 32.6], [1.8, 31.2], [1.6, 39], [0.6, 21.5]];
      for (let i = 0; i < 24; i++) {
        await p.teleport("kingdom", ...round[i % round.length]);
        await p.V("interact");
        if (await until(async () => (await mode()) === "talk", { timeout: 1500, every: 150 })) {
          if (await p.page.evaluate(() => /Voss/.test(document.querySelector(".vm-talk-name")?.textContent ?? ""))) return true;
          await read();
        }
      }
      return false;
    }
    return { p, goal, hear, quest, step, mode, read, use, shot, voss, words };
  };

  const a = drive(await open("Warden"));
  const p = a.p;
  if (process.env.BRAM_TRACE) {
    p.ctx.on("requestfinished", async (r) => { if (/vm_quest|vm_world_flag/.test(r.url())) { const b = r.postDataJSON(); log("RPC", b.p_quest ?? b.p_flag ?? "sync", b.p_op ?? "", (await (await r.response())?.text())?.replace(/.*("q_bram":\{[^}]*\}).*/s, "$1").slice(0, 140)); } });
    p.ctx.on("requestfailed", (r) => { if (/vm_/.test(r.url())) log("RPC FAILED", r.url().split("/").pop(), r.failure()?.errorText); });
  }
  const world = (await p.net()).world;
  const flags = async () => (await p.V("oathgrove"));
  assert.equal((await flags()).print, false, "no chalk hand before Cookie falls");
  for (const flag of ["slab", "nursery", "cookie", "gate"]) await stack.dev("flag", { world, flag });
  await stack.dev("story", { char: p.char, done: ["q_bell", "q_cookie"], at: { q_gate: 2 }, xp: 950 });
  await p.reload();
  log("Cookie is down, the gate is open");

  // ---- what Cookie's fall leaves behind
  await p.teleport("over", -8.6, -15.2);
  await until(async () => (await flags()).print, { timeout: 8000 });
  assert.equal((await flags()).print, true, "the chalk hand is on the first house's door");
  await a.shot("1-chalk-hand", "over", -7.4, -14.6, -1.5, { dist: 2.4 });
  await a.use("over", OATH_STONE.x - 1.2, OATH_STONE.z - 1.4);
  assert.equal(await a.mode(), "talk", "the waystone can be read");
  if (shots) await a.shot("2-waystone", "over", 0, 0, 0.75, { stay: true, dist: 4 });
  assert.match(await a.read(), /forest answers/i, "the open gate changes what the waystone says");

  // ---- Voss: the Green Gate ends, and Bram's road starts in the same conversation
  assert.ok(await a.voss(), "Voss will talk");
  await a.hear(/The forest gave them back/, "Voss speaks of the three notes");
  await a.hear(/belt cut round it/, "and carries straight on to Bram");
  if (shots) await a.shot("3-voss-offer", "kingdom", 0, 0, undefined, { stay: true });
  assert.match(await a.read(), /three stone hands/, "Voss offers Bram's road");
  await a.step(0, "the quest is taken");
  assert.equal((await p.character()).quests.q_gate.done, true);
  await a.goal(/Turn the castle hand/);

  // ---- the hands: out of order they hold; each turn moves an eighth; the right way locks
  const turn = async (h, times) => {
    for (let i = 0; i < times; i++) {
      const before = (await flags()).hands.find((x) => x.flag === h.flag).points;
      await a.use("over", h.x - 1, h.z - 1);
      assert.ok(await until(async () => (await flags()).hands.find((x) => x.flag === h.flag).points !== before, { timeout: 5000, every: 100 }), `${h.sign} turned from ${before}`);
      await new Promise((ok) => setTimeout(ok, 700));
    }
  };
  const [castle, pick, paw] = OATH_HANDS;
  await a.use("over", pick.x - 1, pick.z - 1);
  await new Promise((ok) => setTimeout(ok, 800));
  assert.equal((await flags()).hands[1].points, "north", "the pick hand holds until the castle hand is home");
  await turn(castle, 1);
  await a.shot("4-castle-hand", "over", castle.x - 1.6, castle.z - 2.2, 0.55, { dist: 3.4 });
  await turn(castle, 2);
  await a.step(1, "the castle hand moves the quest on");
  assert.equal((await flags()).hands[0].points, "north");
  log("castle hand home");

  // ---- save and reload half way
  await p.reload();
  assert.equal((await a.quest()).s, 1, "the step is saved");
  assert.deepEqual((await flags()).hands.map((h) => h.points), ["north", "north", "west"], "the locked hand is still home, the others as they were found");
  await a.goal(/Turn the pick hand/);
  log("reloaded half way");
  await turn(pick, 3);
  await a.step(2, "the pick hand moves the quest on");
  assert.equal((await flags()).belt, false, "no belt yet");
  await turn(paw, 3);
  await a.step(3, "the paw hand moves the quest on");
  await a.shot("5-hands-home", "over", paw.x - 3, paw.z - 2, 0.8);

  // ---- the belt
  await p.teleport("over", OATH_BUCKLE.x, OATH_BUCKLE.z - 1);
  assert.ok(await until(async () => (await flags()).belt, { timeout: 8000 }), "the oak shows the belt");
  await a.shot("6-belt", "over", OATH_BUCKLE.x - 0.4, OATH_BUCKLE.z - 1.6, 0.05, { dist: 3.4 });
  await a.use("over", OATH_BUCKLE.x, OATH_BUCKLE.z - 1);
  assert.match(await a.read(), /cut deep: BRAM/, "the buckle names him");
  await a.step(4, "the belt moves the quest on");
  await p.teleport("over", 24, 110);
  const face = await a.goal(/Speak Bram's name/);
  assert.ok(face.at && Math.hypot(face.at.x - 40, face.at.z - 114) < 1, "the marker is his ring");
  assert.equal((await flags()).lamps, false, "no lamps while he stands");
  log("the belt is read");

  // ---- Bram
  await stack.dev("give", { char: p.char, def: "wpn_grave_blade", n: 1, equip: true });
  await p.V("refresh");
  await p.teleport("over", 40, 107);
  if (shots) {
    await until(async () => (await p.V("bossState", "bram"))?.fighting ?? false, { timeout: 15000 });
    await a.shot("7-bram", "over", 0, 0, 0, { stay: true });
  }
  let hit = null;
  for (let k = 0; k < 200 && !hit?.dead; k++) {
    hit = await p.rpc("vm_boss_hit", { p_boss: "bram", p_heavy: true, p_fire: false, p_behind: false, p_perched: false, p_dizzy: false });
    await new Promise((ok) => setTimeout(ok, 265));
  }
  assert.ok(hit?.dead, "Bram falls");
  await a.step(5, "his fall moves the quest on");
  await until(async () => (await p.clearModals()) === "play", { timeout: 20000, every: 300 });
  await p.teleport("over", 14, 105);
  assert.ok(await until(async () => (await flags()).lamps, { timeout: 15000 }), "lamps on the grove road");
  const grove = await a.shot("8-grove-road", "over", 9, 105.4, 1.35);
  if (grove && quality === "low") assert.ok(grove.calls - grove.without.calls <= 2, `on Low the finished road costs two draws (${grove.without.calls} -> ${grove.calls})`);

  // ---- Voss again, the reward, and the lead to the Lanternvein
  const before = await p.character();
  assert.ok(await a.voss(), "Voss will talk again");
  if (shots) await a.shot("9-voss-return", "kingdom", 0, 0, undefined, { stay: true });
  await a.hear(/toll receipts/, "Voss reads what the belt held");
  await a.hear(/Lanternvein. Ask Holt/, "and names the next place");
  await a.read();
  assert.ok(await until(async () => (await a.quest()).done, { timeout: 20000 }), "Hold the Road is done");
  const after = await p.character();
  assert.equal(after.xp - before.xp, 350, "the reward is paid once");
  await p.reload();
  assert.equal((await a.quest()).done, true, "done after a reload");
  assert.equal((await p.character()).xp, after.xp, "and not paid again");
  await p.teleport("over", 14, 105);
  assert.ok(await until(async () => (await flags()).lamps, { timeout: 15000 }), "the lamps are still lit after a reload");
  log("the first player is done");

  // ---- a late joiner: the hands are home, Bram is gone, and the story still finishes for them
  const code = (await p.net()).code;
  const b = drive(await newPlayer(session, "Late", { code }));
  assert.ok(!b.p.entered.refused, `joined (${b.p.entered.refused})`);
  await stack.dev("story", { char: b.p.char, done: ["q_bell", "q_cookie", "q_gate"], xp: 950 });
  await b.p.V("refresh");
  assert.deepEqual((await b.p.V("oathgrove")).hands.map((h) => h.points), ["north", "south-east", "north-east"], "the hands stand as they were left");
  assert.ok(await b.voss(), "Voss talks to the late joiner");
  assert.match(await b.read(), /three stone hands/);
  await b.step(5, "the finished steps are passed over");
  assert.ok(await b.voss());
  await b.hear(/Lanternvein. Ask Holt/, "the late joiner hears the end of it");
  await b.read();
  assert.ok(await until(async () => (await b.quest()).done, { timeout: 20000 }), "the late joiner finishes too");
  assert.equal((await b.p.character()).items?.some((i) => i.def === "wpn_bram_maul") ?? false, false, "without Bram's own loot");
  const errors = session.players.flatMap((x) => x.errors).filter((e) => !/favicon|Failed to load resource/.test(e));
  assert.deepEqual(errors, [], "no page errors");
  log("PASS");
} catch (e) {
  failed = true;
  console.error("BRAM FAIL", e.message, e.stack?.split("\n").find((l) => l.includes("bram-road.mjs"))?.trim());
  if (shots) for (const [i, c] of browser.contexts().entries()) await c.pages()[0]?.screenshot({ path: `${shots}/fail-${i}.png` }).catch(() => {});
} finally {
  await browser.close().catch(() => {});
  await stack.stop();
}
process.exit(failed ? 1 : 0);
