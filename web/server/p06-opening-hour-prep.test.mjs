import assert from "node:assert/strict";
import test from "node:test";
import { ITEMS, RECIPES } from "../src/game/data/items.ts";
import { MOB_LOOT, NODE_DEFS } from "../src/game/data/world.ts";
import { ORES, SEAMS, VEINS, seamDamage, seamDrops } from "../src/game/data/mining.ts";
import { LEVEL_XP, levelOf } from "../src/game/data/progression.ts";
import { PORTALS, STATIONS } from "../src/game/data/zones.ts";
import { QUESTS } from "../src/game/data/quests.ts";
import { learn, known } from "../src/game/systems/recipe-book.ts";
import { emptyHomestead, placementIssue, price } from "../src/game/systems/homestead.ts";
import { HUNGER_START, drainHunger, planEat } from "../src/game/systems/hunger.ts";

// Proposed minutes, including navigation and learning. No measured playtime is implied.
const minutes = { spawn: 3, gather: 9, ordinary: 6, hidden: 9, refine: 6, upgrade: 5, shelter: 10, return: 5 };
const route = Object.keys(minutes);
function schedule(times, recovery = 0) {
  let elapsed = 0;
  const checkpoints = route.map(step => {
    const duration = times[step];
    assert.ok(Number.isFinite(duration) && duration > 0, step);
    return elapsed += duration;
  });
  assert.ok(Number.isFinite(recovery) && recovery >= 0);
  return { checkpoints, slack: 60 - elapsed - recovery };
}

test("the proposed route reserves seven minutes and reports overruns without dropping a step", () => {
  assert.deepEqual(schedule(minutes), { checkpoints: [3, 12, 18, 27, 33, 38, 48, 53], slack: 7 });
  assert.equal(schedule(minutes, 7).slack, 0);
  assert.equal(schedule({ ...minutes, hidden: 17 }).slack, -1);
  assert.throws(() => schedule({ ...minutes, refine: 0 }), /refine/);
});

// Conditional solo trace. Each evidence flag stands for a future observation, never a grant.
const gates = {
  spawn: ["safeSpawn", "freshIdentity"],
  gather: ["nodeReach", "bench", "hunt", "cook"],
  ordinary: ["equippedPick", "ordinaryFace", "forge"],
  hidden: ["gate", "cellar", "revealedCoal", "safeExit"],
  refine: ["smithy", "learned"],
  upgrade: ["smithy", "learned"],
  shelter: ["woodRenewed", "claim", "clearance", "doorPassable"],
  return: ["outAndBack", "sameSave", "shelterRestored"],
};
const evidence = Object.fromEntries(route.flatMap(k => gates[k]).map(k => [k, true]));
const observed = { ...evidence, xp: 1700 }; // Hypothetical upper bound, never assigned to a character.
const recipe = id => RECIPES.find(r => r.id === "recipe_" + id);
const capacity = id => NODE_DEFS.filter(n => n.zone === "over" && n.item === id && !n.tier && !n.seal)
  .reduce((sum, n) => sum + n.max, 0);
const fresh = () => ({
  history: [], bag: {}, ledger: [], book: {}, plot: emptyHomestead(), receipts: {},
  life: 1, deaths: 0, connected: true, hunger: HUNGER_START, deposits: [],
});

function move(s, source, id, n) {
  assert.ok(Number.isInteger(n) && n !== 0);
  const balance = (s.bag[id] ?? 0) + n;
  if (balance < 0) throw Error("short " + id);
  s.bag[id] = balance;
  s.ledger.push({ source, id, n });
}

function craft(s, name, station, xp) {
  const r = recipe(name);
  assert.equal(station, r.station);
  if (levelOf(xp) < (r.level ?? 1)) throw Error("level " + r.level);
  const entry = { key: r.id, needs: r.inputs.map(x => x.id) };
  learn(s.book, [entry], id => s.bag[id] > 0);
  if (!known(s.book, entry)) throw Error("undiscovered");
  for (const { id, n } of r.inputs) move(s, r.id, id, -n);
  move(s, r.id, r.out, r.n ?? 1);
}

function mine(s, ore, tool, zone, count) {
  const pick = ITEMS[tool];
  if (!s.bag[tool] || !pick.moveset.includes("pick") || !seamDamage(ore, pick.tier)) throw Error("tool");
  const targets = SEAMS.filter(n => n.zone === zone && n.ore === ore && !s.deposits.includes(n.id));
  if (targets.length < count) throw Error("depleted");
  for (const node of targets.slice(0, count)) {
    for (const [id, n] of seamDrops(ore, pick.tier)) move(s, node.id, id, n);
    s.deposits.push(node.id);
  }
}

// One doorway, three walls and a supported roof. Grid only, no claim or terrain simulation.
const pieces = [
  ["floor", 0, 0, 0], ["doorway", 0, 0, 0], ["wall", 1, 0, 1],
  ["wall", 0, 1, 2], ["wall", 0, 0, 3], ["roof", 0, 0, 0], ["bed", 0, 0, 0],
];
function build(s) {
  for (const [kind, i, j, turn] of pieces) {
    const piece = { kind, i, j, turn };
    assert.equal(placementIssue(s.plot, piece, id => s.bag[id] ?? 0), null);
    for (const { id, n } of price(kind)) move(s, kind, id, -n);
    s.plot.pieces.push(piece);
  }
}

function action(s, step, xp) {
  if (step === "gather") {
    for (const [id, n] of [["mat_flint", 5], ["mat_wood", 5], ["mat_fibre", 3]]) {
      assert.ok(capacity(id) >= n);
      move(s, "hand", id, n);
    }
    craft(s, "stone_knife", "hand", xp);
    craft(s, "stone_pick", "bench", xp);
    for (const animal of ["wolf", "rabbit", "rabbit", "rabbit"]) {
      for (const [id, n, chance] of MOB_LOOT[animal]) if (chance === 1) move(s, animal, id, n);
    }
    for (let batch = 0; batch < 3; batch++) craft(s, "roast", "cook", xp);
  }
  if (step === "ordinary") {
    mine(s, "stone", "wpn_stone_pick", "over", 1);
    mine(s, "copper", "wpn_stone_pick", "over", 3);
    craft(s, "copper_pick", "forge", xp);
    const handIn = QUESTS.find(q => q.id === "q_mara").steps.find(x => x.k === "give");
    move(s, "Mara reserve", handIn.item, -handIn.n);
  }
  if (step === "hidden") {
    // A named mine seam is a yield proxy only. Keep its payout separate from cellar loot.
    mine(s, "coal", "wpn_copper_pick", "mine", 1);
    const wall = VEINS.find(v => v.id === "v_king_cellar");
    assert.ok(ITEMS.wpn_copper_pick.tier >= wall.tier);
    for (const [id, n] of wall.loot) move(s, wall.id, id, n);
  }
  if (step === "refine") {
    craft(s, "steel", "blacksmith", xp);
    craft(s, "steel", "blacksmith", xp);
  }
  if (step === "upgrade") craft(s, "steel_dagger", "blacksmith", xp);
  if (step === "shelter") {
    const remaining = capacity("mat_wood") - 5;
    move(s, "remaining wood", "mat_wood", remaining);
    move(s, "regrown wood", "mat_wood", 13);
    build(s);
  }
  if (step === "return") {
    assert.equal(s.plot.pieces.length, pieces.length);
    assert.equal(s.bag.wpn_steel_dagger, 1);
  }
  s.hunger = drainHunger(s.hunger, minutes[step] * 60);
  assert.ok(s.hunger > 0);
  if (["ordinary", "refine", "shelter"].includes(step)) {
    const meal = planEat("cons_roast", s.hunger, false, true);
    assert.ok(meal.ok);
    move(s, "meal", "cons_roast", -1);
    s.hunger = meal.hunger;
  }
}

// Receipt belongs to this character/world fixture. Duplicate evidence returns current state,
// even if stock would fund a second craft. Commit the candidate only after all debits succeed.
function advance(current, step, proof = observed, key = "run-" + step) {
  if (!current.connected) throw Error("offline");
  if (Object.hasOwn(current.receipts, key)) {
    if (current.receipts[key] !== step) throw Error("key reuse");
    return current;
  }
  if (!step || route[current.history.length] !== step) throw Error("order");
  for (const g of gates[step]) if (proof[g] !== true) throw Error(g);
  const s = structuredClone(current);
  action(s, step, proof.xp);
  s.history.push(step);
  s.receipts[key] = step;
  return s;
}
const run = (s = fresh(), end = route.length) => route.slice(s.history.length, end).reduce((w, k) => advance(w, k), s);

test("every checkpoint refuses every skip and resumes when its missing evidence arrives", () => {
  for (const [i, step] of route.entries()) {
    const w = run(fresh(), i);
    for (const other of route) if (step !== other) assert.throws(() => advance(w, other, observed, "new"), /order/);
    for (const g of gates[step]) {
      assert.throws(() => advance(w, step, { ...observed, [g]: false }), new RegExp(g));
      assert.deepEqual(run(w).history, route);
    }
  }
});
