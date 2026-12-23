import test from 'node:test';
import assert from 'node:assert/strict';

import { SFX_PINS } from './sfxPins.config.ts';

// ---------------------------------------------------------------------------
// SFX_PINS shape
// ---------------------------------------------------------------------------

test('SFX_PINS is a plain object', () => {
  assert.equal(typeof SFX_PINS, 'object');
  assert.ok(SFX_PINS !== null);
  assert.ok(!Array.isArray(SFX_PINS));
});

test('every key is a non-empty string', () => {
  for (const key of Object.keys(SFX_PINS)) {
    assert.equal(typeof key, 'string', `key should be a string: ${String(key)}`);
    assert.ok(key.length > 0, 'key must not be empty');
  }
});

test('every pinned value is a non-empty array of non-empty strings', () => {
  for (const [key, stems] of Object.entries(SFX_PINS)) {
    assert.ok(Array.isArray(stems), `value for "${key}" should be an array`);
    assert.ok(stems.length > 0, `pin "${key}" must list at least one stem`);
    for (const stem of stems) {
      assert.equal(typeof stem, 'string', `stem in "${key}" should be a string`);
      assert.ok(stem.length > 0, `stem in "${key}" must not be empty`);
    }
  }
});

// ---------------------------------------------------------------------------
// No duplicate pin targets across cues
// ---------------------------------------------------------------------------

test('no stem appears in more than one pin entry', () => {
  const seen = new Map<string, string>(); // stem → first cue key
  for (const [key, stems] of Object.entries(SFX_PINS)) {
    for (const stem of stems) {
      const prev = seen.get(stem);
      assert.equal(
        prev,
        undefined,
        `stem "${stem}" is pinned in both "${prev}" and "${key}"`,
      );
      seen.set(stem, key);
    }
  }
});
