import assert from "node:assert/strict";
import { test } from "node:test";

import { ENCOUNTERS, ENCOUNTERS_BY_ID } from "./encounters.ts";
import { FINDS, CACHES, STONES, BOUNTIES, pickBounties } from "./explore.ts";
import { ALL_ZONE_IDS, ZONES, ZONE_IDS, toWorld } from "./zones.ts";
import { ITEMS } from "./items.ts";
import { BEASTS } from "./codex.ts";
import {
  SURVEY_SIZE,
  decodeSurvey,
  encodeSurvey,
  cellRevealed,
  pointRevealed,
  exploredPercent,
  revealSurvey,
  type Discovery,
} from "./discovery.ts";

// ------------------------------------------------------------------ 1. id uniqueness & index consistency

test("encounter ids are non-empty unique strings", () => {
  const seen = new Set<string>();
  for (const e of ENCOUNTERS) {
    assert.ok(typeof e.id === "string" && e.id.length > 0, `encounter has empty/missing id`);
    assert.ok(!seen.has(e.id), `duplicate encounter id: ${e.id}`);
    seen.add(e.id);
  }
});

test("find ids are non-empty unique strings", () => {
  const seen = new Set<string>();
  for (const f of FINDS) {
    assert.ok(typeof f.id === "string" && f.id.length > 0, `find has empty/missing id`);
    assert.ok(!seen.has(f.id), `duplicate find id: ${f.id}`);
    seen.add(f.id);
  }
});

test("bounty ids are non-empty unique strings", () => {
  const seen = new Set<string>();
  for (const b of BOUNTIES) {
    assert.ok(typeof b.id === "string" && b.id.length > 0, `bounty has empty/missing id`);
    assert.ok(!seen.has(b.id), `duplicate bounty id: ${b.id}`);
    seen.add(b.id);
  }
});

test("ids are unique across encounters, finds and bounties combined", () => {
  const all = new Map<string, string>();
  for (const e of ENCOUNTERS) {
    assert.ok(!all.has(e.id), `encounter id ${e.id} collides with ${all.get(e.id)}`);
    all.set(e.id, "encounter");
  }
  for (const f of FINDS) {
    assert.ok(!all.has(f.id), `find id ${f.id} collides with ${all.get(f.id)}`);
    all.set(f.id, "find");
  }
  for (const b of BOUNTIES) {
    assert.ok(!all.has(b.id), `bounty id ${b.id} collides with ${all.get(b.id)}`);
    all.set(b.id, "bounty");
  }
});

test("ENCOUNTERS_BY_ID keys match ENCOUNTERS ids and reference same objects", () => {
  const byIdKeys = Object.keys(ENCOUNTERS_BY_ID);
  assert.equal(byIdKeys.length, ENCOUNTERS.length, "ENCOUNTERS_BY_ID size differs from ENCOUNTERS length");
  for (const e of ENCOUNTERS) {
    assert.ok(e.id in ENCOUNTERS_BY_ID, `ENCOUNTERS_BY_ID missing key: ${e.id}`);
    assert.equal(ENCOUNTERS_BY_ID[e.id], e, `ENCOUNTERS_BY_ID[${e.id}] is not the same object`);
  }
});

test("CACHES and STONES counts match FINDS kinds", () => {
  const caches = FINDS.filter((f) => f.kind === "cache").length;
  const stones = FINDS.filter((f) => f.kind === "stone").length;
  assert.equal(CACHES, caches, "CACHES count mismatch");
  assert.equal(STONES, stones, "STONES count mismatch");
});

// ------------------------------------------------------------------ 2. zone & bounds

test("every encounter zone is valid and x/z are finite and inside bounds", () => {
  for (const e of ENCOUNTERS) {
    assert.ok((ZONE_IDS as string[]).includes(e.zone), `encounter ${e.id}: unknown zone ${e.zone}`);
    assert.ok(Number.isFinite(e.x), `encounter ${e.id}: x is not finite`);
    assert.ok(Number.isFinite(e.z), `encounter ${e.id}: z is not finite`);
    const b = ZONES[e.zone].bounds;
    assert.ok(e.x >= b.minX && e.x <= b.maxX, `encounter ${e.id}: x=${e.x} outside bounds [${b.minX},${b.maxX}]`);
    assert.ok(e.z >= b.minZ && e.z <= b.maxZ, `encounter ${e.id}: z=${e.z} outside bounds [${b.minZ},${b.maxZ}]`);
  }
});

test("every find zone is valid and x/z are finite and inside bounds", () => {
  for (const f of FINDS) {
    // finds lie in the lands and in the caves under them (data/caves.ts)
    assert.ok((ALL_ZONE_IDS as string[]).includes(f.zone), `find ${f.id}: unknown zone ${f.zone}`);
    assert.ok(Number.isFinite(f.x), `find ${f.id}: x is not finite`);
    assert.ok(Number.isFinite(f.z), `find ${f.id}: z is not finite`);
    const b = ZONES[f.zone].bounds;
    assert.ok(f.x >= b.minX && f.x <= b.maxX, `find ${f.id}: x=${f.x} outside bounds [${b.minX},${b.maxX}]`);
    assert.ok(f.z >= b.minZ && f.z <= b.maxZ, `find ${f.id}: z=${f.z} outside bounds [${b.minZ},${b.maxZ}]`);
  }
});

test("no two encounters share exact zone+x+z", () => {
  const seen = new Set<string>();
  for (const e of ENCOUNTERS) {
    const key = `${e.zone}:${e.x}:${e.z}`;
    assert.ok(!seen.has(key), `encounter ${e.id}: duplicate position ${key}`);
    seen.add(key);
  }
});

test("no two finds share exact zone+x+z", () => {
  const seen = new Set<string>();
  for (const f of FINDS) {
    const key = `${f.zone}:${f.x}:${f.z}`;
    assert.ok(!seen.has(key), `find ${f.id}: duplicate position ${key}`);
    seen.add(key);
  }
});

// ------------------------------------------------------------------ 3. item references

test("encounter need items resolve in ITEMS", () => {
  for (const e of ENCOUNTERS) {
    if (e.need) {
      assert.ok(e.need in ITEMS, `encounter ${e.id}: need item ${e.need} not in ITEMS`);
    }
  }
});

test("encounter reward items resolve in ITEMS with positive integer quantities and no duplicates", () => {
  for (const e of ENCOUNTERS) {
    if (!e.reward) continue;
    const seen = new Set<string>();
    for (const [itemId, n] of e.reward) {
      assert.ok(itemId in ITEMS, `encounter ${e.id}: reward item ${itemId} not in ITEMS`);
      assert.ok(Number.isInteger(n) && n > 0, `encounter ${e.id}: reward ${itemId} quantity ${n} not a positive integer`);
      assert.ok(!seen.has(itemId), `encounter ${e.id}: duplicate reward item ${itemId}`);
      seen.add(itemId);
    }
  }
});

test("find loot items resolve in ITEMS with positive integer quantities and no duplicates", () => {
  for (const f of FINDS) {
    if (!f.loot) continue;
    const seen = new Set<string>();
    for (const [itemId, n] of f.loot) {
      assert.ok(itemId in ITEMS, `find ${f.id}: loot item ${itemId} not in ITEMS`);
      assert.ok(Number.isInteger(n) && n > 0, `find ${f.id}: loot ${itemId} quantity ${n} not a positive integer`);
      assert.ok(!seen.has(itemId), `find ${f.id}: duplicate loot item ${itemId}`);
      seen.add(itemId);
    }
  }
});

test("bounty item rewards resolve in ITEMS with positive integer quantities", () => {
  for (const b of BOUNTIES) {
    if (!b.item) continue;
    const [itemId, n] = b.item;
    assert.ok(itemId in ITEMS, `bounty ${b.id}: item ${itemId} not in ITEMS`);
    assert.ok(Number.isInteger(n) && n > 0, `bounty ${b.id}: item ${itemId} quantity ${n} not a positive integer`);
  }
});

// ------------------------------------------------------------------ 4. encounter field sanity

const VALID_KINDS = new Set(["cart", "traveller", "toll", "pedlar", "pilgrim", "messenger"]);
const VALID_WHEN = new Set(["any", "night", "day"]);

test("encounter kind is one of the six valid kinds", () => {
  for (const e of ENCOUNTERS) {
    assert.ok(VALID_KINDS.has(e.kind), `encounter ${e.id}: invalid kind ${e.kind}`);
  }
});

test("encounter when (if present) is any|night|day", () => {
  for (const e of ENCOUNTERS) {
    if (e.when !== undefined) {
      assert.ok(VALID_WHEN.has(e.when), `encounter ${e.id}: invalid when ${e.when}`);
    }
  }
});

test("encounter chanceDays (if present) is integer >= 2", () => {
  for (const e of ENCOUNTERS) {
    if (e.chanceDays !== undefined) {
      assert.ok(Number.isInteger(e.chanceDays) && e.chanceDays >= 2, `encounter ${e.id}: chanceDays ${e.chanceDays} not integer >= 2`);
    }
  }
});

test("encounter toll (if present) is positive integer and kind is toll", () => {
  for (const e of ENCOUNTERS) {
    if (e.toll !== undefined) {
      assert.ok(Number.isInteger(e.toll) && e.toll > 0, `encounter ${e.id}: toll ${e.toll} not a positive integer`);
      assert.equal(e.kind, "toll", `encounter ${e.id}: has toll but kind is ${e.kind}, not toll`);
    }
  }
});

test("encounter name, role, label are non-empty strings", () => {
  for (const e of ENCOUNTERS) {
    assert.ok(typeof e.name === "string" && e.name.length > 0, `encounter ${e.id}: empty name`);
    assert.ok(typeof e.role === "string" && e.role.length > 0, `encounter ${e.id}: empty role`);
    assert.ok(typeof e.label === "string" && e.label.length > 0, `encounter ${e.id}: empty label`);
  }
});

test("encounter lines is a non-empty array of non-empty strings", () => {
  for (const e of ENCOUNTERS) {
    assert.ok(Array.isArray(e.lines) && e.lines.length > 0, `encounter ${e.id}: lines empty or not array`);
    for (let i = 0; i < e.lines.length; i++) {
      assert.ok(typeof e.lines[i] === "string" && e.lines[i].length > 0, `encounter ${e.id}: lines[${i}] empty`);
    }
  }
});

test("encounter with need also has non-empty needLines", () => {
  for (const e of ENCOUNTERS) {
    if (e.need) {
      assert.ok(Array.isArray(e.needLines) && e.needLines!.length > 0, `encounter ${e.id}: has need but needLines empty/missing`);
      for (let i = 0; i < e.needLines!.length; i++) {
        assert.ok(typeof e.needLines![i] === "string" && e.needLines![i].length > 0, `encounter ${e.id}: needLines[${i}] empty`);
      }
    }
  }
});

test("encounter kinds are unique across encounters (one encounter per kind)", () => {
  const kindMap = new Map<string, string>();
  for (const e of ENCOUNTERS) {
    assert.ok(!kindMap.has(e.kind), `encounter ${e.id}: kind ${e.kind} already used by ${kindMap.get(e.kind)}`);
    kindMap.set(e.kind, e.id);
  }
});

// ------------------------------------------------------------------ 5. find sanity

const VALID_FIND_KINDS = new Set(["cache", "stone", "grave", "vein"]);

test("find kind is one of cache|stone|grave|vein and text is non-empty", () => {
  for (const f of FINDS) {
    assert.ok(VALID_FIND_KINDS.has(f.kind), `find ${f.id}: invalid kind ${f.kind}`);
    assert.ok(typeof f.text === "string" && f.text.length > 0, `find ${f.id}: empty text`);
  }
});

test("cache finds have non-empty loot", () => {
  for (const f of FINDS) {
    if (f.kind === "cache") {
      assert.ok(Array.isArray(f.loot) && f.loot!.length > 0, `find ${f.id}: cache with empty/missing loot`);
    }
  }
});

test("stone finds have no loot", () => {
  for (const f of FINDS) {
    if (f.kind === "stone") {
      assert.ok(!f.loot || f.loot.length === 0, `find ${f.id}: stone should have no loot`);
    }
  }
});

// ------------------------------------------------------------------ 6. bounty sanity

test("bounty kinds are non-empty, unique within each bounty, and resolve in BEASTS", () => {
  for (const b of BOUNTIES) {
    assert.ok(Array.isArray(b.kinds) && b.kinds.length > 0, `bounty ${b.id}: kinds empty`);
    const seen = new Set<string>();
    for (const k of b.kinds) {
      assert.ok(k in BEASTS, `bounty ${b.id}: kind ${k} not in BEASTS`);
      assert.ok(!seen.has(k), `bounty ${b.id}: duplicate kind ${k}`);
      seen.add(k);
    }
  }
});

test("bounty n, level, crowns are positive integers and level <= 30", () => {
  for (const b of BOUNTIES) {
    assert.ok(Number.isInteger(b.n) && b.n > 0, `bounty ${b.id}: n=${b.n} not a positive integer`);
    assert.ok(Number.isInteger(b.level) && b.level > 0, `bounty ${b.id}: level=${b.level} not a positive integer`);
    assert.ok(b.level <= 30, `bounty ${b.id}: level=${b.level} exceeds 30`);
    assert.ok(Number.isInteger(b.crowns) && b.crowns > 0, `bounty ${b.id}: crowns=${b.crowns} not a positive integer`);
  }
});

test("bounty name and text are non-empty", () => {
  for (const b of BOUNTIES) {
    assert.ok(typeof b.name === "string" && b.name.length > 0, `bounty ${b.id}: empty name`);
    assert.ok(typeof b.text === "string" && b.text.length > 0, `bounty ${b.id}: empty text`);
  }
});

test("pickBounties returns 3 unique valid ids within level+2 for sample combos", () => {
  const bountyById = new Map(BOUNTIES.map((b) => [b.id, b]));
  const samples: [string, number][] = [
    ["2026-01-01", 1],
    ["2026-06-15", 8],
    ["2026-12-31", 20],
  ];
  for (const [day, level] of samples) {
    const ids = pickBounties(day, level);
    assert.equal(ids.length, 3, `pickBounties(${day},${level}): expected 3 ids, got ${ids.length}`);
    const unique = new Set(ids);
    assert.equal(unique.size, 3, `pickBounties(${day},${level}): ids not unique`);
    for (const id of ids) {
      const b = bountyById.get(id);
      assert.ok(b, `pickBounties(${day},${level}): id ${id} not in BOUNTIES`);
      assert.ok(b!.level <= level + 2, `pickBounties(${day},${level}): bounty ${id} level ${b!.level} > level+2 (${level + 2})`);
    }
  }
});

// ------------------------------------------------------------------ 7. discovery tie-in

test("SURVEY_SIZE is positive", () => {
  assert.ok(Number.isInteger(SURVEY_SIZE) && SURVEY_SIZE > 0, `SURVEY_SIZE=${SURVEY_SIZE} not a positive integer`);
});

test("decodeSurvey of undefined and garbage gives all-zero bytes of correct length", () => {
  const expectedLen = (SURVEY_SIZE * SURVEY_SIZE) / 8;
  for (const input of [undefined, "xyz", "ab", "00".repeat(expectedLen - 1)]) {
    const bytes = decodeSurvey(input);
    assert.equal(bytes.length, expectedLen, `decodeSurvey(${JSON.stringify(input)}): wrong length`);
    assert.ok(bytes.every((b) => b === 0), `decodeSurvey(${JSON.stringify(input)}): not all zero`);
  }
});

test("encode/decode round-trip preserves bytes and hex length", () => {
  const expectedLen = (SURVEY_SIZE * SURVEY_SIZE) / 8;
  const bytes = new Uint8Array(expectedLen);
  bytes[0] = 0xff;
  bytes[expectedLen - 1] = 0x42;
  const hex = encodeSurvey(bytes);
  assert.equal(hex.length, expectedLen * 2, "encoded hex wrong length");
  const decoded = decodeSurvey(hex);
  assert.deepEqual(decoded, bytes, "round-trip mismatch");
});

test("exploredPercent of empty is 0 and of all-0xff is 100", () => {
  const expectedLen = (SURVEY_SIZE * SURVEY_SIZE) / 8;
  const empty = new Uint8Array(expectedLen);
  assert.equal(exploredPercent(empty), 0, "empty survey should be 0%");
  const full = new Uint8Array(expectedLen).fill(0xff);
  assert.equal(exploredPercent(full), 100, "full survey should be 100%");
});

test("revealSurvey works for every encounter position", () => {
  for (const e of ENCOUNTERS) {
    const survey: Discovery = {};
    const w = toWorld(e.zone, e.x, e.z);
    const changed = revealSurvey(survey, e.zone, w.x, w.z);
    assert.ok(changed, `encounter ${e.id}: revealSurvey should return true`);
    assert.ok(typeof survey[e.zone] === "string" && survey[e.zone]!.length > 0, `encounter ${e.id}: survey not written`);
    const b = ZONES[e.zone].bounds;
    const bytes = decodeSurvey(survey[e.zone]);
    assert.ok(pointRevealed(bytes, b, e.x, e.z), `encounter ${e.id}: point not revealed`);
    const pct = exploredPercent(bytes);
    assert.ok(pct > 0 && pct <= 100, `encounter ${e.id}: exploredPercent=${pct} out of range`);
  }
});

test("revealSurvey works for every find position", () => {
  for (const f of FINDS) {
    const survey: Discovery = {};
    const w = toWorld(f.zone, f.x, f.z);
    const changed = revealSurvey(survey, f.zone, w.x, w.z);
    assert.ok(changed, `find ${f.id}: revealSurvey should return true`);
    assert.ok(typeof survey[f.zone] === "string" && survey[f.zone]!.length > 0, `find ${f.id}: survey not written`);
    const b = ZONES[f.zone].bounds;
    const bytes = decodeSurvey(survey[f.zone]);
    assert.ok(pointRevealed(bytes, b, f.x, f.z), `find ${f.id}: point not revealed`);
    const pct = exploredPercent(bytes);
    assert.ok(pct > 0 && pct <= 100, `find ${f.id}: exploredPercent=${pct} out of range`);
  }
});

test("revealSurvey with NaN coords or negative radius returns false and writes nothing", () => {
  const survey: Discovery = {};
  assert.equal(revealSurvey(survey, "over", NaN, 0), false, "NaN x should return false");
  assert.equal(Object.keys(survey).length, 0, "NaN x should not write");
  assert.equal(revealSurvey(survey, "over", 0, NaN), false, "NaN z should return false");
  assert.equal(Object.keys(survey).length, 0, "NaN z should not write");
  assert.equal(revealSurvey(survey, "over", 0, 0, -5), false, "negative radius should return false");
  assert.equal(Object.keys(survey).length, 0, "negative radius should not write");
});

test("cellRevealed out-of-range returns false", () => {
  const expectedLen = (SURVEY_SIZE * SURVEY_SIZE) / 8;
  const full = new Uint8Array(expectedLen).fill(0xff);
  assert.equal(cellRevealed(full, -1, 0), false, "col -1 should be false");
  assert.equal(cellRevealed(full, 0, -1), false, "row -1 should be false");
  assert.equal(cellRevealed(full, SURVEY_SIZE, 0), false, `col ${SURVEY_SIZE} should be false`);
  assert.equal(cellRevealed(full, 0, SURVEY_SIZE), false, `row ${SURVEY_SIZE} should be false`);
});
