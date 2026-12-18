// Chapter II, played on the local realm by a real client: Finlay falls, then down from the Black Keep, Brother Caldus, the
// road's dead, the towers, the bone gate, the Dead Citadel, the Grave King and what is left after him, reading the objective
// line and its marker at every beat. The character starts with Chapter I done (the local server's /dev/story helper); talking,
// fighting and quest steps are the game's own. The Confessor falls by world flag; the king's fight has its own tests.
//   npm run mp:build && node scripts/chapter2-flow.mjs
import assert from "node:assert/strict";
import { launch, newPlayer, startStack, until as untilRaw } from "./mp/driver.mjs";
import { PORTALS, ZONES } from "../src/game/data/zones.ts";
import { BOSSES } from "../src/game/data/bosses.ts";
import { QUESTS } from "../src/game/data/quests.ts";
import { OPTIONAL_BOSSES } from "../src/game/systems/quests.ts";

const log = (...a) => console.error("CH2", ...a);
const until = async (fn, o) => { const r = await untilRaw(fn, o); return r.ok ? r.value : false; };
const CH2 = new Set(["q_wasteland", "q_last_rites", ...QUESTS.filter((q) => q.chapter === 2).map((q) => q.id)]);
const stack = await startStack();
const browser = await launch();
let failed = false;
try {
  const session = { browser, stack, players: [], renderEvery: 30, size: [844, 390] };
  const p = await newPlayer(session, "Veteran");
  const seen = [];
  const obj = () => p.V("objective");
  const line = (o) => `${o.text} | ${o.sub}${o.at ? " @" : " (no marker)"}`;
  async function expect(re, what, timeout = 45000) {
    let last;
    const ok = await until(async () => { last = await obj(); return re.test(last.text + " | " + last.sub); }, { timeout, every: 250 });
    assert.ok(ok, `${what}: objective is "${last?.text} | ${last?.sub}", wanted ${re}`);
    seen.push(last.text);
    log(what, "→", line(last));
    return last;
  }
  const local = (o) => ({ x: o.at.x - ZONES.waste.ox, z: o.at.z });
  async function talkAtMarker(o) {
    assert.ok(o.at, `"${o.text}" has a marker to walk to`);
    await p.teleport("waste", local(o).x + 1.1, local(o).z);
    const opened = await until(async () => { await p.V("interact"); return (await p.state()).mode === "talk"; }, { timeout: 20000, every: 400 });
    assert.ok(opened, `a talk opened at "${o.text}"`);
    await until(async () => { if ((await p.state()).mode !== "talk") return true; await p.V("press", "talk"); return false; }, { timeout: 30000, every: 150 });
  }
  /** Fells n foes of a kind, each where the objective marks it. */
  async function hunt(kind, n, re) {
    for (let i = 1; i <= n; i++) {
      const o = await until(async () => { const v = await obj(); return re.test(v.text) && v.at ? v : false; }, { timeout: 60000, every: 500 });
      assert.ok(o, `${kind} ${i}: the objective marks a living ${kind} (it reads "${line(await obj())}")`);
      await p.teleport("waste", local(o).x + 1.5, local(o).z);
      const felled = await until(async () => { const h = await p.V("hitMob", kind, 400); return h && !h.alive; }, { timeout: 30000, every: 300 });
      assert.ok(felled, `${kind} ${i} felled`);
      const counted = await until(async () => { const v = await obj(); return new RegExp(`${i}/${n}`).test(v.sub) || !re.test(v.text); }, { timeout: 30000, every: 300 });
      assert.ok(counted, `${kind} ${i} counted (objective "${line(await obj())}")`);
    }
  }
  const flag = async (f) => { await stack.dev("flag", { world: (await p.net()).world, flag: f }); await p.V("beat"); };

  // ---- quests travel with the character, doors stay with the world: a Chapter I veteran in a world where Finlay
  // still stands is told who holds the stair, and marked to him, not to the shut stair
  {
    const v = await newPlayer(session, "Visitor");
    await stack.dev("story", { char: v.char, done: QUESTS.filter((q) => !CH2.has(q.id)).map((q) => q.id), xp: 200000 });
    await v.V("refresh");
    // in Hearthfen the first shut door is the Green Gate's road, and the Gate waits on this world's Cookie
    const vflag = async (f) => { await stack.dev("flag", { world: (await v.net()).world, flag: f }); await v.V("beat"); };
    await v.teleport("over", -7, -11);
    const reads = async (re, near, what) => {
      let o;
      const ok = await until(async () => { o = await v.V("objective"); return re.test(o.text) && o.at && (!near || Math.hypot(o.at.x - near.x, o.at.z - near.z) < 8); }, { timeout: 45000, every: 250 });
      assert.ok(ok, `${what}: objective is "${o?.text} | ${o?.sub}" at ${JSON.stringify(o?.at)}`);
      assert.match(o.sub, /Castellan Voss's barricade\. .*Beyond it: The Undead Wasteland/);
      log(what, "→", line(o));
    };
    await reads(/^Defeat Evil Toy Penguin Caller Cookie$/, null, "a veteran in a fresh world, in Hearthfen");
    if (process.env.CH2_SHOTS) { await v.frames(60); await v.page.screenshot({ path: `${process.env.CH2_SHOTS}/gate-waits-on-cookie.png` }); }
    await vflag("cookie");
    await reads(/^Open the way$/, { x: 106, z: 0 } /* layout.ts GATE */, "with Cookie down, the Green Gate");
    await vflag("gate");
    // past the Gate, in Harrenvale: the causeway's chain is the Castellan's, and only taking his quest lifts it
    await v.teleport("kingdom", -130, 0);
    {
      let o;
      const ok = await until(async () => { o = await v.V("objective"); return /^The way waits on .*Voss$/.test(o.text) && !!o.at; }, { timeout: 45000, every: 250 });
      assert.ok(ok, `in Harrenvale: objective is "${o?.text} | ${o?.sub}"`);
      assert.match(o.sub, /chain across the causeway.*takes The Causeway from Castellan Voss\./);
      log("past the Gate, in Harrenvale", "→", line(o));
    }
    await vflag("causeway");
    await v.teleport("mire", 0, 0);
    const held = async (what, near) => {
      let o;
      const ok = await until(async () => { o = await v.V("objective"); return /Defeat Finlay/.test(o.text) && o.at && Math.hypot(o.at.x - near.x, o.at.z - near.z) < 6; }, { timeout: 45000, every: 250 });
      assert.ok(ok, `${what}: objective is "${o?.text} | ${o?.sub}" at ${JSON.stringify(o?.at)}`);
      assert.match(o.sub, /Finlay still holds it\. Beyond it: The Undead Wasteland/);
      log(what, "→", line(o));
    };
    const toKeep = PORTALS.find((d) => d.id === "mire_keep");
    await held("a veteran in Finlay's world, in the Mire", { x: ZONES.mire.ox + toKeep.x, z: toKeep.z });
    await v.teleport("keep", 0, 60);
    await held("and in the Keep", { x: ZONES.keep.ox + BOSSES.finlay.x, z: BOSSES.finlay.z });
    if (process.env.CH2_SHOTS) { await v.frames(60); await v.page.screenshot({ path: `${process.env.CH2_SHOTS}/held-by-finlay.png` }); }
    assert.deepEqual(v.errors.filter((e) => !/favicon|Failed to load resource/.test(e)), [], "no page errors for the visitor");
    await v.close();
  }

  // ---- a veteran of Chapter I at Finlay's throne, with only his fight left
  await stack.dev("story", { char: p.char, done: QUESTS.filter((q) => !CH2.has(q.id) && q.id !== "q_keep").map((q) => q.id), at: { q_keep: 3 }, xp: 200000 });
  await stack.dev("give", { char: p.char, def: "wpn_grave_blade", n: 1, equip: true });
  await p.V("refresh");
  await p.teleport("keep", 0, 100);
  await expect(/Defeat Finlay/, "at the throne");
  // Finlay falls by the realm's own boss calls (his fight has its own tests)
  const HIT = { p_heavy: true, p_fire: false, p_behind: false, p_perched: false, p_dizzy: false };
  let hit = null;
  for (let k = 0; k < 300 && !hit?.dead; k++) {
    hit = await p.rpc("vm_boss_hit", { ...HIT, p_boss: "finlay" });
    await new Promise((ok) => setTimeout(ok, 265));
  }
  assert.ok(hit?.dead, "Finlay falls");
  await p.clearModals();
  // the next work is Caldus's, a land away: the objective names him and points at the stair down
  const down = await expect(/Speak to Brother Caldus/, "Finlay down");
  assert.match(down.sub, /Undead Wasteland/);
  assert.ok(down.at && Math.hypot(down.at.x - ZONES.keep.ox, down.at.z - 142) < 12, `the way down is marked at the stair (${JSON.stringify(down.at)})`);
  await p.teleport("keep", down.at.x - ZONES.keep.ox, down.at.z - 2);
  const r = await p.V("travel", "keep_waste");
  assert.ok(r?.open, `the road down is open (${r?.shut})`);
  assert.ok(await until(async () => (await p.state()).zone === "waste", { timeout: 30000, every: 300 }), "in the Wasteland");

  // ---- the main road
  // Caldus offers The Grave King where he stands; the talk carries on into the quest's own "find the priest"
  // step, so the player is never told to go down into a land they are in or to find a man they are facing
  await talkAtMarker(await expect(/Speak to Brother Caldus/, "down in the Wasteland"));
  // Finlay's prize screen, if the realm's word of his fall came during the talk, waits for it and is closed here
  const carried = await until(async () => { await p.clearModals(); return (await p.state()).mode === "talk" || /Lay the road/.test((await obj()).text); }, { timeout: 15000, every: 100 });
  assert.ok(carried, `the talk carries on by itself (objective "${line(await obj())}")`);
  await until(async () => { if ((await p.state()).mode !== "talk") return true; await p.V("press", "talk"); return false; }, { timeout: 30000, every: 150 });
  await expect(/Lay the road's dead to rest/, "The Grave King taken");

  // ---- Caldus's side work: taken from him, then followed from the Journal with the real buttons
  const caldus = await p.V("npc", "caldus");
  await p.teleport("waste", caldus.x - ZONES.waste.ox + 1.1, caldus.z);
  assert.ok(await until(async () => { await p.V("interact"); return (await p.state()).mode === "talk"; }, { timeout: 20000, every: 400 }), "Caldus talks again");
  await until(async () => { if ((await p.state()).mode !== "talk") return true; await p.V("press", "talk"); return false; }, { timeout: 30000, every: 150 });
  assert.ok(await until(async () => !!(await p.character()).quests.q_last_rites, { timeout: 15000, every: 300 }), "Last Rites taken");
  assert.match((await obj()).text, /Lay the road/, "the objective stays on the main road until the player chooses otherwise");
  const follow = async (name, label) => {
    await p.page.click('[aria-label="Journal"]');
    const row = p.page.locator(".vm-quest", { hasText: name });
    await row.locator(".vm-quest-follow", { hasText: label }).click();
    if (process.env.CH2_SHOTS) await p.page.screenshot({ path: `${process.env.CH2_SHOTS}/journal-${label}.png` });
    await p.page.click('[aria-label="Close"]');
  };
  await follow("Last Rites", /^Follow$/);
  const rites = await expect(/Put down the shambling dead/, "Last Rites followed from the Journal");
  assert.ok(rites.at, "the followed quest's quarry is marked");
  await p.teleport("waste", local(rites).x + 1.5, local(rites).z);
  assert.ok(await until(async () => { const h = await p.V("hitMob", "zombie", 400); return h && !h.alive; }, { timeout: 30000, every: 300 }), "a zombie felled");
  assert.ok(await until(async () => /1\/5/.test((await obj()).sub), { timeout: 30000, every: 300 }), "the followed quest counts on the objective line");
  for (let n = 2; n <= 5; n++) {
    const z = await until(async () => { const v = await obj(); return /shambling/.test(v.text) && v.at ? v : false; }, { timeout: 60000, every: 500 });
    assert.ok(z, `zombie ${n} is marked`);
    await p.teleport("waste", local(z).x + 1.5, local(z).z);
    assert.ok(await until(async () => { const h = await p.V("hitMob", "zombie", 400); return h && !h.alive; }, { timeout: 30000, every: 300 }), `zombie ${n} felled`);
    await until(async () => !/shambling/.test((await obj()).text) || new RegExp(`${n}/5`).test((await obj()).sub), { timeout: 30000, every: 300 });
  }
  // the hand-ins: while the bag is short the marker points at something that drops the item, not at Caldus;
  // with enough in the bag it points at Caldus
  const count = async (def) => (await p.character()).items.filter((i) => i.def === def).reduce((a, i) => a + (i.count ?? i.n ?? 1), 0);
  const nearCaldus = (o) => Math.hypot(o.at.x - caldus.x, o.at.z - caldus.z) < 4;
  for (const [def, n, re] of [["mat_tallow", 3, /Bring Caldus tallow/], ["mat_grave_dust", 4, /Bring Caldus grave dust/]]) {
    const o = await expect(re, `Last Rites asks for ${def}`);
    const have = await count(def);
    if (have < n) {
      assert.ok(o.at && !nearCaldus(o), `short of ${def} (${have}/${n}): the marker points at a source, not at Caldus`);
      await stack.dev("give", { char: p.char, def, n: n - have });
      await p.V("refresh");
    }
    const ready = await until(async () => { const v = await obj(); return re.test(v.text) && v.at && nearCaldus(v) ? v : false; }, { timeout: 15000, every: 250 });
    assert.ok(ready, `with ${n} ${def} in the bag the marker points at Caldus`);
    await talkAtMarker(ready);
  }
  assert.ok(await until(async () => (await p.character()).quests.q_last_rites?.done, { timeout: 20000, every: 300 }), "Last Rites done");
  await expect(/Lay the road's dead to rest/, "Last Rites done: back on the main road");

  // ---- a fall on the ash road: never having rested at Caldus's camp, the player wakes in Hearthfen, five lands
  // away. The hunt's marker still leads back, door by door, to the land the skeletons walk in
  // (the realm's own story helper wrote Chapter I into the save, so this world opens the doors that story opened)
  for (const f of ["gate", "causeway"]) await flag(f);
  for (let k = 0; k < 40 && (await p.state()).mode !== "dead"; k++) { await p.V("takeBlow", 400, "skeleton"); await p.frames(3); }
  assert.equal((await p.state()).mode, "dead", "the player falls");
  assert.ok(await until(async () => { if ((await p.state()).mode === "dead") await p.V("press", "wake"); return (await p.state()).mode === "play"; }, { timeout: 30000, every: 500 }), "the player wakes");
  const woke = (await p.state()).zone;
  assert.notEqual(woke, "waste", "woken away from the Wasteland");
  const hops = [];
  for (let hop = 0; hop < 8 && (await p.state()).zone !== "waste"; hop++) {
    const z = (await p.state()).zone;
    const o = await until(async () => { const v = await obj(); return /Lay the road/.test(v.text) && v.at ? v : false; }, { timeout: 15000, every: 250 });
    assert.ok(o, `in ${z} the hunt still has a marker (it reads "${line(await obj())}")`);
    const door = PORTALS.find((d) => d.from === z && Math.hypot(ZONES[z].ox + d.x - o.at.x, d.z - o.at.z) < 1);
    assert.ok(door, `in ${z} the marker stands on a door`);
    // stand just short of the door: inside an edge door's ring the player walks through on their own,
    // and a second, scripted crossing would race that one
    const l = Math.hypot(door.x, door.z) || 1, back = (door.r ?? 3) + 2;
    assert.ok((await p.teleport(z, door.x - (door.x / l) * back, door.z - (door.z / l) * back)).ok, `at ${door.id} before travelling`);
    const r = await p.V("travel", door.id);
    assert.ok(r?.open, `${door.id} is open (${r?.shut})`);
    assert.ok(await until(async () => (await p.state()).zone === door.to, { timeout: 30000, every: 300 }), `through ${door.id}`);
    await p.frames(30); // the arrival settles before the next door
    hops.push(door.id);
  }
  assert.equal((await p.state()).zone, "waste", "back in the Wasteland by the marker");
  log(`woke in ${woke}, followed the marker back:`, hops.join(" → "));
  await hunt("skeleton", 6, /Lay the road/);
  await expect(/Silence the towers/, "six skeletons down");
  await hunt("necromancer", 2, /Silence the towers/);
  const gate = await expect(/Open the bone gate/, "towers silent");
  assert.ok(gate.at, "the bone gate step has a marker");
  await flag("citadel_gate");
  const enter = await expect(/Enter the Dead Citadel/, "gate open");
  assert.ok(enter.at, "the Citadel step has a marker");
  await p.teleport("citadel", 0, 10);
  const king = await expect(/Defeat the Grave King/, "inside the Citadel");
  assert.ok(king.at, "the Grave King step has a marker");

  // ---- after the king: the objective never goes blank. The king falls by the realm's own boss calls (his fight has
  // its own tests); the chapter's ending shows and is closed with "Keep exploring"
  await p.teleport("citadel", king.at.x - ZONES.citadel.ox, king.at.z - 4);
  let blow = null;
  for (let k = 0; k < 400 && !blow?.dead; k++) {
    blow = await p.rpc("vm_boss_hit", { ...HIT, p_boss: "grave_king" });
    await new Promise((ok) => setTimeout(ok, 265));
  }
  assert.ok(blow?.dead, "the Grave King falls");
  assert.ok(await until(async () => (await p.clearModals()) === "end", { timeout: 30000, every: 250 }), "the chapter's ending shows");
  await until(async () => (await p.clearModals()) === "play", { timeout: 10000, every: 250 });
  // Caldus's other side work is still open: he is who to see
  await expect(/Speak to Brother Caldus/, "the king is dust, side work left");
  // with the side work done, the one thing left is the boss no quest names
  await stack.dev("story", { char: p.char, done: QUESTS.filter((q) => q.chapter === 2).map((q) => q.id) });
  await p.V("refresh");
  const bram = await expect(/Face Bram/, "nothing left but Bram");
  assert.match(bram.sub, /Giant Forest.*Not needed for the road/);
  assert.ok(bram.at, "Bram's way is marked");
  const shot = async (name) => { if (process.env.CH2_SHOTS) { await p.frames(40); await p.page.screenshot({ path: `${process.env.CH2_SHOTS}/${name}.png` }); } };
  await shot("after-road-bram");
  await flag("bram");
  // then each other boss no quest names, in the game's own order, each with a marked way
  const rest = OPTIONAL_BOSSES.filter((id) => id !== "bram").map((id) => BOSSES[id]);
  for (const b of rest) {
    const name = b.name.split(",")[0];
    const o = await expect(new RegExp(`^Face ${name} \\|`), `${seen.at(-1).slice(5)} down`);
    assert.ok(o.at && /Not needed for the road/.test(o.sub), `${name}'s way is marked as optional`);
    await flag(b.flag);
  }
  // and with every one of them down, the chapter says it is done (no marker: there is nowhere to go)
  const end = await expect(/The Grave King is dust/, "every boss down");
  assert.equal(end.at, null);
  const shown = await until(async () => /The Grave King is dust/.test(await p.page.evaluate(() => document.querySelector(".vm-tracker")?.textContent ?? "")), { timeout: 15000, every: 250 });
  assert.ok(shown, "the HUD tracker shows it");
  await shot("after-road-done");
  const errors = p.errors.filter((e) => !/favicon|Failed to load resource/.test(e));
  assert.deepEqual(errors, [], "no page errors during the play-through");
  assert.deepEqual(seen, ["Defeat Finlay", "Speak to Brother Caldus", "Speak to Brother Caldus", "Lay the road's dead to rest", "Put down the shambling dead", "Bring Caldus tallow", "Bring Caldus grave dust", "Lay the road's dead to rest", "Silence the towers", "Open the bone gate", "Enter the Dead Citadel", "Defeat the Grave King", "Speak to Brother Caldus", "Face Bram", ...rest.map((b) => `Face ${b.name.split(",")[0]}`), "The Grave King is dust"]);
  log("PASS", seen.length, "beats:", seen.join(" → "));
} catch (e) {
  failed = true;
  console.error("CH2 FAIL", e.message);
} finally {
  await browser.close().catch(() => {});
  await stack.stop();
}
process.exit(failed ? 1 : 0);
