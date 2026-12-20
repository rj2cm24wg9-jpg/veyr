import assert from "node:assert/strict";
import test from "node:test";
import { resolveWakeTarget } from "../src/game/data/death.ts";
import { tryCraft, countOf, uidMinter, packLoad, LOAD_LIMIT } from "../src/game/rules.ts";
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
  const bag = Object.entries(s.bag).filter(([, n]) => n > 0).map(([def, count], i) => ({ uid: "i" + i, def, count, equipped: false }));
  const result = tryCraft(bag, r.id, station, uidMinter(() => bag), levelOf(xp));
  if (!result.ok) throw Error(result.reason);
  for (const { id, n } of r.inputs) move(s, r.id, id, -n);
  move(s, r.id, r.out, r.n ?? 1);
  for (const [id, n] of Object.entries(s.bag)) assert.equal(countOf(result.items, id), n, r.id + " " + id);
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

test("P04 and E03: tier-zero loose stone cannot substitute for an equipped seam strike", () => {
  assert.ok(capacity("mat_stone") > 0);
  assert.equal(seamDamage("stone", 0), 0);
  const w = run(fresh(), 2);
  assert.throws(() => mine(w, "stone", "wpn_stone_knife", "over", 1), /tool/);
  assert.equal(ORES.stone.hits, 3);
  assert.equal(ORES.copper.hits, 4);
  assert.equal(seamDamage("iron", ITEMS.wpn_copper_pick.tier), 0);
  assert.ok(recipe("iron_pick").inputs.some(x => x.id === "mat_iron" && x.n === 3));
  assert.equal(PORTALS.find(p => p.id === "over_kingdom").flag, "gate");
  assert.equal(PORTALS.find(p => p.id === "kingdom_mine").to, "mine");
  assert.equal(PORTALS.find(p => p.id === "mine_kingdom").to, "kingdom");
  assert.equal(advance(w, "ordinary").bag.mat_copper, 1);
});

test("E04: enforce station and earned level gates even with all materials present", () => {
  for (const [step, name, stationId, level] of [
    ["ordinary", "copper_pick", "hf_forge", 2],
    ["refine", "steel", "hv_smith", 6],
    ["upgrade", "steel_dagger", "hv_smith", 7],
  ]) {
    const w = run(fresh(), route.indexOf(step));
    const r = recipe(name);
    assert.equal(STATIONS.find(s => s.id === stationId).kind, r.station);
    assert.equal(tryCraft([], r.id, "hand", () => "unused", level).reason, "station");
    const before = structuredClone(w);
    assert.throws(() => advance(w, step, { ...observed, xp: LEVEL_XP[level - 1] - 1 }), /level/);
    assert.deepEqual(w, before);
    assert.deepEqual(run(advance(w, step, { ...observed, xp: LEVEL_XP[level - 1] })).history, route);
  }
});

test("E04: split discovery scans do not combine and discovery alone cannot fund a batch", () => {
  const book = {}, entry = { key: "recipe_steel", needs: recipe("steel").inputs.map(i => i.id) };
  for (const only of entry.needs) assert.deepEqual(learn(book, [entry], id => id === only), []);
  assert.deepEqual(learn(book, [entry], () => true), ["recipe_steel"]);
  assert.ok(known(JSON.parse(JSON.stringify(book)), entry));
  const w = run(fresh(), 4);
  move(w, "other use", "mat_iron", -2);
  const before = structuredClone(w);
  assert.throws(() => advance(w, "refine"), /materials/);
  assert.deepEqual(w, before); // no partial first ingot in the checkpoint model
  move(w, "recover one iron", "mat_iron", 1);
  assert.deepEqual(run(w).history, route);
});

test("conserve every prefix balance and distinguish ore, tool consumption and a quest reserve", () => {
  const w = run();
  const balance = {};
  for (const { id, n } of w.ledger) {
    balance[id] = (balance[id] ?? 0) + n;
    assert.ok(balance[id] >= 0, id);
  }
  assert.deepEqual(balance, w.bag);
  assert.deepEqual(Object.fromEntries(Object.entries(balance).filter(([, n]) => n)), {
    wpn_stone_knife: 1, mat_stone: 5, mat_copper: 1, wpn_copper_pick: 1,
    mat_coal: 6, mat_iron: 1, coin_crown: 70, wpn_steel_dagger: 1,
  });
  assert.equal(w.bag.wpn_stone_pick, 0);
  assert.equal(w.bag.mat_steel, 0);
  assert.equal(w.ledger.find(e => e.source === "Mara reserve").n, -4);
  assert.equal(new Set(w.deposits).size, 5);
  assert.equal(w.ledger.filter(e => e.source.startsWith("seam_mine_coal") && e.id === "mat_coal").length, 1);
});

test("B03: initial wood falls short, illegal roof and missing claim cannot advance the save", () => {
  const w = run(fresh(), 6);
  const wood = pieces.flatMap(([kind]) => price(kind)).filter(x => x.id === "mat_wood").reduce((n, x) => n + x.n, 0);
  assert.equal(wood, 23);
  assert.equal(wood - (capacity("mat_wood") - 5), 13);
  assert.match(placementIssue(w.plot, { kind: "roof", i: 0, j: 0, turn: 0 }), /wall/);
  assert.throws(() => advance(w, "shelter", { ...observed, claim: false }), /claim/);
  const built = advance(w, "shelter");
  assert.equal(built.plot.pieces.length, 7);
  assert.deepEqual(run(built).plot, built.plot);
});

test("P05: hunger depletes before return without meals, and combat spends the buffer faster", () => {
  assert.equal(drainHunger(HUNGER_START, 32 * 60), 0);
  assert.equal(drainHunger(HUNGER_START, 20 * 60, true), 0);
  const w = run();
  assert.equal(w.hunger, 31.5);
  assert.equal(w.bag.cons_roast, 0);
  assert.equal(w.ledger.filter(x => x.source === "meal").length, 3);
  assert.equal(drainHunger(w.hunger, 7 * 60), 14);
});

const reload = state => JSON.parse(JSON.stringify(state));
function fall(s, life, diedZone) {
  if (life !== s.life) return s;
  const wake = resolveWakeTarget({ diedZone, flagsEntered: false, flagsCookie: false,
    flagsShrine: false, respawnShrine: false, lastShrine: null, hasZone: () => true, zoneUnloadSolo: true });
  return { ...s, deaths: s.deaths + 1, life: life + 1, wake };
}

test("P04: a fall at every checkpoint retains progress and an old life cannot die twice", () => {
  const expected = run();
  for (let i = 1; i < route.length; i++) {
    const w = run(fresh(), i);
    const awake = reload(fall(w, 1, i === 4 ? "mine" : "over"));
    if (i === 4) assert.equal(awake.wake.zone, "kingdom");
    assert.equal(fall(awake, 1, "over"), awake);
    assert.equal(awake.deaths, 1);
    assert.deepEqual(run(awake).ledger, expected.ledger);
    assert.deepEqual(run(awake).plot, expected.plot);
  }
});

test("P05/E04/B03: disconnect before or after each receipt, replay twice and resume", () => {
  const expected = run();
  for (const [i, step] of route.entries()) {
    const previous = run(fresh(), i);
    const offline = reload({ ...previous, connected: false });
    assert.throws(() => advance(offline, step), /offline/);
    const committed = advance({ ...offline, connected: true }, step);
    const rejoined = reload(committed);
    assert.equal(advance(advance(rejoined, step), step), rejoined);
    assert.throws(() => advance(rejoined, step, observed, "different"), /order/);
    assert.throws(() => advance(rejoined, route[(i + 1) % route.length], observed, "run-" + step), /key reuse/);
    const final = run(rejoined);
    assert.deepEqual(final, expected);
    assert.equal(advance(final, step), final);
  }
});

test("E04 funded replay: spare ingredients cannot pay for a duplicate refining receipt", () => {
  const w = run(fresh(), 4);
  move(w, "extra fixture stock", "mat_iron", 3);
  const committed = reload(advance(w, "refine"));
  const retried = advance(committed, "refine");
  assert.equal(retried.bag.mat_iron, 4);
  assert.equal(retried.bag.mat_steel, 2);
  assert.equal(retried.bag.mat_coal, 6);
});

test("P04: the nominal shelter haul just fits, while holding Mara's copper requires staging", () => {
  const before = run(fresh(), 6);
  const load = bag => packLoad(Object.entries(bag).map(([def, count]) => ({ def, count })));
  assert.equal(load(before.bag), 17);
  const wood = 23;
  assert.equal(load(before.bag) + wood, LOAD_LIMIT);
  const carried = { ...before.bag, mat_copper: before.bag.mat_copper + 4 };
  assert.equal(load(carried) + wood - LOAD_LIMIT, 4);
  // Stage the first ten wood, build floor, doorway and a wall before the next haul.
  const staged = structuredClone(before);
  staged.bag = carried;
  move(staged, "first trip", "mat_wood", 10);
  assert.ok(load(staged.bag) <= LOAD_LIMIT);
  for (const [kind] of pieces.slice(0, 3)) {
    for (const { id, n } of price(kind)) move(staged, kind, id, -n);
  }
  move(staged, "second trip", "mat_wood", 13);
  assert.ok(load(staged.bag) <= LOAD_LIMIT);
});

test("E03/E04: cellar coal can fund steel, so a dagger alone cannot certify discovery", () => {
  const hidden = run(fresh(), 4);
  const coal = hidden.ledger.find(e => e.source.startsWith("seam_mine_coal") && e.id === "mat_coal");
  assert.equal(coal.n, 3);
  const cellar = VEINS.find(v => v.id === "v_king_cellar");
  const only = fresh();
  for (const [id, n] of cellar.loot) move(only, cellar.id, id, n);
  craft(only, "steel", "blacksmith", 1200);
  craft(only, "steel", "blacksmith", 1200);
  assert.equal(only.bag.mat_steel, 2);
  assert.deepEqual(only.deposits, []);
  assert.throws(() => advance(run(fresh(), 3), "hidden", { ...observed, revealedCoal: false }), /revealedCoal/);
});

test("P05: one meal receipt survives reload with two more servings available", () => {
  const fed = reload(run(fresh(), 3));
  assert.equal(fed.bag.cons_roast, 2);
  const again = advance(fed, "ordinary");
  assert.equal(again.bag.cons_roast, 2);
  assert.equal(again.hunger, 63);
  assert.equal(again.ledger.filter(e => e.source === "meal").length, 1);
});
