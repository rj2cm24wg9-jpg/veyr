/**
 * AUDIO-02 Batch 2 — cue player.
 *
 *   sfx.play('combat.hit', { pos, sourceId: 'enemy:42', eventId: ev.id });
 *
 * Per play it:
 *  1. resolves the cue to takes (pins > patterns > fallback chain),
 *  2. picks a take with a SHUFFLE BAG (never the same take twice in a row,
 *     every take used before any repeats — less "machine-gun" than random),
 *  3. applies random pitch (± semitones) and volume jitter,
 *  4. rate-limits per (cue, source) so two players' footsteps never block
 *     each other but one player can't spam a cue,
 *  5. plays positional cues through SpatialAudio (distance cull, voice
 *     limits, eventId de-dupe all come from Batch 1) and flat cues straight
 *     into the SFX bus.
 *
 * Buffers load lazily. A cue whose buffer is not decoded yet is SKIPPED
 * (and loading starts) rather than played late — a footstep 300 ms late is
 * worse than none. Call `preload()` for hot cues at startup.
 *
 * OVERLAP WARNING: AUDIO-01's samples.ts also does random take + pitch
 * variation. Once this is wired, route those calls through `sfx.play` and
 * retire the duplicate logic, or you will have two variation systems.
 */
import type { AudioBuses } from './audioBuses.ts';
import type { SpatialAudio } from './spatialAudio.ts';
import { CUES, resolveCue, type CueId, type Inventory, type Pins } from './sfxCatalog.ts';
import type { ContextLike, Vec3 } from './types.ts';

export interface SfxPlayOptions {
  pos?: Vec3;
  /** Who made the sound (player id, entity id). Rate limits are per source. */
  sourceId?: string;
  /** Replicated event id; SpatialAudio plays each id at most once. */
  eventId?: string;
  /** Multiplies the cue's volume (e.g. footsteps quieter when sneaking). */
  volume?: number;
  /** Extra semitones on top of jitter (e.g. +2 for a small creature). */
  pitch?: number;
}

export type PlayResult = 'played' | 'silent-cue' | 'loading' | 'rate-limited' | 'culled-or-deduped';

export interface SfxPlayerDeps {
  ctx: ContextLike;
  buses: AudioBuses;
  spatial: SpatialAudio;
  inventory: Inventory;
  pins?: Pins;
  /** Stem -> URL (use makeUrlResolver from audioFormats.ts). */
  resolveUrl(stem: string): string;
  /** Fetch + decode. Default uses fetch and a decodeAudioData-capable context. */
  loadBuffer?(url: string): Promise<unknown>;
  /** Milliseconds clock. Default performance.now(). */
  now?(): number;
  /** 0..1 random. Default Math.random. */
  random?(): number;
}

export function semitonesToRate(semitones: number): number {
  return Math.pow(2, semitones / 12);
}

/** Shuffle bag over n items that never repeats across a refill boundary. */
export class ShuffleBag {
  private bag: number[] = [];
  private last = -1;
  private readonly n: number;
  private readonly random: () => number;

  constructor(n: number, random: () => number) {
    this.n = n;
    this.random = random;
  }
  next(): number {
    if (this.n <= 1) return 0;
    if (this.bag.length === 0) {
      this.bag = Array.from({ length: this.n }, (_, i) => i);
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
      // bag is consumed from the end; avoid repeating the previous pick
      if (this.bag[this.bag.length - 1] === this.last) {
        [this.bag[0], this.bag[this.bag.length - 1]] = [this.bag[this.bag.length - 1], this.bag[0]];
      }
    }
    this.last = this.bag.pop()!;
    return this.last;
  }
}

export class SfxPlayer {
  private readonly buffers = new Map<string, unknown>();
  private readonly loading = new Map<string, Promise<unknown>>();
  private readonly failed = new Set<string>();
  private readonly bags = new Map<CueId, { takes: string[]; bag: ShuffleBag }>();
  private readonly lastPlay = new Map<string, number>();
  private readonly now: () => number;
  private readonly random: () => number;
  private readonly loadBuffer: (url: string) => Promise<unknown>;

  readonly stats = { played: 0, loading: 0, rateLimited: 0, silent: 0, loadErrors: 0 };

  private readonly deps: SfxPlayerDeps;

  constructor(deps: SfxPlayerDeps) {
    this.deps = deps;
    this.now = deps.now ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()));
    this.random = deps.random ?? Math.random;
    this.loadBuffer =
      deps.loadBuffer ??
      (async (url: string) => {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${res.status} ${url}`);
        const data = await res.arrayBuffer();
        return (deps.ctx as unknown as { decodeAudioData(b: ArrayBuffer): Promise<unknown> }).decodeAudioData(data);
      });
  }

  /** Takes a cue will use (after pins + fallback). */
  takesFor(cue: CueId): string[] {
    return this.bagFor(cue).takes;
  }

  /** Start loading every take of these cues. Resolves when all settle. */
  async preload(cues: CueId[]): Promise<void> {
    const stems = new Set(cues.flatMap((c) => this.takesFor(c)));
    await Promise.all([...stems].map((s) => this.ensure(s).catch(() => undefined)));
  }

  isLoaded(stem: string): boolean {
    return this.buffers.has(stem);
  }

  play(cue: CueId, o: SfxPlayOptions = {}): PlayResult {
    const def = CUES[cue];
    const { takes, bag } = this.bagFor(cue);
    if (!takes.length) {
      this.stats.silent++;
      return 'silent-cue';
    }

    const rateKey = `${cue}|${o.sourceId ?? '_'}`;
    const t = this.now();
    const prev = this.lastPlay.get(rateKey);
    if (prev !== undefined && t - prev < def.minIntervalMs) {
      this.stats.rateLimited++;
      return 'rate-limited';
    }

    const stem = takes[bag.next()];
    const buffer = this.buffers.get(stem);
    if (buffer === undefined) {
      void this.ensure(stem).catch(() => undefined);
      this.stats.loading++;
      return 'loading';
    }

    const jitter = (this.random() * 2 - 1) * def.pitchJitter;
    const rate = semitonesToRate(jitter + (o.pitch ?? 0));
    const vj = 1 + (this.random() * 2 - 1) * def.volumeJitter;
    const volume = Math.max(0, def.volume * vj * (o.volume ?? 1));

    if (def.spatial && o.pos) {
      const voice = this.deps.spatial.play(buffer, o.pos, {
        key: cue,
        volume,
        playbackRate: rate,
        eventId: o.eventId,
      });
      if (!voice) return 'culled-or-deduped';
    } else {
      this.playFlat(buffer, volume, rate);
    }
    this.lastPlay.set(rateKey, t);
    this.stats.played++;
    return 'played';
  }

  private playFlat(buffer: unknown, volume: number, rate: number): void {
    const ctx = this.deps.ctx;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    g.gain.value = volume;
    src.connect(g);
    g.connect(this.deps.buses.input('sfx'));
    src.onended = () => {
      try {
        src.disconnect();
        g.disconnect();
      } catch {
        /* ignore */
      }
    };
    src.start(ctx.currentTime);
  }

  private bagFor(cue: CueId) {
    let b = this.bags.get(cue);
    if (!b) {
      const takes = resolveCue(cue, this.deps.inventory, this.deps.pins).takes;
      b = { takes, bag: new ShuffleBag(takes.length, this.random) };
      this.bags.set(cue, b);
    }
    return b;
  }

  private ensure(stem: string): Promise<unknown> {
    if (this.buffers.has(stem)) return Promise.resolve(this.buffers.get(stem));
    if (this.failed.has(stem)) return Promise.reject(new Error(`failed: ${stem}`));
    let p = this.loading.get(stem);
    if (!p) {
      p = this.loadBuffer(this.deps.resolveUrl(stem)).then(
        (buf) => {
          this.buffers.set(stem, buf);
          this.loading.delete(stem);
          return buf;
        },
        (err) => {
          this.loading.delete(stem);
          this.failed.add(stem);
          this.stats.loadErrors++;
          throw err;
        },
      );
      this.loading.set(stem, p);
    }
    return p;
  }
}
