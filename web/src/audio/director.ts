import { CUES, TRACKS, cueMatches, type CueDef, type Scene, type TrackDef } from "./manifest.ts";

/**
 * Decides which recorded track should be sounding. Knows nothing about the browser: it gives
 * orders to a Deck (player.ts in the game, a recorder in the tests) and is told when a track
 * ends, fails to load, or is refused by the autoplay policy.
 *
 * The rules: nothing before a user gesture; one track at a time (two only while crossfading);
 * a track that the new scene's cue also lists carries on untouched; a track that is interrupted
 * is parked and picked up where it left off if its cue comes back soon; a finished track is
 * followed by a pause and then the next in the cue's list.
 */

export interface Deck {
  /** begin (or resume a parked) track at `from` seconds, fading in over `fadeSec` */
  play(id: string, from: number, fadeSec: number): void;
  /** fade out, pause and keep the place; any other parked track is let go */
  park(id: string, fadeSec: number): void;
  /** seconds into the track */
  position(id: string): number;
}

export type DirectorOpts = {
  tracks?: Record<string, TrackDef>;
  cues?: CueDef[];
  /** a new scene must hold this long before the music follows it */
  settleSec?: number;
  /** a parked track is resumed only if its cue returns within this time */
  resumeWithinSec?: number;
  crossfadeSec?: number;
};

export type DirectorState = {
  cue: string | null;
  track: string | null;
  /** true when the synthesised theme should sound instead */
  synth: boolean;
};

export class Director {
  private deck: Deck;
  private tracks: Record<string, TrackDef>;
  private cues: CueDef[];
  private settleSec: number;
  private resumeWithinSec: number;
  private crossfadeSec: number;
  private unlocked = false;
  private cur: { track: string; cue: string } | null = null;
  private parked: { track: string; pos: number; at: number } | null = null;
  /** where earlier interrupted tracks stopped; the deck has let them go, so they are reloaded and sought */
  private places = new Map<string, { pos: number; at: number }>();
  /** the cue the music belongs to now (kept through the pause between tracks) */
  private active: string | null = null;
  private want: string | null = null;
  private wantSince = 0;
  private gapUntil: number | null = null;
  private next: Record<string, number> = {};
  private failed = new Set<string>();
  private now = 0;
  /** when the active cue last matched outright */
  private metAt = 0;
  /** how many times each track has been started from its beginning or resumed (for tests and the debug hook) */
  readonly starts: Record<string, number> = {};

  constructor(deck: Deck, opts: DirectorOpts = {}) {
    this.deck = deck;
    this.tracks = opts.tracks ?? TRACKS;
    this.cues = opts.cues ?? CUES;
    this.settleSec = opts.settleSec ?? 1.5;
    this.resumeWithinSec = opts.resumeWithinSec ?? 600;
    this.crossfadeSec = opts.crossfadeSec ?? 2;
  }

  /** A user gesture has happened; playback may begin. */
  unlock() {
    this.unlocked = true;
  }

  /** The browser refused to play: wait for the next gesture. */
  blocked(id: string) {
    this.unlocked = false;
    if (this.cur?.track !== id) return;
    // it never sounded: it is still next in its list
    const cue = this.cues.find((c) => c.id === this.cur!.cue);
    if (cue) this.next[cue.id] = cue.playlist.indexOf(id);
    this.starts[id]--;
    this.cur = null;
  }

  /** The track played to its end. */
  ended(id: string) {
    if (this.cur?.track !== id) return;
    const cue = this.cues.find((c) => c.id === this.cur!.cue);
    this.cur = null;
    this.gapUntil = cue?.oneShot ? Infinity : this.now + (cue?.gapSec ?? 0);
  }

  /** The track could not be loaded or decoded; it is not tried again this session. */
  fail(id: string) {
    this.failed.add(id);
    if (this.parked?.track === id) this.parked = null;
    this.places.delete(id);
    if (this.cur?.track === id) {
      this.cur = null;
      this.gapUntil = this.now;
    }
  }

  private pick(scene: Scene): CueDef | null {
    for (const c of this.cues) {
      if (!cueMatches(c.when, scene)) {
        // a lull in the fighting does not end the fight's music
        const held = c.holdSec && c.id === this.active && this.now - this.metAt < c.holdSec && cueMatches({ ...c.when, combatMin: undefined }, scene);
        if (!held) continue;
      } else if (c.id === this.active) this.metAt = this.now;
      // a cue whose every track has failed gives the scene back to the synthesised theme
      return c.playlist.some((t) => !this.failed.has(t)) ? c : null;
    }
    return null;
  }

  private park(fadeSec: number) {
    if (!this.cur) return;
    const t = this.cur.track;
    if (this.parked && this.parked.track !== t) this.places.set(this.parked.track, { pos: Math.max(this.parked.pos, this.deck.position(this.parked.track)), at: this.parked.at });
    this.places.delete(t);
    this.parked = { track: t, pos: this.deck.position(t), at: this.now };
    this.deck.park(t, fadeSec);
    this.cur = null;
  }

  private start(cue: CueDef, crossfade: boolean) {
    const list = cue.playlist;
    const ok = (t: string, q: { pos: number; at: number }) => !cue.oneShot && list.includes(t) && this.now - q.at <= this.resumeWithinSec && q.pos < this.tracks[t].durationSec - 10;
    const p = this.parked;
    let track: string | null = null;
    let from = 0;
    if (p && ok(p.track, p)) {
      track = p.track;
      // the deck plays on through its fade-out, so it may be further along than when it was parked
      from = Math.max(p.pos, this.deck.position(p.track));
    } else if ([...this.places].some(([t, q]) => ok(t, q))) {
      const [t, q] = [...this.places].filter(([t, q]) => ok(t, q)).sort((a, b) => b[1].at - a[1].at)[0];
      track = t;
      from = q.pos;
    } else {
      const i0 = this.next[cue.id] ?? 0;
      for (let k = 0; k < list.length && track === null; k++) {
        const t = list[(i0 + k) % list.length];
        if (!this.failed.has(t)) track = t;
      }
    }
    if (track === null) return;
    if (this.parked?.track === track) this.parked = null;
    this.places.delete(track);
    this.next[cue.id] = (list.indexOf(track) + 1) % list.length;
    this.cur = { track, cue: cue.id };
    this.active = cue.id;
    this.metAt = this.now;
    this.gapUntil = null;
    this.starts[track] = (this.starts[track] ?? 0) + 1;
    // a track taken up from its beginning plays its own opening unless it is covering another's exit
    this.deck.play(track, from, cue.oneShot ? (crossfade ? 0.15 : 0) : from > 0 || crossfade ? this.crossfadeSec : 0);
  }

  /** Call every frame. `enabled` is false while music is muted or its volume is zero. */
  update(scene: Scene, now: number, enabled: boolean): DirectorState {
    this.now = now;
    if (!this.unlocked || !enabled) {
      this.park(0.4);
      this.want = null;
      return { cue: null, track: null, synth: true };
    }
    const cue = this.pick(scene);
    const id = cue?.id ?? null;
    if (id !== this.want) {
      this.want = id;
      this.wantSince = now;
    }
    // a boss fight takes the music at once; anything else has to hold for a moment first. Battle music
    // waits even where no recording is playing (a dungeon's synthesised theme), so a brush with a foe does not start it
    const settle = !scene.boss && !cue?.oneShot && (this.cur || cue?.when.combatMin !== undefined) ? this.settleSec : 0;
    if (id !== this.active && now - this.wantSince < settle) return this.state();
    if (!cue) {
      this.park(scene.boss ? 0.6 : this.crossfadeSec);
      this.active = null;
      this.gapUntil = null;
      return this.state();
    }
    if (this.cur) {
      if (cue.playlist.includes(this.cur.track)) {
        if (this.cur.cue !== cue.id) {
          this.cur.cue = cue.id;
          this.active = cue.id;
          this.metAt = now;
          this.next[cue.id] = (cue.playlist.indexOf(this.cur.track) + 1) % cue.playlist.length;
        }
      } else {
        this.park(cue.oneShot ? 0.25 : this.crossfadeSec);
        this.start(cue, true);
      }
    } else if (this.active === cue.id && this.gapUntil !== null) {
      if (now >= this.gapUntil) this.start(cue, false);
    } else this.start(cue, this.active !== null);
    return this.state();
  }

  private state(): DirectorState {
    return { cue: this.active, track: this.cur?.track ?? null, synth: this.active === null };
  }
}
