/**
 * First-fight coach (first 20 minutes, combat slice): one short line at the moment each combat idea first
 * happens to a new player, so the first fight reads without a manual. It reuses what the fight already shows
 * (the red ground tell, the "Dodged" floater, the open recovery) and only names it, once.
 *
 * Rules: each line is said once per character, ever; never two within `COACH_GAP` seconds; nothing at all
 * once the character is past `COACH_MAX_LEVEL` (a veteran on a new device is not lectured). Pure: `Game.ts`
 * feeds events and shows the returned line as the usual toast, and keeps `seen` in localStorage.
 * No damage, timing or AI is read or changed here.
 */

export type CoachEvent = "tell" | "hurt" | "dodged" | "hit" | "kill";

export const COACH_LINES: Record<CoachEvent, string> = {
  tell: "Red on the ground is a blow coming. Step out of it, or roll through.",
  hurt: "That one landed. Watch the wind-up and move before the red fills.",
  dodged: "Clean. A foe that misses is open for a moment: strike now.",
  hit: "Good hit. Hold the attack for a heavy blow while a foe recovers.",
  kill: "Down. Every foe has its own wind-up: learn it and it cannot touch you.",
};

export const COACH_EVENTS = Object.keys(COACH_LINES) as CoachEvent[];
/** seconds between two lines, so a busy first fight is not a wall of text */
export const COACH_GAP = 6;
/** past this level the coach is silent */
export const COACH_MAX_LEVEL = 3;

export class Coach {
  private seen: Set<CoachEvent>;
  private last = -Infinity;
  constructor(seen: readonly string[] = []) {
    this.seen = new Set(seen.filter((s): s is CoachEvent => (COACH_EVENTS as string[]).includes(s)));
  }
  /** nothing left to say */
  get done() {
    return this.seen.size >= COACH_EVENTS.length;
  }
  /** what has been said, for saving */
  list(): CoachEvent[] {
    return COACH_EVENTS.filter((e) => this.seen.has(e));
  }
  /** An event happened at `now` (seconds). Returns the line to show, or null. */
  note(ev: CoachEvent, now: number, level: number): string | null {
    if (level > COACH_MAX_LEVEL || this.seen.has(ev) || now - this.last < COACH_GAP) return null;
    this.seen.add(ev);
    this.last = now;
    return COACH_LINES[ev];
  }
}

/** Reads a saved list; anything malformed is an empty list. */
export function readCoach(raw: string | null | undefined): string[] {
  try {
    const v = JSON.parse(raw ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
