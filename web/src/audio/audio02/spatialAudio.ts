/**
 * AUDIO-02 — positional (3D) audio with distance attenuation.
 *
 *   buffer ─► source ─► voice gain ─► PannerNode ─► output (usually buses.input('sfx'))
 *
 * Features
 * - Web Audio PannerNode per voice (equalpower by default; 'HRTF' optional).
 * - Distance models identical to the Web Audio spec (`distanceGain`), used to
 *   CULL one-shots that would be inaudible, so distant events cost nothing.
 * - Voice limits: global cap + per-key cap; the oldest voice is stolen.
 * - Multiplayer-safe: pass the replicated `eventId` and a sound is played at
 *   most once, even if it arrives twice (local prediction + server echo).
 *   Audio never sends anything over the network.
 *
 * API
 *   const spatial = new SpatialAudio(ctx, buses.input('sfx'));
 *   spatial.setListener(cameraPos, cameraForward, { x: 0, y: 1, z: 0 }); // every frame
 *   spatial.play(buffer, hitPos, { key: 'hit.sword', eventId: ev.id, volume: 0.9 });
 *   const fire = spatial.play(loopBuf, campfirePos, { key: 'amb.fire', loop: true });
 *   fire?.stop(0.5);
 */
import { type BufferSourceLike, type ContextLike, type GainLike, type NodeLike, type PannerLike, type ParamLike, type Vec3 } from './types.ts';

export type DistanceModel = 'linear' | 'inverse' | 'exponential';

/** Web Audio spec distance gain (https://webaudio.github.io/web-audio-api/#dom-distancemodeltype). */
export function distanceGain(
  distance: number,
  model: DistanceModel,
  refDistance: number,
  maxDistance: number,
  rolloff: number,
): number {
  const d = Math.max(0, distance);
  switch (model) {
    case 'linear': {
      if (maxDistance <= refDistance) return 1;
      const r = Math.min(1, Math.max(0, rolloff));
      const dc = Math.min(Math.max(d, refDistance), maxDistance);
      return 1 - (r * (dc - refDistance)) / (maxDistance - refDistance);
    }
    case 'inverse': {
      if (refDistance <= 0) return 1;
      return refDistance / (refDistance + rolloff * (Math.max(d, refDistance) - refDistance));
    }
    case 'exponential': {
      if (refDistance <= 0) return 1;
      return Math.pow(Math.max(d, refDistance) / refDistance, -rolloff);
    }
  }
}

export const distance = (a: Vec3, b: Vec3): number =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export interface SpatialOptions {
  distanceModel?: DistanceModel;
  refDistance?: number;
  maxDistance?: number;
  rolloffFactor?: number;
  panningModel?: 'equalpower' | 'HRTF';
  /** One-shots quieter than this (distance gain × volume) are not played. */
  cullGain?: number;
  /** Hard distance cull for one-shots, regardless of model. */
  cullDistance?: number;
  maxVoices?: number;
  maxVoicesPerKey?: number;
  /** How many recent eventIds to remember for de-duplication. */
  dedupeWindow?: number;
}

export interface PlayOptions {
  /** Sound family, e.g. 'footstep.grass'. Used for per-key voice limits. */
  key?: string;
  volume?: number;
  playbackRate?: number;
  loop?: boolean;
  /** Replicated gameplay event id — plays at most once per id. */
  eventId?: string;
  refDistance?: number;
  maxDistance?: number;
  rolloffFactor?: number;
}

export interface Voice {
  readonly key: string;
  readonly startedAt: number;
  setPosition(p: Vec3): void;
  /** Stop, optionally fading out over `fadeSec`. */
  stop(fadeSec?: number): void;
  readonly ended: boolean;
}

const DEFAULTS: Required<SpatialOptions> = {
  distanceModel: 'inverse',
  refDistance: 2,
  maxDistance: 60,
  rolloffFactor: 1.2,
  panningModel: 'equalpower',
  cullGain: 0.02,
  cullDistance: 80,
  maxVoices: 24,
  maxVoicesPerKey: 4,
  dedupeWindow: 256,
};

const setParam = (p: ParamLike | undefined, v: number, t: number) => {
  if (!p) return;
  p.cancelScheduledValues(t);
  p.setValueAtTime(v, t);
};

/** What each context's listener was last told: position, forward, up. Two SpatialAudio on one context share its ears. */
const told = new WeakMap<object, Vec3[]>();
/** A centimetre, or a tenth of a degree: nobody hears less. */
const STEP = [0.01, 0.002, 0.002];

class VoiceImpl implements Voice {
  ended = false;
  readonly key: string;
  readonly startedAt: number;
  private readonly ctx: ContextLike;
  private readonly src: BufferSourceLike;
  private readonly gain: GainLike;
  private readonly panner: PannerLike;
  private readonly onDone: (v: VoiceImpl) => void;
  constructor(
    key: string,
    startedAt: number,
    ctx: ContextLike,
    src: BufferSourceLike,
    gain: GainLike,
    panner: PannerLike,
    onDone: (v: VoiceImpl) => void,
  ) {
    this.key = key;
    this.startedAt = startedAt;
    this.ctx = ctx;
    this.src = src;
    this.gain = gain;
    this.panner = panner;
    this.onDone = onDone;
  }

  setPosition(p: Vec3): void {
    const t = this.ctx.currentTime;
    setParam(this.panner.positionX, p.x, t);
    setParam(this.panner.positionY, p.y, t);
    setParam(this.panner.positionZ, p.z, t);
  }

  stop(fadeSec = 0): void {
    if (this.ended) return;
    const t = this.ctx.currentTime;
    try {
      if (fadeSec > 0) {
        const g = this.gain.gain;
        g.cancelScheduledValues(t);
        g.setValueAtTime(g.value, t);
        g.linearRampToValueAtTime(0, t + fadeSec);
        this.src.stop(t + fadeSec);
      } else {
        this.src.stop(t);
      }
    } catch {
      /* already stopped */
    }
    this.finish();
  }

  finish(): void {
    if (this.ended) return;
    this.ended = true;
    this.onDone(this);
  }

  disconnect(): void {
    for (const n of [this.src, this.gain, this.panner] as NodeLike[]) {
      try {
        n.disconnect();
      } catch {
        /* ignore */
      }
    }
  }
}

export class SpatialAudio {
  private readonly opts: Required<SpatialOptions>;
  private readonly voices: VoiceImpl[] = [];
  private readonly seen: string[] = [];
  private readonly seenSet = new Set<string>();
  private listenerPos: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly ctx: ContextLike;
  private readonly output: NodeLike;

  /** Counters for tests / debug overlay. */
  readonly stats = { played: 0, culled: 0, deduped: 0, stolen: 0 };

  constructor(
    ctx: ContextLike,
    output: NodeLike,
    opts: SpatialOptions = {},
  ) {
    this.ctx = ctx;
    this.output = output;
    this.opts = { ...DEFAULTS, ...opts };
  }

  setListener(pos: Vec3, forward: Vec3 = { x: 0, y: 0, z: -1 }, up: Vec3 = { x: 0, y: 1, z: 0 }): void {
    this.listenerPos = { ...pos };
    const l = this.ctx.listener;
    const t = this.ctx.currentTime;
    const was = told.get(l) ?? [];
    told.set(l, was);
    // this runs every frame, and writing nine audio parameters costs far more than comparing them
    const [moved, turned, tipped] = [pos, forward, up].map((v, i) => {
      if (was[i] && distance(v, was[i]) < STEP[i]) return false;
      was[i] = { x: v.x, y: v.y, z: v.z };
      return true;
    });
    if (l.positionX) {
      if (moved) {
        setParam(l.positionX, pos.x, t);
        setParam(l.positionY, pos.y, t);
        setParam(l.positionZ, pos.z, t);
      }
      if (turned) {
        setParam(l.forwardX, forward.x, t);
        setParam(l.forwardY, forward.y, t);
        setParam(l.forwardZ, forward.z, t);
      }
      if (tipped) {
        setParam(l.upX, up.x, t);
        setParam(l.upY, up.y, t);
        setParam(l.upZ, up.z, t);
      }
    } else {
      if (moved) l.setPosition?.(pos.x, pos.y, pos.z);
      if (turned || tipped) l.setOrientation?.(forward.x, forward.y, forward.z, up.x, up.y, up.z);
    }
  }

  getListenerPosition(): Vec3 {
    return { ...this.listenerPos };
  }

  activeVoiceCount(key?: string): number {
    return key ? this.voices.filter((v) => v.key === key).length : this.voices.length;
  }

  /** Predicted gain of a sound at `pos` (distance only), using current options. */
  gainAt(pos: Vec3, o: PlayOptions = {}): number {
    return distanceGain(
      distance(pos, this.listenerPos),
      this.opts.distanceModel,
      o.refDistance ?? this.opts.refDistance,
      o.maxDistance ?? this.opts.maxDistance,
      o.rolloffFactor ?? this.opts.rolloffFactor,
    );
  }

  play(buffer: unknown, pos: Vec3, o: PlayOptions = {}): Voice | null {
    if (o.eventId !== undefined) {
      if (this.seenSet.has(o.eventId)) {
        this.stats.deduped++;
        return null;
      }
      this.remember(o.eventId);
    }

    const key = o.key ?? 'default';
    const volume = Math.max(0, o.volume ?? 1);
    if (!o.loop) {
      const d = distance(pos, this.listenerPos);
      if (d > this.opts.cullDistance || this.gainAt(pos, o) * volume < this.opts.cullGain) {
        this.stats.culled++;
        return null;
      }
    }

    // Voice limits: per key first, then global. Steal the oldest.
    const sameKey = this.voices.filter((v) => v.key === key);
    if (sameKey.length >= this.opts.maxVoicesPerKey) this.steal(sameKey[0]);
    if (this.voices.length >= this.opts.maxVoices) this.steal(this.voices[0]);

    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    const panner = ctx.createPanner();
    panner.panningModel = this.opts.panningModel;
    panner.distanceModel = this.opts.distanceModel;
    panner.refDistance = o.refDistance ?? this.opts.refDistance;
    panner.maxDistance = o.maxDistance ?? this.opts.maxDistance;
    panner.rolloffFactor = o.rolloffFactor ?? this.opts.rolloffFactor;
    src.buffer = buffer;
    src.loop = !!o.loop;
    src.playbackRate.value = o.playbackRate ?? 1;
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(panner);
    panner.connect(this.output);

    const voice = new VoiceImpl(key, ctx.currentTime, ctx, src, gain, panner, (v) => this.remove(v));
    voice.setPosition(pos);
    // Nodes are disconnected only when the source has really ended, so a
    // fade-out started by stop(fadeSec) is never cut short.
    src.onended = () => {
      voice.finish();
      voice.disconnect();
    };
    this.voices.push(voice);
    src.start(ctx.currentTime);
    this.stats.played++;
    return voice;
  }

  stopAll(fadeSec = 0): void {
    for (const v of [...this.voices]) v.stop(fadeSec);
  }

  private steal(v: VoiceImpl | undefined): void {
    if (!v) return;
    this.stats.stolen++;
    v.stop(0.03);
  }

  private remove(v: VoiceImpl): void {
    const i = this.voices.indexOf(v);
    if (i >= 0) this.voices.splice(i, 1);
  }

  private remember(id: string): void {
    this.seen.push(id);
    this.seenSet.add(id);
    while (this.seen.length > this.opts.dedupeWindow) {
      const old = this.seen.shift()!;
      this.seenSet.delete(old);
    }
  }
}
