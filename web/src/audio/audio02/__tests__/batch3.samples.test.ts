import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Samples } from '../../samples.ts';

/** A buffer whose loudest 50 ms window has RMS `amp`. */
const buf = (amp: number) => ({
  numberOfChannels: 1,
  sampleRate: 1000,
  length: 100,
  duration: 0.1,
  getChannelData: () => new Float32Array(100).fill(amp),
});

/** Samples with takes injected, as load() would leave them. */
function withTakes(id: string, amps: number[]) {
  const s = new Samples({} as AudioContext);
  const inner = s as unknown as { bufs: Map<string, unknown[]>; levels: Map<string, number[]> };
  inner.bufs.set(id, amps.map(buf));
  inner.levels.set(id, amps);
  return s;
}

describe('Samples.take (shared by flat and positional playback)', () => {
  it('returns null when nothing is loaded, so the cue synthesises', () => {
    assert.equal(new Samples({} as AudioContext).take('hit_l'), null);
  });

  it('never repeats the last take when there is a choice', () => {
    const s = withTakes('hit_l', [0.5, 0.5, 0.5]);
    let prev: unknown = null;
    for (let i = 0; i < 60; i++) {
      const t = s.take('hit_l', (i * 0.37) % 1)!;
      assert.notEqual(t.buffer, prev);
      prev = t.buffer;
    }
  });

  it('carries the loudness trim that matches a take to its siblings', () => {
    const s = withTakes('chop', [0.25, 1]);
    // geometric mean 0.5: the quiet take is lifted x2, the loud one lowered x0.5
    const quiet = s.take('chop', 0)!; // r=0 picks take 0 first
    assert.ok(Math.abs(quiet.trim - 2) < 1e-9);
    const loud = s.take('chop', 0)!; // must now be the other take
    assert.ok(Math.abs(loud.trim - 0.5) < 1e-9);
  });

  it('a single take always plays, with no trim', () => {
    const s = withTakes('gate', [0.3]);
    assert.equal(s.take('gate', 0.9)!.trim, 1);
    assert.ok(s.take('gate', 0.1));
  });
});
