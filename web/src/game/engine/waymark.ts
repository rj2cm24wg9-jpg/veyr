/**
 * WATER-01: the ford knows the way. While what a player is about lies over the creek, and the stones are a fair way to it,
 * the lamp on their own bank burns for them; and whoever comes over, or has a trout feed beside them, is told what is next
 * and what it pays. It says what the objective line already says (systems/ford-lead.ts words it), once for each thing.
 * It is each player's own: nothing is sent, saved or given.
 */
import type { Station } from "./river.ts";

type At = { x: number; z: number };
/** What the player is about: where it is, if it is a place, and the words for it; and what they are to gather, if they are. */
export type Lead = { at: At | null; said: string; seek?: At | null };

/** How near the ford the lamp is worth lighting, and how many metres longer than straight on the way by it may be. */
export const CALLS = { within: 40, more: 10 };

/** How far from the middle of the stream a thing may lie for the water to show it, and from how far off it does. */
export const GLINTS = { bank: 5, within: 32, /** how far from the thing it shows, if the water comes so near: clear of the lip of the bank, and whoever stands there can still gather (2.2 m) */ out: 1.8, /** and from how far off it leads to the one that comes back first */ waits: 90 };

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
  /** what they are to gather, when it lies by the stream and they are about */
  seek: At | null = null;
  /** all of it is worked out: what `seek` gives is the one that comes back first */
  waits = false;
  private lead: Lead | null = null;
  private wait = 0;
  private told = new Set<string>();
  private line: readonly Station[];
  private ford: At;

  constructor(line: readonly Station[], ford: At) {
    this.line = line;
    this.ford = ford;
  }

  /** Looks again twice a second: `ask` reads the objective, `rests` finds the ore that comes back first when there is none left to break. */
  update(dt: number, me: At, ask: (() => Lead | null) | undefined, rests?: (said: string) => At | null) {
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.5;
    this.lead = ask?.() ?? null;
    const by = this.lead?.seek;
    this.seek = by && Math.hypot(by.x - me.x, by.z - me.z) < GLINTS.within && this.line.some((q) => (q.x - by.x) ** 2 + (q.z - by.z) ** 2 < GLINTS.bank ** 2) ? { x: by.x, z: by.z } : null;
    const none = this.lead && !this.lead.at && /^(Gather|Bring) /.test(this.lead.said), first = none ? rests?.(this.lead!.said) : null;
    if (none && !first) this.wait = 0.1; // the last of it is only now breaking: before the light has died down
    this.waits = !!first && Math.hypot(first.x - me.x, first.z - me.z) < GLINTS.waits;
    if (this.waits) this.seek = { x: first!.x, z: first!.z };
    const at = this.lead?.at, off = Math.hypot(me.x - this.ford.x, me.z - this.ford.z);
    const mine = bankOf(this.line, me);
    const round = at ? off + Math.hypot(at.x - this.ford.x, at.z - this.ford.z) : 0;
    this.call = at && off < CALLS.within && bankOf(this.line, at) !== mine && round < Math.hypot(at.x - me.x, at.z - me.z) + CALLS.more ? mine : 0;
  }

  /** The water by a thing on the bank: out from it toward the middle to where the stream has some depth, and a little on. */
  water(at: At, bedAt: (x: number, z: number) => number): { x: number; y: number; z: number } | null {
    let s = this.line[0], best = Infinity;
    for (const q of this.line) {
      const d = (q.x - at.x) ** 2 + (q.z - at.z) ** 2;
      if (d < best) { best = d; s = q; }
    }
    const far = Math.sqrt(best), dx = (s.x - at.x) / (far || 1), dz = (s.z - at.z) / (far || 1);
    for (let k = 0; k <= far; k += 0.1) {
      if (s.y - bedAt(at.x + dx * k, at.z + dz * k) < 0.15) continue;
      const on = Math.min(far, Math.max(k + 0.6, GLINTS.out));
      return { x: at.x + dx * on, y: s.y, z: at.z + dz * on };
    }
    return null;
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

  /** And to somebody by the water with nothing left to break. */
  worked(): string | null {
    return this.waits ? this.once("worked", "out", "The creek is worked out for now. Ore comes back first where the light waits.") : null;
  }

  private once(where: string, what: string, line: string) {
    const key = `${where} ${what}`;
    if (!what || this.told.has(key)) return null;
    this.told.add(key);
    return line;
  }
}
