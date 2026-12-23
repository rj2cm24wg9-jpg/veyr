import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { MOB_LOOT, MOB_SPAWNS, lootKinds, RESPAWN_SECONDS, NODE_DEFS, nodeTool, CACHE_DEFS, CACHES, WORLD_FLAGS } from "./world.ts";
import { NIGHT_SLOTS } from "./night.ts";
import { ITEMS } from "./items.ts";
import { ZONES, type ZoneId } from "./zones.ts";
import { BOSSES } from "./bosses.ts";

const inside = (zone: ZoneId, x: number, z: number) => {
  const b = ZONES[zone].bounds;
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
};

// ------------------------------------------------------------------ MOB_LOOT

test("MOB_LOOT items exist, counts are positive integers, chances in (0,1], no duplicate items per kind", () => {
  for (const [kind, table] of Object.entries(MOB_LOOT)) {
    const seen = new Set<string>();
    for (const [id, count, chance] of table) {
      assert.ok(ITEMS[id], `${kind} loot item ${id} missing from ITEMS`);
      assert.ok(Number.isInteger(count) && count > 0, `${kind} ${id} count ${count}`);
      assert.ok(chance > 0 && chance <= 1, `${kind} ${id} chance ${chance}`);
      assert.ok(!seen.has(id), `${kind} duplicate loot item ${id}`);
      seen.add(id);
    }
  }
});

// ------------------------------------------------------------------ MOB_SPAWNS

test("MOB_SPAWNS has unique keys, valid kinds, and coords inside zone bounds", () => {
  assert.ok(MOB_SPAWNS.length > 0);
  const keys = new Set<string>();
  const spawnedKinds = new Set<string>();
  for (const [key, kind, x, z, zone] of MOB_SPAWNS) {
    assert.ok(!keys.has(key), `duplicate spawn key ${key}`);
    keys.add(key);
    assert.ok(kind in MOB_LOOT, `spawn ${key} kind ${kind} has no MOB_LOOT entry`);
    spawnedKinds.add(kind);
    assert.ok(zone in ZONES, `spawn ${key} zone ${zone} unknown`);
    assert.ok(Number.isFinite(x) && Number.isFinite(z), `spawn ${key} non-finite coords`);
    assert.ok(inside(zone, x, z), `spawn ${key} (${x},${z}) outside ${zone} bounds`);
  }
  // NIGHT-01: the night director's slots are spawns too, and are held to the same rules
  for (const { key, kind, zone, x, z } of NIGHT_SLOTS) {
    assert.ok(!keys.has(key), `duplicate spawn key ${key}`);
    keys.add(key);
    assert.ok(kind in MOB_LOOT, `night slot ${key} kind ${kind} has no MOB_LOOT entry`);
    spawnedKinds.add(kind);
    assert.ok(zone in ZONES, `night slot ${key} zone ${zone} unknown`);
    assert.ok(inside(zone, x, z), `night slot ${key} (${x},${z}) outside ${zone} bounds`);
  }
  // spiderlings and oozelings are only ever bred in a fight: read the calls that breed them
  const mobs = readFileSync(new URL("../play/mobs.ts", import.meta.url), "utf8");
  for (const [, kind] of mobs.matchAll(/summoner\.spawn\?\.\("(\w+)"/g)) spawnedKinds.add(kind);
  for (const kind of Object.keys(MOB_LOOT)) {
    assert.ok(spawnedKinds.has(kind), `MOB_LOOT kind ${kind} is never spawned`);
  }
});

// ------------------------------------------------------------------ lootKinds

test("lootKinds returns correct kinds for single items, pipe unions, and unknowns", () => {
  const boneKinds = lootKinds("mat_bone");
  assert.ok(boneKinds.length > 0, "mat_bone should drop from something");
  for (const k of boneKinds) assert.ok(MOB_LOOT[k].some(([id]) => id === "mat_bone"), k);

  const union = lootKinds("mat_bone|mat_leather");
  assert.ok(union.length >= boneKinds.length, "union should be at least as large");
  const unionSet = new Set(union);
  assert.equal(unionSet.size, union.length, "lootKinds should not return duplicates");

  assert.deepEqual(lootKinds("no_such_item"), []);
  assert.deepEqual(lootKinds(""), []);
});

// ------------------------------------------------------------------ RESPAWN_SECONDS

test("RESPAWN_SECONDS is a positive finite number", () => {
  assert.ok(Number.isFinite(RESPAWN_SECONDS) && RESPAWN_SECONDS > 0);
});

// ------------------------------------------------------------------ NODE_DEFS

test("NODE_DEFS have unique ids, valid items, sane tier/max, and coords inside zone bounds when present", () => {
  assert.ok(NODE_DEFS.length > 0);
  const ids = new Set<string>();
  for (const n of NODE_DEFS) {
    assert.ok(!ids.has(n.id), `duplicate node id ${n.id}`);
    ids.add(n.id);
    assert.ok(ITEMS[n.item], `node ${n.id} item ${n.item} missing from ITEMS`);
    assert.ok(Number.isInteger(n.tier) && n.tier >= 0, `node ${n.id} tier ${n.tier}`);
    assert.ok(Number.isInteger(n.max) && n.max > 0, `node ${n.id} max ${n.max}`);
    assert.ok(n.zone in ZONES, `node ${n.id} zone ${n.zone} unknown`);
    assert.ok(n.seal === null || (typeof n.seal === "string" && n.seal.length > 0), `node ${n.id} bad seal`);

    const hasX = n.x !== undefined;
    const hasZ = n.z !== undefined;
    assert.equal(hasX, hasZ, `node ${n.id} must have both x and z or neither`);
    if (hasX && hasZ) {
      assert.ok(Number.isFinite(n.x) && Number.isFinite(n.z), `node ${n.id} non-finite coords`);
      assert.ok(inside(n.zone, n.x!, n.z!), `node ${n.id} (${n.x},${n.z}) outside ${n.zone} bounds`);
    }
  }
});

test("nodeTool returns axe for wood and pick for every other node kind", () => {
  const kinds = new Set(NODE_DEFS.map((n) => n.kind));
  assert.ok(kinds.has("wood"), "expected at least one wood node");
  for (const kind of kinds) {
    const expected = kind === "wood" ? "axe" : "pick";
    assert.equal(nodeTool({ kind }), expected, `nodeTool(${kind})`);
  }
});

// ------------------------------------------------------------------ CACHE_DEFS / CACHES

test("CACHE_DEFS have unique ids, valid items, positive counts, coords inside zone bounds", () => {
  assert.ok(CACHE_DEFS.length > 0);
  const ids = new Set<string>();
  for (const c of CACHE_DEFS) {
    assert.ok(!ids.has(c.id), `duplicate cache id ${c.id}`);
    ids.add(c.id);
    assert.ok(c.items.length > 0, `cache ${c.id} is empty`);
    const seen = new Set<string>();
    for (const [id, count] of c.items) {
      assert.ok(ITEMS[id], `cache ${c.id} item ${id} missing from ITEMS`);
      assert.ok(Number.isInteger(count) && count > 0, `cache ${c.id} ${id} count ${count}`);
      assert.ok(!seen.has(id), `cache ${c.id} duplicate item ${id}`);
      seen.add(id);
    }
    assert.ok(c.zone in ZONES, `cache ${c.id} zone ${c.zone} unknown`);
    assert.ok(Number.isFinite(c.x) && Number.isFinite(c.z), `cache ${c.id} non-finite coords`);
    assert.ok(inside(c.zone, c.x, c.z), `cache ${c.id} (${c.x},${c.z}) outside ${c.zone} bounds`);
  }
});

test("CACHES record mirrors CACHE_DEFS exactly", () => {
  const cacheKeys = Object.keys(CACHES).sort();
  const defKeys = CACHE_DEFS.map((c) => c.id).sort();
  assert.deepEqual(cacheKeys, defKeys, "CACHES keys differ from CACHE_DEFS ids");
  for (const c of CACHE_DEFS) {
    assert.deepEqual(CACHES[c.id], c.items, `CACHES[${c.id}] differs from CACHE_DEFS`);
  }
});

// ------------------------------------------------------------------ WORLD_FLAGS

test("WORLD_FLAGS have unique names, valid refs, no self-deps, and no rule with both needsMob and needsFlag", () => {
  assert.ok(WORLD_FLAGS.length > 0);
  const flagNames = new Set<string>();
  const spawnKeys = new Set(MOB_SPAWNS.map(([k]) => k));
  const bossFlags = new Set(Object.values(BOSSES).map((b) => b.flag));
  const definedFlags = new Set(WORLD_FLAGS.map((r) => r.flag));

  for (const rule of WORLD_FLAGS) {
    assert.ok(!flagNames.has(rule.flag), `duplicate world flag ${rule.flag}`);
    flagNames.add(rule.flag);

    if (rule.needsMob !== undefined) {
      assert.ok(spawnKeys.has(rule.needsMob), `flag ${rule.flag} needsMob ${rule.needsMob} not in MOB_SPAWNS`);
    }
    if (rule.needsFlag !== undefined) {
      assert.ok(
        definedFlags.has(rule.needsFlag) || bossFlags.has(rule.needsFlag),
        `flag ${rule.flag} needsFlag ${rule.needsFlag} not found in WORLD_FLAGS or BOSSES`,
      );
      assert.notEqual(rule.needsFlag, rule.flag, `flag ${rule.flag} depends on itself`);
    }
    const hasBoth = rule.needsMob !== undefined && rule.needsFlag !== undefined;
    assert.ok(!hasBoth, `flag ${rule.flag} sets both needsMob and needsFlag`);
  }
});
