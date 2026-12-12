import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createAudioEngine02 } from '../audioEngine02.ts';
import { DEFAULT_FORMATS, makeUrlResolver, pickFormat } from '../audioFormats.ts';
import { FakeContext, fakeStreams } from './fakeAudio.ts';

describe('audioFormats', () => {
  it('prefers Opus, falls back to m4a (e.g. older Safari)', () => {
    assert.equal(pickFormat(() => 'probably').ext, 'opus');
    assert.equal(pickFormat((m) => (m.includes('mp4') ? 'maybe' : '')).ext, 'm4a');
    assert.equal(pickFormat(() => '').ext, 'm4a');
    assert.equal(
      pickFormat(() => {
        throw new Error('x');
      }).ext,
      DEFAULT_FORMATS[1].ext,
    );
  });
  it('builds URLs', () => {
    const r = makeUrlResolver({ ext: 'm4a', mime: '' }, '/audio');
    assert.equal(r('music/forest_day'), '/audio/music/forest_day.m4a');
    assert.equal(r('/amb/rain'), '/audio/amb/rain.m4a');
  });
});

describe('createAudioEngine02', () => {
  it('wires spatial to sfx and music to music/ambience buses on one context', async () => {
    const ctx = new FakeContext();
    const streams = fakeStreams();
    const e = createAudioEngine02({
      ctx,
      storage: null,
      createStream: streams.factory,
      music: { resolveUrl: (k) => k, fallbackTrack: 'music/a', fallbackAmbience: 'amb/x', rules: [] },
    });
    e.spatial.play({}, { x: 0, y: 0, z: 0 });
    assert.deepEqual(ctx.panners[0].outputs, [e.buses.input('sfx')]);
    e.music.update({ biome: 'any', timeOfDay: 'day' });
    assert.deepEqual(
      streams.created.map((s) => s.url),
      ['music/a', 'amb/x'],
    );

    const listeners = new Map<string, () => void>();
    const target = {
      addEventListener: (t: string, h: () => void) => listeners.set(t, h),
      removeEventListener: (t: string) => listeners.delete(t),
    };
    e.installUnlock(target);
    assert.deepEqual([...listeners.keys()], ['pointerdown', 'keydown', 'touchend']);
    listeners.get('pointerdown')!();
    await new Promise((r) => setTimeout(r, 0));
    assert.equal(ctx.state, 'running');
    assert.equal(listeners.size, 0);
    e.dispose();
  });
});
