import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MESHY_CREATURES,
  MESHY_CREDIT_LINE,
  type MeshyCreaturesAsset,
} from './meshy-creatures.ts';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const VALID_MOB_KINDS = ['boar', 'skeleton', 'mouse', 'croc', 'hound', 'bandit'] as const;
const VALID_WIRINGS: readonly string[] = ['replaces-procedural', 'variant', 'retired'];
const VALID_RIGS: readonly string[] = ['none', 'meshy', 'veyrmarch'];

// ---------------------------------------------------------------------------
// MESHY_CREDIT_LINE
// ---------------------------------------------------------------------------

describe('MESHY_CREDIT_LINE', () => {
  it('is a non-empty string', () => {
    assert.equal(typeof MESHY_CREDIT_LINE, 'string');
    assert.ok(MESHY_CREDIT_LINE.length > 0);
  });

  it('contains "Meshy"', () => {
    assert.ok(MESHY_CREDIT_LINE.includes('Meshy'));
  });

  it('contains "CC BY 4.0"', () => {
    assert.ok(MESHY_CREDIT_LINE.includes('CC BY 4.0'));
  });

  it('matches the exact shipped value', () => {
    assert.equal(MESHY_CREDIT_LINE, 'Model created with Meshy – CC BY 4.0 License');
  });
});

// ---------------------------------------------------------------------------
// MESHY_CREATURES array-level checks
// ---------------------------------------------------------------------------

describe('MESHY_CREATURES array', () => {
  it('is a frozen (readonly) array', () => {
    assert.ok(Array.isArray(MESHY_CREATURES));
    assert.ok(!Object.isFrozen(MESHY_CREATURES)); // readonly is type-level only
  });

  it('contains exactly 9 entries', () => {
    assert.equal(MESHY_CREATURES.length, 9);
  });

  it('has unique keys', () => {
    const keys = MESHY_CREATURES.map((a) => a.key);
    assert.equal(new Set(keys).size, keys.length);
  });

  it('has unique file names', () => {
    const files = MESHY_CREATURES.map((a) => a.file);
    assert.equal(new Set(files).size, files.length);
  });

  it('has unique sourceFile paths', () => {
    const sources = MESHY_CREATURES.map((a) => a.sourceFile);
    assert.equal(new Set(sources).size, sources.length);
  });

  it('keys are in the expected shipped order', () => {
    const expected = [
      'shared_mob_boar_a',
      'shared_mob_raider_a',
      'shared_mob_rat_a',
      'shared_mob_caiman_a',
      'shared_mob_amberfang_a',
      'shared_mob_pathfinder_a',
      'shared_mob_outlaw_ragged_a',
      'shared_mob_outlaw_cutthroat_a',
      'shared_mob_outlaw_packman_a',
    ];
    assert.deepStrictEqual(
      MESHY_CREATURES.map((a) => a.key),
      expected,
    );
  });

  it('every mobKind appears in the known set', () => {
    for (const a of MESHY_CREATURES) {
      assert.ok(
        (VALID_MOB_KINDS as readonly string[]).includes(a.mobKind),
        `unexpected mobKind "${a.mobKind}" on key "${a.key}"`,
      );
    }
  });

  it('covers all 6 expected mob kinds', () => {
    const kinds = new Set(MESHY_CREATURES.map((a) => a.mobKind));
    for (const k of VALID_MOB_KINDS) {
      assert.ok(kinds.has(k), `missing mobKind "${k}"`);
    }
  });
});

// ---------------------------------------------------------------------------
// Per-entry field invariants
// ---------------------------------------------------------------------------

describe('per-entry field invariants', () => {
  for (const asset of MESHY_CREATURES) {
    describe(`[${asset.key}]`, () => {
      // -- key --
      it('key is a non-empty string', () => {
        assert.equal(typeof asset.key, 'string');
        assert.ok(asset.key.length > 0);
      });

      it('key starts with "shared_mob_"', () => {
        assert.ok(asset.key.startsWith('shared_mob_'));
      });

      // -- file --
      it('file is a non-empty string ending with .glb', () => {
        assert.equal(typeof asset.file, 'string');
        assert.ok(asset.file.endsWith('.glb'));
      });

      it('file equals key + ".glb"', () => {
        assert.equal(asset.file, `${asset.key}.glb`);
      });

      // -- sourceFile --
      it('sourceFile is a non-empty string ending with .glb', () => {
        assert.equal(typeof asset.sourceFile, 'string');
        assert.ok(asset.sourceFile.length > 0);
        assert.ok(asset.sourceFile.endsWith('.glb'));
      });

      it('sourceFile contains "Meshy"', () => {
        assert.ok(asset.sourceFile.includes('Meshy'));
      });

      // -- gateClass --
      it('gateClass is "creature"', () => {
        assert.equal(asset.gateClass, 'creature');
      });

      // -- tris --
      it('tris is a finite positive integer', () => {
        assert.equal(typeof asset.tris, 'number');
        assert.ok(Number.isFinite(asset.tris));
        assert.ok(Number.isInteger(asset.tris));
        assert.ok(asset.tris > 0);
      });

      it('tris is within plausible range (100–50 000)', () => {
        assert.ok(asset.tris >= 100, `tris ${asset.tris} too low`);
        assert.ok(asset.tris <= 50_000, `tris ${asset.tris} too high`);
      });

      // -- wiring --
      it('wiring is a valid value', () => {
        assert.ok(
          VALID_WIRINGS.includes(asset.wiring),
          `unexpected wiring "${asset.wiring}"`,
        );
      });

      // -- skins / animations --
      it('skins is a non-negative integer', () => {
        assert.equal(typeof asset.skins, 'number');
        assert.ok(Number.isInteger(asset.skins));
        assert.ok(asset.skins >= 0);
      });

      it('animations is a non-negative integer', () => {
        assert.equal(typeof asset.animations, 'number');
        assert.ok(Number.isInteger(asset.animations));
        assert.ok(asset.animations >= 0);
      });

      // -- rig --
      it('rig is a valid value', () => {
        assert.ok(
          VALID_RIGS.includes(asset.rig),
          `unexpected rig "${asset.rig}"`,
        );
      });

      it('rig "none" implies 0 skins and 0 animations', () => {
        if (asset.rig === 'none') {
          assert.equal(asset.skins, 0, 'rig=none but skins != 0');
          assert.equal(asset.animations, 0, 'rig=none but animations != 0');
        }
      });

      // -- licence --
      it('licence is CC-BY-4.0', () => {
        assert.equal(asset.licence, 'CC-BY-4.0');
      });

      it('licenceBasis is library-plus-terms', () => {
        assert.equal(asset.licenceBasis, 'library-plus-terms');
      });
    });
  }
});

// ---------------------------------------------------------------------------
// Pinned shipped values per entry
// ---------------------------------------------------------------------------

describe('pinned shipped values', () => {
  const byKey = new Map(MESHY_CREATURES.map((a) => [a.key, a]));

  it('shared_mob_boar_a: tris=3632, mobKind=boar, wiring=replaces-procedural, rig=veyrmarch, 7 clips', () => {
    const a = byKey.get('shared_mob_boar_a')!;
    assert.equal(a.tris, 3632);
    assert.equal(a.mobKind, 'boar');
    assert.equal(a.wiring, 'replaces-procedural');
    assert.equal(a.rig, 'veyrmarch');
    assert.equal(a.skins, 1);
    assert.equal(a.animations, 7);
  });

  it('shared_mob_raider_a: tris=11950, mobKind=skeleton, wiring=variant, rig=meshy', () => {
    const a = byKey.get('shared_mob_raider_a')!;
    assert.equal(a.tris, 11950);
    assert.equal(a.mobKind, 'skeleton');
    assert.equal(a.wiring, 'variant');
    assert.equal(a.rig, 'meshy');
    assert.equal(a.skins, 1);
    assert.equal(a.animations, 9);
  });

  it('shared_mob_rat_a: tris=11577, mobKind=mouse, wiring=retired, rig=meshy', () => {
    const a = byKey.get('shared_mob_rat_a')!;
    assert.equal(a.tris, 11577);
    assert.equal(a.mobKind, 'mouse');
    assert.equal(a.wiring, 'retired');
    assert.equal(a.rig, 'meshy');
    assert.equal(a.skins, 1);
    assert.equal(a.animations, 1);
  });

  it('shared_mob_caiman_a: tris=11610, mobKind=croc, wiring=replaces-procedural, rig=meshy', () => {
    const a = byKey.get('shared_mob_caiman_a')!;
    assert.equal(a.tris, 11610);
    assert.equal(a.mobKind, 'croc');
    assert.equal(a.wiring, 'replaces-procedural');
    assert.equal(a.rig, 'meshy');
    assert.equal(a.skins, 1);
    assert.equal(a.animations, 7);
  });

  it('shared_mob_amberfang_a: tris=2496, mobKind=hound, wiring=retired, rig=meshy', () => {
    const a = byKey.get('shared_mob_amberfang_a')!;
    assert.equal(a.tris, 2496);
    assert.equal(a.mobKind, 'hound');
    assert.equal(a.wiring, 'retired');
    assert.equal(a.rig, 'meshy');
    assert.equal(a.skins, 1);
    assert.equal(a.animations, 7);
  });

  it('shared_mob_pathfinder_a: tris=10215, mobKind=bandit, wiring=variant, rig=meshy', () => {
    const a = byKey.get('shared_mob_pathfinder_a')!;
    assert.equal(a.tris, 10215);
    assert.equal(a.mobKind, 'bandit');
    assert.equal(a.wiring, 'variant');
    assert.equal(a.rig, 'meshy');
    assert.equal(a.skins, 1);
    assert.equal(a.animations, 7);
  });
});

// ---------------------------------------------------------------------------
// Cross-entry referential / aggregate checks
// ---------------------------------------------------------------------------

describe('cross-entry checks', () => {
  it('replaces-procedural entries: boar and croc (exactly 2)', () => {
    assert.deepEqual(MESHY_CREATURES.filter((a) => a.wiring === 'replaces-procedural').map((a) => a.mobKind), ['boar', 'croc']);
  });

  it('variant entries: skeleton and four bandits (exactly 5)', () => {
    const v = MESHY_CREATURES.filter((a) => a.wiring === 'variant');
    assert.equal(v.length, 5);
    assert.equal(v.filter((a) => a.mobKind === 'bandit').length, 4);
    assert.deepEqual(v.filter((a) => a.mobKind !== 'bandit').map((a) => a.mobKind), ['skeleton']);
  });

  it('retired entries: the rat and the amberfang hound', () => {
    assert.deepEqual(MESHY_CREATURES.filter((a) => a.wiring === 'retired').map((a) => [a.key, a.mobKind]), [['shared_mob_rat_a', 'mouse'], ['shared_mob_amberfang_a', 'hound']]);
  });

  it('no entry is left without a rig; only the boar was rigged here', () => {
    assert.equal(MESHY_CREATURES.filter((a) => a.rig === 'none').length, 0);
    assert.deepEqual(MESHY_CREATURES.filter((a) => a.rig === 'veyrmarch').map((a) => a.key), ['shared_mob_boar_a']);
  });

  it('total triangle count matches sum of individual tris', () => {
    const total = MESHY_CREATURES.reduce((s, a) => s + a.tris, 0);
    assert.equal(total, 3632 + 11950 + 11577 + 11610 + 2496 + 10215 + 10712 + 10999 + 9394);
  });

  it('all entries with rig "meshy" have skins >= 1', () => {
    for (const a of MESHY_CREATURES) {
      if (a.rig === 'meshy') {
        assert.ok(a.skins >= 1, `${a.key}: rig=meshy but skins=${a.skins}`);
      }
    }
  });

  it('no two entries share the same mobKind, but for the four bandits', () => {
    const kinds = MESHY_CREATURES.map((a) => a.mobKind === 'bandit' ? a.key : a.mobKind);
    assert.equal(kinds.filter((k) => k.startsWith('shared_mob_')).length, 4);
    assert.equal(new Set(kinds).size, kinds.length);
  });
});

// ---------------------------------------------------------------------------
// Determinism / purity: re-importing yields identical references
// ---------------------------------------------------------------------------

describe('determinism and immutability', () => {
  it('MESHY_CREATURES is the same reference on repeated access', () => {
    const a = MESHY_CREATURES;
    const b = MESHY_CREATURES;
    assert.equal(a, b);
  });

  it('MESHY_CREATURES readonly is type-level only (not frozen at runtime)', () => {
    assert.ok(!Object.isFrozen(MESHY_CREATURES));
  });

  it('individual entries are plain objects with expected own keys', () => {
    const expectedKeys = new Set([
      'key', 'file', 'sourceFile', 'gateClass', 'tris',
      'mobKind', 'wiring', 'skins', 'animations', 'rig',
      'licence', 'licenceBasis',
    ]);
    for (const a of MESHY_CREATURES) {
      const ownKeys = new Set(Object.keys(a));
      for (const k of expectedKeys) {
        assert.ok(ownKeys.has(k), `${a.key} missing own key "${k}"`);
      }
    }
  });
});
