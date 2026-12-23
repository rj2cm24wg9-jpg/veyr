// The Cookie to Bram missions, played on the local realm by a real client: Sera's offer, the three chalk hands, her
// second offer, Bram, and the hand-in with its reward, reading the objective line and its marker at every beat. The
// character starts with Cookie done (/dev/story); talking and quest steps are the game's own. Bram falls by the
// realm's own boss calls (his fight has its own test, bram-fight.mjs).
//   npm run mp:build && node scripts/warden-chain-flow.mjs [screenshot folder]
//   BEFORE=1: only the matching views, for an older build   COUNT=1: draw counts beside each shot   PHONE=1: phone size
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until as untilRaw } from "./mp/driver.mjs";

const out = process.argv[2];
const before = !!process.env.BEFORE;
if (out) mkdirSync(out, { recursive: true });
const log = (...a) => console.error("WARDEN", ...a);
const until = async (fn, o) => { const r = await untilRaw(fn, o); return r.ok ? r.value : false; };
const STONES = [[-6.4, 64], [8.6, 109.4], [27, 108.4]];
/** where a walker sees each stone from */
const FROM = [[-3.4, 60.2], [6.6, 105.4], [23.6, 111.2]];
const n = Number(process.env.PORT_OFFSET ?? 0); // two runs side by side need their own ports
const stack = await startStack({ realmPort: 8787 + n, webPort: 4174 + n });
const browser = await launch();
let failed = false;
try {
  const session = { browser, stack, players: [], renderEvery: 30, size: process.env.PHONE ? [844, 390] : [1280, 720] };
  if (process.env.COUNT) stack.url += "&bench=1"; // labels every pass, so perfSample counts whole frames
  const p = await newPlayer(session, "Warden");
  const quests = async () => (await p.character()).quests;
  const shot = async (name) => {
    if (!out) return;
    if ((await p.state()).mode === "talk") await p.page.waitForTimeout(6000); // the line types itself out
    await p.V("renderMin", 1);
    await p.V("setHour", 11);
    await p.frames(4, 60000);
    await p.page.screenshot({ path: join(out, name + ".png"), timeout: 120000 });
    const { calls, tris } = await p.V("perfSample");
    log("shot", name, process.env.COUNT ? `${calls} calls, ${tris} tris` : "");
    await p.V("renderMin", 30);
  };
  const expect = async (re, what) => {
    let o;
    assert.ok(await until(async () => { o = await p.V("objective"); return re.test(o.text); }, { timeout: 45000, every: 250 }), `${what}: objective is "${o?.text}", wanted ${re}`);
    log(what, "→", o.text, "|", o.sub);
    return o;
  };
  const toSera = async () => {
    const s = await p.V("npc", "sera");
    await p.teleport("over", s.x + 1.2, s.z + 0.6);
    const now = await p.V("npc", "sera");
    await p.V("aim", now.x, now.z);
  };
  const openTalk = async () => {
    await toSera();
    assert.ok(await until(async () => { await p.V("interact"); return (await p.state()).mode === "talk"; }, { timeout: 20000, every: 400 }), "Sera talks");
  };
  const finishTalk = () => until(async () => { if ((await p.state()).mode !== "talk") return true; await p.V("press", "talk"); return false; }, { timeout: 30000, every: 150 });
  const viewStone = async (i) => {
    const [x, z] = FROM[i], [sx, sz] = STONES[i];
    await p.teleport("over", x, z);
    await p.V("face", Math.atan2(sx - x, sz - z) + 0.3, 0.12);
  };

  await stack.dev("story", { char: p.char, done: ["q_bell", "q_cookie", "q_gate", "q_wolves"], at: {}, xp: 2000 });
  await stack.dev("give", { char: p.char, def: "wpn_grave_blade", n: 1, equip: true });
  await p.V("refresh");
  await p.V("god", true);
  if (before) {
    await openTalk();
    await shot("1-sera");
    await finishTalk();
    for (let i = 0; i < 3; i++) { await viewStone(i); await shot(`2-stone-${i + 1}`); }
  } else {
    await openTalk();
    await shot("1-sera");
    await finishTalk();
    assert.ok(await until(async () => (await quests()).q_chalk_hands, { timeout: 15000, every: 300 }), "The Chalk Hands taken");
    for (const [i, re] of [/first hand/, /to the fork/, /last hand/].entries()) {
      const o = await expect(re, `stone ${i + 1}`);
      assert.ok(o.at && Math.hypot(o.at.x - STONES[i][0], o.at.z - STONES[i][1]) < 1, "the marker is on the stone");
      await viewStone(i);
      await shot(`2-stone-${i + 1}`);
    }
    await expect(/Report to Sera/, "three hands found");
    await openTalk();
    await finishTalk();
    assert.ok(await until(async () => (await quests()).q_chalk_hands?.done, { timeout: 15000, every: 300 }), "The Chalk Hands done");
    await openTalk();
    await shot("3-sera-oath");
    await finishTalk();
    const o = await expect(/Face Bram/, "the oath taken");
    assert.ok(o.at && Math.hypot(o.at.x - 40, o.at.z - 114) < 12, `the grove is marked (${JSON.stringify(o.at)})`);
    await p.teleport("over", 33, 112);
    await p.V("face", Math.atan2(7, 2), 0.12);
    await shot("4-bram");
    let hit = null;
    for (let k = 0; k < 300 && !hit?.dead; k++) {
      hit = await p.rpc("vm_boss_hit", { p_boss: "bram", p_heavy: true, p_fire: false, p_behind: false, p_perched: false, p_dizzy: false });
      await new Promise((ok) => setTimeout(ok, 265));
    }
    assert.ok(hit?.dead, "Bram falls");
    await until(async () => { await p.clearModals(); return (await p.state()).mode === "play"; }, { timeout: 20000, every: 500 });
    await expect(/^Tell Sera$/, "Bram down");
    const was = await p.character();
    const count = (c, def) => c.items.filter((i) => i.def === def).reduce((a, i) => a + (i.count ?? i.n ?? 1), 0);
    await openTalk();
    await until(async () => { if ((await quests()).q_warden_oath?.done) return true; await p.V("press", "talk"); return false; }, { timeout: 30000, every: 500 });
    await shot("5-hand-in");
    await finishTalk();
    const now = await p.character();
    assert.ok(now.quests.q_warden_oath?.done, "The Warden's Oath done");
    assert.equal(count(now, "mat_iron") - count(was, "mat_iron"), 2, "paid once: iron");
    assert.equal(count(now, "mat_bram_heartwood"), count(was, "mat_bram_heartwood"), "the heartwood is kept");
    assert.ok(count(now, "mat_bram_heartwood") >= 1, "and there is one");
    // the finished chain survives a reload
    await p.page.reload();
    await p.enter();
    const back = await quests();
    assert.ok(back.q_chalk_hands?.done && back.q_warden_oath?.done, "both missions are still done after a reload");
    log("PASS");
  }
  assert.deepEqual(p.errors.filter((e) => !/favicon|Failed to load resource/.test(e)), [], "no browser errors");
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  await browser.close();
  await stack.stop();
}
process.exit(failed ? 1 : 0);
