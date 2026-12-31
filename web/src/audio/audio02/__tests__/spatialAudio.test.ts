import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SpatialAudio, distance, distanceGain } from '../spatialAudio.ts';
import { FakeContext, FakeNode, FakeParam } from './fakeAudio.ts';

/** Vitest toBeCloseTo(expected, precision = 2): |actual - expected| < 0.5 * 10^-precision. */
function closeTo(actual: number, expected: number, precision = 2): void {
  assert.ok(
    Math.abs(actual - expected) < 0.5 * 10 ** -precision,
    `expected ${actual} to be close to ${expected}`,
  );
}

const BUF = { duration: 1 };
const setup = (opts = {}) => {
  const ctx = new FakeContext();
  const out = new FakeNode('sfxBus');
  const s = new SpatialAudio(ctx, out, opts);
  return { ctx, out, s };
};

describe('distanceGain matches the Web Audio spec', () => {
  it('inverse', () => {
    assert.equal(distanceGain(0, 'inverse', 2, 60, 1), 1);
    assert.equal(distanceGain(2, 'inverse', 2, 60, 1), 1);
    closeTo(distanceGain(4, 'inverse', 2, 60, 1), 0.5);
    closeTo(distanceGain(22, 'inverse', 2, 60, 1), 2 / 22);
  });
  it('linear clamps at maxDistance', () => {
    closeTo(distanceGain(31, 'linear', 2, 60, 1), 0.5);
    assert.equal(distanceGain(60, 'linear', 2, 60, 1), 0);
    assert.equal(distanceGain(500, 'linear', 2, 60, 1), 0);
  });
  it('exponential', () => {
    closeTo(distanceGain(8, 'exponential', 2, 60, 2), 1 / 16);
  });
  it('is monotonic non-increasing with distance', () => {
    for (const m of ['inverse', 'linear', 'exponential'] as const) {
      let prev = Infinity;
      for (let d = 0; d < 100; d += 0.5) {
        const g = distanceGain(d, m, 2, 60, 1.2);
        assert.ok(g <= prev + 1e-12);
        prev = g;
      }
    }
  });
});

describe('SpatialAudio playback', () => {
  it('builds source -> gain -> panner -> output with position and options', () => {
    const { ctx, out, s } = setup();
    const v = s.play(BUF, { x: 3, y: 0, z: -4 }, { key: 'hit', volume: 0.8, playbackRate: 1.1 });
    assert.notEqual(v, null);
    const [src] = ctx.sources;
    const p = ctx.panners[0];
    assert.equal(src.buffer, BUF);
    assert.equal(src.started, 0);
    closeTo(src.playbackRate.value, 1.1);
    assert.deepEqual(p.outputs, [out]);
    assert.equal(p.panningModel, 'equalpower');
    assert.equal(p.distanceModel, 'inverse');
    assert.equal(p.positionX.value, 3);
    assert.equal(p.positionZ.value, -4);
    assert.equal(ctx.gains[0].gain.value, 0.8);
    assert.equal(s.activeVoiceCount(), 1);
  });

  it('updates the listener (modern params)', () => {
    const { ctx, s } = setup();
    s.setListener({ x: 1, y: 2, z: 3 }, { x: 1, y: 0, z: 0 });
    assert.equal((ctx.listener.positionY as FakeParam).value, 2);
    assert.equal((ctx.listener.forwardX as FakeParam).value, 1);
    assert.deepEqual(s.getListenerPosition(), { x: 1, y: 2, z: 3 });
  });

  it('two on one context tell its ears once, and only what has changed', () => {
    const { ctx, s } = setup();
    const other = new SpatialAudio(ctx, new FakeNode('amb'));
    const sets = (p: unknown) => (p as FakeParam).calls.filter((c) => c[0] === 'set').length;
    const both = (x: number, fx = 0) => { for (const a of [s, other]) a.setListener({ x, y: 0, z: 0 }, { x: fx, y: 0, z: -1 }); };
    for (let i = 0; i < 10; i++) both(5);
    assert.deepEqual([sets(ctx.listener.positionX), sets(ctx.listener.forwardX), sets(ctx.listener.upX)], [1, 1, 1]);
    both(6);
    assert.deepEqual([sets(ctx.listener.positionX), sets(ctx.listener.forwardX)], [2, 1]);
    both(6, 0.1);
    assert.deepEqual([sets(ctx.listener.positionX), sets(ctx.listener.forwardX)], [2, 2]);
    both(6.004, 0.1);
    assert.equal((ctx.listener.positionX as FakeParam).value, 6);
    assert.equal(other.getListenerPosition().x, 6.004, 'what is too far off is still judged from the exact place');
  });

  it('falls back to legacy listener API', () => {
    const ctx = new FakeContext();
    const calls: number[][] = [];
    ctx.listener = { setPosition: (...a: number[]) => calls.push(a), setOrientation: (...a: number[]) => calls.push(a) };
    new SpatialAudio(ctx, new FakeNode('o')).setListener({ x: 5, y: 0, z: 1 });
    assert.deepEqual(calls[0], [5, 0, 1]);
    assert.deepEqual(calls[1], [0, 0, -1, 0, 1, 0]);
  });

  it('culls inaudible one-shots but never loops', () => {
    const { ctx, s } = setup();
    assert.equal(s.play(BUF, { x: 200, y: 0, z: 0 }), null); // beyond cullDistance
    assert.equal(s.play(BUF, { x: 70, y: 0, z: 0 }, { volume: 0.01 }), null); // too quiet
    assert.equal(s.stats.culled, 2);
    assert.equal(ctx.sources.length, 0);
    assert.notEqual(s.play(BUF, { x: 200, y: 0, z: 0 }, { loop: true }), null);
  });

  it('cull respects the listener position', () => {
    const { s } = setup();
    s.setListener({ x: 200, y: 0, z: 0 });
    assert.notEqual(s.play(BUF, { x: 201, y: 0, z: 0 }), null);
  });

  it('de-duplicates replicated events by eventId', () => {
    const { ctx, s } = setup();
    assert.notEqual(s.play(BUF, { x: 0, y: 0, z: 0 }, { eventId: 'p2:hit:77' }), null);
    assert.equal(s.play(BUF, { x: 0, y: 0, z: 0 }, { eventId: 'p2:hit:77' }), null);
    assert.equal(s.stats.deduped, 1);
    assert.equal(ctx.sources.length, 1);
  });

  it('forgets old eventIds after the dedupe window', () => {
    const { s } = setup({ dedupeWindow: 2, maxVoices: 99, maxVoicesPerKey: 99 });
    s.play(BUF, { x: 0, y: 0, z: 0 }, { eventId: 'a' });
    s.play(BUF, { x: 0, y: 0, z: 0 }, { eventId: 'b' });
    s.play(BUF, { x: 0, y: 0, z: 0 }, { eventId: 'c' });
    assert.notEqual(s.play(BUF, { x: 0, y: 0, z: 0 }, { eventId: 'a' }), null);
  });

  it('steals the oldest voice per key and globally', () => {
    const { ctx, s } = setup({ maxVoicesPerKey: 2, maxVoices: 3 });
    s.play(BUF, { x: 0, y: 0, z: 0 }, { key: 'step' });
    s.play(BUF, { x: 0, y: 0, z: 0 }, { key: 'step' });
    s.play(BUF, { x: 0, y: 0, z: 0 }, { key: 'step' });
    assert.equal(s.activeVoiceCount('step'), 2);
    assert.notEqual(ctx.sources[0].stoppedAt, null);
    s.play(BUF, { x: 0, y: 0, z: 0 }, { key: 'hit' });
    s.play(BUF, { x: 0, y: 0, z: 0 }, { key: 'chop' });
    assert.equal(s.activeVoiceCount(), 3);
    assert.equal(s.stats.stolen, 2);
  });

  it('releases voices when they end, and disconnects only then', () => {
    const { ctx, s } = setup();
    const v = s.play(BUF, { x: 0, y: 0, z: 0 })!;
    v.stop(0.5);
    assert.equal(s.activeVoiceCount(), 0);
    assert.equal(ctx.panners[0].disconnected, 0); // fade still audible
    assert.equal(ctx.sources[0].stoppedAt, 0.5);
    ctx.sources[0].end();
    assert.equal(ctx.panners[0].disconnected, 1);
    const w = s.play(BUF, { x: 0, y: 0, z: 0 })!;
    ctx.sources[1].end();
    assert.equal(w.ended, true);
    assert.equal(s.activeVoiceCount(), 0);
  });

  it('moves an emitter', () => {
    const { ctx, s } = setup();
    const v = s.play(BUF, { x: 0, y: 0, z: 0 }, { loop: true })!;
    v.setPosition({ x: 9, y: 1, z: 2 });
    assert.equal(ctx.panners[0].positionX.value, 9);
  });

  it('distance helper', () => {
    assert.equal(distance({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }), 5);
  });
});
