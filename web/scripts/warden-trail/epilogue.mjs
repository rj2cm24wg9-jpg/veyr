// What comes after Bram, in the real game on the local realm: his maul from the reward into the player's hand and
// used, Sera's last word, the grove seen a second time, a friend who joins late, and a third visit after a reload.
// Needs the seam in Game.ts (seam.mjs --write) and the Cookie to Bram missions.
//   npm run mp:build && node scripts/warden-trail/epilogue.mjs <screenshot folder>     PHONE=1, PORT_OFFSET=n
// Set up, not played: the story up to facing Bram, a strong blade, no damage taken, and walking (the player is put
// at each place). The fight, the reward, the bag, the talks and the swings are the game's.
import assert from "node:assert/strict";
import { join } from "node:path";
import { newPlayer } from "../mp/driver.mjs";
import { clean, count, helpers, log, run, until } from "./rig.mjs";

/** the whole line being spoken, however much of it has been typed out */
const said = () => document.querySelector(".vm-talk p")?.getAttribute("aria-label") ?? "";
const MAUL = "wpn_bram_maul";
const out = process.argv[2] ?? "/tmp/warden-epilogue";
await run(out, async (t) => {
  const { stack, session, p, quests, has, shot, objective, stand, talkOut, sera, fightBram } = t;
  const draws = async (who, re) => Object.keys(await who.V("breakdown")).some((k) => re.test(k));
  const spoken = () => p.page.evaluate(said);
  const tapDom = (sel) => p.page.evaluate((q) => { const b = document.querySelector(q); b?.click(); return !!b; }, sel);
  const grove = (who = t) => who.stand("over", 20.5, 109.6, 40, 114, 0.12);

  await stack.dev("story", { char: p.char, done: ["q_bell", "q_wolves", "q_cookie", "q_chalk_hands"], at: { q_warden_oath: 0 }, xp: 1200 });
  await stack.dev("give", { char: p.char, def: "wpn_grave_blade", n: 1, equip: true });
  await p.V("refresh");
  await p.V("god", true);
  await objective(/Face Bram/, "set up");

  // 1. the reward, and the maul out of it into the hand, through the bag as a player does it
  await fightBram();
  await has("his prizes are shown", 60000)(async () => (await p.state()).mode === "reward");
  await shot("1-reward");
  await until(async () => { await p.clearModals(); return (await p.state()).mode === "play"; }, { timeout: 20000, every: 400 });
  const maulInHand = async () => (await p.V("perspective")).weapon === MAUL;
  log("in hand straight from the reward:", (await p.V("perspective")).weapon);
  await p.V("press", "bag");
  await has("the maul is in the bag")(() => tapDom('.vm-item[aria-label*="Thorn Maul"]'));
  await p.page.waitForTimeout(500);
  if (!(await maulInHand())) assert.ok(await tapDom('button[aria-label="Equip Bram\'s Thorn Maul"]'), "the bag offers to equip it");
  await has("the maul is in hand")(maulInHand);
  await p.page.waitForTimeout(1200);
  await shot("2-maul-in-bag");
  await p.V("press", "close");
  await has("the bag closes")(async () => (await p.state()).mode === "play");
  assert.ok((await p.character()).items.some((i) => i.def === MAUL && i.equipped), "and the realm has it equipped");

  // used: a real heavy swing on whatever wolf or goblin is nearest
  const nearest = async () => { const s = await p.state(); return (await p.V("mobs")).filter((m) => /wolf|goblin/.test(m.k)).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0]; };
  let foe = null, dealt = 0;
  await has("a heavy swing of the maul lands", 90000)(async () => {
    const m = await nearest();
    if (!m) return false;
    foe = m;
    await p.V("teleport", m.x + 1.2, m.z + 1.2, "over");
    await p.V("aim", m.x, m.z);
    const health = async () => (await p.V("mobs")).filter((x) => x.k === m.k).reduce((a, x) => a + x.hp, 0);
    const before = await health();
    await p.V("swing", true);
    await until(async () => (dealt = before - (await health())) > 0, { timeout: 4000, every: 100 }); // a maul is slow to come round
    return dealt > 0;
  });
  log("the maul struck", foe.k, "for", dealt.toFixed(0));
  await shot("3-maul-used");
  // and seen from the front, on the lit path
  await p.teleport("over", 22.4, 109.9);
  await p.V("face", -Math.PI / 2 - 0.55, 0.06, Math.PI / 2);
  await shot("3-maul-in-hand");

  // 2. the oath handed in, then Sera's last word: the hand waits over her until it is said
  await sera();
  await has("the oath handed in")(async () => { if ((await quests()).q_warden_oath?.done) return true; await p.V("press", "talk"); return false; });
  await talkOut();
  const paid = await p.character();
  {
    const s = await p.V("npc", "sera");
    await stand("over", s.x + 3.4, s.z + 4.6, s.x, s.z, 0.2);
    await has("the hand is over Sera")(() => draws(p, /warden-marker/));
    await p.page.waitForTimeout(5500); // the completion banner goes
    await shot("4-sera-again");
  }
  await sera();
  await p.page.waitForTimeout(6000); // the line is typed out
  assert.match(await spoken(), /The deer are back on the north side/, "her shipped line, not a new one");
  await shot("5-sera-last-word");
  await p.V("press", "talk");
  await has("then the maul is noticed")(async () => /That maul has bark on it/.test(await spoken()));
  await talkOut();

  // 3. the grove, a second time
  await grove();
  await has("the hand has gone on to the grove")(() => draws(p, /warden-marker/));
  assert.ok(await draws(p, /warden-lanterns/), "the lanterns are lit");
  await shot("6-grove-second-visit");
  const banner = () => p.page.evaluate(() => document.querySelector(".vm-banner")?.textContent ?? "");
  await p.V("renderMin", 1);
  await p.V("teleport", 28.4, 111.2, "over"); // a few steps on, still looking at the shrine
  await has("the grove is quiet")(async () => /The shrine is quiet again/.test(await banner()));
  await p.page.screenshot({ path: join(out, "7-grove-quiet.png"), timeout: 120000 });
  for (const k of ["a", "b"]) { await p.frames(5, 60000); await p.page.screenshot({ path: join(out, `7-embers-${k}.png`), timeout: 120000 }); }
  await p.V("renderMin", 30);
  await grove(); // where the hand was in view a moment ago
  await has("the hand goes out")(async () => !(await draws(p, /warden-marker/)));

  // 4. a friend who joins late
  const late = await newPlayer({ ...session, renderEvery: 30 }, "Late", { code: (await p.net()).code });
  const l = helpers(late, out, {});
  await p.teleport("over", 24.8, 107.9);
  await p.V("face", -1.2, 0.1, -1.2); // towards the friend
  await late.V("god", true);
  await grove(l);
  await has("the late friend sees the lit path")(() => draws(late, /warden-lanterns/));
  assert.ok(!(await draws(late, /warden-marker/)), "with no hand to follow that is not theirs");
  await has("and the maul's owner in it", 40000)(async () => (await late.V("online")).peers.some((x) => x.visible));
  await l.shot("8-late-friend");
  const lc = await late.character();
  assert.ok(!lc.quests.q_warden_oath && !lc.quests.q_chalk_hands && count(lc, MAUL) === 0, "nothing given they did not earn");
  await l.sera();
  assert.doesNotMatch(await late.page.evaluate(said), /bark on it/, "Sera has no word on a maul they do not carry");
  assert.deepEqual(clean(late), [], "no errors for them");
  await late.ctx.close();

  // 5. a third visit after a reload: lit, silent, and nothing given again
  await p.page.reload();
  await p.enter();
  await p.V("god", true);
  await has("the maul is still in hand")(maulInHand);
  await grove();
  await has("still lit")(() => draws(p, /warden-lanterns/));
  await p.teleport("over", 28.2, 110.6);
  await p.page.waitForTimeout(2500);
  assert.doesNotMatch(await banner(), /quiet again/, "it is said once");
  await grove();
  await p.frames(4);
  assert.ok(!(await draws(p, /warden-marker/)), "no hand");
  await shot("9-after-reload");
  await sera();
  await p.page.waitForTimeout(1500);
  log("Sera now says:", (await spoken()).slice(0, 90));
  await talkOut();
  for (const q of ["q_chalk_hands", "q_warden_oath"]) {
    const again = await p.rpc("vm_quest", { p_quest: q, p_op: "start" }).then(() => "taken", (e) => e.message);
    assert.match(again, /You already have that quest/, `${q} cannot be taken twice`);
  }
  const now = await p.character();
  assert.deepEqual([now.quests.q_chalk_hands?.done, now.quests.q_warden_oath?.done], [true, true]);
  for (const d of [MAUL, "mat_bram_heartwood", "mat_iron", "coin_crown"]) assert.equal(count(now, d), count(paid, d), `${d}: nothing given again`);
  assert.deepEqual(clean(p), [], "no browser errors");
});
