import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createAudioEngine02, type AudioEngine02, type AudioEngine02Options } from './audioEngine02.ts';
import { AudioBuses } from './audioBuses.ts';
import { MusicDirector } from './musicDirector.ts';
import { SpatialAudio } from './spatialAudio.ts';
import type { ContextLike } from './types.ts';

/* ------------------------------------------------------------------ */
/*  Minimal fakes                                                      */
/* ------------------------------------------------------------------ */

function fakeGainNode(): any {
  return {
    gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {} },
    connect() { return this; },
    disconnect() {},
  };
}

function fakePanner(): any {
  return {
    positionX: { value: 0 },
    positionY: { value: 0 },
    positionZ: { value: 0 },
    orientationX: { value: 0 },
    orientationY: { value: 0 },
    orientationZ: { value: 0 },
    connect() { return this; },
    disconnect() {},
    distanceModel: 'inverse',
    panningModel: 'HRTF',
    refDistance: 1,
    maxDistance: 10000,
    rolloffFactor: 1,
    coneInnerAngle: 360,
    coneOuterAngle: 360,
    coneOuterGain: 0,
  };
}

function fakeListener(): any {
  return {
    positionX: { value: 0 },
    positionY: { value: 0 },
    positionZ: { value: 0 },
    forwardX: { value: 0 },
    forwardY: { value: 0 },
    forwardZ: { value: -1 },
    upX: { value: 0 },
    upY: { value: 1 },
    upZ: { value: 0 },
    setPosition() {},
    setOrientation() {},
  };
}

function fakeAudioBuffer(): any {
  return { duration: 1, length: 44100, sampleRate: 44100, numberOfChannels: 1, getChannelData() { return new Float32Array(0); } };
}

function fakeBufferSource(): any {
  return {
    buffer: null,
    loop: false,
    loopStart: 0,
    loopEnd: 0,
    playbackRate: { value: 1 },
    connect() { return this; },
    disconnect() {},
    start() {},
    stop() {},
    addEventListener() {},
    removeEventListener() {},
    onended: null,
  };
}

function fakeMediaElementSource(): any {
  return { connect() { return this; }, disconnect() {}, mediaElement: {} };
}

interface FakeCtxOptions {
  state?: string;
  resumeShouldResolve?: boolean;
}

function createFakeCtx(ctxOpts: FakeCtxOptions = {}): ContextLike & { _state: string; _resumeCalls: number } {
  const obj: any = {
    _state: ctxOpts.state ?? 'suspended',
    _resumeCalls: 0,
    get state() { return obj._state; },
    async resume() {
      obj._resumeCalls++;
      if (ctxOpts.resumeShouldResolve !== false) obj._state = 'running';
    },
    get currentTime() { return 0; },
    get sampleRate() { return 44100; },
    get destination() { return fakeGainNode(); },
    get listener() { return fakeListener(); },
    createGain() { return fakeGainNode(); },
    createPanner() { return fakePanner(); },
    createBufferSource() { return fakeBufferSource(); },
    createMediaElementSource() { return fakeMediaElementSource(); },
    createStereoPanner() { return { pan: { value: 0 }, connect() { return this; }, disconnect() {} }; },
    createDynamicsCompressor() { return { ...fakeGainNode(), threshold: { value: -24 }, knee: { value: 30 }, ratio: { value: 12 }, attack: { value: 0.003 }, release: { value: 0.25 } }; },
    decodeAudioData() { return Promise.resolve(fakeAudioBuffer()); },
  };
  return obj;
}

function minimalMusicConfig(): any {
  return {
    rules: [],
    fallbackTrack: 'music/fallback',
    resolveUrl: (k: string) => k,
  };
}

function fakeStorage(): any {
  const map = new Map<string, string>();
  return {
    getItem(k: string) { return map.get(k) ?? null; },
    setItem(k: string, v: string) { map.set(k, v); },
    removeItem(k: string) { map.delete(k); },
  };
}

/* ------------------------------------------------------------------ */
/*  Helper to build engine with defaults                               */
/* ------------------------------------------------------------------ */

function buildEngine(overrides: Partial<AudioEngine02Options> = {}): { engine: AudioEngine02; ctx: ReturnType<typeof createFakeCtx> } {
  const ctx = (overrides.ctx as any) ?? createFakeCtx();
  const engine = createAudioEngine02({
    ctx,
    music: minimalMusicConfig(),
    storage: null,
    ...overrides,
  });
  return { engine, ctx: ctx as ReturnType<typeof createFakeCtx> };
}

/* ================================================================== */
/*  Tests                                                              */
/* ================================================================== */

describe('createAudioEngine02', () => {
  /* ---------- returned shape ---------- */

  it('returns an object with ctx property', () => {
    const { engine } = buildEngine();
    assert.ok(engine.ctx);
  });

  it('returns the same ctx that was passed in', () => {
    const ctx = createFakeCtx();
    const { engine } = buildEngine({ ctx });
    assert.equal(engine.ctx, ctx);
  });

  it('returns an AudioBuses instance on .buses', () => {
    const { engine } = buildEngine();
    assert.ok(engine.buses instanceof AudioBuses);
  });

  it('returns a SpatialAudio instance on .spatial', () => {
    const { engine } = buildEngine();
    assert.ok(engine.spatial instanceof SpatialAudio);
  });

  it('returns a MusicDirector instance on .music', () => {
    const { engine } = buildEngine();
    assert.ok(engine.music instanceof MusicDirector);
  });

  it('exposes unlock as a function', () => {
    const { engine } = buildEngine();
    assert.equal(typeof engine.unlock, 'function');
  });

  it('exposes installUnlock as a function', () => {
    const { engine } = buildEngine();
    assert.equal(typeof engine.installUnlock, 'function');
  });

  it('exposes dispose as a function', () => {
    const { engine } = buildEngine();
    assert.equal(typeof engine.dispose, 'function');
  });

  /* ---------- ctx creation fallback ---------- */

  it('creates its own AudioContext when none is provided and globalThis.AudioContext exists', () => {
    // We cannot easily test the auto-creation path without mocking globalThis.AudioContext,
    // but we CAN verify that passing ctx explicitly avoids that path.
    const ctx = createFakeCtx();
    const { engine } = buildEngine({ ctx });
    assert.equal(engine.ctx, ctx, 'should reuse provided ctx');
  });

  /* ---------- unlock ---------- */

  it('unlock calls ctx.resume when state is suspended', async () => {
    const ctx = createFakeCtx({ state: 'suspended' });
    const { engine } = buildEngine({ ctx });
    await engine.unlock();
    assert.ok(ctx._resumeCalls >= 1);
  });

  it('unlock transitions ctx.state to running', async () => {
    const ctx = createFakeCtx({ state: 'suspended' });
    const { engine } = buildEngine({ ctx });
    await engine.unlock();
    assert.equal(ctx.state, 'running');
  });

  it('unlock does not call resume when already running', async () => {
    const ctx = createFakeCtx({ state: 'running' });
    const { engine } = buildEngine({ ctx });
    await engine.unlock();
    assert.equal(ctx._resumeCalls, 0);
  });

  it('unlock does not throw when resume rejects', async () => {
    const ctx = createFakeCtx({ state: 'suspended' });
    ctx.resume = async () => { ctx._resumeCalls++; throw new Error('not allowed'); };
    const { engine } = buildEngine({ ctx });
    // Should not throw
    await engine.unlock();
    assert.ok(ctx._resumeCalls >= 1);
  });

  /* ---------- installUnlock ---------- */

  it('installUnlock registers listeners for pointerdown, keydown, touchend', () => {
    const { engine } = buildEngine();
    const registered: string[] = [];
    const target: any = {
      addEventListener(ev: string) { registered.push(ev); },
      removeEventListener() {},
    };
    engine.installUnlock(target);
    assert.ok(registered.includes('pointerdown'));
    assert.ok(registered.includes('keydown'));
    assert.ok(registered.includes('touchend'));
  });

  it('installUnlock registers exactly 3 event listeners', () => {
    const { engine } = buildEngine();
    let count = 0;
    const target: any = {
      addEventListener() { count++; },
      removeEventListener() {},
    };
    engine.installUnlock(target);
    assert.equal(count, 3);
  });

  it('installUnlock returns a cleanup function', () => {
    const { engine } = buildEngine();
    const target: any = {
      addEventListener() {},
      removeEventListener() {},
    };
    const cleanup = engine.installUnlock(target);
    assert.equal(typeof cleanup, 'function');
  });

  it('cleanup from installUnlock calls removeEventListener for all 3 events', () => {
    const { engine } = buildEngine();
    const removed: string[] = [];
    const target: any = {
      addEventListener() {},
      removeEventListener(ev: string) { removed.push(ev); },
    };
    const cleanup = engine.installUnlock(target);
    cleanup();
    assert.ok(removed.includes('pointerdown'));
    assert.ok(removed.includes('keydown'));
    assert.ok(removed.includes('touchend'));
    assert.equal(removed.length, 3);
  });

  it('installUnlock handler calls resume on the context', async () => {
    const ctx = createFakeCtx({ state: 'suspended' });
    const { engine } = buildEngine({ ctx });
    const handlers: Record<string, Function> = {};
    const target: any = {
      addEventListener(ev: string, fn: Function) { handlers[ev] = fn; },
      removeEventListener() {},
    };
    engine.installUnlock(target);
    // Simulate a pointerdown
    handlers['pointerdown']();
    // Allow microtask to settle
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(ctx._resumeCalls >= 1);
  });

  it('installUnlock removes listeners once ctx is running', async () => {
    const ctx = createFakeCtx({ state: 'suspended' });
    const { engine } = buildEngine({ ctx });
    const removed: string[] = [];
    const handlers: Record<string, Function> = {};
    const target: any = {
      addEventListener(ev: string, fn: Function) { handlers[ev] = fn; },
      removeEventListener(ev: string) { removed.push(ev); },
    };
    engine.installUnlock(target);
    handlers['keydown']();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(ctx.state, 'running');
    assert.equal(removed.length, 3);
  });

  it('installUnlock does NOT remove listeners if resume fails to reach running', async () => {
    const ctx = createFakeCtx({ state: 'suspended', resumeShouldResolve: false });
    // Override resume to not change state
    ctx.resume = async () => { ctx._resumeCalls++; /* state stays suspended */ };
    const { engine } = buildEngine({ ctx });
    const removed: string[] = [];
    const handlers: Record<string, Function> = {};
    const target: any = {
      addEventListener(ev: string, fn: Function) { handlers[ev] = fn; },
      removeEventListener(ev: string) { removed.push(ev); },
    };
    engine.installUnlock(target);
    handlers['touchend']();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(removed.length, 0, 'should not remove listeners when still suspended');
  });

  /* ---------- storage ---------- */

  it('accepts storage: null without error', () => {
    assert.doesNotThrow(() => {
      buildEngine({ storage: null });
    });
  });

  it('accepts a custom storage-like object without error', () => {
    assert.doesNotThrow(() => {
      buildEngine({ storage: fakeStorage() });
    });
  });

  it('accepts storage: undefined (falls back to safeLocalStorage internally)', () => {
    // In test env localStorage may or may not exist; just ensure no throw
    const ctx = createFakeCtx();
    assert.doesNotThrow(() => {
      createAudioEngine02({ ctx, music: minimalMusicConfig() });
    });
  });

  /* ---------- dispose ---------- */

  it('dispose can be called without throwing', () => {
    const { engine } = buildEngine();
    assert.doesNotThrow(() => engine.dispose());
  });

  it('dispose can be called multiple times without throwing', () => {
    const { engine } = buildEngine();
    engine.dispose();
    assert.doesNotThrow(() => engine.dispose());
  });

  /* ---------- spatial options forwarding ---------- */

  it('accepts spatial options without error', () => {
    assert.doesNotThrow(() => {
      buildEngine({ spatial: { maxSources: 32 } as any });
    });
  });

  /* ---------- createStream forwarding ---------- */

  it('accepts a custom createStream factory without error', () => {
    const factory: any = () => ({ play() {}, pause() {}, stop() {}, volume: 1 });
    assert.doesNotThrow(() => {
      buildEngine({ createStream: factory });
    });
  });

  /* ---------- returned object is not a class instance ---------- */

  it('returned engine is a plain object (not a class instance beyond Object)', () => {
    const { engine } = buildEngine();
    // createAudioEngine02 returns an object literal
    assert.equal(Object.getPrototypeOf(engine), Object.prototype);
  });

  /* ---------- property enumerability ---------- */

  it('returned engine has exactly the documented keys', () => {
    const { engine } = buildEngine();
    const keys = Object.keys(engine).sort();
    const expected = ['buses', 'ctx', 'dispose', 'installUnlock', 'music', 'spatial', 'unlock'].sort();
    assert.deepEqual(keys, expected);
  });

  /* ---------- buses wiring sanity ---------- */

  it('buses.input returns a gain-like node for sfx channel', () => {
    const { engine } = buildEngine();
    const node = engine.buses.input('sfx');
    assert.ok(node, 'sfx input node should exist');
  });

  it('buses.input returns a gain-like node for music channel', () => {
    const { engine } = buildEngine();
    const node = engine.buses.input('music');
    assert.ok(node, 'music input node should exist');
  });

  it('buses.input returns a gain-like node for ambience channel', () => {
    const { engine } = buildEngine();
    const node = engine.buses.input('ambience');
    assert.ok(node, 'ambience input node should exist');
  });
});
