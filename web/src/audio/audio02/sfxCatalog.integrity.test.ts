/**
 * Integrity tests for sfxCatalog.ts
 *
 * Uses node:test + node:assert/strict. No DOM, network, timers, or three.js.
 * All collaborators (Inventory, Pins) are plain fake objects.
 */

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  CUES,
  CUE_IDS,
  directTakes,
  resolveCue,
  coverageReport,
  type CueId,
  type CueDef,
  type Inventory,
  type Pins,
} from './sfxCatalog.ts';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a minimal Inventory from a list of stem strings. */
function inv(stems: string[]): Inventory {
  const map: Record<string, string[]> = {};
  for (const s of stems) map[s] = ['ogg']; // format list doesn't matter for matching
  return { stems: map };
}

const EMPTY_INV: Inventory = inv([]);

const ALL_SURFACE_IDS = ['grass', 'dirt', 'stone', 'wood', 'sand', 'snow', 'water'] as const;

// ---------------------------------------------------------------------------
// 1. CUES / CUE_IDS consistency
// ---------------------------------------------------------------------------

describe('CUES / CUE_IDS consistency', () => {
  it('CUE_IDS is a non-empty array', () => {
    assert.ok(Array.isArray(CUE_IDS));
    assert.ok(CUE_IDS.length > 0);
  });

  it('CUE_IDS keys exactly match Object.keys(CUES)', () => {
    assert.deepStrictEqual([...CUE_IDS].sort(), Object.keys(CUES).sort());
  });

  it('CUE_IDS has no duplicates', () => {
    const set = new Set(CUE_IDS);
    assert.equal(set.size, CUE_IDS.length);
  });

  it('contains all footstep.<surface> cues', () => {
    for (const s of ALL_SURFACE_IDS) {
      assert.ok(CUE_IDS.includes(`footstep.${s}` as CueId), `missing footstep.${s}`);
    }
  });

  it('contains all land.<surface> cues', () => {
    for (const s of ALL_SURFACE_IDS) {
      assert.ok(CUE_IDS.includes(`land.${s}` as CueId), `missing land.${s}`);
    }
  });

  it('contains expected non-surface cues', () => {
    const expected: CueId[] = [
      'gather.chop', 'gather.fell', 'gather.mine', 'gather.break', 'gather.pickup',
      'craft.hammer', 'craft.saw', 'craft.complete', 'craft.fail',
      'combat.swing', 'combat.hit', 'combat.hitHeavy', 'combat.block',
      'ui.click', 'ui.confirm', 'ui.deny',
    ];
    for (const c of expected) {
      assert.ok(CUE_IDS.includes(c), `missing ${c}`);
    }
  });
});

// ---------------------------------------------------------------------------
// 2. Every CueDef shape
// ---------------------------------------------------------------------------

describe('CueDef shape validation', () => {
  it('every cue has required fields with correct types', () => {
    for (const id of CUE_IDS) {
      const def: CueDef = CUES[id];
      assert.ok(Array.isArray(def.all), `${id}.all must be array`);
      assert.ok(def.all.length > 0, `${id}.all must be non-empty`);
      for (const r of def.all) assert.ok(r instanceof RegExp, `${id}.all contains non-RegExp`);
      if (def.not !== undefined) {
        assert.ok(Array.isArray(def.not), `${id}.not must be array`);
        for (const r of def.not) assert.ok(r instanceof RegExp, `${id}.not contains non-RegExp`);
      }
      assert.equal(typeof def.spatial, 'boolean', `${id}.spatial`);
      assert.equal(typeof def.volume, 'number', `${id}.volume`);
      assert.equal(typeof def.pitchJitter, 'number', `${id}.pitchJitter`);
      assert.equal(typeof def.volumeJitter, 'number', `${id}.volumeJitter`);
      assert.equal(typeof def.minIntervalMs, 'number', `${id}.minIntervalMs`);
    }
  });

  it('volume is in (0, 1] for every cue', () => {
    for (const id of CUE_IDS) {
      const v = CUES[id].volume;
      assert.ok(v > 0 && v <= 1, `${id}.volume=${v} out of range`);
    }
  });

  it('pitchJitter and volumeJitter are non-negative', () => {
    for (const id of CUE_IDS) {
      assert.ok(CUES[id].pitchJitter >= 0, `${id}.pitchJitter`);
      assert.ok(CUES[id].volumeJitter >= 0, `${id}.volumeJitter`);
    }
  });

  it('minIntervalMs is positive for every cue', () => {
    for (const id of CUE_IDS) {
      assert.ok(CUES[id].minIntervalMs > 0, `${id}.minIntervalMs`);
    }
  });

  it('maxVoices, when present, is a positive integer', () => {
    for (const id of CUE_IDS) {
      const mv = CUES[id].maxVoices;
      if (mv !== undefined) {
        assert.ok(Number.isInteger(mv) && mv > 0, `${id}.maxVoices=${mv}`);
      }
    }
  });

  it('under, when present, is a non-empty string', () => {
    for (const id of CUE_IDS) {
      const u = CUES[id].under;
      if (u !== undefined) {
        assert.equal(typeof u, 'string');
        assert.ok(u.length > 0);
      }
    }
  });

  it('all footstep cues are spatial', () => {
    for (const s of ALL_SURFACE_IDS) {
      assert.ok(CUES[`footstep.${s}`].spatial, `footstep.${s} should be spatial`);
    }
  });

  it('all ui cues are non-spatial', () => {
    for (const id of CUE_IDS) {
      if (id.startsWith('ui.')) {
        assert.equal(CUES[id].spatial, false, `${id} should not be spatial`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// 3. Fallback chains terminate and point to real cues
// ---------------------------------------------------------------------------

describe('fallback chain integrity', () => {
  it('every fallback target is a valid CueId', () => {
    for (const id of CUE_IDS) {
      const fb = CUES[id].fallback;
      if (fb !== undefined) {
        assert.ok(CUE_IDS.includes(fb), `${id} fallback "${fb}" is not a valid CueId`);
      }
    }
  });

  it('no fallback chain has a cycle', () => {
    for (const id of CUE_IDS) {
      const visited = new Set<CueId>();
      let cur: CueId | undefined = id;
      while (cur) {
        assert.ok(!visited.has(cur), `cycle detected at ${cur} starting from ${id}`);
        visited.add(cur);
        cur = CUES[cur].fallback;
      }
    }
  });

  it('every fallback chain terminates within CUE_IDS.length steps', () => {
    for (const id of CUE_IDS) {
      let cur: CueId | undefined = id;
      let depth = 0;
      while (cur) {
        depth++;
        assert.ok(depth <= CUE_IDS.length, `chain from ${id} exceeds max depth`);
        cur = CUES[cur].fallback;
      }
    }
  });

  it('land.* cues fall back to their matching footstep.*', () => {
    for (const s of ALL_SURFACE_IDS) {
      const landCue = `land.${s}` as CueId;
      assert.equal(CUES[landCue].fallback, `footstep.${s}`, `${landCue} fallback`);
    }
  });
});

// ---------------------------------------------------------------------------
// 4. directTakes — pattern matching behaviour
// ---------------------------------------------------------------------------

describe('directTakes pattern matching', () => {
  it('returns empty array for empty inventory', () => {
    assert.deepStrictEqual(directTakes('footstep.grass', EMPTY_INV), []);
  });

  it('matches a stem under default "sfx/" prefix', () => {
    const i = inv(['sfx/footstep_grass_01']);
    const takes = directTakes('footstep.grass', i);
    assert.ok(takes.includes('sfx/footstep_grass_01'));
  });

  it('does not match stems outside the "sfx/" prefix by default', () => {
    const i = inv(['music/footstep_grass_01']);
    assert.deepStrictEqual(directTakes('footstep.grass', i), []);
  });

  it('applies "not" filters to exclude stems', () => {
    // footstep.grass has not: [/land/i, ...NOT_GATHER]
    const i = inv(['sfx/footstep_grass_01', 'sfx/land_grass_01']);
    const takes = directTakes('footstep.grass', i);
    assert.ok(!takes.includes('sfx/land_grass_01'), 'land stem should be excluded');
  });

  it('requires ALL patterns to match (conjunction)', () => {
    // footstep.grass needs STEP and /grass|meadow|leaf|leaves/i
    const i = inv(['sfx/footstep_stone_01']); // has STEP but not grass
    assert.deepStrictEqual(directTakes('footstep.grass', i), []);
  });

  it('returns sorted results', () => {
    const i = inv(['sfx/footstep_grass_03', 'sfx/footstep_grass_01', 'sfx/footstep_grass_02']);
    const takes = directTakes('footstep.grass', i);
    assert.deepStrictEqual(takes, [...takes].sort());
  });

  it('gather.chop matches "chop" stems but not footstep stems', () => {
    const i = inv(['sfx/chop_wood_01', 'sfx/footstep_wood_01']);
    const takes = directTakes('gather.chop', i);
    assert.ok(takes.includes('sfx/chop_wood_01'));
    assert.ok(!takes.includes('sfx/footstep_wood_01'));
  });

  it('combat.hit excludes heavy/block/chop stems via not filter', () => {
    const i = inv(['sfx/hit_impact_01', 'sfx/heavy_hit_01', 'sfx/block_hit_01', 'sfx/chop_hit_01']);
    const takes = directTakes('combat.hit', i);
    assert.ok(takes.includes('sfx/hit_impact_01'));
    assert.ok(!takes.includes('sfx/heavy_hit_01'));
    assert.ok(!takes.includes('sfx/block_hit_01'));
    assert.ok(!takes.includes('sfx/chop_hit_01'));
  });

  it('ui.click matches "click" but not "confirm"', () => {
    const i = inv(['sfx/ui_click_01', 'sfx/ui_confirm_01']);
    const takes = directTakes('ui.click', i);
    assert.ok(takes.includes('sfx/ui_click_01'));
    assert.ok(!takes.includes('sfx/ui_confirm_01'));
  });
});

// ---------------------------------------------------------------------------
// 5. directTakes — pin behaviour
// ---------------------------------------------------------------------------

describe('directTakes pin behaviour', () => {
  it('pins override pattern matching when stems exist in inventory', () => {
    const i = inv(['sfx/footstep_grass_01', 'sfx/custom_step']);
    const pins: Pins = { 'footstep.grass': ['sfx/custom_step'] };
    const takes = directTakes('footstep.grass', i, pins);
    assert.deepStrictEqual(takes, ['sfx/custom_step']);
  });

  it('pins filter out stems not present in inventory', () => {
    const i = inv(['sfx/footstep_grass_01']);
    const pins: Pins = { 'footstep.grass': ['sfx/nonexistent'] };
    const takes = directTakes('footstep.grass', i, pins);
    assert.deepStrictEqual(takes, []);
  });

  it('empty pin array falls through to pattern matching', () => {
    // Code: if (pinned && pinned.length) — empty array is falsy for .length check
    // NOTE: pinned.length === 0 is falsy, so empty array falls through to pattern matching.
    const i = inv(['sfx/footstep_grass_01']);
    const pins: Pins = { 'footstep.grass': [] };
    const takes = directTakes('footstep.grass', i, pins);
    assert.ok(takes.includes('sfx/footstep_grass_01'));
  });

  it('pins for one cue do not affect another cue', () => {
    const i = inv(['sfx/footstep_grass_01', 'sfx/footstep_dirt_01']);
    const pins: Pins = { 'footstep.grass': ['sfx/footstep_grass_01'] };
    const takes = directTakes('footstep.dirt', i, pins);
    assert.ok(takes.includes('sfx/footstep_dirt_01'));
  });

  it('pins with multiple valid stems returns all that exist', () => {
    const i = inv(['sfx/a', 'sfx/b', 'sfx/c']);
    const pins: Pins = { 'ui.click': ['sfx/a', 'sfx/c'] };
    const takes = directTakes('ui.click', i, pins);
    assert.deepStrictEqual(takes, ['sfx/a', 'sfx/c']);
  });
});

// ---------------------------------------------------------------------------
// 6. resolveCue — fallback behaviour
// ---------------------------------------------------------------------------

describe('resolveCue fallback behaviour', () => {
  it('returns direct takes when available (source === cue)', () => {
    const i = inv(['sfx/footstep_grass_01']);
    const r = resolveCue('footstep.grass', i);
    assert.equal(r.cue, 'footstep.grass');
    assert.equal(r.source, 'footstep.grass');
    assert.ok(r.takes.length > 0);
    assert.deepStrictEqual(r.chain, ['footstep.grass']);
  });

  it('follows fallback when direct takes are empty', () => {
    // footstep.snow falls back to footstep.dirt
    const i = inv(['sfx/footstep_dirt_01']);
    const r = resolveCue('footstep.snow', i);
    assert.equal(r.cue, 'footstep.snow');
    assert.equal(r.source, 'footstep.dirt');
    assert.ok(r.takes.includes('sfx/footstep_dirt_01'));
    assert.ok(r.chain.includes('footstep.snow'));
    assert.ok(r.chain.includes('footstep.dirt'));
  });

  it('follows multi-step fallback chains', () => {
    // footstep.sand -> footstep.dirt -> footstep.stone
    const i = inv(['sfx/footstep_stone_01']);
    const r = resolveCue('footstep.sand', i);
    assert.equal(r.source, 'footstep.stone');
    assert.deepStrictEqual(r.chain, ['footstep.sand', 'footstep.dirt', 'footstep.stone']);
  });

  it('returns source=null and empty takes when entire chain is empty', () => {
    const r = resolveCue('footstep.grass', EMPTY_INV);
    assert.equal(r.source, null);
    assert.deepStrictEqual(r.takes, []);
  });

  it('chain always starts with the requested cue', () => {
    const r = resolveCue('combat.hitHeavy', EMPTY_INV);
    assert.equal(r.chain[0], 'combat.hitHeavy');
  });

  it('land.grass resolves through footstep.grass fallback', () => {
    // land.grass -> footstep.grass -> footstep.dirt -> footstep.stone
    const i = inv(['sfx/footstep_dirt_01']);
    const r = resolveCue('land.grass', i);
    assert.equal(r.cue, 'land.grass');
    assert.equal(r.source, 'footstep.dirt');
    assert.ok(r.chain.includes('land.grass'));
    assert.ok(r.chain.includes('footstep.grass'));
    assert.ok(r.chain.includes('footstep.dirt'));
  });

  it('resolveCue respects pins', () => {
    const i = inv(['sfx/custom']);
    const pins: Pins = { 'footstep.grass': ['sfx/custom'] };
    const r = resolveCue('footstep.grass', i, pins);
    assert.deepStrictEqual(r.takes, ['sfx/custom']);
    assert.equal(r.source, 'footstep.grass');
  });

  it('resolveCue handles cycle-like fallback gracefully (code uses chain.includes guard)', () => {
    // The code checks `!chain.includes(cur)` to prevent infinite loops.
    // With the real CUES there are no cycles (tested above), but the guard exists.
    // We just verify the function terminates for every cue with empty inventory.
    for (const id of CUE_IDS) {
      const r = resolveCue(id, EMPTY_INV);
      assert.equal(r.cue, id);
      // Must terminate — source is null or a valid cue
      assert.ok(r.source === null || CUE_IDS.includes(r.source));
    }
  });
});

// ---------------------------------------------------------------------------
// 7. coverageReport output
// ---------------------------------------------------------------------------

describe('coverageReport', () => {
  it('returns a string', () => {
    const report = coverageReport(EMPTY_INV);
    assert.equal(typeof report, 'string');
  });

  it('first line is a summary with counts', () => {
    const report = coverageReport(EMPTY_INV);
    const firstLine = report.split('\n')[0];
    assert.match(firstLine, /^Cue coverage:/);
    assert.match(firstLine, /\bown\b/);
    assert.match(firstLine, /\bfallback\b/);
    assert.match(firstLine, /\bsilent\b/);
  });

  it('has one detail line per cue after the summary', () => {
    const report = coverageReport(EMPTY_INV);
    const lines = report.split('\n');
    // First line is summary, rest are per-cue
    assert.equal(lines.length, CUE_IDS.length + 1);
  });

  it('all cues are SILENT with empty inventory', () => {
    const report = coverageReport(EMPTY_INV);
    const firstLine = report.split('\n')[0];
    // "0 own, 0 fallback, N silent" where N = CUE_IDS.length
    assert.match(firstLine, new RegExp(`${CUE_IDS.length} silent`));
  });

  it('marks direct matches as OK', () => {
    const i = inv(['sfx/footstep_grass_01']);
    const report = coverageReport(i);
    const grassLine = report.split('\n').find((l) => l.includes('footstep.grass'));
    assert.ok(grassLine);
    assert.match(grassLine, /^OK\s/);
  });

  it('marks fallback matches as FALLBACK with via annotation', () => {
    // footstep.snow -> footstep.dirt; provide only dirt
    const i = inv(['sfx/footstep_dirt_01']);
    const report = coverageReport(i);
    const snowLine = report.split('\n').find((l) => l.includes('footstep.snow'));
    assert.ok(snowLine);
    assert.match(snowLine, /^FALLBACK/);
    assert.match(snowLine, /via footstep\.dirt/);
  });

  it('marks unresolvable cues as SILENT', () => {
    const report = coverageReport(EMPTY_INV);
    const clickLine = report.split('\n').find((l) => /^SILENT\s+ui\.click\s/.test(l));
    assert.ok(clickLine);
    assert.match(clickLine, /^SILENT/);
  });

  it('summary counts are consistent with detail lines', () => {
    const i = inv(['sfx/footstep_grass_01', 'sfx/footstep_dirt_01']);
    const report = coverageReport(i);
    const lines = report.split('\n');
    const details = lines.slice(1);
    const okCount = details.filter((l) => l.startsWith('OK')).length;
    const fbCount = details.filter((l) => l.startsWith('FALLBACK')).length;
    const silentCount = details.filter((l) => l.startsWith('SILENT')).length;
    assert.equal(okCount + fbCount + silentCount, CUE_IDS.length);
    const firstLine = lines[0];
    assert.match(firstLine, new RegExp(`${okCount} own`));
    assert.match(firstLine, new RegExp(`${fbCount} fallback`));
    assert.match(firstLine, new RegExp(`${silentCount} silent`));
  });

  it('coverageReport respects pins', () => {
    const i = inv(['sfx/my_custom_click']);
    const pins: Pins = { 'ui.click': ['sfx/my_custom_click'] };
    const report = coverageReport(i, pins);
    const clickLine = report.split('\n').find((l) => /^OK\s+ui\.click\s/.test(l)); // not the gather.pickup FALLBACK line mentioning ui.click
    assert.ok(clickLine);
    assert.match(clickLine, /^OK\s/);
    assert.match(clickLine, /my_custom_click/);
  });
});
