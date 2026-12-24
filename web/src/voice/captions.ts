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
  /** off: bosses only, whose lines always show; speech (the default): everyone; all: and what the sounds around you are */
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
/** nothing said for this long, in ms, and they are done talking: longer than anybody waits between two lines */
const LULL = 1500;
/** which makes way for which, when there is no room */
const RANK: Record<CaptionKind, number> = { sound: 0, near: 1, boss: 2 };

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

function stored(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null; // storage is switched off
  }
}

type Listener = () => void;

export class Captions {
  private list: readonly Caption[] = [];
  private readonly subs = new Set<Listener>();
  private next = 1;
  private set: CaptionSettings | null = null;
  private busy = false;
  private last = 0;

  subscribe = (fn: Listener): (() => void) => {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  };
  /** the same array until something changes, as React asks of a store */
  snapshot = (): readonly Caption[] => this.list;
  settings = (): CaptionSettings => (this.set ??= readSettings(stored()));
  /** From the first line to the end of the conversation, the pauses in it included: for what makes way for the words. */
  talking = (): boolean => this.busy;

  change(part: Partial<CaptionSettings>): void {
    this.set = { ...this.settings(), ...part };
    try {
      localStorage.setItem(KEY, JSON.stringify(this.set));
    } catch {
      /* private browsing: the choice lasts for the visit */
    }
    this.tell();
    this.keep((c) => this.wants(c.kind));
  }

  /** Show a line; the number names it, so it can be taken down early. 0 when it is not shown: nobody asked for its kind, or what is up matters more. */
  show(kind: CaptionKind, name: string, text: string, seconds: number, now: number): number {
    if (!text || !this.wants(kind)) return 0;
    // one line per speaker; with no room left the oldest makes way: a sound's first, a boss's last
    const rest = this.list.filter((x) => x.name !== name || x.kind !== kind);
    if (rest.length === MOST) {
      const least = Math.min(...rest.map((x) => RANK[x.kind]));
      if (RANK[kind] < least) return 0;
      rest.splice(rest.findIndex((x) => RANK[x.kind] === least), 1);
    }
    const c: Caption = { id: this.next++, kind, name, text, until: now + seconds * 1000 };
    this.list = [...rest, c];
    this.busy = true;
    this.tell();
    return c.id;
  }

  clear(id: number): void {
    this.keep((c) => c.id !== id);
  }

  /** Every frame: lines whose time is up go. */
  tick(now: number): void {
    this.keep((c) => c.until > now);
    if (this.list.length) this.last = now;
    else if (this.busy && now - this.last > LULL) this.wipe();
  }

  wipe(): void {
    if (!this.busy) return;
    this.busy = false;
    this.list = [];
    this.tell();
  }

  /** A boss's words are part of the fight, so no setting takes them away. */
  private wants(kind: CaptionKind): boolean {
    const { show } = this.settings();
    return kind === "boss" || show === "all" || (kind === "near" && show === "speech");
  }

  private keep(stays: (c: Caption) => boolean): void {
    if (this.list.every(stays)) return;
    this.list = this.list.filter(stays);
    this.tell();
  }

  private tell(): void {
    for (const fn of this.subs) fn();
  }
}

export const captions = new Captions();
