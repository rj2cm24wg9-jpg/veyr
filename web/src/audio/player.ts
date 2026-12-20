import { Director, type Deck, type DirectorState } from "./director.ts";
import { TRACKS, type Scene, type TrackDef } from "./manifest.ts";

/**
 * Plays the recorded soundtrack. Each track is streamed by its own <audio> element (so a six
 * minute piece is never decoded into memory whole), made only when the director first asks for
 * it and thrown away when it is finished with. At most one element is sounding, a second only
 * during a crossfade, and at most one more is kept paused so an interrupted piece can go on.
 */

type Slot = {
  id: string;
  def: TrackDef;
  el: HTMLAudioElement;
  node: MediaElementAudioSourceNode;
  gain: GainNode;
  state: "playing" | "parking" | "parked";
  /** when a fade to silence finishes */
  until: number;
  outro: boolean;
  /** paused because the page is hidden */
  held: boolean;
};

export type SoundtrackState = DirectorState & {
  unlocked: boolean;
  /** every element that exists: at most one `playing` once a crossfade has finished */
  decks: { id: string; state: Slot["state"]; time: number; paused: boolean; src: string }[];
  /** times each track has been started or resumed since the page loaded */
  starts: Record<string, number>;
  failed: string[];
};

export class Soundtrack implements Deck {
  private ctx: AudioContext;
  private bus: AudioNode;
  private slots: Slot[] = [];
  private director: Director;
  private last: DirectorState = { cue: null, track: null, synth: true };
  private unlocked = false;
  private failed: string[] = [];
  private onVis = () => this.hold(document.hidden);

  constructor(ctx: AudioContext, bus: AudioNode) {
    this.ctx = ctx;
    this.bus = bus;
    this.director = new Director(this);
    document.addEventListener("visibilitychange", this.onVis);
  }

  /**
   * Call from a user gesture. Some browsers (iOS Safari) only let a media element start inside the
   * gesture handler itself, so with nothing sounding the director is run here rather than next frame.
   */
  unlock(scene?: Scene, enabled = false) {
    this.unlocked = true;
    this.director.unlock();
    if (scene && enabled && !this.last.track) this.last = this.director.update(scene, this.ctx.currentTime, true);
  }

  update(scene: Scene, enabled: boolean): DirectorState {
    const now = this.ctx.currentTime;
    for (let i = this.slots.length - 1; i >= 0; i--) {
      const s = this.slots[i];
      if (s.state === "parking" && now >= s.until) {
        s.el.pause();
        s.state = "parked";
      }
      if (s.state === "playing" && !s.outro && s.def.outroFadeSec > 0 && Number.isFinite(s.el.duration)) {
        const left = s.el.duration - s.el.currentTime;
        if (left <= s.def.outroFadeSec) {
          s.outro = true;
          this.ramp(s, 0, Math.max(0.05, left));
        }
      }
    }
    this.last = this.director.update(scene, now, enabled && this.ctx.state === "running");
    return this.last;
  }

  play(id: string, from: number, fadeSec: number) {
    const def: TrackDef | undefined = (TRACKS as Record<string, TrackDef>)[id];
    if (!def) return this.director.fail(id);
    let s = this.slots.find((x) => x.id === id);
    if (!s) {
      const el = new Audio();
      const file = def.files.find((f) => el.canPlayType(f.type) !== "");
      if (!file) return this.failTrack(id);
      el.preload = "auto";
      el.loop = def.loop ?? false;
      el.src = file.src;
      const node = this.ctx.createMediaElementSource(el);
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      node.connect(gain).connect(this.bus);
      const slot: Slot = { id, def, el, node, gain, state: "playing", until: 0, outro: false, held: false };
      el.addEventListener("ended", () => {
        if (!this.slots.includes(slot)) return;
        this.release(slot);
        this.director.ended(id);
      });
      el.addEventListener("error", () => {
        if (!this.slots.includes(slot)) return;
        this.release(slot);
        this.failTrack(id);
      });
      this.slots.push(slot);
      s = slot;
    }
    const slot = s;
    slot.state = "playing";
    slot.outro = false;
    if (from === 0 ? slot.el.currentTime !== 0 : Math.abs(slot.el.currentTime - from) > 0.5) slot.el.currentTime = from;
    if (fadeSec > 0) this.ramp(slot, def.gain, fadeSec);
    else {
      slot.gain.gain.cancelScheduledValues(this.ctx.currentTime);
      slot.gain.gain.setValueAtTime(def.gain, this.ctx.currentTime);
    }
    if (document.hidden) {
      slot.held = true;
      return;
    }
    slot.el.play().catch((e: unknown) => {
      if (!this.slots.includes(slot) || slot.state !== "playing") return;
      // a pause that overtook the play request is not a failure
      if ((e as DOMException)?.name === "AbortError") return;
      this.release(slot);
      if ((e as DOMException)?.name === "NotAllowedError") {
        this.unlocked = false;
        this.director.blocked(id);
      } else this.failTrack(id);
    });
  }

  park(id: string, fadeSec: number) {
    for (const o of this.slots.filter((x) => x.id !== id && x.state !== "playing")) this.release(o);
    const s = this.slots.find((x) => x.id === id);
    if (!s) return;
    s.state = "parking";
    s.until = this.ctx.currentTime + fadeSec;
    this.ramp(s, 0, fadeSec);
  }

  position(id: string) {
    return this.slots.find((x) => x.id === id)?.el.currentTime ?? 0;
  }

  /** A hidden page stops the game's frames; the recording waits with it. */
  private hold(hidden: boolean) {
    for (const s of this.slots) {
      if (hidden && s.state !== "parked" && !s.el.paused) {
        s.el.pause();
        s.held = true;
      } else if (!hidden && s.held) {
        s.held = false;
        if (s.state === "playing") void s.el.play().catch(() => undefined);
      }
    }
  }

  private ramp(s: Slot, to: number, sec: number) {
    const t = this.ctx.currentTime;
    const g = s.gain.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(to, t + Math.max(0.02, sec));
  }

  private failTrack(id: string) {
    if (!this.failed.includes(id)) this.failed.push(id);
    this.director.fail(id);
  }

  /** Lets the element and its download go. */
  private release(s: Slot) {
    const i = this.slots.indexOf(s);
    if (i < 0) return;
    this.slots.splice(i, 1);
    s.el.pause();
    s.gain.disconnect();
    s.node.disconnect();
    s.el.removeAttribute("src");
    s.el.load();
  }

  get state(): SoundtrackState {
    return {
      ...this.last,
      unlocked: this.unlocked,
      decks: this.slots.map((s) => ({ id: s.id, state: s.state, time: s.el.currentTime, paused: s.el.paused, src: s.el.currentSrc.replace(/^.*\/audio\//, "audio/") })),
      starts: { ...this.director.starts },
      failed: [...this.failed],
    };
  }

  dispose() {
    document.removeEventListener("visibilitychange", this.onVis);
    for (const s of [...this.slots]) this.release(s);
  }
}
