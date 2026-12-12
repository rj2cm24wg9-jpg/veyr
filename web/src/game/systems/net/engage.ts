/**
 * Engagements (MP-11), behind `veyrmarch.ff.mpB` (off by default). A player who hits a foe tells the realm
 * once (`vm_mob_engage`), so a later reward can go to the players who actually fought it (MP design §2.3 B).
 *
 * Pure bookkeeping: `Game.ts` notes each foe the player hits, sends what `take` returns, and reports each
 * answer to `result`. Rules:
 * - One call per foe per `TTL` (the realm treats a repeat as free, but there is no need to ask): a foe is
 *   asked about once while it is being fought, and again if the fight outlasts the TTL.
 * - At most `RATE` calls in any `WINDOW` ms, the realm's own limit (4 a second), so the realm never
 *   answers "limited" to a well-behaved client. A foe that gets "limited" anyway is asked again later.
 * - A foe the realm says is dead is forgotten: its next life must be asked about afresh.
 * - A refusal ("not near you", a network error) is not retried until the TTL passes: no spam.
 * - Never used in a solo world (nothing to share), and never changes damage, drops or what a foe does.
 */

export const RATE = 4;
export const WINDOW = 1000;
export const TTL = 60_000;

export function mpB(): boolean {
  try {
    return localStorage.getItem("veyrmarch.ff.mpB") === "1";
  } catch {
    return false;
  }
}

export type EngageAnswer = { ok?: boolean; dead?: boolean; limited?: boolean } | null;

export class EngageQueue {
  /** foe key -> when it was last asked about */
  private asked = new Map<string, number>();
  private pending: string[] = [];
  private sentAt: number[] = [];
  /** calls sent, answers "limited", answers "dead" */
  sent = 0;
  limited = 0;
  dead = 0;

  /** The player hit this foe. Returns whether it was queued (false: already asked about recently, or already waiting). */
  note(key: string, now: number): boolean {
    const t = this.asked.get(key);
    if (t !== undefined && now - t < TTL) return false;
    if (this.pending.includes(key)) return false;
    this.pending.push(key);
    return true;
  }

  /** The calls to make now: as many as the rate allows, oldest first. */
  take(now: number): string[] {
    this.sentAt = this.sentAt.filter((t) => now - t < WINDOW);
    const out: string[] = [];
    while (this.pending.length && this.sentAt.length < RATE) {
      const key = this.pending.shift() as string;
      this.sentAt.push(now);
      this.asked.set(key, now);
      this.sent++;
      out.push(key);
    }
    return out;
  }

  /** The realm's answer for a call `take` returned (null: the call failed or was refused). */
  result(key: string, r: EngageAnswer, now: number) {
    if (r && r.limited) {
      this.limited++;
      this.asked.delete(key);
      if (!this.pending.includes(key)) this.pending.push(key);
    } else if (r && r.dead) {
      this.dead++;
      this.asked.delete(key);
    } else if (!r) this.asked.set(key, now);
  }

  /** The foe died on this client: its next life is a new engagement. */
  forget(key: string) {
    this.asked.delete(key);
    const i = this.pending.indexOf(key);
    if (i >= 0) this.pending.splice(i, 1);
  }

  /** The foes this client has told the realm about (MP-12 claims a share for each once it has died). */
  keys(): string[] {
    return [...this.asked.keys()];
  }

  get waiting(): number {
    return this.pending.length;
  }
}
