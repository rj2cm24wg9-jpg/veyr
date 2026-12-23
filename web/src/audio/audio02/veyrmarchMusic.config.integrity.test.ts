import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  MUSIC,
  AMB,
  BIOME,
  veyrmarchMusicConfig,
} from './veyrmarchMusic.config.ts';

// ---------------------------------------------------------------------------
// 1. MUSIC export — pinned values
// ---------------------------------------------------------------------------
describe('MUSIC export', () => {
  it('has exactly the expected keys', () => {
    const keys = Object.keys(MUSIC).sort();
    assert.deepStrictEqual(keys, ['boss', 'combat', 'explore1', 'explore2', 'night', 'town']);
  });

  it('explore1 points to the-forgotten-kingdom', () => {
    assert.equal(MUSIC.explore1, 'music/the-forgotten-kingdom');
  });

  it('explore2 points to veyrmarch-chronicle', () => {
    assert.equal(MUSIC.explore2, 'music/veyrmarch-chronicle');
  });

  it('night reuses explore1 (no night-specific track)', () => {
    assert.equal(MUSIC.night, MUSIC.explore1);
  });

  it('town reuses explore2 (no town-specific track)', () => {
    assert.equal(MUSIC.town, MUSIC.explore2);
  });

  it('combat is undefined (not yet downloaded)', () => {
    assert.equal(MUSIC.combat, undefined);
  });

  it('boss is undefined (not yet downloaded)', () => {
    assert.equal(MUSIC.boss, undefined);
  });
});

// ---------------------------------------------------------------------------
// 2. AMB export — pinned values
// ---------------------------------------------------------------------------
describe('AMB export', () => {
  it('has exactly the expected keys', () => {
    const keys = Object.keys(AMB).sort();
    assert.deepStrictEqual(keys, ['cave', 'forestDay', 'forestNight', 'plains', 'rain', 'village']);
  });

  it('forestDay → amb/amb_forest', () => {
    assert.equal(AMB.forestDay, 'amb/amb_forest');
  });

  it('forestNight → amb/amb_night', () => {
    assert.equal(AMB.forestNight, 'amb/amb_night');
  });

  it('plains → amb/amb_wind', () => {
    assert.equal(AMB.plains, 'amb/amb_wind');
  });

  it('rain → amb/amb_rain', () => {
    assert.equal(AMB.rain, 'amb/amb_rain');
  });

  it('village reuses plains wind loop', () => {
    assert.equal(AMB.village, AMB.plains);
  });

  it('cave → amb/amb_crypt', () => {
    assert.equal(AMB.cave, 'amb/amb_crypt');
  });
});

// ---------------------------------------------------------------------------
// 3. BIOME export — pinned values
// ---------------------------------------------------------------------------
describe('BIOME export', () => {
  it('has exactly the expected keys', () => {
    const keys = Object.keys(BIOME).sort();
    assert.deepStrictEqual(keys, ['cave', 'forest', 'plains', 'village']);
  });

  it('each value equals its key name', () => {
    for (const [k, v] of Object.entries(BIOME)) {
      assert.equal(k, v, `BIOME.${k} should equal '${k}'`);
    }
  });
});

// ---------------------------------------------------------------------------
// 4. veyrmarchMusicConfig() — structure & invariants
// ---------------------------------------------------------------------------
describe('veyrmarchMusicConfig()', () => {
  // Provide a fake canPlay that always returns 'probably' for opus.
  const alwaysOpus = (mime: string) => (mime.includes('opus') ? 'probably' : '');
  const cfg = veyrmarchMusicConfig(alwaysOpus);

  it('returns an object with the expected top-level keys', () => {
    const keys = Object.keys(cfg).sort();
    assert.deepStrictEqual(keys, [
      'bossTrack',
      'combatTrack',
      'fallbackAmbience',
      'fallbackTrack',
      'resolveUrl',
      'rules',
    ]);
  });

  it('fallbackTrack equals MUSIC.explore1', () => {
    assert.equal(cfg.fallbackTrack, MUSIC.explore1);
  });

  it('fallbackAmbience equals AMB.plains', () => {
    assert.equal(cfg.fallbackAmbience, AMB.plains);
  });

  it('combatTrack equals MUSIC.combat (undefined)', () => {
    assert.equal(cfg.combatTrack, MUSIC.combat);
  });

  it('bossTrack equals MUSIC.boss (undefined)', () => {
    assert.equal(cfg.bossTrack, MUSIC.boss);
  });

  it('resolveUrl is a function', () => {
    assert.equal(typeof cfg.resolveUrl, 'function');
  });

  it('resolveUrl produces a URL with the chosen format extension', () => {
    const url = cfg.resolveUrl('music/the-forgotten-kingdom');
    // With alwaysOpus, format should be .opus
    assert.match(url, /\.opus$/);
    assert.match(url, /^\/audio\//);
  });

  it('resolveUrl preserves the stem path', () => {
    const url = cfg.resolveUrl('amb/amb_forest');
    assert.ok(url.includes('amb/amb_forest'), `expected stem in URL, got: ${url}`);
  });

  // ---- Rules array -------------------------------------------------------
  describe('rules', () => {
    it('is a non-empty array', () => {
      assert.ok(Array.isArray(cfg.rules));
      assert.ok(cfg.rules.length > 0);
    });

    it('contains exactly 7 rules', () => {
      assert.equal(cfg.rules.length, 7);
    });

    it('every rule has a "when" object', () => {
      for (const r of cfg.rules) {
        assert.equal(typeof r.when, 'object');
        assert.notEqual(r.when, null);
      }
    });

    it('every rule specifies at least track or ambience', () => {
      for (const r of cfg.rules) {
        const hasTrack = 'track' in r && r.track !== undefined;
        const hasAmb = 'ambience' in r && r.ambience !== undefined;
        assert.ok(hasTrack || hasAmb, `rule ${JSON.stringify(r.when)} has neither track nor ambience`);
      }
    });

    it('all track values reference known MUSIC stems', () => {
      const musicValues = new Set(Object.values(MUSIC).filter(Boolean));
      for (const r of cfg.rules) {
        if ('track' in r && r.track !== undefined) {
          assert.ok(musicValues.has(r.track), `unknown track: ${r.track}`);
        }
      }
    });

    it('all ambience values reference known AMB stems', () => {
      const ambValues = new Set(Object.values(AMB));
      for (const r of cfg.rules) {
        if ('ambience' in r && r.ambience !== undefined) {
          assert.ok(ambValues.has(r.ambience as string), `unknown ambience: ${r.ambience}`);
        }
      }
    });

    it('exactly one rule has priority > 0 (the weather override)', () => {
      const withPriority = cfg.rules.filter(
        (r) => 'priority' in r && (r as any).priority > 0,
      );
      assert.equal(withPriority.length, 1);
    });

    it('the weather override rule targets rain ambience', () => {
      const weatherRule = cfg.rules.find(
        (r) => 'priority' in r && (r as any).priority > 0,
      )!;
      assert.equal((weatherRule as any).ambience, AMB.rain);
    });

    it('the weather override rule covers rain and storm', () => {
      const weatherRule = cfg.rules.find(
        (r) => 'priority' in r && (r as any).priority > 0,
      )!;
      assert.deepStrictEqual((weatherRule.when as any).weather, ['rain', 'storm']);
    });

    it('the weather override does not set a track (stays on exploration)', () => {
      const weatherRule = cfg.rules.find(
        (r) => 'priority' in r && (r as any).priority > 0,
      )!;
      assert.equal((weatherRule as any).track, undefined);
    });
  });
});

// ---------------------------------------------------------------------------
// 5. canPlay callback edge case — default (no Audio constructor)
// ---------------------------------------------------------------------------
describe('veyrmarchMusicConfig() default canPlay (no Audio)', () => {
  it('does not throw when called without arguments in Node', () => {
    assert.doesNotThrow(() => veyrmarchMusicConfig());
  });

  it('still returns a valid config object', () => {
    const cfg = veyrmarchMusicConfig();
    assert.equal(typeof cfg.resolveUrl, 'function');
    assert.ok(cfg.rules.length > 0);
  });
});
