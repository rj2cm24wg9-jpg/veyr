/**
 * WATER-01: the ford knows the way. While what a player is about lies over the creek, and the stones are a fair way to it,
 * the lamp on their own bank burns for them; and whoever comes over, or has a trout feed beside them, is told what is next
 * and what it pays. It says what the objective line already says (systems/ford-lead.ts words it), once for each thing.
 * It is each player's own: nothing is sent, saved or given.
 */
import type { Station } from "./river.ts";

type At = { x: number; z: number };
/** What the player is about: where it is, if it is a place, and the words for it. */
export type Lead = { at: At | null; said: string };

/** How near the ford the lamp is worth lighting, and how much further round by it one would still go. */
export const CALLS = { within: 40, round: 1.3, more: 8 };

/** Which bank of a stream somebody is on: the sign that a ford's own `side` gives. */
export function bankOf(line: readonly Station[], p: At): -1 | 1 {
  let s = line[0], best = Infinity;
  for (const q of line) {
    const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
    if (d < best) { best = d; s = q; }
  }
  return (p.z - s.z) * s.tx - (p.x - s.x) * s.tz > 0 ? 1 : -1;
}

export class Waymark {
  /** the bank whose lamp burns for this player; 0 for neither */
  call: -1 | 0 | 1 = 0;
  private lead: Lead | null = null;
  private wait = 0;
  private told = new Set<string>();
  private line: readonly Station[];
  private ford: At;

  constructor(line: readonly Station[], ford: At) {
    this.line = line;
    this.ford = ford;
  }

  /** Looks again twice a second: `ask` reads the objective. */
  update(dt: number, me: At, ask: (() => Lead | null) | undefined) {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.5;
    this.lead = ask?.() ?? null;
    const at = this.lead?.at, off = Math.hypot(me.x - this.ford.x, me.z - this.ford.z);
    const mine = bankOf(this.line, me);
    const round = at ? off + Math.hypot(at.x - this.ford.x, at.z - this.ford.z) : 0;
    this.call = at && off < CALLS.within && bankOf(this.line, at) !== mine && round < Math.hypot(at.x - me.x, at.z - me.z) * CALLS.round + CALLS.more ? mine : 0;
  }

  /** What to say to somebody who has just come over to a bank: nothing if what they are about is behind them. */
  over(bank: number, ask: (() => Lead | null) | undefined): string | null {
    const l = ask?.() ?? null;
    if (!l?.at || bankOf(this.line, l.at) !== Math.sign(bank)) return null;
    return this.once("ford", l.said, `Over the ford. Next: ${l.said}`);
  }

  /** And to somebody whom a trout has forgotten. */
  fed(): string | null {
    const l = this.lead;
    return l && this.once("trout", l.said, `A trout rises. Next${this.call ? ", over the ford" : ""}: ${l.said}`);
  }

  private once(where: string, what: string, line: string) {
    const key = `${where} ${what}`;
    if (!what || this.told.has(key)) return null;
    this.told.add(key);
    return line;
  }
}
