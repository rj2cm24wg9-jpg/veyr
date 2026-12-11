import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { MusicDirector, equalPowerCurve, missingKeys, resolveRule, type MusicDirectorConfig, type MusicState } from '../musicDirector.ts';
import { FakeContext, FakeGain, FakeNode, fakeStreams, manualScheduler } from './fakeAudio.ts';

/** Vitest toBeCloseTo(expected, precision = 2): |actual - expected| < 0.5 * 10^-precision. */
function closeTo(actual: number, expected: number, precision = 2): void {
  assert.ok(
    Math.abs(actual - expected) < 0.5 * 10 ** -precision,
    `expected ${actual} to be close to ${expected}`,
  );
}

const config = (over: Partial<MusicDirectorConfig> = {}): MusicDirectorConfig => ({
  resolveUrl: (k) => `/audio/${k}.opus`,
  fallbackTrack: 'music/a',
  fallbackAmbience: 'amb/plains',
  combatTrack: 'music/combat',
  bossTrack: 'music/boss',
  crossfadeSec: 4,
  combatFadeInSec: 1.5,
  combatFadeOutSec: 5,
  combatCooldownSec: 6,
  rules: [
    { when: { biome: 'forest', timeOfDay: 'day' }, track: 'music/a', ambience: 'amb/forest_day' },
    { when: { biome: 'forest', timeOfDay: 'night' }, track: 'music/night', ambience: 'amb/forest_night' },
    { when: { biome: 'plains' }, track: 'music/b', ambience: 'amb/plains' },
    { when: { biome: ['forest', 'plains'], weather: ['rain', 'storm'] }, ambience: 'amb/rain', priority: 1 },
  ],
  ...over,
});

const setup = (over: Partial<MusicDirectorConfig> = {}) => {
  const ctx = new FakeContext();
  const sched = manualScheduler();
  const streams = fakeStreams();
  const musicOut = new FakeNode('musicBus');
  const ambienceOut = new FakeNode('ambBus');
  const d = new MusicDirector(config(over), {
    ctx,
    musicOut,
    ambienceOut,
    createStream: streams.factory,
    schedule: sched.schedule,
    cancel: sched.cancel,
  });
  return { ctx, sched, streams, d, musicOut, ambienceOut };
};

const S = (s: Partial<MusicState> = {}): MusicState => ({ biome: 'forest', timeOfDay: 'day', weather: 'clear', ...s });

describe('equalPowerCurve', () => {
  it('runs from start to end, monotonic, equal power at midpoint for a crossfade pair', () => {
    const up = equalPowerCurve(0, 1, 33);
    const down = equalPowerCurve(1, 0, 33);
    assert.equal(up[0], 0);
    closeTo(up[32], 1);
    closeTo(down[32], 0);
    closeTo(up[16] ** 2 + down[16] ** 2, 1, 5);
    for (let i = 1; i < 33; i++) assert.ok(up[i] >= up[i - 1]);
  });
});

describe('resolveRule', () => {
  const rules = config().rules;
  it('prefers specific rules, priority beats specificity', () => {
    assert.equal(resolveRule(rules, S())!.track, 'music/a');
    assert.equal(resolveRule(rules, S({ timeOfDay: 'night' }))!.track, 'music/night');
    assert.equal(resolveRule(rules, S({ weather: 'rain' }))!.ambience, 'amb/rain');
    assert.equal(resolveRule(rules, S({ biome: 'desert' })), undefined);
  });
});

describe('MusicDirector exploration', () => {
  it('starts the biome track and ambience on their buses', () => {
    const { d, streams, musicOut, ambienceOut, ctx } = setup();
    d.update(S());
    assert.equal(d.currentTrack, 'music/a');
    assert.equal(d.currentAmbience, 'amb/forest_day');
    assert.deepEqual(
      streams.created.map((s) => s.url),
      ['/audio/music/a.opus', '/audio/amb/forest_day.opus'],
    );
    assert.equal(streams.created.every((s) => s.playing && s.loop), true);
    const musicGain = ctx.gains[0] as FakeGain;
    assert.deepEqual(musicGain.outputs, [musicOut]);
    assert.deepEqual((ctx.gains[1] as FakeGain).outputs, [ambienceOut]);
    const last = musicGain.gain.last()!;
    assert.equal(last[0], 'curve');
    assert.equal(last[3], 4);
  });

  it('is idempotent: same state does not restart or refade', () => {
    const { d, streams, ctx } = setup();
    d.update(S());
    const n = (ctx.gains[0] as FakeGain).gain.calls.length;
    for (let i = 0; i < 10; i++) d.update(S());
    assert.equal(streams.created.length, 2);
    assert.equal((ctx.gains[0] as FakeGain).gain.calls.length, n);
  });

  it('crossfades day -> night and retires the old deck after the fade', () => {
    const { d, streams, sched } = setup();
    d.update(S());
    d.update(S({ timeOfDay: 'night' }));
    assert.equal(d.currentTrack, 'music/night');
    assert.deepEqual(d.liveDecks().music, ['music/a', 'music/night']);
    sched.advance(4100);
    assert.deepEqual(d.liveDecks().music, ['music/night']);
    const old = streams.created.find((s) => s.url.endsWith('music/a.opus'))!;
    assert.equal(old.playing, false);
    assert.equal(old.disposed, true);
  });

  it('weather changes ambience but keeps the biome music', () => {
    const { d } = setup();
    d.update(S());
    d.update(S({ weather: 'rain' }));
    assert.equal(d.currentTrack, 'music/a');
    assert.equal(d.currentAmbience, 'amb/rain');
  });

  it('unknown biome uses fallbacks', () => {
    const { d } = setup();
    d.update(S({ biome: 'desert' }));
    assert.equal(d.currentTrack, 'music/a');
    assert.equal(d.currentAmbience, 'amb/plains');
  });
});

describe('MusicDirector combat + boss', () => {
  it('enters combat fast, holds through dips, leaves after cooldown with a slow fade', () => {
    const { d, ctx } = setup();
    d.update(S());
    d.update(S({ combat: 0.2 }));
    assert.equal(d.layer, 'explore'); // below enter threshold
    d.update(S({ combat: 0.5 }));
    assert.equal(d.layer, 'combat');
    assert.equal(d.currentTrack, 'music/combat');
    const combatGain = ctx.gains[ctx.gains.length - 1] as FakeGain;
    assert.equal(combatGain.gain.last()![3], 1.5);

    ctx.currentTime = 2;
    d.update(S({ combat: 0.2 })); // above exit: still fighting
    ctx.currentTime = 7;
    d.update(S({ combat: 0 }));
    assert.equal(d.layer, 'combat'); // only 5 s since last threat
    ctx.currentTime = 8.1;
    d.update(S({ combat: 0 }));
    assert.equal(d.layer, 'explore');
    assert.equal(d.currentTrack, 'music/a');
    assert.equal(combatGain.gain.last()![3], 5);
  });

  it('reclaims the exploration deck if combat ends during its fade-out', () => {
    const { d, streams, sched, ctx } = setup();
    d.update(S());
    d.update(S({ combat: 1 }));
    ctx.currentTime = 10;
    d.update(S({ combat: 0 }));
    assert.equal(d.currentTrack, 'music/a');
    sched.advance(10_000);
    // music/a was never disposed — it was reused, not re-created
    assert.equal(streams.created.filter((s) => s.url.endsWith('music/a.opus')).length, 1);
    assert.equal(streams.created.find((s) => s.url.endsWith('music/a.opus'))!.disposed, false);
  });

  it('boss overrides combat and exploration', () => {
    const { d } = setup();
    d.update(S({ combat: 1, boss: true }));
    assert.equal(d.layer, 'boss');
    assert.equal(d.currentTrack, 'music/boss');
  });

  it('dips ambience during combat and restores it after', () => {
    const { d, ctx } = setup();
    d.update(S());
    const ambGain = ctx.gains[1] as FakeGain;
    d.update(S({ combat: 1 }));
    closeTo(ambGain.gain.value, 0.6);
    ctx.currentTime = 100;
    d.update(S({ combat: 0 }));
    closeTo(ambGain.gain.value, 1);
  });

  it('without combat/boss tracks it stays on exploration music', () => {
    const { d } = setup({ combatTrack: undefined, bossTrack: undefined });
    d.update(S({ combat: 1, boss: true }));
    assert.equal(d.layer, 'explore');
    assert.equal(d.currentTrack, 'music/a');
  });

  it('stop + dispose release everything', () => {
    const { d, sched, streams } = setup();
    d.update(S());
    d.stop(1);
    assert.equal(d.currentTrack, null);
    sched.advance(2000);
    assert.deepEqual(d.liveDecks(), { music: [], ambience: [] });
    d.update(S());
    d.dispose();
    assert.equal(streams.created.every((s) => s.disposed), true);
  });
});

describe('missingKeys', () => {
  it('lists config keys not present on disk', () => {
    assert.deepEqual(missingKeys(config(), ['music/a', 'music/b', 'amb/plains']), [
      'amb/forest_day',
      'amb/forest_night',
      'amb/rain',
      'music/boss',
      'music/combat',
      'music/night',
    ]);
  });
});
