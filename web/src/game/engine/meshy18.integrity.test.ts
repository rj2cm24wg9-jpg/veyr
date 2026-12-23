import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MESHY_CREDIT_LINE,
  MESHY18_MODEL_DIR,
  MESHY18,
  MESHY18_HELD,
  meshy18Url,
  meshy18ByKey,
  meshy18Ktx2Urls,
  resolveMeshy18Held,
} from './meshy18.ts';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

test('MESHY_CREDIT_LINE is the expected attribution string', () => {
  assert.equal(MESHY_CREDIT_LINE, 'Model created with Meshy – CC BY 4.0 License');
});

test('MESHY18_MODEL_DIR is /models/', () => {
  assert.equal(MESHY18_MODEL_DIR, '/models/');
});

// ---------------------------------------------------------------------------
// MESHY18 registry – uniqueness
// ---------------------------------------------------------------------------

test('all keys are unique', () => {
  const keys = MESHY18.map((a) => a.key);
  assert.equal(new Set(keys).size, keys.length);
});

test('all files are unique', () => {
  const files = MESHY18.map((a) => a.file);
  assert.equal(new Set(files).size, files.length);
});

test('registry contains exactly 6 assets', () => {
  assert.equal(MESHY18.length, 6);
});

// ---------------------------------------------------------------------------
// meshy18Url
// ---------------------------------------------------------------------------

test('meshy18Url prepends model dir to filename', () => {
  assert.equal(meshy18Url('foo.glb'), '/models/foo.glb');
});

test('meshy18Url works for a real registry file', () => {
  assert.equal(meshy18Url('shared_shield_round_wood.glb'), '/models/shared_shield_round_wood.glb');
});

// ---------------------------------------------------------------------------
// meshy18ByKey
// ---------------------------------------------------------------------------

test('meshy18ByKey returns the asset for a known key', () => {
  const asset = meshy18ByKey('over_tree_pine_solitary');
  assert.ok(asset);
  assert.equal(asset.file, 'over_tree_pine_solitary.glb');
  assert.equal(asset.gateClass, 'tree');
});

test('meshy18ByKey returns undefined for an unknown key', () => {
  assert.equal(meshy18ByKey('nonexistent_key'), undefined);
});

// ---------------------------------------------------------------------------
// meshy18Ktx2Urls – GLBs only, no .ktx2 impostor
// ---------------------------------------------------------------------------

test('meshy18Ktx2Urls returns 8 URLs (6 main + 2 pine LODs)', () => {
  const urls = meshy18Ktx2Urls();
  assert.equal(urls.length, 8);
});

test('meshy18Ktx2Urls includes pine LOD files', () => {
  const urls = meshy18Ktx2Urls();
  assert.ok(urls.includes('/models/over_tree_pine_solitary_lod1.glb'));
  assert.ok(urls.includes('/models/over_tree_pine_solitary_lod2.glb'));
});

test('meshy18Ktx2Urls does not include the .ktx2 impostor', () => {
  const urls = meshy18Ktx2Urls();
  const hasKtx2 = urls.some((u) => u.endsWith('.ktx2'));
  assert.equal(hasKtx2, false);
});

test('meshy18Ktx2Urls includes every main GLB', () => {
  const urls = meshy18Ktx2Urls();
  for (const a of MESHY18) {
    assert.ok(urls.includes('/models/' + a.file), `missing main GLB for ${a.key}`);
  }
});

// ---------------------------------------------------------------------------
// MESHY18_HELD – derived held-item map
// ---------------------------------------------------------------------------

test('MESHY18_HELD has exactly 2 entries (both shield item ids)', () => {
  assert.equal(MESHY18_HELD.size, 2);
});

test('MESHY18_HELD entries reference a real registry key with a valid hand slot', () => {
  const validSlots = new Set(['handslot.r', 'handslot.l']);
  const registryKeys = new Set(MESHY18.map((a) => a.key));

  for (const [itemId, { key, slot }] of MESHY18_HELD) {
    assert.ok(registryKeys.has(key), `${itemId} references unknown key "${key}"`);
    assert.ok(validSlots.has(slot), `${itemId} has invalid slot "${slot}"`);
  }
});

test('MESHY18_HELD maps arm_stump_shield to the round wood shield on handslot.l', () => {
  const entry = MESHY18_HELD.get('arm_stump_shield');
  assert.ok(entry);
  assert.equal(entry.key, 'shared_shield_round_wood');
  assert.equal(entry.slot, 'handslot.l');
});

test('MESHY18_HELD maps arm_home_bronze_shield to the round wood shield on handslot.l', () => {
  const entry = MESHY18_HELD.get('arm_home_bronze_shield');
  assert.ok(entry);
  assert.equal(entry.key, 'shared_shield_round_wood');
  assert.equal(entry.slot, 'handslot.l');
});

// ---------------------------------------------------------------------------
// resolveMeshy18Held – hit and miss
// ---------------------------------------------------------------------------

test('resolveMeshy18Held returns shield visual for shield moveset', () => {
  const result = resolveMeshy18Held({ id: 'arm_stump_shield', family: 'shield', moveset: 'shield' });
  assert.ok(result);
  assert.equal(result.key, 'shared_shield_round_wood');
  assert.equal(result.slot, 'handslot.l');
});

test('resolveMeshy18Held returns null for non-shield moveset', () => {
  assert.equal(resolveMeshy18Held({ id: 'wpn_iron_axe', family: 'axe', moveset: 'axe' }), null);
});

test('resolveMeshy18Held returns null for empty moveset', () => {
  assert.equal(resolveMeshy18Held({ id: 'misc', family: 'misc', moveset: '' }), null);
});
