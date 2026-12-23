import assert from "node:assert/strict";
import test from "node:test";
import { LEVEL_CAP, TOTAL_XP, LEVEL_XP, levelOf, levelProgress, statsFor, armourCut, MOB_XP } from "./progression.ts";
import { ORES, SEAMS, VEINS, seamDrops, pickFor } from "./mining.ts";
import { ITEMS, PLAY_ITEMS, BASE_ITEMS, RECIPES, BASE_RECIPES, DESCRIPTIONS, MODIFIERS } from "./items.ts";

// ── 1. LEVEL_XP curve and level helpers ──

test("LEVEL_XP has the right shape: starts at 0, strictly increasing, ends at TOTAL_XP", () => {
  assert.equal(LEVEL_XP.length, LEVEL_CAP);
  assert.equal(LEVEL_XP[0], 0);
  assert.equal(LEVEL_XP[LEVEL_XP.length - 1], TOTAL_XP);
  for (let i = 1; i < LEVEL_XP.length; i++) assert.ok(LEVEL_XP[i] > LEVEL_XP[i - 1], `threshold ${i}`);
});

test("per-level steps are strictly increasing", () => {
  for (let i = 2; i < LEVEL_XP.length; i++) {
    const prev = LEVEL_XP[i - 1] - LEVEL_XP[i - 2];
    const curr = LEVEL_XP[i] - LEVEL_XP[i - 1];
    assert.ok(curr > prev, `step at level ${i}`);
  }
});

test("levelOf returns the correct level at every threshold and just below it", () => {
  assert.equal(levelOf(0), 1);
  for (let l = 2; l <= LEVEL_CAP; l++) {
    assert.equal(levelOf(LEVEL_XP[l - 1]), l, `at threshold ${l}`);
    assert.equal(levelOf(LEVEL_XP[l - 1] - 1), l - 1, `below threshold ${l}`);
  }
  assert.equal(levelOf(999_999_999), LEVEL_CAP);
});

test("levelProgress is 0 at thresholds below cap, in [0,1) mid-level, and 1 at cap", () => {
  for (let l = 1; l < LEVEL_CAP; l++) assert.equal(levelProgress(LEVEL_XP[l - 1]), 0, `level ${l}`);
  for (let l = 1; l < LEVEL_CAP; l++) {
    const mid = LEVEL_XP[l - 1] + 1;
    const p = levelProgress(mid);
    assert.ok(p > 0 && p < 1, `mid level ${l}: ${p}`);
  }
  assert.equal(levelProgress(LEVEL_XP[LEVEL_CAP - 1]), 1);
  assert.equal(levelProgress(LEVEL_XP[LEVEL_CAP - 1] + 1000), 1);
});

// ── 2. statsFor and armourCut ──

test("statsFor fields strictly increase from level 1 to LEVEL_CAP and clamp outside", () => {
  const fields = ["maxHp", "maxStam", "power", "mana"] as const;
  for (const f of fields) {
    for (let l = 2; l <= LEVEL_CAP; l++) assert.ok(statsFor(l)[f] > statsFor(l - 1)[f], `${f} at ${l}`);
  }
  // clamping
  assert.deepEqual(statsFor(0), statsFor(1));
  assert.deepEqual(statsFor(LEVEL_CAP + 10), statsFor(LEVEL_CAP));
});

test("armourCut is 0 for zero/negative, 0.5 at 60, strictly increasing and always < 1", () => {
  assert.equal(armourCut(0), 0);
  assert.equal(armourCut(-5), 0);
  assert.equal(armourCut(60), 0.5);
  let prev = 0;
  for (const d of [1, 10, 30, 60, 120, 500, 10000]) {
    const c = armourCut(d);
    assert.ok(c > prev, `defence ${d}`);
    assert.ok(c < 1, `defence ${d} < 1`);
    prev = c;
  }
});

// ── 3. MOB_XP ──

test("MOB_XP values are finite non-negative integers, rabbit is 0, bosses outrank wolf", () => {
  let anyPositive = false;
  for (const [mob, xp] of Object.entries(MOB_XP)) {
    assert.ok(Number.isInteger(xp) && xp >= 0, mob);
    if (xp > 0) anyPositive = true;
  }
  assert.ok(anyPositive);
  assert.equal(MOB_XP.rabbit, 0);
  assert.ok(MOB_XP.grave_confessor > MOB_XP.wolf);
  assert.ok(MOB_XP.standard_bearer > MOB_XP.wolf);
});

// ── 4. Items integrity ──

test("PLAY_ITEMS keys match their def ids, BASE_ITEMS ids are unique and disjoint from ITEMS", () => {
  for (const [k, d] of Object.entries(PLAY_ITEMS)) assert.equal(k, d.id);
  const baseIds = BASE_ITEMS.map((d) => d.id);
  assert.equal(new Set(baseIds).size, baseIds.length, "BASE_ITEMS duplicates");
  for (const id of baseIds) assert.ok(!ITEMS[id], `${id} collides with ITEMS`);
});

test("every item has sane tier, stack, value and a non-empty name", () => {
  for (const d of Object.values(PLAY_ITEMS)) {
    assert.ok(Number.isInteger(d.tier) && d.tier >= 0 && d.tier <= 7, d.id);
    assert.ok(d.stack >= 1, d.id);
    assert.ok(d.value >= 0, d.id);
    assert.ok(d.name.length > 0, d.id);
  }
});

test("DESCRIPTIONS keys all exist in PLAY_ITEMS", () => {
  for (const id of Object.keys(DESCRIPTIONS)) assert.ok(PLAY_ITEMS[id], `description for unknown ${id}`);
});

test("MODIFIERS cost items exist with positive counts", () => {
  for (const [mid, m] of Object.entries(MODIFIERS)) {
    for (const [itemId, n] of m.cost) {
      assert.ok(PLAY_ITEMS[itemId], `${mid} cost ref ${itemId}`);
      assert.ok(n > 0, `${mid} cost count`);
    }
  }
});

// ── 5. Recipes ──

test("recipe ids are unique across both lists, refs exist, counts are positive integers", () => {
  const allRecipes = [...RECIPES, ...BASE_RECIPES];
  const ids = allRecipes.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length, "duplicate recipe id");
  for (const r of allRecipes) {
    assert.ok(PLAY_ITEMS[r.out], `${r.id} out ${r.out}`);
    assert.ok(!r.n || (Number.isInteger(r.n) && r.n > 0), `${r.id} n`);
    for (const inp of r.inputs) {
      assert.ok(PLAY_ITEMS[inp.id], `${r.id} input ${inp.id}`);
      assert.ok(Number.isInteger(inp.n) && inp.n > 0, `${r.id} input count`);
    }
    const lvl = r.level ?? 1;
    assert.ok(Number.isInteger(lvl) && lvl >= 1 && lvl <= LEVEL_CAP, `${r.id} level`);
    assert.equal(levelOf(LEVEL_XP[lvl - 1]), lvl, `${r.id} level reachable`);
  }
});

test("minimum unlock level per output tier is non-decreasing", () => {
  const tierMin = new Map<number, number>();
  for (const r of [...RECIPES, ...BASE_RECIPES]) {
    const tier = PLAY_ITEMS[r.out].tier;
    const lvl = r.level ?? 1;
    tierMin.set(tier, Math.min(tierMin.get(tier) ?? Infinity, lvl));
  }
  const tiers = [...tierMin.keys()].sort((a, b) => a - b);
  for (let i = 1; i < tiers.length; i++) assert.ok(tierMin.get(tiers[i])! >= tierMin.get(tiers[i - 1])!, `tier ${tiers[i]}`);
});

// ── 6. Mining cross-refs ──

test("every ORES entry item exists, fields are positive integers, and a pick can break it", () => {
  for (const [ore, d] of Object.entries(ORES) as [string, (typeof ORES)[keyof typeof ORES]][]) {
    assert.ok(ITEMS[d.item], `${ore} item`);
    assert.ok(Number.isInteger(d.tier) && d.tier > 0, `${ore} tier`);
    assert.ok(Number.isInteger(d.hits) && d.hits > 0, `${ore} hits`);
    assert.ok(Number.isInteger(d.yield) && d.yield > 0, `${ore} yield`);
    assert.ok(pickFor(d.tier), `${ore} pickFor`);
    // at tier: drops existing items with positive counts; below tier: nothing
    const drops = seamDrops(ore as keyof typeof ORES, d.tier);
    assert.ok(drops.length > 0, `${ore} drops`);
    for (const [id, n] of drops) { assert.ok(ITEMS[id], `${ore} drop ${id}`); assert.ok(n > 0); }
    assert.deepEqual(seamDrops(ore as keyof typeof ORES, d.tier - 1), []);
  }
});

test("every SEAMS ore is a known key and every ore appears in at least one seam", () => {
  const oreKeys = new Set(Object.keys(ORES));
  const seen = new Set<string>();
  for (const s of SEAMS) { assert.ok(oreKeys.has(s.ore), s.id); seen.add(s.ore); }
  for (const k of oreKeys) assert.ok(seen.has(k), `ore ${k} has no seam`);
});

test("VEINS loot refs exist in PLAY_ITEMS and each vein is reachable by some pick", () => {
  const picks = Object.values(ITEMS).filter((d) => d.moveset.includes("pick"));
  for (const v of VEINS) {
    for (const [id, n] of v.loot) {
      assert.ok(PLAY_ITEMS[id], `${v.id} loot ${id}`);
      assert.ok(n > 0, `${v.id} loot count`);
    }
    assert.ok(picks.some((p) => p.tier >= v.tier), `${v.id} no pick reaches tier ${v.tier}`);
  }
});
