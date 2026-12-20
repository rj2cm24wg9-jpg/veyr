import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ITEMS, BASE_ITEMS, PLAY_ITEMS, RECIPES, BASE_RECIPES } from "../src/game/data/items.ts";
import { QUESTS, QUEST_BY_ID } from "../src/game/data/quests.ts";
import { nodeTool, NODE_DEFS, MOB_LOOT, CACHES } from "../src/game/data/world.ts";
import { SHOPS } from "../src/game/data/shops.ts";
import { BOSSES } from "../src/game/data/bosses.ts";
import { SEAMS, seamDrops } from "../src/game/data/mining.ts";
import { STATIONS } from "../src/game/data/zones.ts";

function catalogue(rows) {
  const ids = new Map();
  for (const row of rows) {
    assert.ok(row.id);
    if (ids.has(row.id)) assert.deepEqual(row, ids.get(row.id), "conflicting " + row.id);
    ids.set(row.id, row);
  }
  return ids;
}
const defs = [...Object.values(ITEMS), ...BASE_ITEMS];
const index = catalogue(defs);

test("catalogue merges identical IDs only and exposes conflicting definitions", () => {
  assert.deepEqual([...index.keys()].sort(), Object.keys(PLAY_ITEMS).sort());
  assert.equal(catalogue([...defs, ...defs]).size, 184);
  assert.throws(() => catalogue([...defs, { ...defs[0], name: "collision" }]), /conflicting/);
});

// Optimistic source closure. Level, encounter, station access and repeat supplies assumed.
const main = QUESTS.filter(q => q.main).map(q => q.id);
function required(ids) {
  const result = new Set(ids);
  for (const id of result) for (const parent of QUEST_BY_ID[id].requires) result.add(parent);
  return result;
}
function audit(choice, missing = new Set()) {
  const found = new Set(), done = new Set();
  const allowed = choice === "strict" ? new Set(main) : choice === "skip" ? required(main) :
    new Set(QUESTS.filter(q => !q.excludes?.length || q.id === choice).map(q => q.id));
  function add(id) {
    assert.ok(index.has(id), "unknown source " + id);
    if (!missing.has(id)) found.add(id);
  }
  function loot(rows) {
    for (const [id,n,chance = 1] of rows) if (n > 0 && chance > 0) add(id);
  }
  add("arm_cloth"); // starter grant in schema.sql:970
  for (const table of Object.values(MOB_LOOT)) loot(table);
  for (const cache of Object.values(CACHES)) loot(cache);
  for (const boss of Object.values(BOSSES)) loot(boss.rewards);
  for (const shop of SHOPS) for (const [id] of shop.stock) add(id);
  let previous;
  do {
    previous = found.size + done.size;
    const power = kind => Math.max(0, ...[...found].map(id => index.get(id))
      .filter(d => d.moveset?.includes(kind)).map(d => d.tier));
    const pick = power("pick"), axe = power("axe");
    for (const n of NODE_DEFS) if (n.tier <= (nodeTool(n) === "axe" ? axe : pick)) add(n.item);
    for (const seam of SEAMS) loot(seamDrops(seam.ore, pick));
    for (const r of [...RECIPES, ...BASE_RECIPES]) {
      if (r.station !== "hand" && !r.station.startsWith("base_") && !STATIONS.some(s => s.kind === r.station)) continue;
      if (r.inputs.every(i => i.n > 0 && found.has(i.id))) add(r.out);
    }
    for (const q of QUESTS) {
      if (!allowed.has(q.id) || done.has(q.id) || !q.requires.every(id => done.has(id))) continue;
      if (q.steps.some(step => step.item && !step.item.split("|").some(id => found.has(id)))) continue;
      done.add(q.id);
      loot(q.rewards.items);
      if (q.rewards.crowns > 0) add("coin_crown");
    }
  } while (previous !== found.size + done.size);
  return { found, done, blocked: main.filter(id => !done.has(id)),
    unresolved: [...index.keys()].filter(id => !found.has(id)) };
}

test("Ashenhollow paths remain separate even where reward sources overlap", () => {
  const union = new Set();
  for (const id of ["q_ashen_truth","q_ashen_mercy"]) {
    const run = audit(id);
    assert.ok(run.done.has(id));
    for (const other of QUEST_BY_ID[id].excludes) assert.ok(!run.done.has(other));
    assert.deepEqual(run.blocked, []);
    for (const item of run.found) union.add(item);
    assert.deepEqual(run.unresolved, ["wpn_fists"]);
    console.log(id, run.found.size, run.unresolved);
  }
  assert.equal(union.size, 183);
  console.log("union", union.size);
});

test("optional skip preserves transitive dependencies and detects the main-only trap", () => {
  const run = audit("skip");
  assert.deepEqual(run.blocked, []);
  assert.ok(!run.done.has("q_ashen"));
  assert.ok(run.done.has("q_oath"));
  assert.ok(audit("strict").blocked.includes("q_causeway"));
  assert.equal(run.found.size, 183);
  console.log("skip", run.found.size, run.unresolved);
});

test("missing collar blocks its hand-in and downstream main progression", () => {
  const run = audit("skip", new Set(["key_red_collar"]));
  assert.deepEqual(run.blocked, ["q_collar","q_causeway","q_keep","q_wasteland"]);
  assert.ok(!run.found.has("trk_hound_bell"));
});

test("co-op audit deduplicates retries per recipient and catalogue IDs across recipients", () => {
  const q = QUEST_BY_ID.q_wolves;
  assert.ok(q.shared);
  const paid = new Map(), ids = new Set();
  for (const actor of ["a","a","b","b"]) {
    const key = JSON.stringify(["realm",actor,q.id]);
    if (paid.has(key)) continue;
    paid.set(key, q.rewards.items);
    for (const [id] of q.rewards.items) {
      assert.ok(index.has(id));
      ids.add(id);
    }
  }
  assert.equal(paid.size, 2);
  assert.deepEqual([...ids], ["mat_leather"]);
  assert.equal([...paid.values()].flat().reduce((n,[,qty]) => n + qty, 0), 4);
});

// Proposed preflight on exported records. Never repair the only copy in place.
function restore(raw) {
  const save = JSON.parse(raw);
  const seen = new Set();
  for (const stack of save.items) {
    if (!index.has(stack.def) || !stack.uid || seen.has(stack.uid) ||
        !Number.isSafeInteger(stack.count) || stack.count <= 0) throw Error("unsafe inventory");
    seen.add(stack.uid);
    stack.mod ??= null;
  }
  for (const id of save.completed) {
    const quest = QUEST_BY_ID[id];
    if (!quest || quest.excludes?.some(other => save.completed.includes(other))) throw Error("quest review");
  }
  return save;
}

test("legacy stack without modifier survives two loads with UID, quest branch and unknown fields intact", () => {
  const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  assert.match(schema, /vm_add_item\(v_id, 'arm_cloth', 1\)/);
  for (const id of ["q_ashen_mercy","q_ashen_truth"]) {
    const stack = { uid: "i7", def: "arm_cloth", count: 1, equipped: true };
    const save = { items: [stack], completed: ["q_ashen", id], flags: { cookie: true }, extra: 7 };
    const again = restore(JSON.stringify(restore(JSON.stringify(save))));
    assert.deepEqual(again, { ...save, items: [{ ...stack, mod: null }] });
    for (const items of [[stack, stack], [{ ...stack, def: "retired" }], [{ ...stack, count: -1 }]])
      assert.throws(() => restore(JSON.stringify({ ...save, items })), /unsafe inventory/);
    assert.throws(() => restore(JSON.stringify({ ...save, completed: [id,...QUEST_BY_ID[id].excludes] })), /quest review/);
  }
});

function accessibility(html) {
  const issues = [];
  if (!/<html[^>]+lang="[^"]+"/i.test(html)) issues.push("language");
  if (!/<title>[^<]+<\/title>/i.test(html)) issues.push("title");
  if (/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:[,"]|\.0[,"])/i.test(html)) issues.push("zoom");
  return issues;
}

test("static accessibility triage reports zoom restrictions and detects missing metadata", () => {
  assert.deepEqual(accessibility("<html></html>"), ["language","title"]);
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const findings = accessibility(html);
  console.log("accessibility findings", findings);
  assert.deepEqual(findings.filter(issue => issue !== "zoom"), []);
  assert.deepEqual(accessibility('<html lang="en"><title>Game</title><meta content="user-scalable=no">'), ["zoom"]);
});

// Scenario inputs are hypothetical active hours. Recorded samples require provenance.
function pace(hours) {
  if (!Number.isFinite(hours) || hours <= 0) throw Error("invalid duration");
  return hours < 100 ? "short" : hours > 200 ? "long" : "in range";
}
function recorded(runs) {
  return runs.map(({ source, build, elapsedMinutes, idleMinutes }) => {
    if (!source || !build || !Number.isFinite(idleMinutes) || idleMinutes < 0 ||
        !Number.isFinite(elapsedMinutes)) throw Error("incomplete log");
    const hours = (elapsedMinutes - idleMinutes) / 60;
    return { source, build, hours, verdict: pace(hours) };
  });
}

test("pacing sensitivity for 15 chapters keeps absent measurements separate", () => {
  assert.deepEqual(recorded([]), []);
  assert.throws(() => recorded([{ elapsedMinutes: 9000 }]), /incomplete log/);
  assert.deepEqual([100,200].map(pace), ["in range","in range"]);
  const scenarios = [[5,10],[8,30],[12,40]].map(([chapter, optional]) => 15 * chapter + optional);
  assert.deepEqual(scenarios, [85,150,220]);
  assert.deepEqual(scenarios.map(pace), ["short","in range","long"]);
  // Arithmetic boundary fixture only. Never include in the measured cohort.
  assert.equal(recorded([{ source: "fixture", build: "test", elapsedMinutes: 6060, idleMinutes: 60 }])[0].hours, 100);
});
