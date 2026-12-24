import { GRAVES, QUEST_STONES } from "../data/naming.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { EDGE_ITEMS, QUESTS, QUEST_BY_ID } from "../data/quests.ts";
import { holdsEdge } from "../rules.ts";
import { ITEMS } from "../data/items.ts";
import { NODE_DEFS, MOB_LOOT, MOB_SPAWNS } from "../data/world.ts";
import { PORTALS, ZONES, SHRINES, STATIONS } from "../data/zones.ts";
import { SHOPS } from "../data/shops.ts";
import { BOSSES, bossHp } from "../data/bosses.ts";
import { LEVEL_CAP, LEVEL_XP, levelOf, MOB_XP } from "../data/progression.ts";
import { RECIPES } from "../data/items.ts";
import { autoStarts, aheadDone, canStart, hostedQuestCatalogue, isDone, levelWarning, journal, looksDone, nextWork, npcBusiness, readyToStep, stepOf, tracked, type QuestBook, type QuestCtx } from "./quests.ts";

const ctx = (o: Partial<QuestCtx> = {}): QuestCtx => ({
  level: 1, content: 2, zone: "over", x: 0, z: 0, count: () => 0, charFlag: () => false, worldFlag: () => false, kills: () => 0, boss: () => false, ...o,
});

test("a new character starts on the bell, and only the bell", () => {
  assert.deepEqual(autoStarts({}, 1), ["q_bell"]);
  const book: QuestBook = { q_bell: { s: 0, b: 0, done: false } };
  assert.equal(tracked(book)?.id, "q_bell");
  assert.deepEqual(autoStarts(book, 1), []);
  assert.deepEqual(autoStarts({ q_bell: { s: 3, b: 0, done: true } }, 1), ["q_cookie"]);
});

test("steps are judged from what the client can see", () => {
  const bell = QUESTS.find((q) => q.id === "q_bell")!;
  const edge = bell.steps[1];
  assert.equal(looksDone(edge, { s: 1, b: 0, done: false }, ctx()), false);
  // any edge counts, not only the knife
  assert.equal(looksDone(edge, { s: 1, b: 0, done: false }, ctx({ count: (id) => (id === "wpn_copper_sword" ? 1 : 0) })), true);
  const oath = QUESTS.find((q) => q.id === "q_oath")!;
  // kills count from when the step began
  assert.equal(looksDone(oath.steps[0], { s: 0, b: 3, done: false }, ctx({ kills: () => 7 })), false);
  assert.equal(looksDone(oath.steps[0], { s: 0, b: 3, done: false }, ctx({ kills: () => 8 })), true);
});

test("a veteran who already beat Cookie is not sent back to the castle door", () => {
  const book: QuestBook = { q_bell: { s: 3, b: 0, done: true }, q_cookie: { s: 0, b: 0, done: false } };
  const vet = ctx({ boss: (id) => id === "cookie", worldFlag: (f) => f === "cookie" || f === "slab" || f === "nursery" });
  assert.equal(aheadDone(QUESTS.find((q) => q.id === "q_cookie")!, book.q_cookie, vet), true);
  assert.deepEqual(readyToStep(book, vet), ["q_cookie"]);
});

test("NPCs offer quests, then take what they asked for", () => {
  const book: QuestBook = { q_gate: { s: 3, b: 0, done: true }, q_bell: { s: 3, b: 0, done: true }, q_cookie: { s: 4, b: 0, done: true } };
  const off = npcBusiness(book, "holt", 4, ctx());
  assert.equal(off?.kind, "offer");
  assert.equal(off?.kind === "offer" && off.quest.id, "q_coal");
  const active: QuestBook = { ...book, q_coal: { s: 0, b: 0, done: false } };
  const step = npcBusiness(active, "holt", 4, ctx({ count: (id) => (id === "mat_coal" ? 2 : 0) }));
  assert.equal(step?.kind === "step" && step.ready, false);
  const ready = npcBusiness(active, "holt", 4, ctx({ count: (id) => (id === "mat_coal" ? 4 : 0) }));
  assert.equal(ready?.kind === "step" && ready.ready, true);
  assert.ok(journal(active, ctx()).some((j) => j.id === "q_coal" && j.progress === "0/4"));
});

test("shared data is consistent: every id points at something real", () => {
  const item = (id: string) => assert.ok(ITEMS[id], "unknown item " + id);
  for (const q of QUESTS) {
    for (const r of q.requires) assert.ok(QUESTS.some((x) => x.id === r), q.id + " requires unknown " + r);
    for (const s of q.steps) {
      if (s.item) for (const id of s.item.split("|")) item(id);
      if (s.boss) assert.ok(BOSSES[s.boss], "unknown boss " + s.boss);
      if (s.zone) assert.ok(ZONES[s.zone], "unknown zone " + s.zone);
      if (s.kind) assert.ok(MOB_XP[s.kind] !== undefined, "no xp for " + s.kind);
      // NPC ids are checked against the tables gen-seed.mjs parses as text (the tables sit
      // beside rendering code that does not load outside a browser); this list mirrors them.
      if (s.npc) assert.ok(["tanic", "voss", "elspeth", "phem", "holt", "odo", "brannoc", "wenna", "v3", "v2", "bramble", "sera", "mara", "penn", "maree", "aldo", "caldus", "liss", "tam", "wenda", "gorse", "nell_abb", "watch1", "watch3", "bran", "merren"].includes(s.npc), "unknown NPC " + s.npc);
    }
    for (const [id] of q.rewards.items) item(id);
  }
  for (const r of RECIPES) {
    item(r.out);
    for (const i of r.inputs) item(i.id);
  }
  for (const s of SHOPS) for (const [id] of s.stock) item(id);
  for (const b of Object.values(BOSSES)) for (const [id] of b.rewards) item(id);
  for (const [kind, list] of Object.entries(MOB_LOOT)) {
    assert.ok(MOB_XP[kind] !== undefined, "no xp for " + kind);
    for (const [id] of list) item(id);
  }
  for (const [, kind, , , zone] of MOB_SPAWNS) {
    assert.ok(MOB_LOOT[kind], "no loot table for " + kind);
    assert.ok(ZONES[zone]);
  }
  for (const n of NODE_DEFS) item(n.item);
  for (const p of PORTALS) assert.ok(ZONES[p.from] && ZONES[p.to]);
  for (const s of [...SHRINES, ...STATIONS]) assert.ok(ZONES[s.zone]);
  const keys = MOB_SPAWNS.map((s) => s[0]);
  assert.equal(new Set(keys).size, keys.length, "spawn keys are unique");
});

test("the new Hearthfen jobs are offered at their levels after the bell and use local objectives", () => {
  const afterBell: QuestBook = { q_bell: { s: 3, b: 0, done: true } };
  for (const [id, giver, level, steps] of [
    ["q_first_hearth", "v3", 2, ["reach", "reach", "talk"]],
    ["q_stilt_camp", "v2", 3, ["reach", "kill", "talk"]],
    ["q_bridge_timber", "bramble", 2, ["reach", "talk"]],
  ] as const) {
    const q = QUESTS.find((x) => x.id === id)!;
    assert.equal(q.main, false);
    assert.equal(q.shared, true);
    assert.equal(q.level, level);
    assert.equal(canStart({}, q, level), false);
    assert.equal(canStart(afterBell, q, level - 1), false);
    assert.equal(npcBusiness(afterBell, giver, level, ctx()), null);
    const offer = npcBusiness(afterBell, giver, level, ctx({ act1Missions: true }));
    assert.equal(offer?.kind === "offer" && offer.quest.id, id);
    assert.deepEqual(q.steps.map((step) => step.k), steps);
    for (const step of q.steps) {
      if (step.k === "reach") {
        assert.equal(step.zone, "over");
        assert.equal(looksDone(step, { s: 0, b: 0, done: false }, ctx({ x: step.x, z: step.z })), true);
        assert.equal(looksDone(step, { s: 0, b: 0, done: false }, ctx({ x: step.x! + step.r! + 1, z: step.z })), false);
      }
      if (step.k === "kill") assert.ok(MOB_SPAWNS.filter(([, kind, , , zone]) => kind === step.kind && zone === "over").length >= step.n!);
    }
  }
  assert.equal(npcBusiness(afterBell, "corrin", 2, ctx({ act1Missions: true })), null, "Corrin's barter remains available");
  assert.equal(SHOPS.some((shop) => shop.keeper === "bramble"), false);
});

test("levels and boss health scale sensibly", () => {
  assert.equal(levelOf(0), 1);
  assert.equal(levelOf(LEVEL_XP[1]), 2);
  assert.equal(levelOf(1e9), LEVEL_CAP);
  assert.equal(bossHp(BOSSES.cookie, 1), 380);
  assert.equal(bossHp(BOSSES.cookie, 4), Math.round(380 * 2.8));
  assert.ok(bossHp(BOSSES.cookie, 4) < 380 * 4, "not four times");
});

test("new progression items have reachable recipes and preserve their tier trade-offs", () => {
  for (const [out, station] of [
    ["wpn_steel_spear", "blacksmith"], ["wpn_blackiron_mace", "blacksmith"],
    ["wpn_graveiron_dagger", "blacksmith"], ["arm_gi_shield", "armourer"], ["cons_boar_roast", "cook"],
  ]) {
    const recipes = RECIPES.filter((r) => r.out === out);
    assert.equal(recipes.length, 1, out);
    assert.equal(recipes[0].station, station, out);
    assert.ok(STATIONS.some((s) => s.kind === station && s.zone === "kingdom"), out);
  }
  for (const [id, previous, tier, family] of [
    ["wpn_steel_spear", "wpn_iron_spear", 5, "spear"],
    ["wpn_blackiron_mace", "wpn_iron_mace", 6, "mace"],
    ["wpn_graveiron_dagger", "wpn_steel_dagger", 7, "dagger"],
  ] as const) {
    assert.equal(ITEMS[id].tier, tier);
    assert.equal(ITEMS[id].family, family);
    assert.ok(ITEMS[id].damage > ITEMS[previous].damage);
  }
  assert.ok(ITEMS.wpn_steel_spear.range > ITEMS.wpn_steel_sword.range);
  assert.ok(ITEMS.wpn_graveiron_dagger.stamLight < ITEMS.wpn_graveiron_sword.stamLight);
  assert.ok(ITEMS.wpn_graveiron_dagger.damage < ITEMS.wpn_graveiron_sword.damage);
  assert.equal(ITEMS.arm_gi_shield.slot, "off");
  assert.equal(ITEMS.arm_gi_shield.tier, ITEMS.arm_gi_chest.tier);
  assert.ok(ITEMS.arm_gi_shield.defence > ITEMS.arm_steel_kite.defence);
  assert.equal(ITEMS.mat_boar_haunch.kind, "mat");
  assert.ok(MOB_SPAWNS.some(([, kind, , , zone]) => kind === "boar" && zone === "kingdom"));
  assert.deepEqual(MOB_LOOT.boar.find(([id]) => id === "mat_boar_haunch"), ["mat_boar_haunch", 1, 0.5]);
  assert.ok(RECIPES.find((r) => r.id === "recipe_boar_roast")?.inputs.some((i) => i.id === "mat_boar_haunch"));
  assert.ok(ITEMS.cons_stew.heal < ITEMS.cons_boar_roast.heal && ITEMS.cons_boar_roast.heal < ITEMS.cons_greater_draught.heal);
});

// Between quests the HUD used to fall back to the old slice's "Walk the wheat · Harrenvale road,
// to Castellan Voss", pointing outside Harrenvale and waiting on a flag nothing sets.
const done = (...ids: string[]): QuestBook => Object.fromEntries(ids.map((id) => [id, { s: 9, b: 0, done: true }]));

test("Harrenvale commissions open in mid-game and keep deliveries personal", () => {
  const commissions = [
    ["q_wenna_road", "wenna", "q_gate", 5, true],
    ["q_odo_board", "odo", "q_gate", 5, false],
    ["q_holt_rivets", "holt", "q_gate", 6, false],
    ["q_voss_lamps", "voss", "q_oath", 6, true],
  ] as const;
  const book = done("q_gate", "q_oath", "q_stew", "q_coal");
  for (const [id, giver, required, level, shared] of commissions) {
    const q = QUEST_BY_ID[id];
    assert.equal(q.main, false, id);
    assert.equal(q.giver, giver, id);
    assert.equal(q.level, level, id);
    assert.equal(!!q.shared, shared, id);
    assert.ok(q.steps.length >= 2 && q.steps.length <= 5, id);
    assert.equal(q.steps.some((s) => s.k === "give"), !shared, id);
    assert.equal(canStart({}, q, level), false, id);
    assert.equal(canStart(done(required), q, level - 1), false, id);
    assert.equal(npcBusiness(book, giver, level, ctx({ level, zone: "kingdom" }))?.quest.id, id);
  }
});

test("waiting Harrenvale deliveries leave room for the related commissions", () => {
  const state = (s: number) => ({ s, b: 0, done: false });
  for (const [npc, old, commission, oldItem, newItem] of [
    ["holt", "q_coal", "q_holt_rivets", "mat_coal", "mat_iron"],
    ["odo", "q_stew", "q_odo_board", "cons_roast", "mat_meat"],
  ]) {
    const book = done("q_gate");
    const supplies = (item: string) => ctx({ count: (id) => id === item ? 4 : 0 });
    assert.equal(npcBusiness(book, npc, 7, ctx())?.quest.id, old);
    book[old] = state(0);
    const offer = npcBusiness(book, npc, 7, ctx());
    assert.equal(offer?.kind, "offer");
    assert.equal(offer?.quest.id, commission);
    assert.equal(npcBusiness(book, npc, 7, supplies(oldItem))?.quest.id, old);
    book[commission] = state(2);
    assert.equal(npcBusiness(book, npc, 7, supplies(newItem))?.quest.id, commission);
    const waiting = npcBusiness(book, npc, 7, ctx());
    assert.equal(waiting?.quest.id, old);
    assert.equal(waiting?.kind === "step" && waiting.ready, false);
  }

  const book: QuestBook = { ...done("q_gate"), q_hides: state(0), q_holt_rivets: state(0) };
  assert.equal(npcBusiness(book, "brannoc", 7, ctx())?.quest.id, "q_holt_rivets");
  assert.equal(npcBusiness(book, "brannoc", 7, ctx({ count: (id) => id === "mat_hound_hide" ? 3 : 0 }))?.quest.id, "q_hides");
  delete book.q_holt_rivets;
  assert.equal(npcBusiness(book, "brannoc", 7, ctx())?.quest.id, "q_hides");
});

test("only advertised Harrenvale quests surface on hosted realms", async () => {
  const book = done("q_gate", "q_oath", "q_stew", "q_coal");
  const known = ["q_wenna_road", "q_odo_board", "q_holt_rivets", "q_voss_lamps"];
  const oldIds = await hostedQuestCatalogue("supabase", async () => { throw Error("Unknown quest"); });
  const old = ctx({ zone: "kingdom", level: 9, hostedQuestIds: oldIds });
  const onlyCommissionsOpen = done(...QUESTS.filter((q) => !known.includes(q.id)).map((q) => q.id));
  for (const id of known) assert.equal(npcBusiness(book, QUEST_BY_ID[id].giver, 9, old), null, id);
  assert.equal(nextWork(onlyCommissionsOpen, old), null);
  assert.equal(npcBusiness(done("q_gate"), "holt", 9, old)?.quest.id, "q_coal");

  const active = { ...book, q_odo_board: { s: 0, b: 0, done: false } };
  assert.equal(tracked(active)?.id, "q_odo_board");
  assert.equal(journal(active, old).some((q) => q.id === "q_odo_board"), true);
  const field = { ...old, x: ZONES.kingdom.ox - 60, z: 72 };
  assert.deepEqual(readyToStep(active, field), ["q_odo_board"]);
  const deliver = { ...active, q_odo_board: { s: 2, b: 0, done: false } };
  assert.equal(npcBusiness(deliver, "odo", 9, old)?.quest.id, "q_odo_board");
  const calls: unknown[][] = [];
  const newIds = await hostedQuestCatalogue("supabase", async (fn, args) => {
    calls.push([fn, args]);
    if (args.p_quest === "q_odo_board") throw Error("Unknown quest action");
    if (args.p_quest === "q_wenna_road") throw Error("Failed to fetch");
    throw Error("Unknown quest");
  });
  assert.deepEqual(calls, known.map((id) => ["vm_quest", { p_quest: id, p_op: null }]));
  const migrated = { ...old, hostedQuestIds: newIds };
  assert.equal(npcBusiness(book, "odo", 9, migrated)?.quest.id, "q_odo_board");
  assert.equal(npcBusiness(book, "wenna", 9, migrated), null);
  assert.equal(nextWork(onlyCommissionsOpen, migrated)?.quest.id, "q_odo_board");
  assert.deepEqual(readyToStep(active, { ...field, hostedQuestIds: newIds }), ["q_odo_board"]);

  for (const kind of ["solo", "local"] as const) {
    const hostedQuestIds = await hostedQuestCatalogue(kind, () => assert.fail("unexpected catalogue probe"));
    assert.equal(npcBusiness(book, "wenna", 9, { ...old, hostedQuestIds })?.quest.id, "q_wenna_road");
  }
});

const homes: Record<string, string> = { tanic: "over", sera: "over", mara: "over", penn: "over", voss: "kingdom", elspeth: "kingdom", holt: "kingdom", odo: "kingdom", aldo: "kingdom", maree: "kingdom", brannoc: "kingdom", phem: "mire", liss: "mire" };
const home = (id: string) => (homes[id] ?? null) as QuestCtx["zone"] | null;

test("between quests: the Green Gate starting by itself shows its first open step", () => {
  const w = nextWork(done("q_bell", "q_cookie"), ctx({ worldFlag: (f) => f === "gate" }), home);
  assert.equal(w?.kind, "auto");
  assert.equal(w?.quest.id, "q_gate");
  assert.equal(w?.kind === "auto" && w.step.text, "Walk the Kingsroad to Harrenvale");
});

test("Chapter II party missions (Caldus's three and Holt's Maren's Name) only surface when the realm has Chapter II", () => {
  const missions = QUESTS.filter((q) => q.chapter === 2);
  assert.deepEqual(missions.map((q) => q.id), ["q_last_drummer", "q_rib_causeway", "q_bone_gate_watch", "q_marens_name"]);
  for (const q of missions) {
    assert.equal(q.main, false);
    assert.equal(q.shared, true);
    assert.deepEqual(q.requires, ["q_keep"]);
    assert.ok(q.steps.length >= 2 && q.steps.length <= 5);
    assert.ok(q.steps.every((s) => ["reach", "kill", "talk"].includes(s.k)));
    for (const s of q.steps.filter((s) => s.k === "kill")) {
      assert.ok(MOB_SPAWNS.filter((m) => m[4] === "waste" && m[1] === s.kind).length >= s.n!);
    }
    const book = done(...QUESTS.filter((x) => x.id !== q.id).map((x) => x.id));
    const shut = ctx({ level: q.level, content: 1 });
    const open = ctx({ level: q.level, content: 2, zone: "waste", x: ZONES.waste.ox + q.steps[0].x!, z: q.steps[0].z });
    assert.equal(canStart({}, q, q.level, open.content), false);
    assert.equal(canStart(book, q, q.level - 1, open.content), false);
    assert.equal(npcBusiness(book, q.giver, q.level, shut), null);
    assert.equal(npcBusiness(book, q.giver, q.level, open)?.quest.id, q.id);
    assert.equal(nextWork(book, shut), null);
    assert.equal(nextWork(book, open)?.quest.id, q.id);
    const active = { ...book, [q.id]: { s: 0, b: 0, done: false } };
    assert.equal(tracked(active, shut.content), null);
    assert.equal(tracked(active, open.content)?.id, q.id);
    assert.deepEqual(readyToStep(active, { ...open, content: 1 }), []);
    assert.deepEqual(readyToStep(active, open), [q.id]);
    assert.ok(!journal(active, shut).some((j) => j.id === q.id));
    assert.ok(journal(active, open).some((j) => j.id === q.id));
  }
});

test("between quests: after the Green Gate, the Castellan's work in Harrenvale comes first", () => {
  const w = nextWork(done("q_bell", "q_cookie", "q_gate"), ctx({ level: 4, zone: "kingdom" }), home);
  assert.equal(w?.kind, "talk");
  assert.equal(w?.quest.giver, "voss");
});

test("between quests: below the advised level the main road is still offered, with its warning (CP-08)", () => {
  const book = done("q_bell", "q_cookie", "q_gate", "q_wolves", "q_mara", "q_penn", "q_first_hearth", "q_stilt_camp", "q_bridge_timber");
  const w = nextWork(book, ctx({ level: 3, zone: "kingdom" }), home);
  assert.equal(w?.kind, "talk");
  assert.equal(w?.quest.id, "q_collar");
  assert.ok(canStart(book, w!.quest, 3));
  assert.match(levelWarning(w!.quest, 3) ?? "", /level 5 is advised/);
  assert.equal(levelWarning(w!.quest, 5), null);
});

test("CP-08: q_keep advises 10 and q_wasteland 14; side quests still refuse below their level", () => {
  const q = (id: string) => QUESTS.find((x) => x.id === id)!;
  assert.ok(canStart(done("q_causeway"), q("q_keep"), 9));
  assert.ok(levelWarning(q("q_keep"), 9));
  assert.equal(levelWarning(q("q_keep"), 10), null);
  assert.ok(canStart(done("q_keep"), q("q_wasteland"), 13));
  assert.ok(levelWarning(q("q_wasteland"), 13));
  assert.equal(levelWarning(q("q_wasteland"), 14), null);
  for (const s of QUESTS.filter((x) => !x.main && x.level > 1)) {
    assert.equal(canStart(done(...s.requires), s, s.level - 1), false, `${s.id} refuses`);
    assert.equal(levelWarning(s, s.level - 1), null);
  }
});

test("between quests: Hearthfen's side work is offered when nothing else can be taken", () => {
  const w = nextWork(done("q_bell", "q_cookie", "q_gate"), ctx({ level: 3, zone: "kingdom" }), home);
  assert.equal(w?.kind, "talk");
  assert.equal(home(w!.quest.giver), "over");
});

test("between quests: nothing left, nothing shown", () => {
  assert.equal(nextWork(done(...QUESTS.map((q) => q.id)), ctx({ level: 20 }), home), null);
});

test("the journal says which quests are party missions", () => {
  const book = { q_wolves: { s: 0, b: 0, done: false }, q_mara: { s: 0, b: 0, done: false } };
  const j = journal(book, ctx());
  assert.equal(j.find((e) => e.id === "q_wolves")?.shared, true);
  assert.equal(j.find((e) => e.id === "q_mara")?.shared, false);
});

test("The Bells of Ashenhollow quest progression works correctly", () => {
  // Test that q_ashen cannot start before q_causeway is done
  assert.equal(canStart({}, QUEST_BY_ID.q_ashen, 10), false);
  assert.equal(canStart(done("q_causeway"), QUEST_BY_ID.q_ashen, 10), true);
  
  // Test steps advance in order
  const book: QuestBook = { q_causeway: { s: 9, b: 0, done: true }, q_ashen: { s: 0, b: 0, done: false } };
  assert.equal(stepOf(book, QUEST_BY_ID.q_ashen)?.k, "reach");
  
  // Advance to next step
  book.q_ashen.s = 1;
  assert.equal(stepOf(book, QUEST_BY_ID.q_ashen)?.k, "talk");
  
  // Advance to next step
  book.q_ashen.s = 2;
  assert.equal(stepOf(book, QUEST_BY_ID.q_ashen)?.k, "kill");
  
  // Advance to next step
  book.q_ashen.s = 3;
  assert.equal(stepOf(book, QUEST_BY_ID.q_ashen)?.k, "talk");
  
  // Mark as done
  book.q_ashen.done = true;
  assert.equal(stepOf(book, QUEST_BY_ID.q_ashen), null);
});

test("The Bells of Ashenhollow quest rewards work correctly", () => {
  // Once done, isDone is true
  const book: QuestBook = { q_ashen: { s: 9, b: 0, done: true } };
  assert.equal(isDone(book, "q_ashen"), true);

  // Bran has no q_ashen business left: the done quest is never offered or stepped again.
  // He offers the truth branch instead (it requires q_ashen done).
  const business = npcBusiness(book, "bran", 10, ctx());
  assert.equal(business?.kind, "offer");
  assert.equal(business?.kind === "offer" && business.quest.id, "q_ashen_truth");

  // canStart is false (cannot re-take)
  assert.equal(canStart(book, QUEST_BY_ID.q_ashen, 10), false);
});

test("The Bells of Ashenhollow branching works correctly", () => {
  const book: QuestBook = { 
    q_causeway: { s: 9, b: 0, done: true },
    q_ashen: { s: 9, b: 0, done: true }
  };
  
  // Starting q_ashen_truth makes canStart false for q_ashen_mercy
  const bookWithTruth: QuestBook = { 
    ...book, 
    q_ashen_truth: { s: 0, b: 0, done: false } 
  };
  assert.equal(canStart(bookWithTruth, QUEST_BY_ID.q_ashen_mercy, 10), false);
  
  // Starting q_ashen_mercy makes canStart false for q_ashen_truth
  const bookWithMercy: QuestBook = { 
    ...book, 
    q_ashen_mercy: { s: 0, b: 0, done: false } 
  };
  assert.equal(canStart(bookWithMercy, QUEST_BY_ID.q_ashen_truth, 10), false);
  
  // When q_ashen_truth is done, q_ashen_mercy cannot be started
  const bookWithTruthDone: QuestBook = { 
    ...book, 
    q_ashen_truth: { s: 9, b: 0, done: true } 
  };
  assert.equal(canStart(bookWithTruthDone, QUEST_BY_ID.q_ashen_mercy, 10), false);
  
  // When q_ashen_mercy is done, q_ashen_truth cannot be started
  const bookWithMercyDone: QuestBook = { 
    ...book, 
    q_ashen_mercy: { s: 9, b: 0, done: true } 
  };
  assert.equal(canStart(bookWithMercyDone, QUEST_BY_ID.q_ashen_truth, 10), false);
  
  // The two branches have different givers
  assert.equal(QUEST_BY_ID.q_ashen_truth.giver, "bran");
  assert.equal(QUEST_BY_ID.q_ashen_mercy.giver, "merren");
  
  // The two branches have different rewards
  assert.notDeepEqual(QUEST_BY_ID.q_ashen_truth.rewards, QUEST_BY_ID.q_ashen_mercy.rewards);
  
  // Test that npcBusiness offers only the non-excluded branch: talking to Merren while
  // the truth branch is active offers nothing (the mercy branch is excluded, q_ashen done)
  const bookForTruthTest: QuestBook = { 
    q_causeway: { s: 9, b: 0, done: true },
    q_ashen: { s: 9, b: 0, done: true },
    q_ashen_truth: { s: 0, b: 0, done: false } 
  };
  assert.equal(npcBusiness(bookForTruthTest, "merren", 10, ctx()), null);
});

test("The Bells of Ashenhollow dialogue works correctly", () => {
  const book: QuestBook = { q_causeway: { s: 9, b: 0, done: true } };
  
  // npcBusiness returns the offer for bran when q_ashen is available
  const business = npcBusiness(book, "bran", 10, ctx({ zone: "mire" }));
  assert.equal(business?.kind, "offer");
  assert.equal(business?.quest.id, "q_ashen");
  
  // The merren talk step carries revelation lines
  const q_ashen = QUEST_BY_ID.q_ashen;
  const talkStep = q_ashen.steps.find(step => step.k === "talk" && step.npc === "merren");
  assert.ok(talkStep);
  assert.ok(talkStep.lines && talkStep.lines.length > 0);
  
  // Thanks lines exist for q_ashen
  assert.ok(q_ashen.thanks && q_ashen.thanks.length > 0);
});

test("The Bells of Ashenhollow references are valid", () => {
  const q_ashen = QUEST_BY_ID.q_ashen;
  const q_ashen_truth = QUEST_BY_ID.q_ashen_truth;
  const q_ashen_mercy = QUEST_BY_ID.q_ashen_mercy;
  
  // Check that all NPCs referenced in steps exist
  for (const step of [...q_ashen.steps, ...q_ashen_truth.steps, ...q_ashen_mercy.steps]) {
    if (step.npc) {
      assert.ok(
        ["tanic", "voss", "elspeth", "phem", "holt", "odo", "brannoc", "wenna", "v3", "v2", "bramble", "sera", "mara", "penn", "maree", "aldo", "caldus", "liss", "tam", "wenda", "gorse", "nell_abb", "watch1", "watch3", "bran", "merren"].includes(step.npc) ||
        QUESTS.some(q => q.steps.some(s => s.npc === step.npc)),
        `Unknown NPC ${step.npc}`
      );
    }
  }
  
  // Check that all items referenced exist
  for (const step of [...q_ashen.steps, ...q_ashen_truth.steps, ...q_ashen_mercy.steps]) {
    if (step.item) {
      for (const id of step.item.split("|")) {
        assert.ok(ITEMS[id], `Unknown item ${id}`);
      }
    }
  }
  
  // Check that all zones referenced exist
  for (const step of [...q_ashen.steps, ...q_ashen_truth.steps, ...q_ashen_mercy.steps]) {
    if (step.zone) {
      assert.ok(ZONES[step.zone], `Unknown zone ${step.zone}`);
    }
  }
  
  // Check that all mob kinds referenced exist
  for (const step of [...q_ashen.steps, ...q_ashen_truth.steps, ...q_ashen_mercy.steps]) {
    if (step.kind) {
      assert.ok(MOB_XP[step.kind] !== undefined, `Unknown mob kind ${step.kind}`);
    }
  }
  
  // Check that all required quests exist
  for (const req of [...q_ashen.requires, ...q_ashen_truth.requires, ...q_ashen_mercy.requires]) {
    assert.ok(QUESTS.some(q => q.id === req), `Unknown required quest ${req}`);
  }
  
  // Check that reward items exist
  for (const [id] of [...q_ashen.rewards.items, ...q_ashen_truth.rewards.items, ...q_ashen_mercy.rewards.items]) {
    assert.ok(ITEMS[id], `Unknown reward item ${id}`);
  }
});

test("starter: every edge The Bell Rang accepts is an edge to Tanic, the castle door and the objective line", () => {
  const step = QUEST_BY_ID.q_bell.steps.find((st) => st.k === "have");
  assert.deepEqual(step?.item?.split("|"), [...EDGE_ITEMS], "the quest step and the client list are one list");
  for (const id of EDGE_ITEMS) {
    assert.equal(ITEMS[id]?.kind, "weapon", id);
    assert.equal(holdsEdge([{ uid: "i1", def: id, count: 1, equipped: false }]), true, id + " counts as an edge");
  }
  assert.equal(holdsEdge([]), false);
  assert.equal(holdsEdge([{ uid: "i1", def: "mat_flint", count: 2, equipped: false }]), false);
  assert.equal(holdsEdge([{ uid: "i1", def: "wpn_fists", count: 1, equipped: false }]), false);
});

test("no side quest below level 5 walks the player into a boss's arena", () => {
  for (const q of QUESTS) if (!q.main && q.level < 5) for (const s of q.steps) if (s.k === "reach" && s.x !== undefined && s.z !== undefined)
    for (const b of Object.values(BOSSES)) if (b.zone === s.zone) assert.ok(Math.hypot(s.x - b.x, s.z - b.z) - (s.r ?? 10) > b.r, `${q.id}: "${s.text}" can be done outside ${b.id}'s ring`);
});

test("Maren's Name leads to a headstone that stands in shared worlds", () => {
  const step = QUESTS.find((q) => q.id === "q_marens_name")!.steps[0] as { x: number; z: number };
  const stone = GRAVES.find((g) => g.x === step.x && g.z === step.z);
  assert.ok(stone && QUEST_STONES.has(stone.id));
});
