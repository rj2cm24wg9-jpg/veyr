import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  MESHYENV01,
  MESHYENV01_MODEL_DIR,
  meshyEnv01Url,
  meshyEnv01ByKey,
  meshyEnv01Ktx2Urls,
  MESHY_CREDIT_LINE,
  type MeshyEnv01Asset,
} from './meshy-env01.ts';

// ---------------------------------------------------------------------------
// Registry size
// ---------------------------------------------------------------------------
describe('MESHYENV01 registry size', () => {
  it('contains exactly 36 assets', () => {
    assert.equal(MESHYENV01.length, 36);
  });
});

// ---------------------------------------------------------------------------
// Uniqueness
// ---------------------------------------------------------------------------
describe('MESHYENV01 uniqueness', () => {
  it('all keys are unique', () => {
    const keys = MESHYENV01.map((a) => a.key);
    assert.equal(new Set(keys).size, keys.length);
  });

  it('all file names are unique', () => {
    const files = MESHYENV01.map((a) => a.file);
    assert.equal(new Set(files).size, files.length);
  });

  it('all sourceFile paths are unique', () => {
    const sources = MESHYENV01.map((a) => a.sourceFile);
    assert.equal(new Set(sources).size, sources.length);
  });
});

// ---------------------------------------------------------------------------
// File / key naming conventions
// ---------------------------------------------------------------------------
describe('MESHYENV01 naming conventions', () => {
  it('every file ends with .glb', () => {
    for (const a of MESHYENV01) {
      assert.ok(a.file.endsWith('.glb'), `${a.key}: file "${a.file}" must end with .glb`);
    }
  });

  it('every key equals file without .glb extension', () => {
    for (const a of MESHYENV01) {
      assert.equal(a.key, a.file.replace(/\.glb$/, ''), `${a.key}: key must match file stem`);
    }
  });

  it('every key is lowercase with underscores only', () => {
    const re = /^[a-z0-9_]+$/;
    for (const a of MESHYENV01) {
      assert.ok(re.test(a.key), `${a.key}: key must be lowercase alphanumeric + underscores`);
    }
  });

  it('every LOD file ends with .glb', () => {
    for (const a of MESHYENV01) {
      for (const lod of a.lods ?? []) {
        assert.ok(lod.endsWith('.glb'), `${a.key}: LOD "${lod}" must end with .glb`);
      }
    }
  });

  it('every LOD file starts with the parent key', () => {
    for (const a of MESHYENV01) {
      for (const lod of a.lods ?? []) {
        assert.ok(lod.startsWith(a.key), `${a.key}: LOD "${lod}" must start with key`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Licence fields
// ---------------------------------------------------------------------------
describe('MESHYENV01 licence fields', () => {
  it('every asset has licence CC-BY-4.0', () => {
    for (const a of MESHYENV01) {
      assert.equal(a.licence, 'CC-BY-4.0', `${a.key}`);
    }
  });

  it('every asset has licenceBasis library-plus-terms', () => {
    for (const a of MESHYENV01) {
      assert.equal(a.licenceBasis, 'library-plus-terms', `${a.key}`);
    }
  });
});

// ---------------------------------------------------------------------------
// Rig / skins / animations (all static environment)
// ---------------------------------------------------------------------------
describe('MESHYENV01 static asset fields', () => {
  it('every asset has rig "none"', () => {
    for (const a of MESHYENV01) {
      assert.equal(a.rig, 'none', `${a.key}`);
    }
  });

  it('every asset has 0 skins', () => {
    for (const a of MESHYENV01) {
      assert.equal(a.skins, 0, `${a.key}`);
    }
  });

  it('every asset has 0 animations', () => {
    for (const a of MESHYENV01) {
      assert.equal(a.animations, 0, `${a.key}`);
    }
  });
});

// ---------------------------------------------------------------------------
// Numeric sanity — tris
// ---------------------------------------------------------------------------
describe('MESHYENV01 triangle counts', () => {
  it('every asset has tris > 0', () => {
    for (const a of MESHYENV01) {
      assert.ok(a.tris > 0, `${a.key}: tris must be positive`);
    }
  });

  it('every asset has integer tris', () => {
    for (const a of MESHYENV01) {
      assert.ok(Number.isInteger(a.tris), `${a.key}: tris must be integer`);
    }
  });

  it('hero_prop assets have tris <= 3000', () => {
    for (const a of MESHYENV01) {
      if (a.gateClass === 'hero_prop') {
        assert.ok(a.tris <= 3000, `${a.key}: hero_prop tris ${a.tris} exceeds 3000`);
      }
    }
  });

  it('rock assets have tris <= 5000', () => {
    for (const a of MESHYENV01) {
      if (a.gateClass === 'rock') {
        assert.ok(a.tris <= 5000, `${a.key}: rock tris ${a.tris} exceeds 5000`);
      }
    }
  });

  it('tree assets have tris <= 10000', () => {
    for (const a of MESHYENV01) {
      if (a.gateClass === 'tree') {
        assert.ok(a.tris <= 10000, `${a.key}: tree tris ${a.tris} exceeds 10000`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Gate class distribution
// ---------------------------------------------------------------------------
describe('MESHYENV01 gate classes', () => {
  it('only uses allowed gate classes', () => {
    const allowed = new Set(['hero_prop', 'tree', 'rock']);
    for (const a of MESHYENV01) {
      assert.ok(allowed.has(a.gateClass), `${a.key}: unexpected gateClass "${a.gateClass}"`);
    }
  });

  it('has exactly 3 tree assets', () => {
    assert.equal(MESHYENV01.filter((a) => a.gateClass === 'tree').length, 3);
  });

  it('has exactly 4 rock assets', () => {
    assert.equal(MESHYENV01.filter((a) => a.gateClass === 'rock').length, 4);
  });

  it('has exactly 29 hero_prop assets', () => {
    assert.equal(MESHYENV01.filter((a) => a.gateClass === 'hero_prop').length, 29);
  });
});

// ---------------------------------------------------------------------------
// Roles
// ---------------------------------------------------------------------------
describe('MESHYENV01 roles', () => {
  it('scatter roles only appear on tree gateClass', () => {
    for (const a of MESHYENV01) {
      if (a.role.kind === 'scatter') {
        assert.equal(a.gateClass, 'tree', `${a.key}: scatter must be tree`);
      }
    }
  });

  it('scatter roles always replace "tree"', () => {
    for (const a of MESHYENV01) {
      if (a.role.kind === 'scatter') {
        assert.equal((a.role as { kind: 'scatter'; replaces: string }).replaces, 'tree', `${a.key}`);
      }
    }
  });

  it('prop roles always have area "hearthfen"', () => {
    for (const a of MESHYENV01) {
      if (a.role.kind === 'prop') {
        assert.equal((a.role as { kind: 'prop'; area: string }).area, 'hearthfen', `${a.key}`);
      }
    }
  });

  it('exactly 3 scatter assets and 33 prop assets', () => {
    assert.equal(MESHYENV01.filter((a) => a.role.kind === 'scatter').length, 3);
    assert.equal(MESHYENV01.filter((a) => a.role.kind === 'prop').length, 33);
  });
});

// ---------------------------------------------------------------------------
// LODs
// ---------------------------------------------------------------------------
describe('MESHYENV01 LODs', () => {
  it('only tree assets have LODs', () => {
    for (const a of MESHYENV01) {
      if (a.gateClass !== 'tree') {
        assert.equal(a.lods, undefined, `${a.key}: non-tree should have no lods`);
      }
    }
  });

  it('every tree asset has exactly 3 LOD files', () => {
    for (const a of MESHYENV01) {
      if (a.gateClass === 'tree') {
        assert.ok(a.lods, `${a.key}: tree must have lods`);
        assert.equal(a.lods!.length, 3, `${a.key}: tree must have 3 lods`);
      }
    }
  });

  it('tree LODs follow lod1/lod2/impostor naming', () => {
    for (const a of MESHYENV01) {
      if (a.lods) {
        assert.ok(a.lods[0].includes('_lod1'), `${a.key}: first LOD must be lod1`);
        assert.ok(a.lods[1].includes('_lod2'), `${a.key}: second LOD must be lod2`);
        assert.ok(a.lods[2].includes('_impostor'), `${a.key}: third LOD must be impostor`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// MODEL_DIR constant
// ---------------------------------------------------------------------------
describe('MESHYENV01_MODEL_DIR', () => {
  it('equals /models/', () => {
    assert.equal(MESHYENV01_MODEL_DIR, '/models/');
  });
});

// ---------------------------------------------------------------------------
// meshyEnv01Url helper
// ---------------------------------------------------------------------------
describe('meshyEnv01Url', () => {
  it('prepends MODEL_DIR to a filename', () => {
    assert.equal(meshyEnv01Url('over_tree_apple_a.glb'), '/models/over_tree_apple_a.glb');
  });

  it('works for LOD files', () => {
    assert.equal(meshyEnv01Url('over_tree_apple_a_lod1.glb'), '/models/over_tree_apple_a_lod1.glb');
  });
});

// ---------------------------------------------------------------------------
// meshyEnv01ByKey helper
// ---------------------------------------------------------------------------
describe('meshyEnv01ByKey', () => {
  it('returns the correct asset for a known key', () => {
    const asset = meshyEnv01ByKey('shared_prop_forge_a');
    assert.ok(asset);
    assert.equal(asset.file, 'shared_prop_forge_a.glb');
    assert.equal(asset.tris, 1923);
    assert.equal(asset.gateClass, 'hero_prop');
  });

  it('returns undefined for an unknown key', () => {
    assert.equal(meshyEnv01ByKey('nonexistent_key_xyz'), undefined);
  });

  it('returns the first asset for the first key in the registry', () => {
    const first = MESHYENV01[0];
    const found = meshyEnv01ByKey(first.key);
    assert.equal(found, first);
  });

  it('returns the last asset for the last key in the registry', () => {
    const last = MESHYENV01[MESHYENV01.length - 1];
    const found = meshyEnv01ByKey(last.key);
    assert.equal(found, last);
  });
});

// ---------------------------------------------------------------------------
// meshyEnv01Ktx2Urls helper
// ---------------------------------------------------------------------------
describe('meshyEnv01Ktx2Urls', () => {
  it('returns an array of strings', () => {
    const urls = meshyEnv01Ktx2Urls();
    assert.ok(Array.isArray(urls));
    for (const u of urls) {
      assert.equal(typeof u, 'string');
    }
  });

  it('includes every primary asset URL', () => {
    const urls = new Set(meshyEnv01Ktx2Urls());
    for (const a of MESHYENV01) {
      assert.ok(urls.has(meshyEnv01Url(a.file)), `missing primary URL for ${a.key}`);
    }
  });

  it('includes every LOD URL', () => {
    const urls = new Set(meshyEnv01Ktx2Urls());
    for (const a of MESHYENV01) {
      for (const lod of a.lods ?? []) {
        assert.ok(urls.has(meshyEnv01Url(lod)), `missing LOD URL ${lod} for ${a.key}`);
      }
    }
  });

  it('total count equals assets + all LODs', () => {
    const expectedCount = MESHYENV01.reduce((n, a) => n + 1 + (a.lods?.length ?? 0), 0);
    assert.equal(meshyEnv01Ktx2Urls().length, expectedCount);
  });

  it('total count is exactly 45 (36 primary + 9 LODs)', () => {
    assert.equal(meshyEnv01Ktx2Urls().length, 45);
  });
});

// ---------------------------------------------------------------------------
// MESHY_CREDIT_LINE re-export
// ---------------------------------------------------------------------------
describe('MESHY_CREDIT_LINE', () => {
  it('is a non-empty string', () => {
    assert.equal(typeof MESHY_CREDIT_LINE, 'string');
    assert.ok(MESHY_CREDIT_LINE.length > 0);
  });
});

// ---------------------------------------------------------------------------
// Spot-check specific assets pinned from source
// ---------------------------------------------------------------------------
describe('MESHYENV01 pinned asset spot-checks', () => {
  it('over_tree_verdant_a has 9315 tris', () => {
    assert.equal(meshyEnv01ByKey('over_tree_verdant_a')!.tris, 9315);
  });

  it('over_crop_potato_a has 102 tris (lowest)', () => {
    assert.equal(meshyEnv01ByKey('over_crop_potato_a')!.tris, 102);
  });

  it('over_rock_guardian_a has 2878 tris (decimated)', () => {
    assert.equal(meshyEnv01ByKey('over_rock_guardian_a')!.tris, 2878);
    assert.equal(meshyEnv01ByKey('over_rock_guardian_a')!.gateClass, 'hero_prop');
  });

  it('over_crystal_inferno_a is gateClass rock', () => {
    assert.equal(meshyEnv01ByKey('over_crystal_inferno_a')!.gateClass, 'rock');
  });

  it('shared_prop_pie_a is the last entry', () => {
    const last = MESHYENV01[MESHYENV01.length - 1];
    assert.equal(last.key, 'shared_prop_pie_a');
    assert.equal(last.tris, 1050);
  });

  it('over_tree_apple_a is the first entry', () => {
    const first = MESHYENV01[0];
    assert.equal(first.key, 'over_tree_apple_a');
    assert.equal(first.tris, 3073);
  });
});
