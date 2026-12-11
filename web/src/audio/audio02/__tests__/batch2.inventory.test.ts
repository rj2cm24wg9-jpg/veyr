/**
 * Runs against the REAL generated inventory, if present.
 * Generate it first:  node tools/audio02/inventory.mjs
 * Skipped (not failed) when the file doesn't exist.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CUE_IDS, resolveCue, type Inventory } from '../sfxCatalog.ts';
import { SFX_PINS } from '../sfxPins.config.ts';

const PATH = resolve(import.meta.dirname, '../audioInventory.generated.json');
const present = existsSync(PATH);

describe('real inventory coverage', { skip: !present && 'run node tools/audio02/inventory.mjs first' }, () => {
  const inv = present ? (JSON.parse(readFileSync(PATH, 'utf8')) as Inventory) : { stems: {} };

  it('every pinned stem exists on disk', () => {
    for (const [cue, stems] of Object.entries(SFX_PINS)) {
      for (const s of stems ?? []) assert.ok(s in inv.stems, `${cue}: pinned stem not on disk: ${s}`);
    }
  });

  it('no cue is silent (own takes or a fallback)', () => {
    const silent = CUE_IDS.filter((c) => resolveCue(c, inv, SFX_PINS).source === null);
    assert.deepEqual(silent, [], `silent cues — pin stems or add files: ${silent.join(', ')}`);
  });

  it('core surfaces have ≥ 2 takes of their own (variation)', () => {
    for (const c of ['footstep.grass', 'footstep.dirt', 'footstep.stone', 'footstep.wood'] as const) {
      const r = resolveCue(c, inv, SFX_PINS);
      assert.equal(r.source, c, `${c} is using fallback ${r.source}`);
      assert.ok(r.takes.length >= 2, `${c} has ${r.takes.length} take(s)`);
    }
  });

  it('every SFX stem ships in both a Opus-family format and m4a', () => {
    const bad = Object.entries(inv.stems)
      .filter(([s]) => s.startsWith('sfx/'))
      .filter(([, e]) => !(e.includes('m4a') && e.some((x) => ['opus', 'webm', 'ogg'].includes(x))));
    assert.deepEqual(bad, []);
  });
});
