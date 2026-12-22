import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  distanceGain,
  distance,
  SpatialAudio,
  type Voice,
  type SpatialOptions,
  type PlayOptions,
} from './spatialAudio.ts';
import type {
  ContextLike,
  NodeLike,
  GainLike,
  PannerLike,
  BufferSourceLike,
  ParamLike,
  ListenerLike,
  Vec3,
} from './types.ts';

/* ------------------------------------------------------------------ */
/*  Fakes                                                              */
/* ------------------------------------------------------------------ */

function fakeParam(initial = 0): ParamLike {
  return {
    value: initial,
    setValueAtTime(v: number, _t: number) { this.value = v; },
    linearRampToValueAtTime(v: number, _t: number) { this.value = v; },
    setTargetAtTime(_target: number, _t: number, _tc: number) {},
    setValueCurveAtTime(_values: Float32Array, _t: number, _d: number) {},
    cancelScheduledValues(_t: number) {},
  };
}

function fakeNode(): NodeLike {
  return {
    connect(_dest: any) {},
    disconnect() {},
  };
}

function fakeGain(): GainLike {
  return {
    gain: fakeParam(1),
    connect(_dest: any) {},
    disconnect() {},
  };
}

function fakePanner(): PannerLike {
  return {
    panningModel: 'equalpower',
    distanceModel: 'inverse',
    refDistance: 1,
    maxDistance: 10000,
    rolloffFactor: 1,
    positionX: fakeParam(0),
    positionY: fakeParam(0),
    positionZ: fakeParam(0),
    connect(_dest: any) {},
    disconnect() {},
  };
}

function fakeBufferSource(): BufferSourceLike {
  let started = false;
  let stopped = false;
  const src: BufferSourceLike = {
    buffer: null,
    loop: false,
    playbackRate: fakeParam(1),
    onended: null,
    start(_when?: number) { started = true; },
    stop(_when?: number) {
      if (stopped) throw new Error('already stopped');
      stopped = true;
      // Fire onended asynchronously-ish (synchronously in tests)
      if (src.onended) src.onended.call(src, {});
    },
    connect(_dest: any) {},
    disconnect() {},
  };
  return src;
}

function fakeListener(): ListenerLike {
  return {
    positionX: fakeParam(0),
    positionY: fakeParam(0),
    positionZ: fakeParam(0),
    forwardX: fakeParam(0),
    forwardY: fakeParam(-1),
    forwardZ: fakeParam(0),
    upX: fakeParam(0),
    upY: fakeParam(1),
    upZ: fakeParam(0),
  };
}

function fakeContext(time = 0): ContextLike {
  const listener = fakeListener();
  return {
    currentTime: time,
    destination: {},
    listener,
    state: 'running',
    resume: async () => {},
    createGain: () => fakeGain(),
    createPanner: () => fakePanner(),
    createBufferSource: () => fakeBufferSource(),
  };
}

const ORIGIN: Vec3 = { x: 0, y: 0, z: 0 };
const FAKE_BUFFER = { fake: true };

/* ------------------------------------------------------------------ */
/*  distanceGain() pure function                                       */
/* ------------------------------------------------------------------ */

describe('distanceGain', () => {
  describe('inverse model', () => {
    it('returns 1 at refDistance', () => {
      assert.equal(distanceGain(1, 'inverse', 1, 100, 1), 1);
    });

    it('returns 1 when distance < refDistance (clamped)', () => {
      // d is clamped to refDistance, so gain = ref / (ref + roll*(ref-ref)) = 1
      assert.equal(distanceGain(0.5, 'inverse', 1, 100, 1), 1);
    });

    it('returns 1 when refDistance <= 0', () => {
      assert.equal(distanceGain(50, 'inverse', 0, 100, 1), 1);
    });

    it('attenuates at double refDistance with rolloff=1', () => {
      // ref / (ref + 1*(2*ref - ref)) = ref / (2*ref) = 0.5
      assert.equal(distanceGain(4, 'inverse', 2, 100, 1), 0.5);
    });

    it('rolloff=0 means no attenuation', () => {
      assert.equal(distanceGain(50, 'inverse', 1, 100, 0), 1);
    });

    it('handles negative distance (clamped to 0, then to refDistance)', () => {
      assert.equal(distanceGain(-5, 'inverse', 1, 100, 1), 1);
    });
  });

  describe('linear model', () => {
    it('returns 1 at refDistance', () => {
      assert.equal(distanceGain(1, 'linear', 1, 100, 1), 1);
    });

    it('returns 0 at maxDistance with rolloff=1', () => {
      assert.equal(distanceGain(100, 'linear', 1, 100, 1), 0);
    });

    it('returns 1 when maxDistance <= refDistance', () => {
      assert.equal(distanceGain(50, 'linear', 100, 50, 1), 1);
    });

    it('rolloff is clamped to [0,1]', () => {
      // rolloff > 1 → clamped to 1
      assert.equal(distanceGain(100, 'linear', 1, 100, 5), 0);
      // rolloff < 0 → clamped to 0
      assert.equal(distanceGain(50, 'linear', 1, 100, -1), 1);
    });

    it('midpoint with rolloff=1', () => {
      // d=50.5, ref=1, max=100, roll=1 → 1 - 1*(50.5-1)/(100-1) = 1 - 49.5/99 = 0.5
      assert.equal(distanceGain(50.5, 'linear', 1, 100, 1), 0.5);
    });

    it('distance beyond maxDistance is clamped', () => {
      assert.equal(distanceGain(200, 'linear', 1, 100, 1), 0);
    });
  });

  describe('exponential model', () => {
    it('returns 1 at refDistance', () => {
      assert.equal(distanceGain(2, 'exponential', 2, 100, 1), 1);
    });

    it('returns 1 when refDistance <= 0', () => {
      assert.equal(distanceGain(50, 'exponential', 0, 100, 1), 1);
    });

    it('attenuates correctly', () => {
      // (d/ref)^(-rolloff) = (4/2)^(-2) = 0.25
      assert.equal(distanceGain(4, 'exponential', 2, 100, 2), 0.25);
    });

    it('rolloff=0 means no attenuation', () => {
      assert.equal(distanceGain(50, 'exponential', 1, 100, 0), 1);
    });

    it('distance < refDistance is clamped to refDistance', () => {
      assert.equal(distanceGain(0.5, 'exponential', 2, 100, 2), 1);
    });
  });
});

/* ------------------------------------------------------------------ */
/*  distance() helper                                                  */
/* ------------------------------------------------------------------ */

describe('distance', () => {
  it('returns 0 for same point', () => {
    assert.equal(distance(ORIGIN, ORIGIN), 0);
  });

  it('returns correct Euclidean distance', () => {
    assert.equal(distance({ x: 0, y: 0, z: 0 }, { x: 3, y: 4, z: 0 }), 5);
  });

  it('is symmetric', () => {
    const a: Vec3 = { x: 1, y: 2, z: 3 };
    const b: Vec3 = { x: 4, y: 6, z: 8 };
    assert.equal(distance(a, b), distance(b, a));
  });

  it('handles negative coordinates', () => {
    assert.equal(distance({ x: -3, y: 0, z: 0 }, { x: 3, y: 0, z: 0 }), 6);
  });

  it('3D distance', () => {
    // sqrt(1+1+1) = sqrt(3)
    const d = distance({ x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 });
    assert.ok(Math.abs(d - Math.sqrt(3)) < 1e-12);
  });
});

/* ------------------------------------------------------------------ */
/*  SpatialAudio class                                                 */
/* ------------------------------------------------------------------ */

describe('SpatialAudio', () => {
  let ctx: ContextLike;
  let output: NodeLike;
  let spatial: SpatialAudio;

  beforeEach(() => {
    ctx = fakeContext(0);
    output = fakeNode();
    spatial = new SpatialAudio(ctx, output);
  });

  describe('constructor defaults', () => {
    it('starts with zero active voices', () => {
      assert.equal(spatial.activeVoiceCount(), 0);
    });

    it('stats start at zero', () => {
      assert.deepStrictEqual(spatial.stats, { played: 0, culled: 0, deduped: 0, stolen: 0 });
    });
  });

  describe('setListener / getListenerPosition', () => {
    it('returns origin by default', () => {
      assert.deepStrictEqual(spatial.getListenerPosition(), ORIGIN);
    });

    it('returns the position set', () => {
      const p: Vec3 = { x: 10, y: 20, z: 30 };
      spatial.setListener(p);
      assert.deepStrictEqual(spatial.getListenerPosition(), p);
    });

    it('returns a copy (not the same reference)', () => {
      const p: Vec3 = { x: 1, y: 2, z: 3 };
      spatial.setListener(p);
      const got = spatial.getListenerPosition();
      got.x = 999;
      assert.deepStrictEqual(spatial.getListenerPosition(), p);
    });

    it('uses legacy setPosition/setOrientation when positionX is absent', () => {
      let posArgs: number[] = [];
      let oriArgs: number[] = [];
      const legacyListener: ListenerLike = {
        setPosition(x, y, z) { posArgs = [x, y, z]; },
        setOrientation(fx, fy, fz, ux, uy, uz) { oriArgs = [fx, fy, fz, ux, uy, uz]; },
      };
      const legacyCtx: ContextLike = { ...fakeContext(), listener: legacyListener };
      const s = new SpatialAudio(legacyCtx, output);
      s.setListener({ x: 1, y: 2, z: 3 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 });
      assert.deepStrictEqual(posArgs, [1, 2, 3]);
      assert.deepStrictEqual(oriArgs, [0, 0, -1, 0, 1, 0]);
    });
  });

  describe('play — basic one-shot', () => {
    it('returns a Voice and increments played', () => {
      const v = spatial.play(FAKE_BUFFER, ORIGIN);
      assert.notEqual(v, null);
      assert.equal(spatial.stats.played, 1);
      assert.equal(spatial.activeVoiceCount(), 1);
    });

    it('voice.key defaults to "default"', () => {
      const v = spatial.play(FAKE_BUFFER, ORIGIN)!;
      assert.equal(v.key, 'default');
    });

    it('voice.key matches provided key', () => {
      const v = spatial.play(FAKE_BUFFER, ORIGIN, { key: 'hit.sword' })!;
      assert.equal(v.key, 'hit.sword');
    });

    it('voice.ended is false initially', () => {
      const v = spatial.play(FAKE_BUFFER, ORIGIN)!;
      assert.equal(v.ended, false);
    });

    it('voice.startedAt equals ctx.currentTime', () => {
      (ctx as any).currentTime = 42;
      const s2 = new SpatialAudio(ctx, output);
      const v = s2.play(FAKE_BUFFER, ORIGIN)!;
      assert.equal(v.startedAt, 42);
    });
  });

  describe('play — culling', () => {
    it('culls one-shots beyond cullDistance', () => {
      const s = new SpatialAudio(ctx, output, { cullDistance: 10 });
      const v = s.play(FAKE_BUFFER, { x: 20, y: 0, z: 0 });
      assert.equal(v, null);
      assert.equal(s.stats.culled, 1);
    });

    it('culls one-shots with gain*volume below cullGain', () => {
      // inverse model: ref=2, d=1000, rolloff=1.2 → very small gain
      const s = new SpatialAudio(ctx, output, { refDistance: 2, rolloffFactor: 1.2, cullGain: 0.5 });
      const v = s.play(FAKE_BUFFER, { x: 1000, y: 0, z: 0 });
      assert.equal(v, null);
      assert.equal(s.stats.culled, 1);
    });

    it('does NOT cull loops even if far away', () => {
      const s = new SpatialAudio(ctx, output, { cullDistance: 10 });
      const v = s.play(FAKE_BUFFER, { x: 100, y: 0, z: 0 }, { loop: true });
      assert.notEqual(v, null);
      assert.equal(s.stats.culled, 0);
    });

    it('does not cull sounds within range', () => {
      const v = spatial.play(FAKE_BUFFER, { x: 1, y: 0, z: 0 });
      assert.notEqual(v, null);
      assert.equal(spatial.stats.culled, 0);
    });
  });

  describe('play — deduplication', () => {
    it('deduplicates by eventId', () => {
      const v1 = spatial.play(FAKE_BUFFER, ORIGIN, { eventId: 'ev1' });
      const v2 = spatial.play(FAKE_BUFFER, ORIGIN, { eventId: 'ev1' });
      assert.notEqual(v1, null);
      assert.equal(v2, null);
      assert.equal(spatial.stats.deduped, 1);
      assert.equal(spatial.stats.played, 1);
    });

    it('different eventIds are not deduped', () => {
      spatial.play(FAKE_BUFFER, ORIGIN, { eventId: 'a' });
      spatial.play(FAKE_BUFFER, ORIGIN, { eventId: 'b' });
      assert.equal(spatial.stats.deduped, 0);
      assert.equal(spatial.stats.played, 2);
    });

    it('no eventId means no dedup', () => {
      spatial.play(FAKE_BUFFER, ORIGIN);
      spatial.play(FAKE_BUFFER, ORIGIN);
      assert.equal(spatial.stats.deduped, 0);
      assert.equal(spatial.stats.played, 2);
    });

    it('dedupeWindow evicts old ids', () => {
      const s = new SpatialAudio(ctx, output, { dedupeWindow: 2 });
      s.play(FAKE_BUFFER, ORIGIN, { eventId: 'a' });
      s.play(FAKE_BUFFER, ORIGIN, { eventId: 'b' });
      s.play(FAKE_BUFFER, ORIGIN, { eventId: 'c' });
      // 'a' should have been evicted
      const v = s.play(FAKE_BUFFER, ORIGIN, { eventId: 'a' });
      assert.notEqual(v, null);
      assert.equal(s.stats.deduped, 0);
    });
  });

  describe('play — voice limits', () => {
    it('steals oldest voice when maxVoices exceeded', () => {
      const s = new SpatialAudio(ctx, output, { maxVoices: 2, maxVoicesPerKey: 10 });
      const v1 = s.play(FAKE_BUFFER, ORIGIN, { key: 'a' })!;
      s.play(FAKE_BUFFER, ORIGIN, { key: 'b' });
      s.play(FAKE_BUFFER, ORIGIN, { key: 'c' });
      assert.equal(v1.ended, true);
      assert.equal(s.stats.stolen, 1);
    });

    it('steals oldest voice per key when maxVoicesPerKey exceeded', () => {
      const s = new SpatialAudio(ctx, output, { maxVoices: 100, maxVoicesPerKey: 2 });
      const v1 = s.play(FAKE_BUFFER, ORIGIN, { key: 'x' })!;
      s.play(FAKE_BUFFER, ORIGIN, { key: 'x' });
      s.play(FAKE_BUFFER, ORIGIN, { key: 'x' });
      assert.equal(v1.ended, true);
      assert.equal(s.stats.stolen, 1);
    });

    it('per-key limit does not affect other keys', () => {
      const s = new SpatialAudio(ctx, output, { maxVoicesPerKey: 1 });
      const v1 = s.play(FAKE_BUFFER, ORIGIN, { key: 'a' })!;
      s.play(FAKE_BUFFER, ORIGIN, { key: 'b' });
      assert.equal(v1.ended, false);
      assert.equal(s.stats.stolen, 0);
    });
  });

  describe('voice.stop', () => {
    it('marks voice as ended', () => {
      const v = spatial.play(FAKE_BUFFER, ORIGIN)!;
      v.stop();
      assert.equal(v.ended, true);
    });

    it('removes voice from active count', () => {
      const v = spatial.play(FAKE_BUFFER, ORIGIN)!;
      v.stop();
      assert.equal(spatial.activeVoiceCount(), 0);
    });

    it('stop is idempotent', () => {
      const v = spatial.play(FAKE_BUFFER, ORIGIN)!;
      v.stop();
      v.stop(); // should not throw
      assert.equal(v.ended, true);
    });

    it('stop with fadeSec > 0 still ends voice', () => {
      const v = spatial.play(FAKE_BUFFER, ORIGIN)!;
      v.stop(0.5);
      assert.equal(v.ended, true);
    });
  });

  describe('voice.setPosition', () => {
    it('updates panner position params', () => {
      // We need to capture the panner created for this voice
      let capturedPanner: PannerLike | undefined;
      const origCreate = ctx.createPanner;
      (ctx as any).createPanner = () => {
        const p = origCreate.call(ctx);
        capturedPanner = p;
        return p;
      };
      const v = spatial.play(FAKE_BUFFER, ORIGIN)!;
      v.setPosition({ x: 10, y: 20, z: 30 });
      assert.ok(capturedPanner);
      assert.equal(capturedPanner!.positionX.value, 10);
      assert.equal(capturedPanner!.positionY.value, 20);
      assert.equal(capturedPanner!.positionZ.value, 30);
    });
  });

  describe('stopAll', () => {
    it('stops all active voices', () => {
      spatial.play(FAKE_BUFFER, ORIGIN);
      spatial.play(FAKE_BUFFER, ORIGIN);
      spatial.play(FAKE_BUFFER, ORIGIN);
      assert.equal(spatial.activeVoiceCount(), 3);
      spatial.stopAll();
      assert.equal(spatial.activeVoiceCount(), 0);
    });

    it('works when no voices are active', () => {
      spatial.stopAll(); // should not throw
      assert.equal(spatial.activeVoiceCount(), 0);
    });
  });

  describe('activeVoiceCount', () => {
    it('counts all voices without key filter', () => {
      spatial.play(FAKE_BUFFER, ORIGIN, { key: 'a' });
      spatial.play(FAKE_BUFFER, ORIGIN, { key: 'b' });
      assert.equal(spatial.activeVoiceCount(), 2);
    });

    it('counts only matching key', () => {
      spatial.play(FAKE_BUFFER, ORIGIN, { key: 'a' });
      spatial.play(FAKE_BUFFER, ORIGIN, { key: 'b' });
      spatial.play(FAKE_BUFFER, ORIGIN, { key: 'a' });
      assert.equal(spatial.activeVoiceCount('a'), 2);
      assert.equal(spatial.activeVoiceCount('b'), 1);
      assert.equal(spatial.activeVoiceCount('c'), 0);
    });
  });

  describe('gainAt', () => {
    it('returns 1 at listener position', () => {
      assert.equal(spatial.gainAt(ORIGIN), 1);
    });

    it('returns expected inverse gain at known distance', () => {
      // Default: inverse, ref=2, rolloff=1.2
      // d=10 from origin: ref / (ref + roll*(d-ref)) = 2 / (2 + 1.2*8) = 2/11.6
      const expected = 2 / (2 + 1.2 * 8);
      const got = spatial.gainAt({ x: 10, y: 0, z: 0 });
      assert.ok(Math.abs(got - expected) < 1e-12);
    });

    it('respects per-play overrides', () => {
      const got = spatial.gainAt({ x: 10, y: 0, z: 0 }, { refDistance: 10 });
      // d=10 = refDistance → gain = 1
      assert.equal(got, 1);
    });
  });

  describe('play — options forwarding', () => {
    it('sets loop on source', () => {
      let capturedSrc: BufferSourceLike | undefined;
      const origCreate = ctx.createBufferSource;
      (ctx as any).createBufferSource = () => {
        const s = origCreate.call(ctx);
        capturedSrc = s;
        return s;
      };
      spatial.play(FAKE_BUFFER, ORIGIN, { loop: true });
      assert.ok(capturedSrc);
      assert.equal(capturedSrc!.loop, true);
    });

    it('sets playbackRate on source', () => {
      let capturedSrc: BufferSourceLike | undefined;
      const origCreate = ctx.createBufferSource;
      (ctx as any).createBufferSource = () => {
        const s = origCreate.call(ctx);
        capturedSrc = s;
        return s;
      };
      spatial.play(FAKE_BUFFER, ORIGIN, { playbackRate: 2.5 });
      assert.ok(capturedSrc);
      assert.equal(capturedSrc!.playbackRate.value, 2.5);
    });

    it('sets volume on gain node', () => {
      let capturedGain: GainLike | undefined;
      const origCreate = ctx.createGain;
      (ctx as any).createGain = () => {
        const g = origCreate.call(ctx);
        capturedGain = g;
        return g;
      };
      spatial.play(FAKE_BUFFER, ORIGIN, { volume: 0.42 });
      assert.ok(capturedGain);
      assert.equal(capturedGain!.gain.value, 0.42);
    });

    it('clamps negative volume to 0, so the one-shot is culled', () => {
      // volume clamps to 0, gain*volume is below cullGain, so nothing plays
      const voice = spatial.play(FAKE_BUFFER, ORIGIN, { volume: -5 });
      assert.equal(voice, null);
      assert.equal(spatial.stats.culled, 1);
      assert.equal(spatial.stats.played, 0);
    });

    it('sets buffer on source', () => {
      let capturedSrc: BufferSourceLike | undefined;
      const origCreate = ctx.createBufferSource;
      (ctx as any).createBufferSource = () => {
        const s = origCreate.call(ctx);
        capturedSrc = s;
        return s;
      };
      spatial.play(FAKE_BUFFER, ORIGIN);
      assert.ok(capturedSrc);
      assert.equal(capturedSrc!.buffer, FAKE_BUFFER);
    });

    it('forwards refDistance/maxDistance/rolloffFactor to panner', () => {
      let capturedPanner: PannerLike | undefined;
      const origCreate = ctx.createPanner;
      (ctx as any).createPanner = () => {
        const p = origCreate.call(ctx);
        capturedPanner = p;
        return p;
      };
      spatial.play(FAKE_BUFFER, ORIGIN, { refDistance: 5, maxDistance: 99, rolloffFactor: 3 });
      assert.ok(capturedPanner);
      assert.equal(capturedPanner!.refDistance, 5);
      assert.equal(capturedPanner!.maxDistance, 99);
      assert.equal(capturedPanner!.rolloffFactor, 3);
    });
  });

  describe('play — panner uses spatial options as defaults', () => {
    it('uses constructor distanceModel and panningModel', () => {
      let capturedPanner: PannerLike | undefined;
      const s = new SpatialAudio(ctx, output, { distanceModel: 'linear', panningModel: 'HRTF' });
      const origCreate = ctx.createPanner;
      (ctx as any).createPanner = () => {
        const p = origCreate.call(ctx);
        capturedPanner = p;
        return p;
      };
      s.play(FAKE_BUFFER, ORIGIN);
      assert.ok(capturedPanner);
      assert.equal(capturedPanner!.panningModel, 'HRTF');
      assert.equal(capturedPanner!.distanceModel, 'linear');
    });
  });

  describe('stats accumulate correctly', () => {
    it('tracks played, culled, deduped, stolen', () => {
      const s = new SpatialAudio(ctx, output, {
        maxVoices: 2,
        maxVoicesPerKey: 10,
        cullDistance: 5,
      });
      s.play(FAKE_BUFFER, ORIGIN, { eventId: 'e1' });       // played
      s.play(FAKE_BUFFER, ORIGIN, { eventId: 'e1' });       // deduped
      s.play(FAKE_BUFFER, ORIGIN);                           // played
      s.play(FAKE_BUFFER, ORIGIN);                           // played (steals first)
      s.play(FAKE_BUFFER, { x: 100, y: 0, z: 0 });         // culled

      assert.equal(s.stats.played, 3);
      assert.equal(s.stats.deduped, 1);
      assert.equal(s.stats.stolen, 1);
      assert.equal(s.stats.culled, 1);
    });
  });
});
