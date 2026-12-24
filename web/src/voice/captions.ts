/**
 * VOICE-01: subtitles. What is being said near you, by whom, for as long as it takes to say it, whether or not there is
 * a recording or the sound is on. One small store the HUD reads (ui/Captions.tsx), so a line never touches the game's
 * own snapshot. The talk panel shows its own words and does not come through here.
 */

export type CaptionKind = "boss" | "near" | "sound";

export interface Caption {
  id: number;
  kind: CaptionKind;
  /** who is speaking, or "" for a sound */
  name: string;
  text: string;
  /** performance.now() when it goes */
  until: number;
}

export interface CaptionSettings {
  /** off; speech (the default); all: speech, and what the sounds around you are */
  show: "off" | "speech" | "all";
  size: "s" | "m" | "l";
  /** a dark plate behind the words */
  plate: boolean;
  /** the speaker's name before their words */
  names: boolean;
}

export const CAPTION_DEFAULTS: CaptionSettings = { show: "speech", size: "m", plate: true, names: true };
const KEY = "veyrmarch.captions";
/** at most this many on screen at once: a phone has room for two */
const MOST = 2;

/** Reading time for a line with no recording: slow readers are allowed for, and nothing flashes past. */
export const readingSeconds = (text: string): number => Math.min(9, Math.max(1.8, 0.9 + text.length * 0.058));

export function readSettings(raw: string | null): CaptionSettings {
  try {
    const o = JSON.parse(raw ?? "null") as Partial<CaptionSettings> | null;
    if (!o || typeof o !== "object") return { ...CAPTION_DEFAULTS };
    return {
      show: o.show === "off" || o.show === "all" ? o.show : "speech",
      size: o.size === "s" || o.size === "l" ? o.size : "m",
      plate: o.plate !== false,
      names: o.names !== false,
    };
  } catch {
    return { ...CAPTION_DEFAULTS };
  }
}

type Listener = () => void;

export class Captions {
  private list: readonly Caption[] = [];
  private readonly subs = new Set<Listener>();
  private next = 1;
  private set: CaptionSettings | null = null;

  subscribe = (fn: Listener): (() => void) => {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  };
  /** the same array until something changes, as React asks of a store */
  snapshot = (): readonly Caption[] => this.list;
  settings = (): CaptionSettings => (this.set ??= readSettings(typeof localStorage === "undefined" ? null : localStorage.getItem(KEY)));

  change(part: Partial<CaptionSettings>): void {
    this.set = { ...this.settings(), ...part };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.set));
    } catch {
      /* private browsing: the choice lasts for the visit */
    }
    if (this.set.show === "off") this.list = [];
    this.tell();
  }

  /** Show a line; the number names it, so it can be taken down early. 0 when subtitles are off. */
  show(kind: CaptionKind, name: string, text: string, seconds: number, now: number): number {
    const s = this.settings().show;
    if (s === "off" || (kind === "sound" && s !== "all") || !text) return 0;
    const c: Caption = { id: this.next++, kind, name, text, until: now + seconds * 1000 };
    // one line per speaker, and the oldest makes way
    this.list = [...this.list.filter((x) => x.name !== name || x.kind !== kind), c].slice(-MOST);
    this.tell();
    return c.id;
  }

  clear(id: number): void {
    if (!id || !this.list.some((c) => c.id === id)) return;
    this.list = this.list.filter((c) => c.id !== id);
    this.tell();
  }

  /** Every frame: lines whose time is up go. */
  tick(now: number): void {
    if (!this.list.length || this.list.every((c) => c.until > now)) return;
    this.list = this.list.filter((c) => c.until > now);
    this.tell();
  }

  wipe(): void {
    if (!this.list.length) return;
    this.list = [];
    this.tell();
  }

  private tell(): void {
    for (const fn of this.subs) fn();
  }
}

export const captions = new Captions();
