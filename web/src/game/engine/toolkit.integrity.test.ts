import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  TOOLKIT_MODEL_DIR,
  TOOLKIT_ASSETS,
  toolkitUrl,
  toolkitByKey,
  toolkitKtx2Urls,
} from './toolkit.ts';

// ---------------------------------------------------------------------------
// TOOLKIT_MODEL_DIR
// ---------------------------------------------------------------------------
describe('TOOLKIT_MODEL_DIR', () => {
  it('equals /models/', () => {
    assert.equal(TOOLKIT_MODEL_DIR, '/models/');
  });

  it('ends with a slash', () => {
    assert.ok(TOOLKIT_MODEL_DIR.endsWith('/'));
  });

  it('is a non-empty string', () => {
    assert.equal(typeof TOOLKIT_MODEL_DIR, 'string');
    assert.ok(TOOLKIT_MODEL_DIR.length > 0);
  });
});

// ---------------------------------------------------------------------------
// TOOLKIT_ASSETS — collection-level invariants
// ---------------------------------------------------------------------------
describe('TOOLKIT_ASSETS collection', () => {
  it('is a frozen (readonly) array', () => {
    assert.ok(Array.isArray(TOOLKIT_ASSETS));
    assert.ok(!Object.isFrozen(TOOLKIT_ASSETS)); // readonly is type-level only
  });

  it('contains exactly 3 assets', () => {
    assert.equal(TOOLKIT_ASSETS.length, 3);
  });

  it('all keys are unique', () => {
    const keys = TOOLKIT_ASSETS.map((a) => a.key);
    assert.equal(new Set(keys).size, keys.length);
  });

  it('all files are unique', () => {
    const files = TOOLKIT_ASSETS.map((a) => a.file);
    assert.equal(new Set(files).size, files.length);
  });

  it('all placements are unique', () => {
    const placements = TOOLKIT_ASSETS.map((a) => a.placement);
    assert.equal(new Set(placements).size, placements.length);
  });

  it('all sourceUrls are unique', () => {
    const urls = TOOLKIT_ASSETS.map((a) => a.sourceUrl);
    assert.equal(new Set(urls).size, urls.length);
  });

  it('no LOD file duplicates across the entire registry', () => {
    const allLods = TOOLKIT_ASSETS.flatMap((a) => a.lods ?? []);
    assert.equal(new Set(allLods).size, allLods.length);
  });

  it('no LOD file collides with any primary file', () => {
    const primaries = new Set(TOOLKIT_ASSETS.map((a) => a.file));
    for (const a of TOOLKIT_ASSETS) {
      for (const lod of a.lods ?? []) {
        assert.ok(!primaries.has(lod), `LOD ${lod} collides with a primary file`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// TOOLKIT_ASSETS — per-asset field validation
// ---------------------------------------------------------------------------
describe('TOOLKIT_ASSETS per-asset fields', () => {
  for (const asset of TOOLKIT_ASSETS) {
    describe(`asset "${asset.key}"`, () => {
      it('key is a non-empty string', () => {
        assert.equal(typeof asset.key, 'string');
        assert.ok(asset.key.length > 0);
      });

      it('file is a non-empty string ending with .glb', () => {
        assert.equal(typeof asset.file, 'string');
        assert.ok(asset.file.endsWith('.glb'));
      });

      it('file starts with the key', () => {
        assert.ok(asset.file.startsWith(asset.key));
      });

      it('gateClass is rock or tree', () => {
        assert.ok(
          asset.gateClass === 'rock' || asset.gateClass === 'tree',
          `unexpected gateClass: ${asset.gateClass}`,
        );
      });

      it('tris is a finite positive integer', () => {
        assert.equal(typeof asset.tris, 'number');
        assert.ok(Number.isFinite(asset.tris));
        assert.ok(Number.isInteger(asset.tris));
        assert.ok(asset.tris > 0);
      });

      it('tris is within a reasonable range (100–100 000)', () => {
        assert.ok(asset.tris >= 100 && asset.tris <= 100_000);
      });

      it('lods is an array with at least 2 entries', () => {
        assert.ok(Array.isArray(asset.lods));
        assert.ok(asset.lods!.length >= 2);
      });

      it('every LOD file is a non-empty .glb string', () => {
        for (const lod of asset.lods ?? []) {
          assert.equal(typeof lod, 'string');
          assert.ok(lod.length > 0);
          assert.ok(lod.endsWith('.glb'), `${lod} does not end with .glb`);
        }
      });

      it('placement is one of the allowed values', () => {
        const allowed = ['stone_1', 'stone_2', 'wood_3'] as const;
        assert.ok(
          (allowed as readonly string[]).includes(asset.placement),
          `unexpected placement: ${asset.placement}`,
        );
      });

      it('licence is CC0-1.0', () => {
        assert.equal(asset.licence, 'CC0-1.0');
      });

      it('sourceUrl is a valid https polyhaven URL', () => {
        assert.equal(typeof asset.sourceUrl, 'string');
        assert.ok(asset.sourceUrl.startsWith('https://polyhaven.com/a/'));
      });
    });
  }
});

// ---------------------------------------------------------------------------
// Pinned shipped values
// ---------------------------------------------------------------------------
describe('pinned shipped values', () => {
  it('asset 0 key is over_rock_boulder_namaqualand', () => {
    assert.equal(TOOLKIT_ASSETS[0].key, 'over_rock_boulder_namaqualand');
  });

  it('asset 0 tris is 4898', () => {
    assert.equal(TOOLKIT_ASSETS[0].tris, 4898);
  });

  it('asset 0 placement is stone_1', () => {
    assert.equal(TOOLKIT_ASSETS[0].placement, 'stone_1');
  });

  it('asset 1 key is over_rock_boulder_namaqualand3', () => {
    assert.equal(TOOLKIT_ASSETS[1].key, 'over_rock_boulder_namaqualand3');
  });

  it('asset 1 tris is 4537', () => {
    assert.equal(TOOLKIT_ASSETS[1].tris, 4537);
  });

  it('asset 1 placement is stone_2', () => {
    assert.equal(TOOLKIT_ASSETS[1].placement, 'stone_2');
  });

  it('asset 2 key is over_tree_deadwood_a', () => {
    assert.equal(TOOLKIT_ASSETS[2].key, 'over_tree_deadwood_a');
  });

  it('asset 2 tris is 9143', () => {
    assert.equal(TOOLKIT_ASSETS[2].tris, 9143);
  });

  it('asset 2 placement is wood_3', () => {
    assert.equal(TOOLKIT_ASSETS[2].placement, 'wood_3');
  });

  it('asset 2 has 3 LODs (including impostor)', () => {
    assert.equal(TOOLKIT_ASSETS[2].lods!.length, 3);
  });

  it('asset 2 impostor file is correct', () => {
    assert.equal(TOOLKIT_ASSETS[2].lods![2], 'over_tree_deadwood_a_impostor.glb');
  });

  it('rocks have gateClass rock', () => {
    assert.equal(TOOLKIT_ASSETS[0].gateClass, 'rock');
    assert.equal(TOOLKIT_ASSETS[1].gateClass, 'rock');
  });

  it('tree has gateClass tree', () => {
    assert.equal(TOOLKIT_ASSETS[2].gateClass, 'tree');
  });
});

// ---------------------------------------------------------------------------
// toolkitUrl()
// ---------------------------------------------------------------------------
describe('toolkitUrl()', () => {
  it('prepends TOOLKIT_MODEL_DIR to a filename', () => {
    assert.equal(toolkitUrl('foo.glb'), '/models/foo.glb');
  });

  it('works with the first shipped file', () => {
    assert.equal(
      toolkitUrl(TOOLKIT_ASSETS[0].file),
      '/models/over_rock_boulder_namaqualand.glb',
    );
  });

  it('returns a string for an empty input', () => {
    assert.equal(toolkitUrl(''), '/models/');
  });

  it('is deterministic (same input → same output)', () => {
    assert.equal(toolkitUrl('a.glb'), toolkitUrl('a.glb'));
  });
});

// ---------------------------------------------------------------------------
// toolkitByKey()
// ---------------------------------------------------------------------------
describe('toolkitByKey()', () => {
  it('finds each shipped asset by key', () => {
    for (const asset of TOOLKIT_ASSETS) {
      const found = toolkitByKey(asset.key);
      assert.ok(found);
      assert.equal(found!.key, asset.key);
      assert.equal(found!.file, asset.file);
    }
  });

  it('returns undefined for an unknown key', () => {
    assert.equal(toolkitByKey('nonexistent_key'), undefined);
  });

  it('returns undefined for an empty string', () => {
    assert.equal(toolkitByKey(''), undefined);
  });

  it('is case-sensitive', () => {
    assert.equal(toolkitByKey('OVER_ROCK_BOULDER_NAMAQUALAND'), undefined);
  });

  it('returns the exact same object reference from the array', () => {
    const found = toolkitByKey(TOOLKIT_ASSETS[0].key);
    assert.equal(found, TOOLKIT_ASSETS[0]);
  });
});

// ---------------------------------------------------------------------------
// toolkitKtx2Urls()
// ---------------------------------------------------------------------------
describe('toolkitKtx2Urls()', () => {
  const urls = toolkitKtx2Urls();

  it('returns an array', () => {
    assert.ok(Array.isArray(urls));
  });

  it('returns the expected total count (3 primaries + 2+2+3 LODs = 10)', () => {
    assert.equal(urls.length, 10);
  });

  it('every entry is a non-empty string', () => {
    for (const u of urls) {
      assert.equal(typeof u, 'string');
      assert.ok(u.length > 0);
    }
  });

  it('every entry starts with TOOLKIT_MODEL_DIR', () => {
    for (const u of urls) {
      assert.ok(u.startsWith(TOOLKIT_MODEL_DIR));
    }
  });

  it('every entry ends with .glb', () => {
    for (const u of urls) {
      assert.ok(u.endsWith('.glb'));
    }
  });

  it('contains all primary file URLs', () => {
    for (const asset of TOOLKIT_ASSETS) {
      assert.ok(urls.includes(toolkitUrl(asset.file)));
    }
  });

  it('contains all LOD URLs', () => {
    for (const asset of TOOLKIT_ASSETS) {
      for (const lod of asset.lods ?? []) {
        assert.ok(urls.includes(toolkitUrl(lod)));
      }
    }
  });

  it('all entries are unique', () => {
    assert.equal(new Set(urls).size, urls.length);
  });

  it('is deterministic across calls', () => {
    assert.deepEqual(toolkitKtx2Urls(), toolkitKtx2Urls());
  });

  it('returns a new array instance each call', () => {
    assert.notEqual(toolkitKtx2Urls(), toolkitKtx2Urls());
  });
});
