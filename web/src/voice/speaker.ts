/**
 * VOICE-01: how speech sits in the mix. Two buses of its own, villagers and bosses, each with its slider; a little of
 * the engine's shared room; and a hand on the beds: the music and the ambience lean back while somebody talks, and
 * come up again when they stop. The engine's own levels are never touched (engine/audio.ts keeps a gain after each bed
 * for this alone), and blows, warnings and footsteps are never turned down.
 */
import { SpatialAudio, type SpatialOptions, type Voice } from "../audio/audio02/spatialAudio.ts";
import type { ContextLike, GainLike, NodeLike, Vec3 } from "../audio/audio02/types.ts";

export type Channel = "voice" | "boss";

/** What the engine offers speech once sound is on. */
export interface Desk {
  ctx: ContextLike & Pick<BaseAudioContext, "decodeAudioData">;
  /** past the compressor and the room: speech is already level, and squeezing it with the blows would pump it */
  out: NodeLike;
  /** into the shared reverb */
  room: NodeLike;
  /** a gain after each bed, at 1 until speech leans on it */
  amb: GainLike;
  mus: GainLike;
  rec: GainLike;
}

/** How far the beds are pulled down, by what is being said. The recorded music is the loudest of them. */
export const LEAN = {
  talk: { amb: 0.6, mus: 0.45, rec: 0.45 },
  boss: { amb: 0.6, mus: 0.55, rec: 0.55 },
  /** people talking to each other near you: only enough to follow them */
  near: { amb: 0.8, mus: 0.7, rec: 0.7 },
  none: { amb: 1, mus: 1, rec: 1 },
} as const;
export type Lean = keyof typeof LEAN;
const DOWN = 0.09, UP = 0.5;

/** A voice carries: full at arm's length to 4 m, half at 8 m, a fifth at 20 m. A boss fills the arena. Hearthfen at its
 *  busiest has five of its crowd speaking at once: there is room for more, so that nobody is cut off for another. */
const REACH: Record<Channel, SpatialOptions> = {
  voice: { refDistance: 4, rolloffFactor: 1, maxDistance: 60, cullGain: 0, cullDistance: Infinity, maxVoices: 8, maxVoicesPerKey: 1 },
  boss: { refDistance: 14, rolloffFactor: 0.8, maxDistance: 120, cullGain: 0, cullDistance: Infinity, maxVoices: 2, maxVoicesPerKey: 1 },
};
/** how much of each goes into the room: a boss is heard in the hall he stands in */
const ROOM: Record<Channel, number> = { voice: 0.14, boss: 0.3 };

export class Speaker {
  private readonly desk: Desk;
  private readonly bus: Record<Channel, GainLike>;
  private readonly at: Record<Channel, SpatialAudio>;
  private readonly level: Record<Channel, number> = { voice: -1, boss: -1 };
  private lean: Lean = "none";

  constructor(desk: Desk) {
    this.desk = desk;
    const make = (ch: Channel) => {
      const g = desk.ctx.createGain();
      const send = desk.ctx.createGain();
      g.gain.value = 0;
      send.gain.value = ROOM[ch];
      g.connect(desk.out);
      g.connect(send);
      send.connect(desk.room);
      return g;
    };
    this.bus = { voice: make("voice"), boss: make("boss") };
    this.at = { voice: new SpatialAudio(desk.ctx, this.bus.voice, REACH.voice), boss: new SpatialAudio(desk.ctx, this.bus.boss, REACH.boss) };
  }

  /** The sliders, 0..1; asked for every frame, sent only when they move. */
  volumes(v: Record<Channel, number>): void {
    for (const ch of ["voice", "boss"] as const) {
      if (this.level[ch] === v[ch]) continue;
      const first = this.level[ch] < 0;
      this.level[ch] = v[ch];
      if (first) this.bus[ch].gain.value = v[ch];
      else this.bus[ch].gain.setTargetAtTime(v[ch], this.desk.ctx.currentTime, 0.05);
    }
  }

  /** One mouth each: a speaker's new line takes over from their last. */
  say(ch: Channel, who: string, clip: unknown, pos: Vec3): Voice | null {
    return this.at[ch].play(clip, pos, { key: who });
  }

  /** Lean on the beds, or let them back up. */
  under(to: Lean): void {
    if (to === this.lean) return;
    this.lean = to;
    const t = this.desk.ctx.currentTime;
    for (const k of ["amb", "mus", "rec"] as const) {
      const g = this.desk[k].gain;
      const target = LEAN[to][k];
      g.cancelScheduledValues(t);
      g.setTargetAtTime(target, t, target < g.value ? DOWN : UP);
    }
  }

  get state(): { lean: Lean; voices: number; bosses: number; played: number } {
    return { lean: this.lean, voices: this.at.voice.activeVoiceCount(), bosses: this.at.boss.activeVoiceCount(), played: this.at.voice.stats.played + this.at.boss.stats.played };
  }
}
