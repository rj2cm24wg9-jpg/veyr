/**
 * AUDIO-02 — dynamic music + ambience director.
 *
 * Feed it the game's *local view* of the world every frame (or on change):
 *
 *   director.update({ biome: 'forest', timeOfDay: 'night', weather: 'rain', combat: 0.6, boss: false });
 *
 * It decides which music track and which ambience loop should be playing and
 * equal-power crossfades between them. Music priority:
 *
 *   boss  >  combat (with hysteresis + cooldown)  >  exploration rule
 *
 * HONEST LIMITATION: combat/boss "layers" here are separate tracks crossfaded
 * over the exploration track, not beat-synced stems. Synced stems need music
 * authored as stems; none of the current free tracks are.
 *
 * Streaming: long tracks play through <audio> elements via
 * MediaElementAudioSourceNode (no 70 MB decoded buffers). Inject `createStream`
 * to replace this (tests do).
 *
 * Multiplayer: audio state is never sent over the network. Each client derives
 * music from replicated game state it already has, so clients may hear
 * different music (e.g. only players near the boss get the boss track).
 */
import { type ContextLike, type GainLike, type NodeLike } from './types.ts';

export type TimeOfDay = 'day' | 'night';

export interface MusicState {
  biome: string;
  timeOfDay: TimeOfDay;
  weather?: string;
  /** 0..1 threat level near the local player (0 = calm). */
  combat?: number;
  /** Local player is in a boss encounter. */
  boss?: boolean;
}

type OneOrMany = string | string[];

export interface MusicRule {
  /** Track key passed to `resolveUrl`, e.g. 'music/forest_day'. */
  track?: string;
  /** Ambience loop key, e.g. 'amb/forest_night'. */
  ambience?: string;
  when?: { biome?: OneOrMany; timeOfDay?: TimeOfDay; weather?: OneOrMany };
  /** Higher wins; ties go to the more specific rule, then the earlier rule. */
  priority?: number;
}

export interface MusicDirectorConfig {
  rules: MusicRule[];
  fallbackTrack: string;
  fallbackAmbience?: string;
  combatTrack?: string;
  bossTrack?: string;
  /** Key -> URL. Use `resolveAudioUrl` from audioFormats.ts. */
  resolveUrl(key: string): string;
  crossfadeSec?: number;
  combatFadeInSec?: number;
  combatFadeOutSec?: number;
  combatEnter?: number;
  combatExit?: number;
  combatCooldownSec?: number;
  /** Ambience level multiplier while in combat/boss (1 = unchanged). */
  combatAmbienceLevel?: number;
}

export interface StreamLike {
  readonly output: NodeLike;
  play(): Promise<void> | void;
  pause(): void;
  dispose(): void;
}

export type StreamFactory = (url: string, loop: boolean) => StreamLike;

export interface MusicDirectorDeps {
  ctx: ContextLike;
  musicOut: NodeLike;
  ambienceOut: NodeLike;
  createStream?: StreamFactory;
  schedule?: (fn: () => void, ms: number) => unknown;
  cancel?: (handle: unknown) => void;
}

export type MusicLayer = 'explore' | 'combat' | 'boss';

/** Equal-power fade curve from `from` to `to` (sin/cos law). */
export function equalPowerCurve(from: number, to: number, steps = 32): Float32Array {
  const c = new Float32Array(steps);
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const w = to >= from ? Math.sin((t * Math.PI) / 2) : 1 - Math.cos((t * Math.PI) / 2);
    c[i] = from + (to - from) * w;
  }
  return c;
}

const matches = (want: OneOrMany | undefined, have: string | undefined) =>
  want === undefined || (Array.isArray(want) ? want.includes(have ?? '') : want === have);

/** Pick the winning rule for a state, or undefined. Exported for tests/debug. */
export function resolveRule(rules: MusicRule[], s: MusicState): MusicRule | undefined {
  let best: MusicRule | undefined;
  let bestScore = -Infinity;
  rules.forEach((r, i) => {
    const w = r.when ?? {};
    if (!matches(w.biome, s.biome) || !matches(w.weather, s.weather)) return;
    if (w.timeOfDay !== undefined && w.timeOfDay !== s.timeOfDay) return;
    const specificity = (w.biome ? 1 : 0) + (w.timeOfDay ? 1 : 0) + (w.weather ? 1 : 0);
    const score = (r.priority ?? 0) * 1000 + specificity * 10 - i * 0.001;
    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  });
  return best;
}

/** Return the list of keys a config refers to that are missing from `available`. */
export function missingKeys(config: MusicDirectorConfig, available: Iterable<string>): string[] {
  const have = new Set(available);
  const used = new Set<string>([config.fallbackTrack]);
  if (config.fallbackAmbience) used.add(config.fallbackAmbience);
  if (config.combatTrack) used.add(config.combatTrack);
  if (config.bossTrack) used.add(config.bossTrack);
  for (const r of config.rules) {
    if (r.track) used.add(r.track);
    if (r.ambience) used.add(r.ambience);
  }
  return [...used].filter((k) => !have.has(k)).sort();
}

interface Deck {
  key: string;
  stream: StreamLike;
  gain: GainLike;
  retireTimer: unknown;
}

class Channel {
  private decks = new Map<string, Deck>();
  current: string | null = null;
  private level = 1;
  private readonly name: string;
  private readonly ctx: ContextLike;
  private readonly out: NodeLike;
  private readonly createStream: StreamFactory;
  private readonly resolveUrl: (k: string) => string;
  private readonly schedule: (fn: () => void, ms: number) => unknown;
  private readonly cancel: (h: unknown) => void;

  constructor(
    name: string,
    ctx: ContextLike,
    out: NodeLike,
    createStream: StreamFactory,
    resolveUrl: (k: string) => string,
    schedule: (fn: () => void, ms: number) => unknown,
    cancel: (h: unknown) => void,
  ) {
    this.name = name;
    this.ctx = ctx;
    this.out = out;
    this.createStream = createStream;
    this.resolveUrl = resolveUrl;
    this.schedule = schedule;
    this.cancel = cancel;
  }

  activeKeys(): string[] {
    return [...this.decks.keys()];
  }

  /** Overall level multiplier for the channel's current deck (used for combat ambience dip). */
  setLevel(level: number, fadeSec: number): void {
    if (Math.abs(level - this.level) < 1e-6) return;
    this.level = level;
    const d = this.current ? this.decks.get(this.current) : undefined;
    if (d) this.fade(d.gain, level, fadeSec);
  }

  switchTo(key: string | null, fadeSec: number): void {
    if (key === this.current) return;
    const now = this.ctx.currentTime;
    const prev = this.current ? this.decks.get(this.current) : undefined;

    if (key) {
      let next = this.decks.get(key);
      if (next) {
        // Reclaim a deck that was fading out (e.g. combat flickered off and on).
        if (next.retireTimer !== null) {
          this.cancel(next.retireTimer);
          next.retireTimer = null;
        }
      } else {
        const stream = this.createStream(this.resolveUrl(key), true);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0, now);
        gain.gain.value = 0;
        stream.output.connect(gain);
        gain.connect(this.out);
        next = { key, stream, gain, retireTimer: null };
        this.decks.set(key, next);
        try {
          const p = stream.play();
          if (p && typeof (p as Promise<void>).catch === 'function') {
            (p as Promise<void>).catch(() => {
              /* autoplay blocked: plays after AudioEngine02.unlock() */
            });
          }
        } catch {
          /* ignore */
        }
      }
      this.fade(next.gain, this.level, fadeSec);
    }

    if (prev) {
      this.fade(prev.gain, 0, fadeSec);
      prev.retireTimer = this.schedule(() => this.retire(prev), fadeSec * 1000 + 100);
    }
    this.current = key;
  }

  stopAll(): void {
    this.current = null; // must be cleared first, or retire() keeps the live deck
    for (const d of [...this.decks.values()]) {
      if (d.retireTimer !== null) this.cancel(d.retireTimer);
      this.retire(d);
    }
  }

  private retire(d: Deck): void {
    if (this.decks.get(d.key) !== d) return;
    if (this.current === d.key) return; // reclaimed
    this.decks.delete(d.key);
    try {
      d.stream.pause();
      d.stream.dispose();
      d.stream.output.disconnect();
      d.gain.disconnect();
    } catch {
      /* ignore */
    }
  }

  private fade(gain: GainLike, to: number, sec: number): void {
    const p = gain.gain;
    const now = this.ctx.currentTime;
    const from = p.value;
    p.cancelScheduledValues(now);
    if (sec <= 0.001 || Math.abs(from - to) < 1e-4) {
      p.setValueAtTime(to, now);
      p.value = to;
      return;
    }
    p.setValueCurveAtTime(equalPowerCurve(from, to), now, sec);
  }

  toString(): string {
    return `${this.name}:${this.current}`;
  }
}

/** Default stream: <audio> element routed through Web Audio. Browser only. */
export function mediaElementStream(ctx: ContextLike): StreamFactory {
  return (url, loop) => {
    const el = new Audio();
    el.crossOrigin = 'anonymous';
    el.preload = 'auto';
    el.loop = loop;
    el.src = url;
    if (!ctx.createMediaElementSource) throw new Error('createMediaElementSource unavailable');
    const output = ctx.createMediaElementSource(el);
    return {
      output,
      play: () => el.play(),
      pause: () => el.pause(),
      dispose: () => {
        el.removeAttribute('src');
        el.load();
      },
    };
  };
}

export class MusicDirector {
  private readonly cfg: Required<Omit<MusicDirectorConfig, 'fallbackAmbience' | 'combatTrack' | 'bossTrack'>> &
    Pick<MusicDirectorConfig, 'fallbackAmbience' | 'combatTrack' | 'bossTrack'>;
  private readonly music: Channel;
  private readonly ambience: Channel;
  private inCombat = false;
  private lastThreatAt = -Infinity;
  private layerNow: MusicLayer = 'explore';
  private enabled = true;

  constructor(config: MusicDirectorConfig, deps: MusicDirectorDeps) {
    this.cfg = {
      crossfadeSec: 4,
      combatFadeInSec: 1.5,
      combatFadeOutSec: 5,
      combatEnter: 0.35,
      combatExit: 0.15,
      combatCooldownSec: 6,
      combatAmbienceLevel: 0.6,
      ...config,
    };
    const createStream = deps.createStream ?? mediaElementStream(deps.ctx);
    const schedule = deps.schedule ?? ((fn, ms) => setTimeout(fn, ms));
    const cancel = deps.cancel ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
    this.music = new Channel('music', deps.ctx, deps.musicOut, createStream, config.resolveUrl, schedule, cancel);
    this.ambience = new Channel('ambience', deps.ctx, deps.ambienceOut, createStream, config.resolveUrl, schedule, cancel);
    this.ctx = deps.ctx;
    this.trackRules = config.rules.filter((r) => r.track);
    this.ambienceRules = config.rules.filter((r) => r.ambience);
  }

  private readonly trackRules: MusicRule[];
  private readonly ambienceRules: MusicRule[];

  private readonly ctx: ContextLike;

  get layer(): MusicLayer {
    return this.layerNow;
  }
  get currentTrack(): string | null {
    return this.music.current;
  }
  get currentAmbience(): string | null {
    return this.ambience.current;
  }
  /** Keys with live decks (current + any still fading out). */
  liveDecks(): { music: string[]; ambience: string[] } {
    return { music: this.music.activeKeys(), ambience: this.ambience.activeKeys() };
  }

  update(state: MusicState): void {
    if (!this.enabled) return;
    const now = this.ctx.currentTime;
    const threat = Math.max(0, Math.min(1, state.combat ?? 0));

    // Combat hysteresis: enter above combatEnter; stay while above combatExit;
    // leave only after combatCooldownSec below combatExit.
    if (threat >= this.cfg.combatEnter) {
      this.inCombat = true;
      this.lastThreatAt = now;
    } else if (this.inCombat && threat > this.cfg.combatExit) {
      this.lastThreatAt = now;
    } else if (this.inCombat && now - this.lastThreatAt >= this.cfg.combatCooldownSec) {
      this.inCombat = false;
    }

    // Music and ambience resolve independently, so an ambience-only rule
    // (e.g. rain) never knocks out the biome's music.
    const exploreTrack = resolveRule(this.trackRules, state)?.track ?? this.cfg.fallbackTrack;
    const ambienceKey = resolveRule(this.ambienceRules, state)?.ambience ?? this.cfg.fallbackAmbience ?? null;

    let layer: MusicLayer = 'explore';
    let track = exploreTrack;
    if (state.boss && (this.cfg.bossTrack || this.cfg.combatTrack)) {
      layer = 'boss';
      track = (this.cfg.bossTrack ?? this.cfg.combatTrack)!;
    } else if (this.inCombat && this.cfg.combatTrack) {
      layer = 'combat';
      track = this.cfg.combatTrack;
    }

    const prevLayer = this.layerNow;
    const fade =
      layer !== 'explore' && prevLayer === 'explore'
        ? this.cfg.combatFadeInSec
        : layer === 'explore' && prevLayer !== 'explore'
          ? this.cfg.combatFadeOutSec
          : layer !== prevLayer
            ? this.cfg.combatFadeInSec
            : this.cfg.crossfadeSec;

    this.music.switchTo(track, fade);
    this.ambience.switchTo(ambienceKey, this.cfg.crossfadeSec);
    this.ambience.setLevel(layer === 'explore' ? 1 : this.cfg.combatAmbienceLevel, fade);
    this.layerNow = layer;
  }

  /** Fade everything out (menus, cutscenes, teardown). */
  stop(fadeSec = 1.5): void {
    this.music.switchTo(null, fadeSec);
    this.ambience.switchTo(null, fadeSec);
    this.layerNow = 'explore';
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    if (!on) this.stop();
  }

  dispose(): void {
    this.music.stopAll();
    this.ambience.stopAll();
  }
}
