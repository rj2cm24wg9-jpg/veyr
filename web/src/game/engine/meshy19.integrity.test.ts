import test, { describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  MESHY_CREDIT_LINE,
  MESHY19_MODEL_DIR,
  MESHY19,
  MESHY19_HELD,
  MESHY19_HELD_FALLBACKS,
  meshy19Url,
  meshy19ByKey,
  meshy19Ktx2Urls,
} from './meshy19.ts';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

describe('constants', () => {
  test('MESHY_CREDIT_LINE is a non-empty string containing Meshy', () => {
    assert.ok(MESHY_CREDIT_LINE.length > 0);
    assert.ok(MESHY_CREDIT_LINE.includes('Meshy'));
    assert.ok(MESHY_CREDIT_LINE.includes('CC BY 4.0'));
  });

  test('MESHY19_MODEL_DIR equals /models/', () => {
    assert.equal(MESHY19_MODEL_DIR, '/models/');
  });
});

// ---------------------------------------------------------------------------
// MESHY19 array basics
// ---------------------------------------------------------------------------

describe('MESHY19 array', () => {
  test('contains exactly 8 assets', () => {
    assert.equal(MESHY19.length, 8);
  });

  test('all keys are unique', () => {
    const keys = MESHY19.map((a) => a.key);
    assert.equal(new Set(keys).size, keys.length, 'duplicate keys found');
  });

  test('all files are unique', () => {
    const files = MESHY19.map((a) => a.file);
    assert.equal(new Set(files).size, files.length, 'duplicate files found');
  });

  test('every file ends with .glb', () => {
    for (const a of MESHY19) {
      assert.ok(a.file.endsWith('.glb'), `${a.key} file does not end with .glb`);
    }
  });

  test('every key matches file without .glb extension', () => {
    for (const a of MESHY19) {
      assert.equal(a.key, a.file.replace(/\.glb$/, ''), `${a.key} does not match file stem`);
    }
  });

  test('every asset has licence CC-BY-4.0 and basis library-plus-terms', () => {
    for (const a of MESHY19) {
      assert.equal(a.licence, 'CC-BY-4.0', `${a.key} licence`);
      assert.equal(a.licenceBasis, 'library-plus-terms', `${a.key} licenceBasis`);
    }
  });

  test('every sourceFile is a non-empty string', () => {
    for (const a of MESHY19) {
      assert.ok(a.sourceFile.length > 0, `${a.key} sourceFile is empty`);
    }
  });

  test('tris is a positive integer for every asset', () => {
    for (const a of MESHY19) {
      assert.ok(Number.isInteger(a.tris) && a.tris > 0, `${a.key} tris=${a.tris}`);
    }
  });

  test('rig is either "none" or "meshy"', () => {
    for (const a of MESHY19) {
      assert.ok(a.rig === 'none' || a.rig === 'meshy', `${a.key} rig=${a.rig}`);
    }
  });
});

// ---------------------------------------------------------------------------
// Role coverage
// ---------------------------------------------------------------------------

describe('roles', () => {
  test('held assets: hammer and crossbow', () => {
    const held = MESHY19.filter((a) => a.role.kind === 'held');
    assert.equal(held.length, 2);
    const keys = held.map((a) => a.key).sort();
    assert.deepEqual(keys, ['shared_tool_hammer_builder', 'shared_weapon_crossbow_a']);
    for (const a of held) {
      assert.ok(a.role.kind === 'held');
      assert.equal(a.role.slot, 'handslot.r');
      assert.ok(Array.isArray(a.role.itemIds));
      assert.ok(a.role.fallback.kind === 'prop');
    }
  });

  test('scatter assets: tree, wolf, rock', () => {
    const scatter = MESHY19.filter((a) => a.role.kind === 'scatter');
    assert.equal(scatter.length, 3);
    const replaces = scatter.map((a) => {
      assert.ok(a.role.kind === 'scatter');
      return a.role.replaces;
    }).sort();
    assert.deepEqual(replaces, ['rock', 'tree', 'wolf']);
  });

  test('encounter asset: warlord', () => {
    const enc = MESHY19.filter((a) => a.role.kind === 'encounter');
    assert.equal(enc.length, 1);
    assert.equal(enc[0].key, 'shared_boss_warlord_ironclad');
    assert.ok(enc[0].role.kind === 'encounter');
    assert.equal(enc[0].role.slot, 'boss_or_elite');
  });

  test('prop assets: guardian mossmound and drum', () => {
    const props = MESHY19.filter((a) => a.role.kind === 'prop');
    assert.equal(props.length, 2);
    const keys = props.map((a) => a.key).sort();
    assert.deepEqual(keys, ['shared_npc_guardian_mossmound', 'shared_prop_drum_a']);
  });
});

// ---------------------------------------------------------------------------
// LODs
// ---------------------------------------------------------------------------

describe('LODs', () => {
  test('only birch has lods', () => {
    const withLods = MESHY19.filter((a) => a.lods && a.lods.length > 0);
    assert.equal(withLods.length, 1);
    assert.equal(withLods[0].key, 'over_tree_birch_a');
  });

  test('birch has 3 LOD files', () => {
    const birch = MESHY19.find((a) => a.key === 'over_tree_birch_a')!;
    assert.ok(birch.lods);
    assert.equal(birch.lods.length, 3);
    assert.deepEqual([...birch.lods], [
      'over_tree_birch_a_lod1.glb',
      'over_tree_birch_a_lod2.glb',
      'over_tree_birch_a_impostor.glb',
    ]);
  });
});

// ---------------------------------------------------------------------------
// maxInstances
// ---------------------------------------------------------------------------

describe('maxInstances', () => {
  test('only guardian and warlord have maxInstances', () => {
    const capped = MESHY19.filter((a) => a.maxInstances !== undefined);
    assert.equal(capped.length, 2);
    const keys = capped.map((a) => a.key).sort();
    assert.deepEqual(keys, ['shared_boss_warlord_ironclad', 'shared_npc_guardian_mossmound']);
    for (const a of capped) {
      assert.equal(a.maxInstances, 1);
    }
  });
});

// ---------------------------------------------------------------------------
// Skins & animations
// ---------------------------------------------------------------------------

describe('skins and animations', () => {
  test('assets with rig "meshy" have skins >= 1', () => {
    const meshy = MESHY19.filter((a) => a.rig === 'meshy');
    assert.equal(meshy.length, 2); // wolf and warlord
    for (const a of meshy) {
      assert.ok(a.skins >= 1, `${a.key} skins=${a.skins}`);
      assert.ok(a.animations >= 1, `${a.key} animations=${a.animations}`);
    }
  });

  test('assets with rig "none" have skins 0', () => {
    const none = MESHY19.filter((a) => a.rig === 'none');
    for (const a of none) {
      assert.equal(a.skins, 0, `${a.key} skins=${a.skins}`);
      assert.equal(a.animations, 0, `${a.key} animations=${a.animations}`);
    }
  });
});

// ---------------------------------------------------------------------------
// Helper functions
// ---------------------------------------------------------------------------

describe('meshy19Url', () => {
  test('prepends MESHY19_MODEL_DIR', () => {
    assert.equal(meshy19Url('foo.glb'), '/models/foo.glb');
  });

  test('works for an actual asset file', () => {
    const first = MESHY19[0];
    assert.equal(meshy19Url(first.file), `/models/${first.file}`);
  });
});

describe('meshy19ByKey', () => {
  test('returns the correct asset for each key', () => {
    for (const a of MESHY19) {
      const found = meshy19ByKey(a.key);
      assert.ok(found, `missing key ${a.key}`);
      assert.equal(found.key, a.key);
      assert.equal(found.file, a.file);
    }
  });

  test('returns undefined for unknown key', () => {
    assert.equal(meshy19ByKey('nonexistent_key_xyz'), undefined);
  });
});

describe('meshy19Ktx2Urls', () => {
  test('returns an array of strings', () => {
    const urls = meshy19Ktx2Urls();
    assert.ok(Array.isArray(urls));
    for (const u of urls) {
      assert.equal(typeof u, 'string');
    }
  });

  test('includes every main asset URL', () => {
    const urls = new Set(meshy19Ktx2Urls());
    for (const a of MESHY19) {
      assert.ok(urls.has(meshy19Url(a.file)), `missing main URL for ${a.key}`);
    }
  });

  test('includes birch LOD URLs', () => {
    const urls = new Set(meshy19Ktx2Urls());
    const birch = meshy19ByKey('over_tree_birch_a')!;
    for (const lod of birch.lods!) {
      assert.ok(urls.has(meshy19Url(lod)), `missing LOD URL ${lod}`);
    }
  });

  test('total count equals 8 main + 3 birch LODs = 11', () => {
    assert.equal(meshy19Ktx2Urls().length, 11);
  });
});

// ---------------------------------------------------------------------------
// MESHY19_HELD and MESHY19_HELD_FALLBACKS
// ---------------------------------------------------------------------------

describe('MESHY19_HELD', () => {
  test('is a Map', () => {
    assert.ok(MESHY19_HELD instanceof Map);
  });

  test('is empty because all held assets have itemIds []', () => {
    // Both held assets (hammer, crossbow) ship with itemIds: []
    assert.equal(MESHY19_HELD.size, 0);
  });

  test('every entry (if any) references a valid MESHY19 key', () => {
    const validKeys = new Set(MESHY19.map((a) => a.key));
    for (const [, v] of MESHY19_HELD) {
      assert.ok(validKeys.has(v.key), `HELD references unknown key ${v.key}`);
    }
  });
});

describe('MESHY19_HELD_FALLBACKS', () => {
  test('is an array', () => {
    assert.ok(Array.isArray(MESHY19_HELD_FALLBACKS));
  });

  test('contains exactly the two held assets with empty itemIds', () => {
    assert.equal(MESHY19_HELD_FALLBACKS.length, 2);
    const sorted = [...MESHY19_HELD_FALLBACKS].sort();
    assert.deepEqual(sorted, ['shared_tool_hammer_builder', 'shared_weapon_crossbow_a']);
  });

  test('every fallback key exists in MESHY19', () => {
    const validKeys = new Set(MESHY19.map((a) => a.key));
    for (const k of MESHY19_HELD_FALLBACKS) {
      assert.ok(validKeys.has(k), `fallback key ${k} not in MESHY19`);
    }
  });

  test('fallback keys correspond to held roles with empty itemIds', () => {
    for (const k of MESHY19_HELD_FALLBACKS) {
      const asset = meshy19ByKey(k)!;
      assert.equal(asset.role.kind, 'held');
      assert.ok(asset.role.kind === 'held');
      assert.equal(asset.role.itemIds.length, 0);
    }
  });
});
