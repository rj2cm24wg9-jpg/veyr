import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { AudioBuses, DEFAULT_BUS_SETTINGS, sliderToGain } from '../audioBuses.ts';
import { FakeContext, FakeGain, MemoryStorage, manualScheduler } from './fakeAudio.ts';

/** Vitest toBeCloseTo(expected, precision = 2): |actual - expected| < 0.5 * 10^-precision. */
function closeTo(actual: number, expected: number, precision = 2): void {
  assert.ok(
    Math.abs(actual - expected) < 0.5 * 10 ** -precision,
    `expected ${actual} to be close to ${expected}`,
  );
}

const setup = (storage: MemoryStorage | null = new MemoryStorage()) => {
  const ctx = new FakeContext();
  const sched = manualScheduler();
  const buses = new AudioBuses(ctx, { storage, schedule: sched.schedule });
  return { ctx, buses, storage, sched };
};

describe('AudioBuses graph', () => {
  it('routes child -> duck -> master -> destination', () => {
    const { ctx, buses } = setup();
    // gains created: master, music, ambience, sfx (user) + 3 duck
    assert.equal(ctx.gains.length, 7);
    const [master, music, , , duckMusic] = ctx.gains as FakeGain[];
    assert.deepEqual(master.outputs, [ctx.destination]);
    assert.deepEqual(music.outputs, [duckMusic]);
    assert.deepEqual(duckMusic.outputs, [master]);
    assert.equal(buses.input('music'), music);
  });

  it('starts at default levels with perceptual curve', () => {
    const { buses } = setup();
    assert.equal(buses.getVolume('music'), DEFAULT_BUS_SETTINGS.volume.music);
    closeTo((buses.input('music') as FakeGain).gain.value, 0.36);
    assert.equal(sliderToGain(0.5), 0.25);
    assert.equal(sliderToGain(2), 1);
    assert.equal(sliderToGain(Number.NaN), 0);
  });
});

describe('AudioBuses volume + mute', () => {
  it('clamps, smooths and saves', () => {
    const { buses, storage, ctx } = setup();
    ctx.currentTime = 3;
    buses.setVolume('sfx', 1.7);
    const p = (buses.input('sfx') as FakeGain).gain;
    assert.deepEqual(p.last(), ['target', 1, 3, 0.05]);
    assert.equal(buses.getVolume('sfx'), 1);
    assert.equal(JSON.parse(storage!.getItem('veyrmarch.audio.buses.v1')!).volume.sfx, 1);
  });

  it('mute drives gain to 0 and keeps the slider value', () => {
    const { buses } = setup();
    buses.setVolume('ambience', 0.8);
    buses.setMuted('ambience', true);
    assert.equal((buses.input('ambience') as FakeGain).gain.value, 0);
    assert.equal(buses.getVolume('ambience'), 0.8);
    buses.setMuted('ambience', false);
    closeTo((buses.input('ambience') as FakeGain).gain.value, 0.64);
  });

  it('restores saved settings on a new instance', () => {
    const storage = new MemoryStorage();
    setup(storage).buses.setVolume('music', 0.2);
    setup(storage).buses; // second session
    const again = setup(storage).buses;
    assert.equal(again.getVolume('music'), 0.2);
  });

  it('survives corrupt / hostile storage', () => {
    const storage = new MemoryStorage();
    storage.setItem('veyrmarch.audio.buses.v1', '{not json');
    assert.equal(setup(storage).buses.getVolume('sfx'), DEFAULT_BUS_SETTINGS.volume.sfx);
    storage.setItem('veyrmarch.audio.buses.v1', JSON.stringify({ volume: { sfx: 'loud', music: 9 }, muted: { sfx: 1 } }));
    const b = setup(storage).buses;
    assert.equal(b.getVolume('sfx'), DEFAULT_BUS_SETTINGS.volume.sfx);
    assert.equal(b.getVolume('music'), 1);
    assert.equal(b.isMuted('sfx'), false);
    const throwing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    const ctx = new FakeContext();
    const b2 = new AudioBuses(ctx, { storage: throwing });
    assert.doesNotThrow(() => b2.setVolume('music', 0.1));
  });
});

describe('AudioBuses ducking', () => {
  it('ducks, stacks to the deepest, and only recovers when all released', () => {
    const { buses } = setup();
    const a = buses.duck('music', { depth: 0.5 });
    const b = buses.duck('music', { depth: 0.2 });
    assert.equal(buses.duckLevel('music'), 0.2);
    b.release();
    assert.equal(buses.duckLevel('music'), 0.5);
    a.release();
    a.release(); // idempotent
    assert.equal(buses.duckLevel('music'), 1);
    assert.equal(buses.duckLevel('sfx'), 1);
  });

  it('duckFor auto-releases after the hold time', () => {
    const { buses, sched } = setup();
    buses.duckFor('music', 2, { depth: 0.3 });
    assert.equal(buses.duckLevel('music'), 0.3);
    sched.advance(1999);
    assert.equal(buses.duckLevel('music'), 0.3);
    sched.advance(1);
    assert.equal(buses.duckLevel('music'), 1);
  });

  it('ducking never changes the saved slider value', () => {
    const { buses } = setup();
    buses.setVolume('music', 0.7);
    buses.duck('music', { depth: 0 });
    assert.equal(buses.getVolume('music'), 0.7);
  });
});
