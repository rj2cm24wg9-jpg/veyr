/**
 * Integrity tests for audioBuses.ts (AUDIO-02).
 *
 * All collaborators (AudioContext, Storage) are plain fakes — no DOM,
 * no timers that hang, no three.js.
 */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import {
  BUS_NAMES,
  CHILD_BUSES,
  DEFAULT_BUS_SETTINGS,
  sliderToGain,
  AudioBuses,
  type BusName,
  type ChildBus,
  type BusSettings,
} from './audioBuses.ts';
import type { ContextLike } from './types.ts';

// ─── Fake collaborators ────────────────────────────────────────────

/** Minimal AudioParam fake that records calls. */
function fakeParam(initial = 1): {
  value: number;
  cancelScheduledValues(t: number): void;
  setValueAtTime(v: number, t: number): void;
  setTargetAtTime(v: number, t: number, tc: number): void;
  linearRampToValueAtTime(v: number, t: number): void;
  _targets: number[];
  _ramps: number[];
} {
  const _targets: number[] = [];
  const _ramps: number[] = [];
  return {
    value: initial,
    cancelScheduledValues(_t: number) {},
    setValueAtTime(v: number, _t: number) {
      this.value = v;
    },
    setTargetAtTime(v: number, _t: number, _tc: number) {
      _targets.push(v);
      // Simulate instant settle for test purposes:
      this.value = v;
    },
    linearRampToValueAtTime(v: number, _t: number) {
      _ramps.push(v);
      this.value = v;
    },
    _targets,
    _ramps,
  };
}

function fakeGain() {
  const g = { gain: fakeParam(1), connect(_dest: unknown) {} };
  return g;
}

function fakeContext(): ContextLike {
  // Partial fake: only the members AudioBuses touches are implemented.
  return {
    currentTime: 0,
    destination: {},
    createGain: () => fakeGain(),
  } as unknown as ContextLike;
}

function fakeStorage(initial?: Record<string, string>) {
  const store: Record<string, string> = { ...initial };
  return {
    getItem(key: string): string | null {
      return store[key] ?? null;
    },
    setItem(key: string, value: string): void {
      store[key] = value;
    },
    _store: store,
  };
}

/** Synchronous schedule replacement — calls fn immediately. */
const immediateSchedule = (fn: () => void, _ms: number) => fn();

// ─── Constants & exports ───────────────────────────────────────────

describe('BUS_NAMES / CHILD_BUSES constants', () => {
  it('BUS_NAMES has exactly 4 entries in order', () => {
    assert.deepStrictEqual([...BUS_NAMES], ['master', 'music', 'ambience', 'sfx']);
  });

  it('CHILD_BUSES has exactly 3 entries (no master)', () => {
    assert.deepStrictEqual([...CHILD_BUSES], ['music', 'ambience', 'sfx']);
  });

  it('every CHILD_BUS is in BUS_NAMES', () => {
    for (const c of CHILD_BUSES) {
      assert.ok((BUS_NAMES as readonly string[]).includes(c), `${c} missing`);
    }
  });

  it('master is not a child bus', () => {
    assert.ok(!(CHILD_BUSES as readonly string[]).includes('master'));
  });
});

describe('DEFAULT_BUS_SETTINGS', () => {
  it('has volume and muted keys for every BUS_NAME', () => {
    for (const b of BUS_NAMES) {
      assert.ok(b in DEFAULT_BUS_SETTINGS.volume, `volume.${b}`);
      assert.ok(b in DEFAULT_BUS_SETTINGS.muted, `muted.${b}`);
    }
  });

  it('all default volumes are in (0, 1]', () => {
    for (const b of BUS_NAMES) {
      const v = DEFAULT_BUS_SETTINGS.volume[b];
      assert.ok(v > 0 && v <= 1, `volume.${b} = ${v}`);
    }
  });

  it('all default muted flags are false', () => {
    for (const b of BUS_NAMES) {
      assert.equal(DEFAULT_BUS_SETTINGS.muted[b], false);
    }
  });

  it('pins specific default values from source', () => {
    assert.equal(DEFAULT_BUS_SETTINGS.volume.master, 0.9);
    assert.equal(DEFAULT_BUS_SETTINGS.volume.music, 0.6);
    assert.equal(DEFAULT_BUS_SETTINGS.volume.ambience, 0.7);
    assert.equal(DEFAULT_BUS_SETTINGS.volume.sfx, 0.85);
  });
});

// ─── sliderToGain ──────────────────────────────────────────────────

describe('sliderToGain', () => {
  it('maps 0 → 0', () => {
    assert.equal(sliderToGain(0), 0);
  });

  it('maps 1 → 1', () => {
    assert.equal(sliderToGain(1), 1);
  });

  it('maps 0.5 → 0.25 (quadratic curve: s*s)', () => {
    assert.equal(sliderToGain(0.5), 0.25);
  });

  it('is monotonically non-decreasing over 0..1', () => {
    let prev = sliderToGain(0);
    for (let i = 1; i <= 100; i++) {
      const cur = sliderToGain(i / 100);
      assert.ok(cur >= prev, `sliderToGain(${i / 100}) < sliderToGain(${(i - 1) / 100})`);
      prev = cur;
    }
  });

  it('clamps negative input to 0', () => {
    assert.equal(sliderToGain(-5), 0);
  });

  it('clamps input > 1 to 1', () => {
    assert.equal(sliderToGain(42), 1);
  });
});

// ─── AudioBuses ────────────────────────────────────────────────────

describe('AudioBuses — construction & getSettings', () => {
  it('returns default settings when no storage provided', () => {
    const buses = new AudioBuses(fakeContext());
    const s = buses.getSettings();
    assert.deepStrictEqual(s.volume, { ...DEFAULT_BUS_SETTINGS.volume });
    assert.deepStrictEqual(s.muted, { ...DEFAULT_BUS_SETTINGS.muted });
  });

  it('getSettings returns a copy (mutation-safe)', () => {
    const buses = new AudioBuses(fakeContext());
    const a = buses.getSettings();
    a.volume.master = 0;
    const b = buses.getSettings();
    assert.equal(b.volume.master, DEFAULT_BUS_SETTINGS.volume.master);
  });

  it('loads persisted settings from storage', () => {
    const saved: BusSettings = {
      volume: { master: 0.5, music: 0.4, ambience: 0.3, sfx: 0.2 },
      muted: { master: true, music: false, ambience: true, sfx: false },
    };
    const storage = fakeStorage({
      'veyrmarch.audio.buses.v1': JSON.stringify(saved),
    });
    const buses = new AudioBuses(fakeContext(), { storage });
    const s = buses.getSettings();
    assert.deepStrictEqual(s.volume, saved.volume);
    assert.deepStrictEqual(s.muted, saved.muted);
  });

  it('falls back to defaults on corrupt storage JSON', () => {
    const storage = fakeStorage({ 'veyrmarch.audio.buses.v1': '{{{bad' });
    const buses = new AudioBuses(fakeContext(), { storage });
    assert.deepStrictEqual(buses.getSettings().volume, { ...DEFAULT_BUS_SETTINGS.volume });
  });

  it('respects custom storageKey', () => {
    const key = 'custom.key';
    const saved: BusSettings = {
      volume: { master: 0.1, music: 0.1, ambience: 0.1, sfx: 0.1 },
      muted: { master: false, music: false, ambience: false, sfx: false },
    };
    const storage = fakeStorage({ [key]: JSON.stringify(saved) });
    const buses = new AudioBuses(fakeContext(), { storage, storageKey: key });
    assert.equal(buses.getVolume('master'), 0.1);
  });
});

describe('AudioBuses — setVolume / getVolume', () => {
  let buses: AudioBuses;
  let storage: ReturnType<typeof fakeStorage>;

  beforeEach(() => {
    storage = fakeStorage();
    buses = new AudioBuses(fakeContext(), { storage });
  });

  it('setVolume updates getVolume', () => {
    buses.setVolume('sfx', 0.42);
    assert.equal(buses.getVolume('sfx'), 0.42);
  });

  it('setVolume clamps to [0, 1]', () => {
    buses.setVolume('music', -1);
    assert.equal(buses.getVolume('music'), 0);
    buses.setVolume('music', 99);
    assert.equal(buses.getVolume('music'), 1);
  });

  it('setVolume persists to storage', () => {
    buses.setVolume('master', 0.33);
    const raw = storage._store['veyrmarch.audio.buses.v1'];
    assert.ok(raw);
    const parsed = JSON.parse(raw) as BusSettings;
    assert.equal(parsed.volume.master, 0.33);
  });
});

describe('AudioBuses — setMuted / isMuted', () => {
  let buses: AudioBuses;

  beforeEach(() => {
    buses = new AudioBuses(fakeContext());
  });

  it('default muted state is false for all buses', () => {
    for (const b of BUS_NAMES) assert.equal(buses.isMuted(b), false);
  });

  it('setMuted toggles isMuted', () => {
    buses.setMuted('sfx', true);
    assert.equal(buses.isMuted('sfx'), true);
    buses.setMuted('sfx', false);
    assert.equal(buses.isMuted('sfx'), false);
  });

  it('muting master does not change child muted flags', () => {
    buses.setMuted('master', true);
    assert.equal(buses.isMuted('music'), false);
  });
});

describe('AudioBuses — input()', () => {
  it('returns a GainLike for each child bus', () => {
    const buses = new AudioBuses(fakeContext());
    for (const b of CHILD_BUSES) {
      const node = buses.input(b);
      assert.ok(node && typeof node.gain === 'object', `input('${b}') missing gain`);
    }
  });

  it('returns the same node on repeated calls', () => {
    const buses = new AudioBuses(fakeContext());
    assert.equal(buses.input('sfx'), buses.input('sfx'));
  });
});

describe('AudioBuses — duck / duckLevel', () => {
  let buses: AudioBuses;

  beforeEach(() => {
    buses = new AudioBuses(fakeContext(), { schedule: immediateSchedule });
  });

  it('duckLevel is 1 when no ducks active', () => {
    for (const b of CHILD_BUSES) {
      assert.equal(buses.duckLevel(b), 1);
    }
  });

  it('duck lowers duckLevel to depth', () => {
    buses.duck('music', { depth: 0.3 });
    assert.equal(buses.duckLevel('music'), 0.3);
  });

  it('duck defaults depth to 0.35 when omitted', () => {
    // Code: depth: clamp01(opts.depth ?? 0.35)
    buses.duck('sfx');
    assert.equal(buses.duckLevel('sfx'), 0.35);
  });

  it('release restores duckLevel to 1', () => {
    const h = buses.duck('ambience', { depth: 0.2 });
    h.release();
    assert.equal(buses.duckLevel('ambience'), 1);
  });

  it('release is idempotent', () => {
    const h = buses.duck('music', { depth: 0.5 });
    h.release();
    h.release(); // second call should be harmless
    assert.equal(buses.duckLevel('music'), 1);
  });

  it('overlapping ducks use the deepest (lowest) depth', () => {
    const h1 = buses.duck('music', { depth: 0.5 });
    const h2 = buses.duck('music', { depth: 0.2 });
    assert.equal(buses.duckLevel('music'), 0.2);
    // Release the deeper one — level should rise to the shallower
    h2.release();
    assert.equal(buses.duckLevel('music'), 0.5);
    h1.release();
    assert.equal(buses.duckLevel('music'), 1);
  });

  it('ducks on different buses are independent', () => {
    buses.duck('music', { depth: 0.1 });
    buses.duck('sfx', { depth: 0.4 });
    assert.equal(buses.duckLevel('music'), 0.1);
    assert.equal(buses.duckLevel('sfx'), 0.4);
    assert.equal(buses.duckLevel('ambience'), 1);
  });
});

describe('AudioBuses — duckFor', () => {
  it('auto-releases after the scheduled callback fires', () => {
    // immediateSchedule fires the callback synchronously
    const buses = new AudioBuses(fakeContext(), { schedule: immediateSchedule });
    buses.duckFor('music', 2.0, { depth: 0.3 });
    // Because schedule is immediate, the duck is already released
    assert.equal(buses.duckLevel('music'), 1);
  });

  it('passes seconds * 1000 as ms to schedule', () => {
    let capturedMs = -1;
    const capturingSchedule = (_fn: () => void, ms: number) => {
      capturedMs = ms;
    };
    const buses = new AudioBuses(fakeContext(), { schedule: capturingSchedule });
    buses.duckFor('sfx', 2.5);
    assert.equal(capturedMs, 2500);
  });

  it('clamps negative seconds to 0 ms', () => {
    let capturedMs = -1;
    const capturingSchedule = (_fn: () => void, ms: number) => {
      capturedMs = ms;
    };
    const buses = new AudioBuses(fakeContext(), { schedule: capturingSchedule });
    buses.duckFor('sfx', -10);
    assert.equal(capturedMs, 0);
  });

  it('returns a DuckHandle that can be manually released early', () => {
    let releaseFn: (() => void) | undefined;
    const deferredSchedule = (fn: () => void, _ms: number) => {
      releaseFn = fn;
    };
    const buses = new AudioBuses(fakeContext(), { schedule: deferredSchedule });
    const h = buses.duckFor('music', 5, { depth: 0.2 });
    assert.equal(buses.duckLevel('music'), 0.2);
    h.release(); // manual early release
    assert.equal(buses.duckLevel('music'), 1);
    // Deferred callback fires later — should be idempotent
    releaseFn!();
    assert.equal(buses.duckLevel('music'), 1);
  });
});

describe('AudioBuses — duck depth clamping', () => {
  it('clamps depth > 1 to 1 (no duck effect)', () => {
    const buses = new AudioBuses(fakeContext());
    buses.duck('music', { depth: 5 });
    assert.equal(buses.duckLevel('music'), 1);
  });

  it('clamps depth < 0 to 0 (full silence)', () => {
    const buses = new AudioBuses(fakeContext());
    buses.duck('music', { depth: -2 });
    assert.equal(buses.duckLevel('music'), 0);
  });
});

describe('AudioBuses — storage edge cases', () => {
  it('works with null storage (no persistence)', () => {
    const buses = new AudioBuses(fakeContext(), { storage: null });
    buses.setVolume('master', 0.1);
    assert.equal(buses.getVolume('master'), 0.1);
  });

  it('survives storage.setItem throwing', () => {
    const throwing = {
      getItem(_k: string) { return null; },
      setItem(_k: string, _v: string) { throw new Error('quota'); },
    };
    const buses = new AudioBuses(fakeContext(), { storage: throwing });
    // Should not throw
    buses.setVolume('master', 0.5);
    assert.equal(buses.getVolume('master'), 0.5);
  });

  it('ignores non-finite volume values in stored JSON', () => {
    const bad = {
      volume: { master: NaN, music: Infinity, ambience: 0.3, sfx: 0.5 },
      muted: { master: false, music: false, ambience: false, sfx: false },
    };
    const storage = fakeStorage({
      'veyrmarch.audio.buses.v1': JSON.stringify(bad),
    });
    const buses = new AudioBuses(fakeContext(), { storage });
    // NaN and Infinity should be rejected → defaults used
    assert.equal(buses.getVolume('master'), DEFAULT_BUS_SETTINGS.volume.master);
    assert.equal(buses.getVolume('music'), DEFAULT_BUS_SETTINGS.volume.music);
    // Valid values should load fine
    assert.equal(buses.getVolume('ambience'), 0.3);
    assert.equal(buses.getVolume('sfx'), 0.5);
  });
});
