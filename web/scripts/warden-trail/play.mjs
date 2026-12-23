// The whole loop from Cookie to Bram in the real game, on the local realm: the turned child in Cookie's courtyard,
// the lit hand from stone to stone, Sera, Bram fought with the player's own blows, the hand-in and the lit path.
// Needs the seam in Game.ts (seam.mjs --write) and the Cookie to Bram missions.
//   npm run mp:build && node scripts/warden-trail/play.mjs <screenshot folder>
//   PHONE=1: phone size   PORT_OFFSET=n: its own ports   STOP=offer: only the courtyard
// Set up, not played: the story up to Cookie's last step, her defeat (the realm's own boss calls), a strong blade,
// no damage taken, and walking (the player is put at each place). Everything else is the game's.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { launch, newPlayer, startStack, until as untilRaw } from "../mp/driver.mjs";

const out = process.argv[2] ?? "/tmp/warden-trail";
mkdirSync(out, { recursive: true });
const t0 = Date.now();
const log = (...a) => console.log(`${((Date.now() - t0) / 1000).toFixed(0)}s`, ...a);
const until = async (fn, o) => { const r = await untilRaw(fn, o); return r.ok ? r.value : false; };
const n = Number(process.env.PORT_OFFSET ?? 0);
const stack = await startStack({ realmPort: 8787 + n, webPort: 4174 + n });
stack.url += "&bench=1"; // labels every pass, so a count is a whole frame
const browser = await launch();
const counts = {};
let failed = false;
try {
  const session = { browser, stack, players: [], renderEvery: 30, size: process.env.PHONE ? [844, 390] : [1280, 720] };
  const p = await newPlayer(session, "Warden");
  const quests = async () => (await p.character()).quests;
  const has = (what, ms = 25000) => async (test) => assert.ok(await until(test, { timeout: ms, every: 250 }), what);
  const own = {}; // what the trail itself draws in each view
  const shot = async (name, hour = 11, frames = 4) => {
    await p.V("renderMin", 1);
    await p.V("setHour", hour);
    const f = (await p.state()).frameN;
    await until(async () => { await p.V("setHour", hour); return (await p.state()).frameN > f + frames; }, { timeout: 60000, every: 200 }); // the realm keeps putting its own hour back
    await p.page.screenshot({ path: join(out, name + ".png"), timeout: 120000 });
    const s = await p.V("perfSample");
    counts[name] = s.passes?.main ?? { calls: s.calls, tris: s.tris };
    for (const h of await p.V("heavy", 5000)) if (/^warden-/.test(h.name)) own[h.name] = Math.max(own[h.name] ?? 0, h.tris);
    log("shot", name, JSON.stringify(counts[name]));
    await p.V("renderMin", 30);
  };
  const objective = async (re, what) => {
    let o;
    assert.ok(await until(async () => { o = await p.V("objective"); return re.test(o.text); }, { timeout: 30000, every: 250 }), `${what}: "${o?.text}", wanted ${re}`);
    log(what, "→", o.text);
    return o;
  };
  const CASTLE = 1200; // the castle stands this far east; the driver takes places from a zone's own origin
  const stand = async (zone, x, z, tx, tz, side = 0) => { await p.teleport(zone, zone === "castle" ? x - CASTLE : x, z); const s = await p.state(); await p.V("face", Math.atan2(tx - x, tz - z) + side, 0.1, Math.atan2(tx - x, tz - z)); return s; };
  const talkOut = () => until(async () => { if ((await p.state()).mode !== "talk") return true; await p.V("press", "talk"); return false; }, { timeout: 30000, every: 150 });
  const sera = async () => {
    const s = await p.V("npc", "sera");
    await p.teleport("over", s.x + 1.3, s.z + 0.8);
    await has("Sera talks")(async () => { const a = await p.V("npc", "sera"); await p.V("aim", a.x, a.z); await p.V("interact"); return (await p.state()).mode === "talk"; });
  };
  const typed = () => p.page.waitForTimeout(3500);

  // up to Cookie's last step, then her fall by the realm's own calls
  await stack.dev("story", { char: p.char, done: ["q_bell", "q_wolves"], at: { q_cookie: 3 }, xp: 1200 });
  await stack.dev("give", { char: p.char, def: "wpn_grave_blade", n: 1, equip: true });
  await p.V("refresh");
  await p.V("god", true);
  await has("the castle stands")(async () => p.V("loadZone", "castle"));
  await p.teleport("castle", 0, 104);
  const child = { x: 1200 + Math.cos(1.16) * 13.55, z: 104 + Math.sin(1.16) * 13.55 };
  await stand("castle", child.x - 0.6, child.z - 1.3, child.x, child.z);
  assert.doesNotMatch((await p.V("prompt")) ?? "", /hand/, "no trail while Cookie stands");
  let hit = null;
  for (let k = 0; k < 200 && !hit?.dead; k++) {
    hit = await p.rpc("vm_boss_hit", { p_boss: "cookie", p_heavy: true, p_fire: false, p_behind: false, p_perched: false, p_dizzy: false });
    await new Promise((ok) => setTimeout(ok, 265));
  }
  assert.ok(hit?.dead, "Cookie falls");
  await p.V("refresh");
  await p.V("beat");
  await has("Cookie's quest closes", 45000)(async () => { await p.clearModals(); return (await quests()).q_cookie?.done; });
  await until(async () => { await p.clearModals(); return (await p.state()).mode === "play"; }, { timeout: 20000, every: 400 });
  // her own entrance and her fall hold the camera for a while
  await stand("castle", 1206.6, 110.2, 1206.6, 116.2);
  await has("the camera comes back", 60000)(async () => !((await p.V("lights")).intro > 0));
  await p.page.waitForTimeout(3000);
  log("Cookie is down");

  // 1. the quest is picked up in Cookie's own courtyard
  await stand("castle", 1206.6, 110.2, 1206.6, 116.2);
  await shot("1-courtyard");
  await stand("castle", child.x - 0.6, child.z - 1.35, child.x, child.z, 0.35);
  await has("the prompt")(async () => { await p.V("aim", child.x, child.z); return /under the hand/.test(await p.V("prompt")); });
  await p.V("face", Math.atan2(0.6, 1.35), 0.18);
  await shot("2-turned-child");
  await p.V("interact");
  await p.page.waitForTimeout(400);
  await p.V("press", "talk");
  await typed();
  await shot("3-quest-start");
  await talkOut();
  await has("The Chalk Hands taken")(async () => (await quests()).q_chalk_hands);
  await objective(/first hand/, "taken, and followed at once");
  if (process.env.STOP !== "offer") {
    // 2. the lit hand, stone to stone
    const STONES = [[-6.4, 64], [8.6, 109.4], [27, 108.4]];
    const FROM = [[-0.8, 55.6], [5.4, 101.2], [19.6, 112.2]];
    for (const [i, re] of [/first hand/, /to the fork/, /last hand/].entries()) {
      const [x, z] = STONES[i];
      await objective(re, `stone ${i + 1}`);
      await stand("over", ...FROM[i], x, z, 0.22);
      const o = await p.V("objective");
      assert.ok(Math.hypot(o.at.x - x, o.at.z - z) < 1, "the objective is on the stone");
      await shot(`4-stone-${i + 1}`);
      await p.teleport("over", x + 1.6, z - 1.6);
    }
    await objective(/Report to Sera/, "three hands found");
    {
      const s = await p.V("npc", "sera");
      await stand("over", s.x + 3.4, s.z + 4.6, s.x, s.z, 0.2);
      await shot("5-sera");
    }
    await sera();
    await talkOut();
    await has("The Chalk Hands done")(async () => (await quests()).q_chalk_hands?.done);
    await sera();
    await talkOut();
    await has("the oath taken")(async () => (await quests()).q_warden_oath);
    await objective(/Face Bram/, "still followed");

    // 3. Bram, by the player's own swings
    await stand("over", 20.5, 109.6, 40, 114, 0.12);
    await shot("6-grove-before");
    await p.teleport("over", 37, 109);
    await has("Bram wakes", 40000)(async () => { const b = await p.V("bossState", "bram"); return b && !["dormant", "intro"].includes(b.st); });
    let blows = 0, pictured = false;
    const from = (await p.V("bossState", "bram")).hp;
    await has("Bram falls to the player's own blows", 240000)(async () => {
      const b = await p.V("bossState", "bram");
      if (b.st === "dying" || b.st === "dead") return true;
      const s = await p.state();
      if (Math.hypot(b.x - s.x, b.z - s.z) > 2.4) await p.V("teleport", b.x - Math.sin(b.yaw) * -1.7, b.z + Math.cos(b.yaw) * 1.7, "over");
      await p.V("aim", b.x, b.z);
      if (!pictured && b.hp < from * 0.8) { pictured = true; await p.V("face", Math.atan2(b.x - s.x, b.z - s.z) + 0.5, 0.12); await shot("7-bram-fight"); }
      await p.V("heal");
      await p.V("swing", true);
      blows++;
      return false;
    });
    log(`Bram fell after ${blows} swings`);
    await shot("8-bram-falls");
    await has("his prizes are shown", 60000)(async () => (await p.state()).mode === "reward");
    await shot("9-bram-reward");
    await until(async () => { await p.clearModals(); return (await p.state()).mode === "play"; }, { timeout: 20000, every: 400 });
    await objective(/^Tell Sera$/, "Bram down");
    await stand("over", 20.5, 109.6, 40, 114, 0.12);
    await shot("10-grove-after");
    await shot("10-grove-dusk", 19.6);

    // 4. the hand-in and what it pays
    const count = (c, def) => c.items.filter((i) => i.def === def).reduce((a, i) => a + (i.count ?? i.n ?? 1), 0);
    const was = await p.character();
    await sera();
    await p.V("renderMin", 2);
    await has("the oath handed in")(async () => { if ((await quests()).q_warden_oath?.done) return true; await p.V("press", "talk"); return false; });
    await talkOut();
    await p.page.screenshot({ path: join(out, "11-complete.png"), timeout: 120000 }); // at once: the banner stays five seconds
    const now = await p.character();
    assert.equal(count(now, "mat_iron") - count(was, "mat_iron"), 2, "paid once: iron");
    assert.ok(count(now, "wpn_bram_maul") === 1 && count(now, "mat_bram_heartwood") === 1, "Bram's own prizes are in the bag, once");
    log("paid", JSON.stringify({ xp: now.xp - was.xp, iron: 2, crowns: count(now, "coin_crown") - count(was, "coin_crown") }));

    // a friend who comes late finds the path lit, and owes nothing for it
    const late = await newPlayer({ ...session, size: [480, 270] }, "Late", { code: (await p.net()).code });
    await late.teleport("over", 20.5, 109.6);
    await late.V("face", 1.35, 0.1);
    await has("the late friend sees the lit path")(async () => Object.keys(await late.V("breakdown")).some((k) => /warden-lanterns/.test(k)));
    assert.ok(!(await late.character()).quests.q_warden_oath, "and has been given nothing they did not earn");
    assert.deepEqual(late.errors.filter((e) => !/favicon|Failed to load resource/.test(e)), [], "no errors for them either");
    await late.ctx.close();
    log("a late friend sees the lit path");

    // 5. it all survives a reload, the lit path too
    await p.page.reload();
    await p.enter();
    const back = await quests();
    assert.ok(back.q_chalk_hands?.done && back.q_warden_oath?.done, "both missions stay done");
    await p.V("god", true);
    await stand("over", 20.5, 109.6, 40, 114, 0.12);
    await shot("12-after-reload");
    assert.ok(Object.keys(await p.V("breakdown")).some((k) => /warden-lanterns/.test(k)), "the grove path is still lit");
    assert.ok(!Object.keys(await p.V("breakdown")).some((k) => /warden-marker/.test(k)), "and the hand has gone out");
  }
  assert.deepEqual(p.errors.filter((e) => !/favicon|Failed to load resource/.test(e)), [], "no browser errors");
  log("the trail's own triangles", JSON.stringify(own));
  log("PASS");
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  writeFileSync(join(out, "counts.json"), JSON.stringify(counts, null, 1));
  await browser.close();
  await stack.stop();
}
process.exit(failed ? 1 : 0);
