// The first twenty minutes, played on the local realm by a real client (systems/starter.ts).
// A new character speaks to Tanic, makes a knife, and is then led through Sera's wolves, a Stone Pick,
// Mara's copper and a Copper Sword before the objective points at Cookie's Castle. Talking, fighting and
// quest steps are the game's own; materials are handed over by the local server's test helper instead of
// being gathered, and crafts go through the realm's vm_craft as the bag's Craft button does.
//   npm run mp:build && node scripts/starter-flow.mjs
import assert from "node:assert/strict";
import { launch, newPlayer, startStack, until as untilRaw } from "./mp/driver.mjs";
import { ZONES } from "../src/game/data/zones.ts";

const log = (...a) => console.error("STARTER", ...a);
/** The value once it is truthy, or false when the time is up. */
const until = async (fn, o) => { const r = await untilRaw(fn, o); return r.ok ? r.value : false; };
const stack = await startStack();
const browser = await launch();
let failed = false;
try {
  const session = { browser, stack, players: [], renderEvery: 30, size: [844, 390] };
  const p = await newPlayer(session, "Newcomer");
  const seen = [];
  const obj = () => p.V("objective");
  /** Waits until the objective line matches, and returns it. */
  async function expect(re, what) {
    let last;
    const ok = await until(async () => { last = await obj(); return re.test(last.text + " | " + last.sub); }, { timeout: 45000, every: 250 });
    assert.ok(ok, `${what}: objective is "${last?.text} | ${last?.sub}", wanted ${re}`);
    seen.push(last.text);
    log(what, "→", last.text, "|", last.sub, "· level", last.level);
    return last;
  }
  /** Stands by the objective's marker and talks until the talk ends. */
  async function talkAtMarker(o) {
    assert.ok(o.at, `"${o.text}" has a marker to walk to`);
    await p.teleport("over", o.at.x - ZONES.over.ox + 1.1, o.at.z);
    const opened = await until(async () => { await p.V("interact"); return (await p.state()).mode === "talk"; }, { timeout: 20000, every: 400 });
    assert.ok(opened, `a talk opened at "${o.text}"`);
    await until(async () => { if ((await p.state()).mode !== "talk") return true; await p.V("press", "talk"); return false; }, { timeout: 30000, every: 150 });
  }
  const give = async (def, n) => { await stack.dev("give", { char: p.char, def, n }); await p.V("refresh"); };
  const craft = async (recipe, station) => { await p.V("beat"); await p.rpc("vm_craft", { p_recipe: recipe, p_station: station }); await p.V("refresh"); };
  const has = async (def) => (await p.character()).items.some((i) => i.def === def);

  // ---- The Bell Rang, as shipped
  await talkAtMarker(await expect(/Speak to Tanic/, "wake in Hearthfen"));
  await expect(/edge|flint|Stone Knife/i, "Tanic sets the first task");
  await give("mat_flint", 2);
  await give("mat_wood", 1);
  await craft("recipe_stone_knife", "hand");
  await talkAtMarker(await expect(/Show Tanic your knife/, "knife made"));

  // ---- the starter flow: not the castle yet
  const sera = await expect(/Speak to Sera/, "after the bell");
  assert.match(sera.sub, /first real fight/);
  await talkAtMarker(sera);
  await expect(/Thin the wolves/, "Sera's work taken");
  for (let n = 1; n <= 5; n++) {
    // the objective marks a living wolf; fight it there
    const hunt = await until(async () => { const o = await obj(); return /Thin the wolves/.test(o.text) && o.at ? o : false; }, { timeout: 90000, every: 500 });
    assert.ok(hunt, `wolf ${n}: the objective marks a living wolf`);
    await p.teleport("over", hunt.at.x - ZONES.over.ox + 1.5, hunt.at.z);
    const felled = await until(async () => { const h = await p.V("hitMob", "wolf", 40); return h && !h.alive; }, { timeout: 30000, every: 300 });
    assert.ok(felled, `wolf ${n} felled`);
    // a felled wolf counts once it is dressed, and the objective says so and marks the carcass
    const dress = await until(async () => { const o = await obj(); return /Dress the wolf/.test(o.text) && o.at ? o : false; }, { timeout: 20000, every: 250 });
    assert.ok(dress, `wolf ${n}: the objective asks for the carcass to be dressed (it reads "${(await obj()).text}")`);
    assert.match(dress.sub, /counts once it is dressed/);
    await p.V("teleport", dress.at.x + 0.9, dress.at.z, "over");
    await p.V("aim", dress.at.x, dress.at.z);
    await p.frames(4);
    await p.V("interact");
    const counted = await until(async () => new RegExp(`${n}/5`).test((await obj()).sub) || /Tell Sera/.test((await obj()).text), { timeout: 40000, every: 300 });
    assert.ok(counted, `wolf ${n} counted after dressing (objective "${(await obj()).text} | ${(await obj()).sub}")`);
    log("wolf", n, "dressed →", (await obj()).sub);
  }
  await talkAtMarker(await expect(/Tell Sera/, "five wolves down"));

  const pick = await expect(/Gather for a Stone Pick/, "wolves done");
  assert.match(pick.sub, /Flint 0\/3 · Wood 0\/2 · Fibre 0\/1/);
  assert.ok(pick.at, "the marker points at the nearest missing material");
  await give("mat_flint", 3);
  await give("mat_wood", 2);
  await give("mat_fibre", 1);
  const bench = await expect(/Make a Stone Pick/, "materials in the bag");
  assert.match(bench.sub, /Workbench/);
  await p.teleport("over", bench.at.x - ZONES.over.ox + 0.8, bench.at.z);
  await craft("recipe_stone_pick", "bench");
  assert.ok(await has("wpn_stone_pick"), "the realm made the pick at the bench the marker led to");

  await talkAtMarker(await expect(/Speak to Mara/, "pick made"));
  await expect(/Bring Mara four copper/, "Mara's errand taken");
  await give("mat_copper", 4);
  // with four in the bag the marker moves from the copper veins to Mara
  const paid = await until(async () => { const o = await obj(); return /4\/4/.test(o.sub) ? o : false; }, { timeout: 20000, every: 250 });
  assert.ok(paid, `the objective counts the copper (it reads "${(await obj()).sub}")`);
  await talkAtMarker(paid);

  const sword = await expect(/Gather for a Copper Sword/, "Mara paid");
  assert.ok(sword.level >= 3, "level 3 by now, as the forge asks");
  await give("mat_copper", 5);
  await give("mat_wood", 1);
  await give("mat_flint", 1);
  const forge = await expect(/Make a Copper Sword/, "sword materials in the bag");
  assert.match(forge.sub, /Mara's Forge/);
  await p.teleport("over", forge.at.x - ZONES.over.ox + 0.8, forge.at.z);
  await craft("recipe_copper_sword", "forge");
  assert.ok(await has("wpn_copper_sword"), "the realm forged the sword at the forge the marker led to");

  // ---- armed: now the castle
  await expect(/Find Cookie's Castle/, "armed");
  assert.deepEqual(seen, ["Speak to Tanic", seen[1], "Show Tanic your knife", "Speak to Sera", "Thin the wolves", "Tell Sera", "Gather for a Stone Pick",
    "Make a Stone Pick", "Speak to Mara", "Bring Mara four copper", "Gather for a Copper Sword", "Make a Copper Sword", "Find Cookie's Castle"]);
  const errors = p.errors.filter((e) => !/favicon|Failed to load resource/.test(e));
  assert.deepEqual(errors, [], "no page errors during the play-through");
  log("PASS", seen.length, "beats in order");
} catch (e) {
  failed = true;
  console.error("STARTER FAIL", e.message);
} finally {
  await browser.close().catch(() => {});
  await stack.stop();
}
process.exit(failed ? 1 : 0);
