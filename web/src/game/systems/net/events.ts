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
    case "harv": {
      // a carcass dressed: only from someone kneeling by it (the realm decides who is paid; this only hides it)
      const s = c.sender;
      const f = c.foe(String(ev.m ?? ""));
      if (!s || !f || s.zone !== c.self.zone) return "not here";
      return Math.hypot(s.x - f.x, s.z - f.z) - f.r > RULES.reach + RULES.reachSlack ? "too far" : null;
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

// ---- MP-12 (veyrmarch.ff.mpB): kill reports and reward claims -----------------------------------------------
// The client that runs a zone says once when a foe it simulates has died (vm_mob_killed); every client that
// fought the foe asks once for its own share (vm_mob_reward). The two race, so a claim that arrives before the
// report, or a report that arrives before the fighters' engagements have landed, is tried again a few times.
// Nothing here decides an outcome: the realm answers, and a refusal that is final is simply dropped.

export type ClaimOp = "killed" | "reward";
export type ClaimTask = { op: ClaimOp; key: string };
export type ClaimAnswer = { ok?: boolean; why?: string; dup?: boolean } | null;

/** Refusals that may clear on their own: the other half has not landed yet. */
const RETRY: Record<ClaimOp, ReadonlySet<string>> = {
  killed: new Set(["too_fast", "unengaged"]),
  reward: new Set(["not_killed"]),
};
export const CLAIM_RETRY_MS = { killed: 1500, reward: 1000 } as const;
export const CLAIM_TRIES = { killed: 6, reward: 8 } as const;

export class ClaimQueue {
  private tasks = new Map<string, { op: ClaimOp; key: string; tries: number; next: number }>();
  private finished = new Set<string>();
  sent = 0;

  private id = (op: ClaimOp, key: string) => op + ":" + key;

  private add(op: ClaimOp, key: string, now: number): boolean {
    const id = this.id(op, key);
    if (this.tasks.has(id) || this.finished.has(id)) return false;
    this.tasks.set(id, { op, key, tries: 0, next: now });
    return true;
  }

  /** The foe this client simulates has died: report it (once per life). */
  report(key: string, now: number): boolean {
    return this.add("killed", key, now);
  }

  /** This client fought the foe and it has died: claim its share (once per life). */
  claim(key: string, now: number): boolean {
    return this.add("reward", key, now);
  }

  /** The calls to make now. */
  take(now: number): ClaimTask[] {
    const out: ClaimTask[] = [];
    for (const t of this.tasks.values()) {
      if (t.next > now) continue;
      t.tries++;
      t.next = Infinity; // until its answer arrives
      this.sent++;
      out.push({ op: t.op, key: t.key });
    }
    return out;
  }

  /** The realm's answer (null: the call failed). Returns true when the task is over. */
  result(task: ClaimTask, r: ClaimAnswer, now: number): boolean {
    const id = this.id(task.op, task.key);
    const t = this.tasks.get(id);
    if (!t) return true;
    const again = !r || (r.ok === false && !!r.why && RETRY[task.op].has(r.why));
    if (again && t.tries < CLAIM_TRIES[task.op]) {
      t.next = now + CLAIM_RETRY_MS[task.op];
      return false;
    }
    this.tasks.delete(id);
    this.finished.add(id);
    return true;
  }

  /** The foe lives again: its next death is a new report and a new claim. */
  reset(key: string) {
    for (const op of ["killed", "reward"] as const) {
      this.tasks.delete(this.id(op, key));
      this.finished.delete(this.id(op, key));
    }
  }

  get pending(): number {
    return this.tasks.size;
  }
}

/**
 * MP-14 (veyrmarch.ff.mpB): downed players and validated revives. The realm owns the downed state, positions and
 * timing (vm_down, vm_revive_*); these are the client's halves. Pure so they can be tested without a game.
 * The numbers mirror the realm's starting data (multiplayer design §6.1, owner decision D12 still open).
 */
export const REVIVE = { range: 2, slack: 1, channelS: 3, arenaChannelS: 4, hitTaken: 1.25, pollMs: 1000, giveUpS: 45 };

export type DownAnswer = { state?: string; bleed_left?: number; hp_frac?: number; iframe?: number; shaken_s?: number; by?: string; token?: string } | null;

/** While downed: ask the realm about once a second whether anyone has pulled you up; stand only on its word. */
export class DownWatch {
  private since = 0;
  private waited = 0;
  private asking = false;

  /** advance by `dtMs`; true when a poll should be sent now */
  due(dtMs: number): boolean {
    this.waited += dtMs;
    this.since += dtMs;
    if (this.asking || this.waited < REVIVE.pollMs) return false;
    this.waited = 0;
    this.asking = true;
    return true;
  }

  /** the realm's answer: "stand" (revived), "gone" (bled out or never downed), or "wait" */
  answer(a: DownAnswer): "stand" | "gone" | "wait" {
    this.asking = false;
    if (!a) return this.since > REVIVE.giveUpS * 1000 ? "gone" : "wait";
    if (a.state === "revived") return "stand";
    if (a.state === "bled_out" || a.state === "up") return "gone";
    return "wait";
  }

  failed() {
    this.asking = false;
  }
}

export const standHp = (maxHp: number, frac: number | undefined) => Math.max(1, Math.round(maxHp * Math.min(1, Math.max(0.05, frac ?? 0.3))));

/** The rescuer's channel: hold still beside the fallen for `need` seconds, then ask the realm to finish it. */
export class ReviveChannel {
  target: string | null = null;
  need = REVIVE.channelS;
  t = 0;
  private from = { x: 0, z: 0 };

  get active(): boolean {
    return this.target !== null;
  }

  begin(target: string, need: number, x: number, z: number) {
    this.target = target;
    this.need = need > 0 ? need : REVIVE.channelS;
    this.t = 0;
    this.from = { x, z };
  }

  /** "run" while channelling, "done" once the time is served, "cancel" if the rescuer moved off or the fallen is gone */
  tick(dt: number, x: number, z: number, fallenHere: boolean): "idle" | "run" | "done" | "cancel" {
    if (!this.target) return "idle";
    if (!fallenHere || Math.hypot(x - this.from.x, z - this.from.z) > 1) return "cancel";
    this.t += dt;
    return this.t >= this.need ? "done" : "run";
  }

  end() {
    this.target = null;
    this.t = 0;
  }

  /** a rescuer takes more damage while channelling */
  hurtScale(): number {
    return this.target ? REVIVE.hitTaken : 1;
  }
}

/**
 * MP-30 (veyrmarch.ff.mpB): each client tells the realm when it is inside a boss's arena (vm_encounter_join), as it
 * crosses in and then every few seconds while it stays, so the party size no longer waits on a heartbeat. The realm
 * locks the size (n_locked), lets it grow for 20 s and freezes it. Pure: the game says whether it is inside.
 */
export const ENCOUNTER = { rejoinMs: 5000 };

export class EncounterJoiner {
  private waited = Infinity;
  private asking = false;

  /** advance by `dtMs`; true when a join should be sent now (at once on entering, then every rejoinMs) */
  due(dtMs: number, inside: boolean): boolean {
    if (!inside) {
      this.waited = Infinity;
      return false;
    }
    this.waited += dtMs;
    if (this.asking || this.waited < ENCOUNTER.rejoinMs) return false;
    this.waited = 0;
    this.asking = true;
    return true;
  }

  done() {
    this.asking = false;
  }
}

/**
 * MP-31 (veyrmarch.ff.mpB): the boss's damage in a party, and who it fights. The size and the multiplier are the
 * realm's (n_locked and dmg in the boss JSON, MP-30); the runner applies the multiplier to what it sends.
 * Solo and n = 1 never reach this: the multiplier is exactly 1.
 */
export function partyDmg(dmg: number, mult: number | undefined): number {
  return mult && mult > 1 ? Math.round(dmg * mult) : dmg;
}

/** Threat sources (design §4.3): damage dealt x1, healing or reviving x1.5, a taunt x3; proximity breaks ties. */
export const THREAT = { damage: 1, heavy: 1.6, support: 1.5, taunt: 3, halfLifeS: 10, minS: 6, maxS: 10, near: 12, nearW: 0.05 };

export class ThreatTable {
  private t = new Map<string, number>();
  private cur: string | null = null;
  private next = 0;
  private force = false;

  private add(k: string, v: number) {
    this.t.set(k, (this.t.get(k) ?? 0) + v);
  }
  hit(k: string, heavy = false) {
    this.add(k, heavy ? THREAT.heavy : THREAT.damage);
  }
  support(k: string, amount = 1) {
    this.add(k, amount * THREAT.support);
  }
  taunt(k: string, amount = 1) {
    this.add(k, amount * THREAT.taunt);
  }
  /** after a parry or a back-stab the boss may turn at once */
  turn() {
    this.force = true;
  }
  clear() {
    this.t.clear();
    this.cur = null;
    this.next = 0;
    this.force = false;
  }
  get current() {
    return this.cur;
  }

  /** The one to fight: the current target is kept for 6 to 10 s (`rand` in 0..1), then the top threat holder. */
  pick(cands: { key: string; dist: number }[], dt: number, rand: number): string | null {
    const f = 0.5 ** (dt / THREAT.halfLifeS);
    for (const [k, v] of this.t) this.t.set(k, v * f);
    if (!cands.length) {
      this.cur = null;
      return null;
    }
    this.next -= dt;
    if (this.cur && cands.some((c) => c.key === this.cur) && this.next > 0 && !this.force) return this.cur;
    this.force = false;
    this.next = THREAT.minS + (THREAT.maxS - THREAT.minS) * Math.min(1, Math.max(0, rand));
    let best = cands[0];
    let bs = -1;
    for (const c of cands) {
      const s = (this.t.get(c.key) ?? 0) + Math.max(0, THREAT.near - c.dist) * THREAT.nearW;
      if (s > bs) {
        bs = s;
        best = c;
      }
    }
    this.cur = best.key;
    return this.cur;
  }
}

/**
 * MP-32 (veyrmarch.ff.mpB): the runner asks the realm (vm_parry) before it staggers a boss on a parry, and staggers
 * only when it is granted. This gate keeps the runner itself from spamming the realm: nothing within 0.3 s of the last
 * question, nothing while the boss is immune (8 s after a granted stagger). The realm checks the same again.
 */
export const PARRY = { rateMs: 300, immuneMs: 8000, windowMs: 1500 };

export class ParryGate {
  private asked = new Map<string, number>();
  private until = new Map<string, number>();

  /** may the runner ask about `boss` at `now` (ms)? Records the question when it may. */
  ask(boss: string, now: number): boolean {
    if (now < (this.until.get(boss) ?? 0)) return false;
    if (now - (this.asked.get(boss) ?? -1e9) < PARRY.rateMs) return false;
    this.asked.set(boss, now);
    return true;
  }

  /** the realm granted: the boss is immune for 8 s */
  granted(boss: string, now: number) {
    this.until.set(boss, now + PARRY.immuneMs);
  }

  /** a new fight */
  reset(boss: string) {
    this.until.delete(boss);
    this.asked.delete(boss);
  }
}

/**
 * MPT-06: when the zone's runner asks the realm to size a boss again. The boss wakes for the first fighter in, but
 * the realm counts saved places, so friends one step behind (or whose place is not saved yet) were left out and the
 * pool stayed small. The runner asks again while it sees more fighters than were counted, during the intro and a
 * short while after it. Nothing can hurt the boss before then, and the realm refuses once a blow has landed, so the
 * pool only ever grows and only before the fight's first hit.
 */
export class BossSizer {
  static EVERY = 400;
  static AFTER = 2000;
  static TRIES = 10;
  private busy = false;
  private since = 0;
  private after = 0;
  private tries = 0;

  /** The boss has just woken and the first request is on its way. */
  start() {
    this.busy = true;
    this.since = this.after = this.tries = 0;
  }
  /** `open`: in its intro. `wants`: the pool for the fighters seen. `has`: the realm's pool. `struck`: a blow has landed. */
  due(ms: number, open: boolean, wants: number, has: number, struck: boolean): boolean {
    this.since += ms;
    this.after = open ? 0 : this.after + ms;
    if (this.busy || struck || this.after > BossSizer.AFTER || this.tries >= BossSizer.TRIES) return false;
    if (!(has > 0) || wants <= has || this.since < BossSizer.EVERY) return false;
    this.busy = true;
    this.since = 0;
    this.tries++;
    return true;
  }
  done() {
    this.busy = false;
  }
}
