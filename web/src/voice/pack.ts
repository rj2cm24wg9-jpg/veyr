/**
 * VOICE-01: which lines have a recording. The list is generated (pack.gen.ts, from tools/voice/manifest.json): for each
 * voice, one string of fixed-length records, each a line's key, its length and its version. A thousand lines are about
 * ten kilobytes, and reading one costs a slice.
 */
import { KEY_LENGTH, lineKey } from "./key.ts";

/** voice id -> records run together: key (7), length in tenths of a second (2, base 36), version (1, base 36) */
export type Pack = Readonly<Record<string, string>>;

export interface Clip {
  /** the file without its extension, from the site root */
  file: string;
  seconds: number;
  who: string;
  key: string;
}

const RECORD = KEY_LENGTH + 3;

export function record(key: string, seconds: number, version: number): string {
  const tenths = Math.min(35 * 36 + 35, Math.max(1, Math.round(seconds * 10)));
  if (key.length !== KEY_LENGTH || version < 1 || version > 35) throw new Error(`bad record: ${key} v${version}`);
  return key + tenths.toString(36).padStart(2, "0") + version.toString(36);
}

export const clipFile = (who: string, key: string, version: number) => `/audio/voice/${who}/${key}-${version.toString(36)}`;

export class Index {
  private readonly byVoice = new Map<string, Map<string, Clip>>();

  constructor(pack: Pack) {
    for (const [who, s] of Object.entries(pack)) {
      const lines = new Map<string, Clip>();
      for (let i = 0; i + RECORD <= s.length; i += RECORD) {
        const key = s.slice(i, i + KEY_LENGTH);
        const seconds = parseInt(s.slice(i + KEY_LENGTH, i + KEY_LENGTH + 2), 36) / 10;
        lines.set(key, { file: clipFile(who, key, parseInt(s[i + RECORD - 1], 36)), seconds, who, key });
      }
      this.byVoice.set(who, lines);
    }
  }

  /** The recording of this line in this voice, or null when it has none yet. */
  find(who: string, text: string): Clip | null {
    const lines = this.byVoice.get(who);
    return lines?.size ? (lines.get(lineKey(who, text)) ?? null) : null;
  }

  /** Lines whose speaker the game does not name (a boss line carries only its words): the likely voice first, then the others given. */
  findAny(voices: readonly string[], text: string): Clip | null {
    for (const who of voices) {
      const c = this.find(who, text);
      if (c) return c;
    }
    return null;
  }

  get size(): number {
    let n = 0;
    for (const m of this.byVoice.values()) n += m.size;
    return n;
  }
}
