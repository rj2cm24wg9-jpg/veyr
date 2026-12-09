/**
 * Stage A receiver rules for live play (MP-01, MP-02), behind `veyrmarch.ff.mpA`.
 * Pure: the game hands in what it knows about the sender and decides nothing here about what persists.
 * These rules stop a member forging another client's messages; they do not make the runner honest
 * (multiplayer design §13.2).
 */

export function mpA(): boolean {
  try {
    return localStorage.getItem("veyrmarch.ff.mpA") === "1";
  } catch {
    return false;
  }
}

export type PeerSession = { cid: string; ch: string; ms: number };

/** The issued ID labels outgoing bundles even when receiver validation is off. */
export class Sessions {
  readonly cid: string | undefined;
  readonly validates: boolean;
  private roster = new Map<string, { ch: string; until: number }>();

  constructor(cid: string | undefined, stageA = true) {
    this.cid = cid;
    this.validates = stageA && !!cid;
  }

  learn(list: PeerSession[], requestedAt: number) {
    this.roster = new Map(list.map(({ cid, ch, ms }) => [cid, { ch, until: requestedAt + ms }]));
  }

  allows(cid: string, present: { ch: string } | undefined, now: number): boolean {
    if (!this.validates) return true;
    const session = this.roster.get(cid);
    return !!session && session.ch === present?.ch && now < session.until;
  }
}

/** MP-02: per-sender bundle counters and event ids. A bundle or event already applied is dropped. */
export class Seq {
  /** bundles dropped as stale or replayed, and events dropped as duplicates */
  static SENDERS = 16;
  stale = 0;
  dup = 0;
  private last = new Map<string, number>();
  private seen = new Map<string, { set: Set<number>; order: number[] }>();
  /** Senders whose history is never dropped to make room (the players present in the world). */
  keep: (from: string) => boolean = () => false;

  private evict(m: Map<string, unknown>) {
    let out: string | undefined;
    for (const k of m.keys()) if (!this.keep(k)) { out = k; break; }
    m.delete(out ?? m.keys().next().value!);
  }

  /** True when the bundle should be applied. A sender that sends no counter (an older client) is let through. */
  bundle(from: string, q: unknown): boolean {
    if (typeof q !== "number" || !Number.isFinite(q)) return !this.last.has(from);
    const last = this.last.get(from);
    if (last !== undefined && q <= last) {
      this.stale++;
      return false;
    }
    // a world holds four players: more senders than that are made up, and the oldest made-up one is forgotten
    if (last === undefined && this.last.size >= Seq.SENDERS) this.evict(this.last);
    this.last.set(from, q);
    return true;
  }

  /** True when the event has not been applied before (the last 256 ids per sender are remembered). */
  event(from: string, i: unknown): boolean {
    if (typeof i !== "number" || !Number.isFinite(i)) return true;
    let s = this.seen.get(from);
    if (!s) {
      if (this.seen.size >= Seq.SENDERS) this.evict(this.seen);
      this.seen.set(from, (s = { set: new Set(), order: [] }));
    }
    if (s.set.has(i)) {
      this.dup++;
      return false;
    }
    s.set.add(i);
    s.order.push(i);
    if (s.order.length > 256) s.set.delete(s.order.shift()!);
    return true;
  }

  q(from: string): number | null {
    return this.last.get(from) ?? null;
  }

  forget(from: string) {
    this.last.delete(from);
    this.seen.delete(from);
  }
}

export type Sender = {
  x: number;
  z: number;
  zone: string;
  /** the sender's last attack, from its own broadcast state: melee swing or cast, and how long ago it was seen (ms) */
  swingAgo: number;
  castAgo: number;
  /** and its last channel (the revive is one) */
  channelAgo: number;
};

export type GuardCtx = {
  me: string;
  /** the client this receiver follows as runner of its zone (itself when it runs it) */
  runner: string | null;
  self: { x: number; z: number; zone: string };
  sender: Sender | null;
  /** where a foe is, by key (null when unknown here) */
  foe: (key: string) => { x: number; z: number; r: number } | null;
  /** the runner sent `from` a blow from `src` that can be parried, a moment ago */
  parryOpen: (from: string, src: string) => boolean;
};

export const RULES = { reach: 4, reachSlack: 2.5, swingMs: 1200, castMs: 3000, castRange: 32, reviveRange: 4, reviveMs: 2500 };

/** Events only the zone's runner may send. */
const RUNNER_ONLY = new Set(["hurt", "hz", "kill", "breset", "bmax"]);

/**
 * Why an event from `from` is refused, or null when it may be applied.
 * "wait" means the only thing missing is the sender's swing, cast or channel, which its next state bundle may still show.
 */
export function refuse(ev: { k: string; [key: string]: unknown }, from: string, c: GuardCtx): string | null {
  if (RUNNER_ONLY.has(ev.k)) return from === c.runner ? null : "not the runner";
  switch (ev.k) {
    case "flag":
      // world progress comes from the server (the heartbeat), never from a peer
      return "server only";
    case "revive": {
      // until the server holds the downed state (MP-12): only from someone standing over the fallen player
      // who has just been seen kneeling to do it
      const s = c.sender;
      if (!s || s.zone !== c.self.zone) return "not here";
      if (Math.hypot(s.x - c.self.x, s.z - c.self.z) > RULES.reviveRange) return "too far";
      return s.channelAgo <= RULES.reviveMs ? null : "wait";
    }
    case "parry":
      if (c.runner !== c.me) return null; // only the runner acts on it
      return c.parryOpen(from, String(ev.src ?? "")) ? null : "nothing to parry";
    case "hit": {
      if (c.runner !== c.me) return null; // only the runner applies blows; others just flash the foe
      const s = c.sender;
      const f = c.foe(String(ev.m ?? ""));
      if (!s || !f || s.zone !== c.self.zone) return "not here";
      const d = Math.hypot(s.x - f.x, s.z - f.z) - f.r;
      if (ev.f) {
        if (d > RULES.castRange) return "too far";
        return s.castAgo <= RULES.castMs ? null : "wait";
      }
      if (d > RULES.reach + RULES.reachSlack) return "too far";
      return s.swingAgo <= RULES.swingMs ? null : "wait";
    }
  }
  return null;
}

export const isSwing = (a: string) => a.startsWith("light") || a === "heavy" || a === "charge" || a === "thrust" || a === "sweep";
