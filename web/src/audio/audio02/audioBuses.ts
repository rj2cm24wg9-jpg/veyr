/**
 * AUDIO-02 — centralised volume buses.
 *
 * Graph (per child bus):
 *
 *   source ──► input(bus) [user gain] ──► duck gain ──► master [user gain] ──► destination
 *
 * - `user` gain = the player's slider (saved), shaped by `sliderToGain`.
 * - `duck` gain = temporary reductions (e.g. duck music under a boss roar).
 *   Ducks are reference-counted: overlapping ducks use the deepest one, and
 *   the bus only recovers when every duck has been released.
 *
 * API
 *   const buses = new AudioBuses(ctx, { storage: window.localStorage });
 *   source.connect(buses.input('sfx'));
 *   buses.setVolume('music', 0.6);    // slider 0..1, saved
 *   buses.setMuted('master', true);
 *   const h = buses.duck('music', { depth: 0.3 }); ... h.release();
 *   buses.duckFor('music', 2.5);      // auto-release after 2.5 s
 */
import { clamp01, type ContextLike, type GainLike, type StorageLike } from './types.ts';

export const BUS_NAMES = ['master', 'music', 'ambience', 'sfx'] as const;
export type BusName = (typeof BUS_NAMES)[number];
export type ChildBus = Exclude<BusName, 'master'>;
export const CHILD_BUSES: readonly ChildBus[] = ['music', 'ambience', 'sfx'];

export interface BusSettings {
  volume: Record<BusName, number>;
  muted: Record<BusName, boolean>;
}

export const DEFAULT_BUS_SETTINGS: BusSettings = {
  volume: { master: 0.9, music: 0.6, ambience: 0.7, sfx: 0.85 },
  muted: { master: false, music: false, ambience: false, sfx: false },
};

/** Perceptual slider curve: slider 0.5 ≈ half as loud, not -6 dB. */
export const sliderToGain = (slider: number): number => {
  const s = clamp01(slider);
  return s * s;
};

export interface DuckOptions {
  /** Gain multiplier while ducked (0 = silent, 1 = no duck). Default 0.35. */
  depth?: number;
  /** Seconds to reach the ducked level. Default 0.08. */
  attack?: number;
  /** Seconds to recover after release. Default 0.6. */
  release?: number;
}

export interface DuckHandle {
  release(): void;
}

export interface AudioBusesOptions {
  storage?: StorageLike | null;
  storageKey?: string;
  /** setTargetAtTime time constant for slider changes, seconds. */
  smoothing?: number;
  schedule?: (fn: () => void, ms: number) => unknown;
}

export class AudioBuses {
  private readonly user: Record<BusName, GainLike>;
  private readonly duckGain: Record<ChildBus, GainLike>;
  private readonly ducks: Record<ChildBus, Map<number, Required<DuckOptions>>> = {
    music: new Map(),
    ambience: new Map(),
    sfx: new Map(),
  };
  private nextDuckId = 1;
  private settings: BusSettings;
  private readonly storage: StorageLike | null;
  private readonly storageKey: string;
  private readonly smoothing: number;
  private readonly schedule: (fn: () => void, ms: number) => unknown;
  private readonly ctx: ContextLike;

  constructor(ctx: ContextLike, opts: AudioBusesOptions = {}) {
    this.ctx = ctx;
    this.storage = opts.storage ?? null;
    this.storageKey = opts.storageKey ?? 'veyrmarch.audio.buses.v1';
    this.smoothing = opts.smoothing ?? 0.05;
    this.schedule = opts.schedule ?? ((fn, ms) => setTimeout(fn, ms));
    this.settings = this.load();

    const mk = () => ctx.createGain();
    this.user = { master: mk(), music: mk(), ambience: mk(), sfx: mk() };
    this.duckGain = { music: mk(), ambience: mk(), sfx: mk() };

    this.user.master.connect(ctx.destination);
    for (const b of CHILD_BUSES) {
      this.user[b].connect(this.duckGain[b]);
      this.duckGain[b].connect(this.user.master);
      this.duckGain[b].gain.value = 1;
    }
    for (const b of BUS_NAMES) this.user[b].gain.value = this.effectiveGain(b);
  }

  /** Connect sources here. */
  input(bus: ChildBus): GainLike {
    return this.user[bus];
  }

  getSettings(): BusSettings {
    return {
      volume: { ...this.settings.volume },
      muted: { ...this.settings.muted },
    };
  }

  getVolume(bus: BusName): number {
    return this.settings.volume[bus];
  }

  isMuted(bus: BusName): boolean {
    return this.settings.muted[bus];
  }

  setVolume(bus: BusName, slider: number): void {
    this.settings.volume[bus] = clamp01(slider);
    this.apply(bus);
    this.save();
  }

  setMuted(bus: BusName, muted: boolean): void {
    this.settings.muted[bus] = !!muted;
    this.apply(bus);
    this.save();
  }

  /** Current duck multiplier for a bus (1 = not ducked). */
  duckLevel(bus: ChildBus): number {
    let level = 1;
    for (const d of this.ducks[bus].values()) level = Math.min(level, d.depth);
    return level;
  }

  duck(bus: ChildBus, opts: DuckOptions = {}): DuckHandle {
    const d: Required<DuckOptions> = {
      depth: clamp01(opts.depth ?? 0.35),
      attack: Math.max(0.001, opts.attack ?? 0.08),
      release: Math.max(0.001, opts.release ?? 0.6),
    };
    const id = this.nextDuckId++;
    this.ducks[bus].set(id, d);
    this.rampDuck(bus, this.duckLevel(bus), d.attack);
    let released = false;
    return {
      release: () => {
        if (released) return;
        released = true;
        this.ducks[bus].delete(id);
        this.rampDuck(bus, this.duckLevel(bus), d.release);
      },
    };
  }

  duckFor(bus: ChildBus, seconds: number, opts: DuckOptions = {}): DuckHandle {
    const h = this.duck(bus, opts);
    this.schedule(() => h.release(), Math.max(0, seconds) * 1000);
    return h;
  }

  private rampDuck(bus: ChildBus, target: number, seconds: number): void {
    const p = this.duckGain[bus].gain;
    const now = this.ctx.currentTime;
    p.cancelScheduledValues(now);
    p.setValueAtTime(p.value, now);
    p.linearRampToValueAtTime(target, now + seconds);
  }

  private effectiveGain(bus: BusName): number {
    return this.settings.muted[bus] ? 0 : sliderToGain(this.settings.volume[bus]);
  }

  private apply(bus: BusName): void {
    const p = this.user[bus].gain;
    const now = this.ctx.currentTime;
    p.cancelScheduledValues(now);
    p.setTargetAtTime(this.effectiveGain(bus), now, this.smoothing);
  }

  private load(): BusSettings {
    const base: BusSettings = {
      volume: { ...DEFAULT_BUS_SETTINGS.volume },
      muted: { ...DEFAULT_BUS_SETTINGS.muted },
    };
    if (!this.storage) return base;
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<BusSettings>;
      for (const b of BUS_NAMES) {
        const v = parsed?.volume?.[b];
        if (typeof v === 'number' && Number.isFinite(v)) base.volume[b] = clamp01(v);
        const m = parsed?.muted?.[b];
        if (typeof m === 'boolean') base.muted[b] = m;
      }
    } catch {
      /* corrupt or blocked storage: fall back to defaults */
    }
    return base;
  }

  private save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(this.storageKey, JSON.stringify(this.settings));
    } catch {
      /* storage full / blocked: settings still apply this session */
    }
  }
}
