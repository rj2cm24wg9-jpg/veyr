import { bossVoice, clipKey, spoken, voiceOf, type Voice } from "./cast.ts";

/**
 * The townsfolk out loud: plays the recording of whatever a person is saying. The words on screen never wait for it, and
 * a line with no recording (narration, a file that failed to load, sound that is off) is simply read, as before.
 *
 * Three channels: the talk box, where a new line cuts off the last; callers, heard from where they stand; and announced
 * lines (a boss, a notice), which play over everything.
 */

/** A shout to a passer-by carries this far, in metres; the watch are louder. */
export const HEARD = 10, WATCH_HEARD = 16;
export const carries = (id: string) => (/^(guard|watch|hale)/.test(id) ? WATCH_HEARD : HEARD);

/** 1 at the speaker's side, 0 at `range`. */
export function volume(distance: number, range: number) {
  if (!Number.isFinite(distance) || !Number.isFinite(range) || distance < 0 || range <= 0) return 0;
  return Math.max(0, 1 - distance / range) ** 2;
}

/** The recording for a line `id` is shown saying, or null when nobody says it aloud. */
export function clipOf(id: string, line: string): string | null {
  const voice = voiceOf(id), words = voice && spoken(id, line);
  return voice && words ? clipKey(voice, words) : null;
}

export type Caller = { id: string; x: number; z: number; say: string };
type Playing = { gain: GainNode; stop: () => void; done: boolean };
type Call = Caller & { live?: Playing };
/** where the sound goes, or null while there is none (no gesture yet, or muted) */
export type Out = () => { ctx: AudioContext; to: AudioNode } | null;

/** as many different lines as are kept decoded, and as many people calling out at once as there are speech bubbles */
const KEEP = 24, CALLERS = 2;

export class NpcVoice {
  private clips = new Map<string, Promise<AudioBuffer | null>>();
  private box: Playing | null = null;
  private turn = 0;
  private calls = new Map<string, Call>();
  private loud = new Set<Playing>();
  private era = 0;
  private exts: string[];
  private out: Out;
  private base: string;
  /** what was last asked for and what could not be played, for the browser checks */
  readonly log = { played: [] as string[], missing: [] as string[] };

  constructor(out: Out, base = "/audio/voice/") {
    this.out = out;
    this.base = base;
    const probe = typeof document === "undefined" ? null : document.createElement("audio");
    this.exts = !probe || probe.canPlayType('audio/ogg; codecs="opus"') ? ["opus", "m4a"] : ["m4a"];
  }

  /** The talk box shows `line`: say it, and fetch the one after it so that there is no wait on the next tap. */
  talk(id: string, line: string, next?: string) {
    this.quiet();
    const key = clipOf(id, line), turn = this.turn;
    if (key) void this.play(key, 1, () => turn === this.turn).then((p) => { if (p) this.box = p; });
    const then = next && clipOf(id, next);
    if (then && this.out()) void this.load(then);
  }

  /** The talk box has closed, or shows something nobody says. */
  quiet() {
    this.turn++;
    this.box?.stop();
    this.box = null;
  }

  /** Said to everyone, wherever they stand. False when there is no recording to play, true when it plays or its moment has passed. */
  async announce(voice: Voice | null, line: string): Promise<boolean> {
    if (!voice) return false;
    const era = this.era;
    const p = await this.play(clipKey(voice, line), 1, () => era === this.era);
    if (!p) return era !== this.era;
    this.loud.add(p);
    for (const old of this.loud) if (old.done) this.loud.delete(old);
    return true;
  }
  boss(line: string) {
    return this.announce(bossVoice(line), line);
  }

  /** Each frame: who is calling out near `me`. A new line starts once, from where its speaker stands. */
  callers(all: readonly Caller[], me: { x: number; z: number }, walled: (x: number, z: number) => boolean = () => false) {
    if (!this.calls.size && !all.some((c) => c.say)) return;
    const far = (c: Caller) => Math.hypot(c.x - me.x, c.z - me.z);
    const now = new Set<string>();
    for (const c of all.filter((c) => c.say && far(c) < carries(c.id)).sort((a, b) => far(a) - far(b)).slice(0, CALLERS)) {
      now.add(c.id);
      const old = this.calls.get(c.id);
      if (old?.say === c.say) continue;
      old?.live?.stop();
      const call: Call = { ...c };
      this.calls.set(c.id, call);
      const key = walled(c.x, c.z) ? null : clipOf(c.id, c.say);
      if (key) void this.play(key, volume(far(c), carries(c.id)), () => this.calls.get(c.id) === call).then((p) => { if (p) call.live = p; });
    }
    for (const [id, call] of this.calls) {
      const at = all.find((c) => c.id === id);
      if (at) { call.x = at.x; call.z = at.z; }
      if (call.live) call.live.gain.gain.value = volume(far(call), carries(id));
      // the bubble has gone: whoever is still speaking may finish the sentence
      if (!now.has(id) && !at?.say && (!call.live || call.live.done)) this.calls.delete(id);
    }
  }

  /** Nobody calls out over a conversation, a menu or a journey. */
  hush() {
    for (const c of this.calls.values()) c.live?.stop();
    this.calls.clear();
  }

  /** The player has left where all this was being said. */
  leave() {
    this.era++;
    this.quiet();
    this.hush();
    for (const p of this.loud) p.stop();
    this.loud.clear();
  }

  dispose() {
    this.leave();
    this.clips.clear();
  }

  private async play(key: string, level: number, wanted: () => boolean): Promise<Playing | null> {
    if (!this.out()) return null;
    const buffer = await this.load(key), out = this.out();
    if (!buffer) this.log.missing.push(key);
    if (!buffer || !out || !wanted()) return null;
    const source = out.ctx.createBufferSource(), gain = out.ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = level;
    source.connect(gain).connect(out.to);
    const playing: Playing = { gain, done: false, stop: () => { if (!playing.done) source.stop(); } };
    source.onended = () => { playing.done = true; gain.disconnect(); };
    source.start();
    this.log.played.push(key);
    return playing;
  }

  private load(key: string): Promise<AudioBuffer | null> {
    const old = this.clips.get(key);
    const clip = old ?? this.fetch(key);
    this.clips.delete(key);
    this.clips.set(key, clip); // newest last
    // a dropped connection is worth another try the next time the line is said
    if (!old) void clip.then((b) => { if (!b) this.clips.delete(key); });
    if (this.clips.size > KEEP) this.clips.delete(this.clips.keys().next().value!);
    return clip;
  }

  private async fetch(key: string): Promise<AudioBuffer | null> {
    for (const ext of this.exts)
      try {
        const r = await fetch(`${this.base}${key}.${ext}`), out = this.out();
        if (!r.ok || !out) continue;
        const data = await r.arrayBuffer();
        return await new Promise<AudioBuffer>((ok, bad) => out.ctx.decodeAudioData(data, ok, bad));
      } catch {
        // try the next format
      }
    return null;
  }
}
