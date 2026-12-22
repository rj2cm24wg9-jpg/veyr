import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  equalPowerCurve,
  resolveRule,
  missingKeys,
  type MusicRule,
  type MusicState,
  type MusicDirectorConfig,
} from './musicDirector.ts';

// ---------------------------------------------------------------------------
// equalPowerCurve
// ---------------------------------------------------------------------------
describe('equalPowerCurve', () => {
  it('returns a Float32Array of the requested length', () => {
    const c = equalPowerCurve(0, 1, 64);
    assert.ok(c instanceof Float32Array);
    assert.equal(c.length, 64);
  });

  it('defaults to 32 steps when omitted', () => {
    const c = equalPowerCurve(0, 1);
    assert.equal(c.length, 32);
  });

  it('starts at `from` and ends at `to` (0→1)', () => {
    const c = equalPowerCurve(0, 1, 128);
    assert.equal(c[0], 0);
    assert.ok(Math.abs(c[c.length - 1] - 1) < 1e-6);
  });

  it('starts at `from` and ends at `to` (1→0)', () => {
    const c = equalPowerCurve(1, 0, 128);
    assert.ok(Math.abs(c[0] - 1) < 1e-6);
    assert.ok(Math.abs(c[c.length - 1]) < 1e-6);
  });

  it('starts at `from` and ends at `to` (0.3→0.8)', () => {
    const c = equalPowerCurve(0.3, 0.8, 64);
    assert.ok(Math.abs(c[0] - 0.3) < 1e-6);
    assert.ok(Math.abs(c[c.length - 1] - 0.8) < 1e-6);
  });

  it('returns constant curve when from === to', () => {
    const c = equalPowerCurve(0.5, 0.5, 16);
    for (let i = 0; i < c.length; i++) {
      assert.ok(Math.abs(c[i] - 0.5) < 1e-6, `index ${i}: ${c[i]}`);
    }
  });

  it('all values stay within [from, to] for ascending curve', () => {
    const c = equalPowerCurve(0, 1, 64);
    for (let i = 0; i < c.length; i++) {
      assert.ok(c[i] >= -1e-6 && c[i] <= 1 + 1e-6, `out of range at ${i}: ${c[i]}`);
    }
  });

  it('all values stay within [to, from] for descending curve', () => {
    const c = equalPowerCurve(1, 0, 64);
    for (let i = 0; i < c.length; i++) {
      assert.ok(c[i] >= -1e-6 && c[i] <= 1 + 1e-6, `out of range at ${i}: ${c[i]}`);
    }
  });

  it('ascending curve is monotonically non-decreasing', () => {
    const c = equalPowerCurve(0, 1, 256);
    for (let i = 1; i < c.length; i++) {
      assert.ok(c[i] >= c[i - 1] - 1e-6, `not monotonic at ${i}: ${c[i]} < ${c[i - 1]}`);
    }
  });

  it('descending curve is monotonically non-increasing', () => {
    const c = equalPowerCurve(1, 0, 256);
    for (let i = 1; i < c.length; i++) {
      assert.ok(c[i] <= c[i - 1] + 1e-6, `not monotonic at ${i}: ${c[i]} > ${c[i - 1]}`);
    }
  });

  it('sum of squares at midpoint ≈ 1 (equal-power property)', () => {
    // For a 0→1 and 1→0 pair the sum of squares at every sample should ≈ 1.
    const up = equalPowerCurve(0, 1, 64);
    const down = equalPowerCurve(1, 0, 64);
    for (let i = 0; i < 64; i++) {
      const power = up[i] * up[i] + down[i] * down[i];
      assert.ok(Math.abs(power - 1) < 0.05, `power at ${i}: ${power}`);
    }
  });

  it('handles steps = 2 (minimum useful)', () => {
    const c = equalPowerCurve(0, 1, 2);
    assert.equal(c.length, 2);
    assert.equal(c[0], 0);
    assert.ok(Math.abs(c[1] - 1) < 1e-6);
  });
});

// ---------------------------------------------------------------------------
// resolveRule
// ---------------------------------------------------------------------------
describe('resolveRule', () => {
  const rules: MusicRule[] = [
    { track: 'forest_day', ambience: 'amb_forest', when: { biome: 'forest', timeOfDay: 'day' } },
    { track: 'forest_night', ambience: 'amb_forest_night', when: { biome: 'forest', timeOfDay: 'night' } },
    { track: 'desert_day', when: { biome: 'desert', timeOfDay: 'day' } },
    { track: 'rain_any', ambience: 'amb_rain', when: { weather: 'rain' } },
    { track: 'generic', when: {} },
    { track: 'high_prio', when: { biome: 'swamp' }, priority: 5 },
    { track: 'low_prio', when: { biome: 'swamp' }, priority: 1 },
  ];

  it('matches biome + timeOfDay exactly', () => {
    const r = resolveRule(rules, { biome: 'forest', timeOfDay: 'day' });
    assert.equal(r?.track, 'forest_day');
  });

  it('matches biome + timeOfDay night variant', () => {
    const r = resolveRule(rules, { biome: 'forest', timeOfDay: 'night' });
    assert.equal(r?.track, 'forest_night');
  });

  it('returns undefined when no rule matches', () => {
    const r = resolveRule([], { biome: 'ocean', timeOfDay: 'day' });
    assert.equal(r, undefined);
  });

  it('weather-only rule matches any biome', () => {
    const r = resolveRule(rules, { biome: 'tundra', timeOfDay: 'day', weather: 'rain' });
    assert.equal(r?.track, 'rain_any');
  });

  it('more specific rule beats less specific at same priority', () => {
    // forest_day (specificity 2) should beat rain_any (specificity 1) when both match
    const r = resolveRule(rules, { biome: 'forest', timeOfDay: 'day', weather: 'rain' });
    assert.equal(r?.track, 'forest_day');
  });

  it('higher priority wins over higher specificity', () => {
    const r = resolveRule(rules, { biome: 'swamp', timeOfDay: 'day' });
    assert.equal(r?.track, 'high_prio');
  });

  it('empty when matches everything', () => {
    const r = resolveRule(
      [{ track: 'catch_all', when: {} }],
      { biome: 'anything', timeOfDay: 'night', weather: 'snow' },
    );
    assert.equal(r?.track, 'catch_all');
  });

  it('undefined when is treated as empty (matches everything)', () => {
    const r = resolveRule(
      [{ track: 'no_when' }],
      { biome: 'x', timeOfDay: 'day' },
    );
    assert.equal(r?.track, 'no_when');
  });

  it('biome array matches any listed biome', () => {
    const r = resolveRule(
      [{ track: 'multi', when: { biome: ['forest', 'jungle'] } }],
      { biome: 'jungle', timeOfDay: 'day' },
    );
    assert.equal(r?.track, 'multi');
  });

  it('biome array rejects unlisted biome', () => {
    const r = resolveRule(
      [{ track: 'multi', when: { biome: ['forest', 'jungle'] } }],
      { biome: 'desert', timeOfDay: 'day' },
    );
    assert.equal(r, undefined);
  });

  it('weather array matches any listed weather', () => {
    const r = resolveRule(
      [{ track: 'wet', when: { weather: ['rain', 'storm'] } }],
      { biome: 'plains', timeOfDay: 'day', weather: 'storm' },
    );
    assert.equal(r?.track, 'wet');
  });

  it('earlier rule wins on exact tie', () => {
    const tied: MusicRule[] = [
      { track: 'first', when: { biome: 'a' } },
      { track: 'second', when: { biome: 'a' } },
    ];
    const r = resolveRule(tied, { biome: 'a', timeOfDay: 'day' });
    assert.equal(r?.track, 'first');
  });

  it('timeOfDay mismatch rejects rule', () => {
    const r = resolveRule(
      [{ track: 'day_only', when: { timeOfDay: 'day' } }],
      { biome: 'x', timeOfDay: 'night' },
    );
    assert.equal(r, undefined);
  });
});

// ---------------------------------------------------------------------------
// missingKeys
// ---------------------------------------------------------------------------
describe('missingKeys', () => {
  const baseConfig = (overrides: Partial<MusicDirectorConfig> = {}): MusicDirectorConfig => ({
    rules: [],
    fallbackTrack: 'music/fallback',
    resolveUrl: (k) => k,
    ...overrides,
  });

  it('reports fallbackTrack when not available', () => {
    const missing = missingKeys(baseConfig(), []);
    assert.ok(missing.includes('music/fallback'));
  });

  it('returns empty when all keys available', () => {
    const cfg = baseConfig({
      fallbackAmbience: 'amb/default',
      combatTrack: 'music/combat',
      bossTrack: 'music/boss',
      rules: [
        { track: 'music/forest', when: { biome: 'forest' } },
        { ambience: 'amb/forest', when: { biome: 'forest' } },
      ],
    });
    const available = ['music/fallback', 'amb/default', 'music/combat', 'music/boss', 'music/forest', 'amb/forest'];
    assert.deepEqual(missingKeys(cfg, available), []);
  });

  it('reports combatTrack and bossTrack when missing', () => {
    const cfg = baseConfig({ combatTrack: 'music/combat', bossTrack: 'music/boss' });
    const missing = missingKeys(cfg, ['music/fallback']);
    assert.ok(missing.includes('music/combat'));
    assert.ok(missing.includes('music/boss'));
  });

  it('reports rule tracks and ambiences when missing', () => {
    const cfg = baseConfig({
      rules: [
        { track: 'music/a', ambience: 'amb/a', when: { biome: 'a' } },
        { track: 'music/b', when: { biome: 'b' } },
      ],
    });
    const missing = missingKeys(cfg, ['music/fallback']);
    assert.ok(missing.includes('music/a'));
    assert.ok(missing.includes('amb/a'));
    assert.ok(missing.includes('music/b'));
  });

  it('does not duplicate keys in output', () => {
    const cfg = baseConfig({
      rules: [
        { track: 'music/fallback', when: { biome: 'x' } }, // same as fallbackTrack
      ],
    });
    const missing = missingKeys(cfg, []);
    const count = missing.filter((k) => k === 'music/fallback').length;
    assert.equal(count, 1);
  });

  it('returns sorted output', () => {
    const cfg = baseConfig({
      combatTrack: 'z_combat',
      bossTrack: 'a_boss',
      rules: [{ track: 'm_track', when: {} }],
    });
    const missing = missingKeys(cfg, []);
    const sorted = [...missing].sort();
    assert.deepEqual(missing, sorted);
  });

  it('does not report fallbackAmbience when undefined', () => {
    const cfg = baseConfig(); // no fallbackAmbience
    const missing = missingKeys(cfg, ['music/fallback']);
    assert.deepEqual(missing, []);
  });

  it('accepts any iterable for available', () => {
    const cfg = baseConfig();
    const available = new Set(['music/fallback']);
    assert.deepEqual(missingKeys(cfg, available), []);
  });
});
