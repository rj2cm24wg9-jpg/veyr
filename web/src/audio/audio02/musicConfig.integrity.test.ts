/**
 * Integrity tests for veyrmarchMusic.config.ts
 *
 * Pins ACTUAL code behaviour. Where the header comment contradicts the code,
 * the code wins and a comment notes the discrepancy.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  MUSIC,
  AMB,
  BIOME,
  veyrmarchMusicConfig,
} from './veyrmarchMusic.config.ts';
import type { MusicDirectorConfig } from './musicDirector.ts';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Fake canPlay that prefers opus. */
const canPlayOpus = (mime: string): string =>
  mime.includes('opus') ? 'probably' : '';

/** Fake canPlay that only supports m4a. */
const canPlayM4a = (mime: string): string =>
  mime.includes('mp4') || mime.includes('m4a') ? 'probably' : '';

/** Fake canPlay that supports nothing. */
const canPlayNothing = (_mime: string): string => '';

/** Path-format regex: one or more segments of lowercase-alphanumeric / hyphens / underscores, no extension. */
const PATH_RE = /^[a-z][a-z0-9_/-]+$/;

// ---------------------------------------------------------------------------
// MUSIC export shape
// ---------------------------------------------------------------------------
describe('MUSIC export', () => {
  const expectedKeys = ['explore1', 'explore2', 'night', 'town', 'combat', 'boss'] as const;

  it('has exactly the expected keys', () => {
    assert.deepStrictEqual(Object.keys(MUSIC).sort(), [...expectedKeys].sort());
  });

  it('explore1 is a string', () => {
    assert.equal(typeof MUSIC.explore1, 'string');
  });

  it('explore2 is a string', () => {
    assert.equal(typeof MUSIC.explore2, 'string');
  });

  it('night is a string', () => {
    assert.equal(typeof MUSIC.night, 'string');
  });

  it('town is a string', () => {
    assert.equal(typeof MUSIC.town, 'string');
  });

  it('combat is undefined (intentionally — CC0 shortlist not yet downloaded)', () => {
    assert.equal(MUSIC.combat, undefined);
  });

  it('boss is undefined (intentionally — CC0 shortlist not yet downloaded)', () => {
    assert.equal(MUSIC.boss, undefined);
  });
});

// ---------------------------------------------------------------------------
// MUSIC pinned path values
// ---------------------------------------------------------------------------
describe('MUSIC pinned paths', () => {
  it('explore1 → the-forgotten-kingdom', () => {
    assert.equal(MUSIC.explore1, 'music/the-forgotten-kingdom');
  });

  it('explore2 → veyrmarch-chronicle', () => {
    assert.equal(MUSIC.explore2, 'music/veyrmarch-chronicle');
  });

  it('night reuses explore1 (the-forgotten-kingdom)', () => {
    assert.equal(MUSIC.night, MUSIC.explore1);
  });

  it('town reuses explore2 (veyrmarch-chronicle)', () => {
    assert.equal(MUSIC.town, MUSIC.explore2);
  });
});

// ---------------------------------------------------------------------------
// MUSIC path format
// ---------------------------------------------------------------------------
describe('MUSIC path format', () => {
  for (const [key, val] of Object.entries(MUSIC)) {
    if (val === undefined) continue;
    it(`${key} matches path format (no extension, lowercase)`, () => {
      assert.match(val, PATH_RE);
    });

    it(`${key} starts with "music/"`, () => {
      assert.ok(val.startsWith('music/'), `expected music/ prefix, got ${val}`);
    });

    it(`${key} has no file extension`, () => {
      assert.ok(!val.includes('.'), `unexpected dot in path: ${val}`);
    });
  }
});

// ---------------------------------------------------------------------------
// AMB export shape
// ---------------------------------------------------------------------------
describe('AMB export', () => {
  const expectedKeys = ['forestDay', 'forestNight', 'plains', 'rain', 'village', 'cave'] as const;

  it('has exactly the expected keys', () => {
    assert.deepStrictEqual(Object.keys(AMB).sort(), [...expectedKeys].sort());
  });

  it('all values are strings', () => {
    for (const [key, val] of Object.entries(AMB)) {
      assert.equal(typeof val, 'string', `AMB.${key} should be a string`);
    }
  });
});

// ---------------------------------------------------------------------------
// AMB pinned path values
// ---------------------------------------------------------------------------
describe('AMB pinned paths', () => {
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

  it('village reuses amb_wind (no village-specific loop)', () => {
    assert.equal(AMB.village, AMB.plains);
    assert.equal(AMB.village, 'amb/amb_wind');
  });

  it('cave → amb/amb_crypt (underground loop)', () => {
    assert.equal(AMB.cave, 'amb/amb_crypt');
  });
});

// ---------------------------------------------------------------------------
// AMB path format
// ---------------------------------------------------------------------------
describe('AMB path format', () => {
  for (const [key, val] of Object.entries(AMB)) {
    it(`${key} matches path format`, () => {
      assert.match(val, PATH_RE);
    });

    it(`${key} starts with "amb/"`, () => {
      assert.ok(val.startsWith('amb/'), `expected amb/ prefix, got ${val}`);
    });

    it(`${key} has no file extension`, () => {
      assert.ok(!val.includes('.'), `unexpected dot in path: ${val}`);
    });
  }
});

// ---------------------------------------------------------------------------
// BIOME export shape
// ---------------------------------------------------------------------------
describe('BIOME export', () => {
  const expectedKeys = ['forest', 'plains', 'village', 'cave'] as const;

  it('has exactly the expected keys', () => {
    assert.deepStrictEqual(Object.keys(BIOME).sort(), [...expectedKeys].sort());
  });

  it('all values are strings equal to their key name', () => {
    for (const [key, val] of Object.entries(BIOME)) {
      assert.equal(val, key, `BIOME.${key} should equal "${key}"`);
    }
  });
});

// ---------------------------------------------------------------------------
// veyrmarchMusicConfig() — structural checks
// ---------------------------------------------------------------------------
describe('veyrmarchMusicConfig() structure', () => {
  const cfg = veyrmarchMusicConfig(canPlayOpus);

  it('returns an object', () => {
    assert.equal(typeof cfg, 'object');
    assert.notEqual(cfg, null);
  });

  it('has resolveUrl as a function', () => {
    assert.equal(typeof cfg.resolveUrl, 'function');
  });

  it('has fallbackTrack set to MUSIC.explore1', () => {
    assert.equal(cfg.fallbackTrack, MUSIC.explore1);
  });

  it('has fallbackAmbience set to AMB.plains', () => {
    assert.equal(cfg.fallbackAmbience, AMB.plains);
  });

  it('combatTrack is undefined (mirrors MUSIC.combat)', () => {
    assert.equal(cfg.combatTrack, MUSIC.combat);
    assert.equal(cfg.combatTrack, undefined);
  });

  it('bossTrack is undefined (mirrors MUSIC.boss)', () => {
    assert.equal(cfg.bossTrack, MUSIC.boss);
    assert.equal(cfg.bossTrack, undefined);
  });

  it('rules is a non-empty array', () => {
    assert.ok(Array.isArray(cfg.rules));
    assert.ok(cfg.rules!.length > 0);
  });
});

// ---------------------------------------------------------------------------
// resolveUrl — opus preference
// ---------------------------------------------------------------------------
describe('resolveUrl with opus support', () => {
  const cfg = veyrmarchMusicConfig(canPlayOpus);

  it('appends .opus extension', () => {
    const url = cfg.resolveUrl(MUSIC.explore1);
    assert.ok(url.endsWith('.opus'), `expected .opus, got ${url}`);
  });

  it('prepends /audio/ base path', () => {
    const url = cfg.resolveUrl(MUSIC.explore1);
    assert.ok(url.startsWith('/audio/'), `expected /audio/ prefix, got ${url}`);
  });

  it('produces correct full URL for explore1', () => {
    const url = cfg.resolveUrl(MUSIC.explore1);
    assert.equal(url, '/audio/music/the-forgotten-kingdom.opus');
  });

  it('produces correct full URL for an ambience key', () => {
    const url = cfg.resolveUrl(AMB.forestDay);
    assert.equal(url, '/audio/amb/amb_forest.opus');
  });
});

// ---------------------------------------------------------------------------
// resolveUrl — m4a fallback
// ---------------------------------------------------------------------------
describe('resolveUrl with m4a-only support', () => {
  const cfg = veyrmarchMusicConfig(canPlayM4a);

  it('appends .m4a extension', () => {
    const url = cfg.resolveUrl(MUSIC.explore2);
    assert.ok(url.endsWith('.m4a'), `expected .m4a, got ${url}`);
  });

  it('produces correct full URL for explore2', () => {
    const url = cfg.resolveUrl(MUSIC.explore2);
    assert.equal(url, '/audio/music/veyrmarch-chronicle.m4a');
  });
});

// ---------------------------------------------------------------------------
// resolveUrl — no codec support (graceful fallback)
// ---------------------------------------------------------------------------
describe('resolveUrl with no codec support', () => {
  // pickFormat falls back to the first format when nothing is supported.
  // Pin whatever the code actually does — it should still return a string URL.
  const cfg = veyrmarchMusicConfig(canPlayNothing);

  it('still returns a string URL', () => {
    const url = cfg.resolveUrl(MUSIC.explore1);
    assert.equal(typeof url, 'string');
    assert.ok(url.length > 0);
  });

  it('URL starts with /audio/', () => {
    const url = cfg.resolveUrl(MUSIC.explore1);
    assert.ok(url.startsWith('/audio/'));
  });
});

// ---------------------------------------------------------------------------
// Rules — detailed checks
// ---------------------------------------------------------------------------
describe('veyrmarchMusicConfig() rules', () => {
  const cfg = veyrmarchMusicConfig(canPlayOpus);
  const rules = cfg.rules!;

  it('every rule has a "when" object', () => {
    for (const r of rules) {
      assert.equal(typeof r.when, 'object');
      assert.notEqual(r.when, null);
    }
  });

  it('every rule has at least one of track or ambience', () => {
    for (const r of rules) {
      assert.ok(
        r.track !== undefined || r.ambience !== undefined,
        `rule ${JSON.stringify(r.when)} has neither track nor ambience`,
      );
    }
  });

  it('forest/day rule pins explore1 + forestDay ambience', () => {
    const r = rules.find(
      (r) => r.when!.biome === BIOME.forest && r.when!.timeOfDay === 'day',
    );
    assert.ok(r, 'forest/day rule not found');
    assert.equal(r!.track, MUSIC.explore1);
    assert.equal(r!.ambience, AMB.forestDay);
  });

  it('forest/night rule pins night track + forestNight ambience', () => {
    const r = rules.find(
      (r) => r.when!.biome === BIOME.forest && r.when!.timeOfDay === 'night',
    );
    assert.ok(r, 'forest/night rule not found');
    assert.equal(r!.track, MUSIC.night);
    assert.equal(r!.ambience, AMB.forestNight);
  });

  it('plains rule (no time) pins explore2 + plains ambience', () => {
    const r = rules.find(
      (r) => r.when!.biome === BIOME.plains && r.when!.timeOfDay === undefined,
    );
    assert.ok(r, 'plains (no time) rule not found');
    assert.equal(r!.track, MUSIC.explore2);
    assert.equal(r!.ambience, AMB.plains);
  });

  it('plains/night rule pins night track', () => {
    const r = rules.find(
      (r) => r.when!.biome === BIOME.plains && r.when!.timeOfDay === 'night',
    );
    assert.ok(r, 'plains/night rule not found');
    assert.equal(r!.track, MUSIC.night);
  });

  it('village rule pins town track + village ambience', () => {
    const r = rules.find((r) => r.when!.biome === BIOME.village);
    assert.ok(r, 'village rule not found');
    assert.equal(r!.track, MUSIC.town);
    assert.equal(r!.ambience, AMB.village);
  });

  it('cave rule pins night track + cave ambience', () => {
    const r = rules.find((r) => r.when!.biome === BIOME.cave);
    assert.ok(r, 'cave rule not found');
    assert.equal(r!.track, MUSIC.night);
    assert.equal(r!.ambience, AMB.cave);
  });

  it('rain/storm weather override exists with priority 1', () => {
    const r = rules.find((r) => r.priority !== undefined && r.priority > 0);
    assert.ok(r, 'priority weather rule not found');
    assert.equal(r!.priority, 1);
    assert.equal(r!.ambience, AMB.rain);
  });

  it('rain/storm override covers forest, plains, village (not cave)', () => {
    const r = rules.find((r) => r.priority === 1);
    assert.ok(r);
    const biomes = Array.isArray(r!.when!.biome) ? r!.when!.biome : [r!.when!.biome];
    assert.ok(biomes.includes(BIOME.forest));
    assert.ok(biomes.includes(BIOME.plains));
    assert.ok(biomes.includes(BIOME.village));
    assert.ok(!biomes.includes(BIOME.cave), 'cave should not get rain override');
  });

  it('rain/storm override covers both rain and storm weather', () => {
    const r = rules.find((r) => r.priority === 1);
    assert.ok(r);
    const weather = Array.isArray(r!.when!.weather) ? r!.when!.weather : [r!.when!.weather];
    assert.ok(weather.includes('rain'));
    assert.ok(weather.includes('storm'));
  });

  it('rain/storm override does NOT set a track (ambience-only)', () => {
    const r = rules.find((r) => r.priority === 1);
    assert.ok(r);
    assert.equal(r!.track, undefined);
  });

  it('no rule references combat or boss tracks', () => {
    // MUSIC.combat/boss are intentionally undefined, and ambience-only rules
    // also have track undefined — only compare defined tracks.
    assert.equal(MUSIC.combat, undefined);
    assert.equal(MUSIC.boss, undefined);
    for (const r of rules) {
      if (r.track === undefined) continue;
      assert.ok(!/combat|boss|grave/i.test(r.track), r.track);
    }
  });
});

// ---------------------------------------------------------------------------
// Cross-cutting: no duplicate ambience/music paths that shouldn't match
// ---------------------------------------------------------------------------
describe('cross-cutting path sanity', () => {
  it('MUSIC paths never start with "amb/"', () => {
    for (const [key, val] of Object.entries(MUSIC)) {
      if (val === undefined) continue;
      assert.ok(!val.startsWith('amb/'), `MUSIC.${key} should not be an amb path`);
    }
  });

  it('AMB paths never start with "music/"', () => {
    for (const [key, val] of Object.entries(AMB)) {
      assert.ok(!val.startsWith('music/'), `AMB.${key} should not be a music path`);
    }
  });
});
