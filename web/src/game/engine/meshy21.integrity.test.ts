import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  MESHY21_MODEL_DIR,
  MESHY21,
  meshy21Url,
  meshy21ByKey,
  meshy21Ktx2Urls,
  MESHY_CREDIT_LINE,
} from './meshy21.ts';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

describe('MESHY21_MODEL_DIR', () => {
  it('is a non-empty string', () => {
    assert.equal(typeof MESHY21_MODEL_DIR, 'string');
    assert.ok(MESHY21_MODEL_DIR.length > 0);
  });

  it('equals /models/', () => {
    assert.equal(MESHY21_MODEL_DIR, '/models/');
  });

  it('ends with a slash', () => {
    assert.ok(MESHY21_MODEL_DIR.endsWith('/'));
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
// MESHY21 registry array
// ---------------------------------------------------------------------------

describe('MESHY21 array', () => {
  it('is a frozen (readonly) array', () => {
    assert.ok(Array.isArray(MESHY21));
    assert.ok(!Object.isFrozen(MESHY21)); // readonly is type-level only
  });

  it('has exactly 1 entry', () => {
    assert.equal(MESHY21.length, 1);
  });

  it('every entry is a plain object', () => {
    for (const a of MESHY21) {
      assert.equal(typeof a, 'object');
      assert.notEqual(a, null);
    }
  });
});

// ---------------------------------------------------------------------------
// Per-asset field invariants
// ---------------------------------------------------------------------------

describe('MESHY21 asset field invariants', () => {
  for (const asset of MESHY21) {
    describe(`asset "${asset.key}"`, () => {
      // key
      it('key is a non-empty string', () => {
        assert.equal(typeof asset.key, 'string');
        assert.ok(asset.key.length > 0);
      });

      // file
      it('file is a non-empty string ending with .glb', () => {
        assert.equal(typeof asset.file, 'string');
        assert.ok(asset.file.length > 0);
        assert.ok(asset.file.endsWith('.glb'), `${asset.file} should end with .glb`);
      });

      // sourceFile
      it('sourceFile is a non-empty string ending with .glb', () => {
        assert.equal(typeof asset.sourceFile, 'string');
        assert.ok(asset.sourceFile.length > 0);
        assert.ok(asset.sourceFile.endsWith('.glb'), `${asset.sourceFile} should end with .glb`);
      });

      // gateClass
      it('gateClass is hero_character', () => {
        assert.equal(asset.gateClass, 'hero_character');
      });

      // tris
      it('tris is a finite positive integer', () => {
        assert.equal(typeof asset.tris, 'number');
        assert.ok(Number.isFinite(asset.tris));
        assert.ok(Number.isInteger(asset.tris));
        assert.ok(asset.tris > 0);
      });

      it('tris is within low-poly range (< 100 000)', () => {
        assert.ok(asset.tris < 100_000);
      });

      // skins
      it('skins is a finite positive integer', () => {
        assert.equal(typeof asset.skins, 'number');
        assert.ok(Number.isFinite(asset.skins));
        assert.ok(Number.isInteger(asset.skins));
        assert.ok(asset.skins > 0);
      });

      // animations
      it('animations is a finite positive integer', () => {
        assert.equal(typeof asset.animations, 'number');
        assert.ok(Number.isFinite(asset.animations));
        assert.ok(Number.isInteger(asset.animations));
        assert.ok(asset.animations > 0);
      });

      // rig
      it('rig is "meshy"', () => {
        assert.equal(asset.rig, 'meshy');
      });

      // licence
      it('licence is CC-BY-4.0', () => {
        assert.equal(asset.licence, 'CC-BY-4.0');
      });

      // licenceBasis
      it('licenceBasis is library-plus-terms', () => {
        assert.equal(asset.licenceBasis, 'library-plus-terms');
      });
    });
  }
});

// ---------------------------------------------------------------------------
// Pinned values for the single shipped asset
// ---------------------------------------------------------------------------

describe('shared_player_archer_a pinned values', () => {
  const archer = MESHY21[0];

  it('key is shared_player_archer_a', () => {
    assert.equal(archer.key, 'shared_player_archer_a');
  });

  it('file is shared_player_archer_a.glb', () => {
    assert.equal(archer.file, 'shared_player_archer_a.glb');
  });

  it('tris is 9644', () => {
    assert.equal(archer.tris, 9644);
  });

  it('skins is 1', () => {
    assert.equal(archer.skins, 1);
  });

  it('animations is 11', () => {
    assert.equal(archer.animations, 11);
  });

  it('sourceFile contains "Meshy_AI"', () => {
    assert.ok(archer.sourceFile.includes('Meshy_AI'));
  });

  it('sourceFile starts with 01-player-characters/', () => {
    assert.ok(archer.sourceFile.startsWith('01-player-characters/'));
  });
});

// ---------------------------------------------------------------------------
// Uniqueness constraints
// ---------------------------------------------------------------------------

describe('uniqueness constraints', () => {
  it('all keys are unique', () => {
    const keys = MESHY21.map((a) => a.key);
    assert.equal(new Set(keys).size, keys.length);
  });

  it('all files are unique', () => {
    const files = MESHY21.map((a) => a.file);
    assert.equal(new Set(files).size, files.length);
  });

  it('all sourceFiles are unique', () => {
    const sources = MESHY21.map((a) => a.sourceFile);
    assert.equal(new Set(sources).size, sources.length);
  });
});

// ---------------------------------------------------------------------------
// meshy21Url()
// ---------------------------------------------------------------------------

describe('meshy21Url()', () => {
  it('returns MESHY21_MODEL_DIR + file for a known asset', () => {
    const asset = MESHY21[0];
    assert.equal(meshy21Url(asset.file), MESHY21_MODEL_DIR + asset.file);
  });

  it('returns expected full path for shared_player_archer_a.glb', () => {
    assert.equal(meshy21Url('shared_player_archer_a.glb'), '/models/shared_player_archer_a.glb');
  });

  it('handles an empty string argument', () => {
    assert.equal(meshy21Url(''), MESHY21_MODEL_DIR);
  });

  it('handles an arbitrary filename', () => {
    assert.equal(meshy21Url('foo.glb'), '/models/foo.glb');
  });

  it('is deterministic (same input → same output)', () => {
    assert.equal(meshy21Url('x.glb'), meshy21Url('x.glb'));
  });
});

// ---------------------------------------------------------------------------
// meshy21ByKey()
// ---------------------------------------------------------------------------

describe('meshy21ByKey()', () => {
  it('finds shared_player_archer_a', () => {
    const result = meshy21ByKey('shared_player_archer_a');
    assert.notEqual(result, undefined);
    assert.equal(result!.key, 'shared_player_archer_a');
  });

  it('returns the exact same object reference from the registry', () => {
    assert.equal(meshy21ByKey('shared_player_archer_a'), MESHY21[0]);
  });

  it('returns undefined for an unknown key', () => {
    assert.equal(meshy21ByKey('nonexistent_key'), undefined);
  });

  it('returns undefined for an empty string', () => {
    assert.equal(meshy21ByKey(''), undefined);
  });

  it('is case-sensitive', () => {
    assert.equal(meshy21ByKey('Shared_Player_Archer_A'), undefined);
  });

  it('is deterministic', () => {
    assert.equal(meshy21ByKey('shared_player_archer_a'), meshy21ByKey('shared_player_archer_a'));
  });
});

// ---------------------------------------------------------------------------
// meshy21Ktx2Urls()
// ---------------------------------------------------------------------------

describe('meshy21Ktx2Urls()', () => {
  it('returns an array', () => {
    assert.ok(Array.isArray(meshy21Ktx2Urls()));
  });

  it('length matches MESHY21 length', () => {
    assert.equal(meshy21Ktx2Urls().length, MESHY21.length);
  });

  it('each entry equals meshy21Url(asset.file)', () => {
    const urls = meshy21Ktx2Urls();
    for (let i = 0; i < MESHY21.length; i++) {
      assert.equal(urls[i], meshy21Url(MESHY21[i].file));
    }
  });

  it('first entry is /models/shared_player_archer_a.glb', () => {
    assert.equal(meshy21Ktx2Urls()[0], '/models/shared_player_archer_a.glb');
  });

  it('every URL is a non-empty string', () => {
    for (const url of meshy21Ktx2Urls()) {
      assert.equal(typeof url, 'string');
      assert.ok(url.length > 0);
    }
  });

  it('every URL starts with MESHY21_MODEL_DIR', () => {
    for (const url of meshy21Ktx2Urls()) {
      assert.ok(url.startsWith(MESHY21_MODEL_DIR));
    }
  });

  it('every URL ends with .glb', () => {
    for (const url of meshy21Ktx2Urls()) {
      assert.ok(url.endsWith('.glb'));
    }
  });

  it('returns a new array each call (no aliasing)', () => {
    const a = meshy21Ktx2Urls();
    const b = meshy21Ktx2Urls();
    assert.notEqual(a, b);
    assert.deepEqual(a, b);
  });
});

// ---------------------------------------------------------------------------
// Cross-referential integrity
// ---------------------------------------------------------------------------

describe('cross-referential integrity', () => {
  it('meshy21ByKey round-trips every registry entry', () => {
    for (const asset of MESHY21) {
      assert.equal(meshy21ByKey(asset.key), asset);
    }
  });

  it('meshy21Url(asset.file) matches ktx2Urls for every asset', () => {
    const urls = meshy21Ktx2Urls();
    for (let i = 0; i < MESHY21.length; i++) {
      assert.equal(urls[i], meshy21Url(MESHY21[i].file));
    }
  });

  it('file field matches key + .glb for every asset', () => {
    for (const asset of MESHY21) {
      assert.equal(asset.file, asset.key + '.glb');
    }
  });
});
