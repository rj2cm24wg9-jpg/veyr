/**
 * AI-01 enemy decisions. Pure functions over plain data: no three.js, no `Env`, no timers of their
 * own. `Mob` (mobs.ts) keeps its nine states, its tell / active / recover windows (the readable
 * attack timing, 0.4 s lethal-tell floor), its attack shapes and every damage and health number;
 * this module only decides *when* a foe may start an attack, *where* it stands, *who* may attack
 * together, and *when* it breaks off. Hits still resolve through `env.hurt` / `inAttack` and the
 * player's side still goes through CB-01 sweeps and CB-02 feedback; nothing here touches them.
 */

export type StateName = "idle" | "chase" | "tell" | "active" | "recover" | "stagger" | "flee" | "dead" | "return";
export type Pt = { x: number; z: number };
export type Attackish = { name: string; range: number; min?: number };

/** Behaviour of a kind. Numbers are behaviour only (seconds, fractions, counts), never damage or hp. */
export type Profile = {
  /** seconds spent watching the target after noticing it, before the first attack */
  assess: number;
  /** fraction of its melee reach it holds while it waits for its attack */
  standoff: number;
  /** circles the target while it waits */
  circle: boolean;
  /** steps back out of reach while its attack is on cooldown */
  backoff: boolean;
  /** most foes that may be winding up or striking on one target at once, itself included */
  maxAttackers: number;
  /** breaks off below this fraction of hp (0 = never) */
  retreatAt: number;
  /** breaks off when outnumbered (and hurt) */
  outnumbered: boolean;
  /** extra room it keeps from packmates */
  personal: number;
  /** AI-02: 0..1, how hard it presses a target whose back is turned (its cooldown runs faster; the tell is unchanged) */
  opportunist: number;
  /** AI-02: lies still until a target is this close (m), then strikes without sizing it up; 0 = notices at its usual range */
  ambush: number;
  /** AI-02: when it breaks off it falls back toward its own side rather than straight away */
  regroup: boolean;
  /** AI-02: kinds it follows. When one of them falls close by, it loses heart ("rout": runs) or its footing ("falter": reels) */
  follows: readonly string[];
  morale: "rout" | "falter";
  /** AI-03: how far it notices you on a dark night, as a share of its daytime reach (undead above 1, people below) */
  night: number;
  /** EN-02: the radius (m) of the beat it walks about its post when at rest; 0 = it idles about its post as before */
  patrol: number;
  /** EN-02: waits sunk in mud or water until its prey is this close (m), then rises after a bubbling tell; 0 = never */
  lurk: number;
};

const BASE: Profile = { assess: 0.15, standoff: 0.85, circle: false, backoff: false, maxAttackers: 2, retreatAt: 0, outnumbered: false, personal: 0.8, opportunist: 0, ambush: 0, regroup: false, follows: [], morale: "rout", night: 1, patrol: 0, lurk: 0 };
const P = (o: Partial<Profile>): Profile => ({ ...BASE, ...o });

/** Aggressive but not reckless: presses, circles, gives way when hurt. */
const RAIDER = P({ assess: 0.2, standoff: 0.9, circle: true, retreatAt: 0.35, outnumbered: true, opportunist: 0.4, regroup: true });
/** Deliberate and defensive: stalls at the edge of its reach, backs off a hurt-free step, one at a time. */
const DELIBERATE = P({ assess: 0.55, standoff: 0.95, backoff: true, maxAttackers: 1, personal: 1.1 });
/** Light and mobile: darts about, opportunistic. */
const SKIRMISH = P({ assess: 0.1, standoff: 0.9, circle: true, retreatAt: 0.3, outnumbered: true, personal: 0.7, opportunist: 0.7, regroup: true });
/** Pack animals: stalk first, then rush; two at a time. */
const PACK_BEAST = P({ assess: 0.35, standoff: 0.9, circle: true, retreatAt: 0.3, personal: 0.9, opportunist: 0.6, regroup: true });
/** AI-02. Heavy: comes on slowly, alone, at the very edge of its reach; every blow is committed and punishable. */
const HEAVY = P({ assess: 0.6, standoff: 1, maxAttackers: 1, personal: 1.2 });
/** AI-02. Relentless: no sizing up, no turns, no fear. Slow things that simply keep coming. */
const RELENTLESS = P({ assess: 0, standoff: 0.8, maxAttackers: 3, personal: 0.6 });
/** AI-02. Ambusher: lies still until you are on top of it. */
const AMBUSH = P({ assess: 0, standoff: 0.9, ambush: 5, maxAttackers: 1, personal: 1.2 });

export const PROFILES: Record<string, Profile> = {
  bandit: P({ ...RAIDER, follows: ["deserter"], night: 0.7 }),
  deserter: P({ assess: 0.5, standoff: 0.95, backoff: true, maxAttackers: 1, retreatAt: 0.25, outnumbered: true, personal: 1.0, night: 0.7, patrol: 8 }),
  goblin: P({ ...SKIRMISH, follows: ["redcap", "warlord"], night: 1.15 }),
  mouse: SKIRMISH,
  redcap: HEAVY,
  warlord: P({ ...HEAVY, assess: 0.45, maxAttackers: 2 }),
  boar: P({ assess: 0.3, standoff: 1, backoff: true, maxAttackers: 2, personal: 1.3 }),
  drowned: P({ ...RELENTLESS, lurk: 6 }),
  zombie: P({ ...RELENTLESS, follows: ["necromancer"], morale: "falter", night: 1.3 }),
  skeleton: P({ ...RAIDER, retreatAt: 0, outnumbered: false, regroup: false, follows: ["necromancer"], morale: "falter", night: 1.3, patrol: 5 }),
  crypt_dead: P({ assess: 0.4, standoff: 0.95, backoff: true, maxAttackers: 2, night: 1.3 }),
  croc: P({ ...AMBUSH, lurk: 6 }),
  wolf: PACK_BEAST,
  hound: PACK_BEAST,
  blackwolf: P({ ...PACK_BEAST, retreatAt: 0 }),
  kennel_hound: P({ ...PACK_BEAST, retreatAt: 0 }),
  soldier: P({ ...DELIBERATE, night: 0.75, patrol: 9 }),
  black_guard: P({ ...DELIBERATE, night: 0.75, patrol: 9 }),
  keep_knight: P({ ...DELIBERATE, night: 0.75, patrol: 7 }),
  undead_knight: DELIBERATE,
  kennelmaster: DELIBERATE,
  standard_bearer: DELIBERATE,
  grave_confessor: DELIBERATE,
};
export const profileOf = (kind: string): Profile => PROFILES[kind] ?? BASE;

/** Extra seconds to observe before the first attack (0.6x to 1.4x the profile's value). */
export const assessDelay = (p: Profile, roll: number) => p.assess * (0.6 + 0.8 * Math.min(1, Math.max(0, roll)));

/** The distance a foe's weapon actually reaches: its longest attack within 6 m, else its shortest. */
export function meleeReach(attacks: readonly Attackish[]): number {
  if (!attacks.length) return 1;
  const near = attacks.filter((a) => a.range <= 6);
  return near.length ? Math.max(...near.map((a) => a.range)) : Math.min(...attacks.map((a) => a.range));
}
/** How close a foe closes in before it waits: a fraction of its reach, never right on top of the target. */
export const approachDist = (p: Profile, attacks: readonly Attackish[]) => (attacks.length ? Math.max(1, meleeReach(attacks) * p.standoff) : 1);

/** Which of the attacks in range to start. Non-`mix` foes keep their listed order; `mix` foes vary and do not repeat. */
export function pickAttack<T extends Attackish>(eligible: readonly T[], mix: boolean, last: string, roll: () => number): T | null {
  if (!eligible.length) return null;
  if (!mix) return eligible[0];
  let pool = eligible.filter((a) => a.name !== last);
  if (!pool.length) pool = eligible.slice();
  return pool[Math.min(pool.length - 1, Math.floor(roll() * pool.length))];
}

/** The states and moves the existing machine makes (anything may reach `dead`, `stagger` or `flee` by a blow). */
const FLOW: Record<StateName, readonly StateName[]> = {
  idle: ["chase", "flee", "return", "stagger", "dead"],
  chase: ["tell", "flee", "return", "stagger", "dead"],
  tell: ["active", "chase", "stagger", "dead", "flee"],
  active: ["recover", "chase", "stagger", "dead", "flee"],
  recover: ["chase", "stagger", "dead", "flee"],
  stagger: ["chase", "flee", "dead"],
  flee: ["chase", "idle", "stagger", "dead"],
  return: ["idle", "chase", "stagger", "dead", "flee"],
  dead: ["idle"],
};
export const canTransition = (from: StateName, to: StateName) => from === to || FLOW[from].includes(to);

export type Gate = { ok: boolean; reason: null | "state" | "target" | "cooldown" | "turn"; retry: number };
/** May this foe start an attack now? Only from `chase`, with a target, off cooldown, and when it is its turn. */
export function attackGate(c: { state: StateName; hasTarget: boolean; cd: number; busy: number; keeper: boolean; maxAttackers: number; roll: number }): Gate {
  if (c.state !== "chase") return { ok: false, reason: "state", retry: 0 };
  if (!c.hasTarget) return { ok: false, reason: "target", retry: 0 };
  if (c.cd > 0) return { ok: false, reason: "cooldown", retry: 0 };
  // casters keep away and are not part of the melee queue; others wait while the quota is taken
  if (!c.keeper && c.busy >= Math.max(1, c.maxAttackers)) return { ok: false, reason: "turn", retry: 0.35 + 0.5 * c.roll };
  return { ok: true, reason: null, retry: 0 };
}

export type Intent = "circle" | "back" | "close" | "hold";
/** What a waiting foe does with its feet. */
export function chaseIntent(c: { d: number; close: number; cd: number; waitT: number; strafe: boolean; circle: boolean; backoff: boolean }): Intent {
  if ((c.strafe || c.circle || c.waitT > 0) && c.d < 5.5 && c.cd > 0) return "circle";
  if (c.backoff && c.cd > 0 && c.d < c.close * 0.7) return "back";
  if (c.d > c.close) return "close";
  return "hold";
}

/** Whether to break off. Never mid-attack, never twice in a life, and only for kinds that allow it. */
export function retreatDecision(c: { state: StateName; hpFrac: number; profile: Profile; foesNear: number; alliesNear: number; used?: boolean }): "retreat" | "none" {
  if (c.used || c.state !== "chase") return "none";
  const p = c.profile;
  if (p.retreatAt > 0 && c.hpFrac < p.retreatAt) return "retreat";
  if (p.outnumbered && c.hpFrac < 0.7 && c.foesNear > c.alliesNear + 1) return "retreat";
  return "none";
}
export const retreatTime = (roll: number) => 1.3 + 1.2 * Math.min(1, Math.max(0, roll));

/** A push away from packmates that stand too close, magnitude 0 to 1 (so foes spread rather than stack). */
export function spacingPush(self: Pt, others: readonly (Pt & { r: number })[], selfR: number, personal: number): Pt {
  let px = 0, pz = 0;
  for (const o of others) {
    const dx = self.x - o.x, dz = self.z - o.z;
    const lim = selfR + o.r + personal;
    const d = Math.hypot(dx, dz);
    if (d >= lim) continue;
    const w = 1 - d / lim;
    if (d < 1e-4) { px += w; continue; }
    px += (dx / d) * w;
    pz += (dz / d) * w;
  }
  const m = Math.hypot(px, pz);
  return m > 1 ? { x: px / m, z: pz / m } : { x: px, z: pz };
}

/**
 * Which way to circle (the sign `Mob.strafeDir` uses): toward the side of the target with fewer
 * packmates, so a group fans out around the target (limited flanking). 0 when it is a tie.
 */
export function flankSide(self: Pt, target: Pt, allies: readonly Pt[]): -1 | 0 | 1 {
  const ang = (o: Pt) => Math.atan2(o.z - target.z, o.x - target.x);
  const a0 = ang(self);
  let pos = 0, neg = 0;
  for (const o of allies) {
    let d = ang(o) - a0;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    if (Math.abs(d) > Math.PI / 2) continue;
    if (d < 0) pos++; else if (d > 0) neg++;
  }
  // strafeDir +1 moves toward decreasing angle around the target (the `pos` side)
  return pos > neg ? -1 : neg > pos ? 1 : 0;
}

/** Keep the current target while it is a candidate and nobody is clearly nearer; else the nearest (null if none). */
export function pickTarget<T extends Pt>(current: T | null, candidates: readonly T[], self: Pt, margin = 3): T | null {
  const dist = (q: Pt) => Math.hypot(q.x - self.x, q.z - self.z);
  const cur = current && candidates.includes(current) ? current : null;
  let best = cur;
  let bd = cur ? dist(cur) - margin : Infinity;
  for (const q of candidates) {
    const d = dist(q);
    if (d < bd) { bd = d; best = q; }
  }
  return best;
}

// ------------------------------------------------------------------ AI-02: personalities

/** Is the target looking away from this foe? (`yaw` 0 faces +z, as everywhere in the game.) */
export function backTurned(target: Pt & { yaw: number }, self: Pt): boolean {
  const dx = self.x - target.x, dz = self.z - target.z;
  const d = Math.hypot(dx, dz);
  if (d < 1e-4) return false;
  return (dx * Math.sin(target.yaw) + dz * Math.cos(target.yaw)) / d < -0.25;
}

/**
 * How fast an attack cooldown runs. An opportunist behind its target comes in sooner (up to 2.5x);
 * it still has to wind up, so the tell and its ground mark are exactly as readable as ever.
 */
export const cooldownRate = (p: Profile, behind: boolean) => (behind ? 1 + 1.5 * Math.min(1, Math.max(0, p.opportunist)) : 1);

/** How close a target must come before an idle foe goes for it. An ambusher that has been struck, or roused, is past waiting. */
export const noticeRange = (p: Profile, aggro: number, sky?: { dark: number; foul: number }) => {
  const r = p.ambush > 0 ? Math.min(aggro, p.ambush) : aggro;
  return sky ? r * nightReach(p, sky.dark, sky.foul) : r;
};

/**
 * AI-03: night and weather under open sky. The dead see as well by night as by day, or better; people see less far
 * after dark. Rain, storm and fog shorten every foe's reach a little. Never below half of the daytime reach.
 */
export function nightReach(p: Profile, dark: number, foul: number): number {
  const d = Math.min(1, Math.max(0, dark));
  const f = Math.min(1, Math.max(0, foul));
  return Math.max(0.5, (1 + (p.night - 1) * d) * (1 - 0.2 * f));
}

/** The pause before a first attack: an ambusher springs at once. */
export const firstStrikeDelay = (p: Profile, roll: number) => (p.ambush > 0 ? 0.12 : Math.max(0.4 + 0.6 * roll, assessDelay(p, roll)));

/**
 * Which way a foe that has broken off runs (not normalised). Straight away from its target, unless
 * its kind regroups and it has friends in reach: then it bends toward them, never back through the target.
 */
export function retreatHeading(self: Pt, target: Pt, allies: readonly Pt[], regroup: boolean): Pt {
  let ax = self.x - target.x, az = self.z - target.z;
  const al = Math.hypot(ax, az) || 1;
  ax /= al;
  az /= al;
  if (!regroup || !allies.length) return { x: ax, z: az };
  let cx = 0, cz = 0;
  for (const o of allies) {
    cx += o.x;
    cz += o.z;
  }
  let gx = cx / allies.length - self.x, gz = cz / allies.length - self.z;
  const gl = Math.hypot(gx, gz);
  if (gl < 1.5) return { x: ax, z: az };
  gx /= gl;
  gz /= gl;
  // friends who stand beyond the target are no refuge
  if (gx * ax + gz * az < -0.2) return { x: ax, z: az };
  return { x: ax * 0.5 + gx, z: az * 0.5 + gz };
}

export type Morale = { kind: "none" } | { kind: "rout"; t: number } | { kind: "falter"; t: number };
/**
 * What a foe does when one of its own falls `d` metres away. Only followers of the fallen react,
 * once, and never in the middle of a blow (a told attack always finishes or is staggered out of).
 */
export function moraleOnDeath(c: { profile: Profile; fallen: string; d: number; state: StateName; used: boolean; roll: number }): Morale {
  if (c.used || c.d > 14 || !c.profile.follows.includes(c.fallen)) return { kind: "none" };
  if (c.state === "dead" || c.state === "tell" || c.state === "active" || c.state === "return") return { kind: "none" };
  return c.profile.morale === "falter" ? { kind: "falter", t: 1.2 + 0.6 * c.roll } : { kind: "rout", t: 2.4 + 1.4 * c.roll };
}

/** EN-02: half the width of a foe's view, either side of where it faces (65°). */
export const VIEW_HALF = (65 * Math.PI) / 180;

/**
 * EN-02: whether a foe notices a player `d` metres off, `bearing` radians from where it faces (0 ahead, π behind).
 * It hears all round, through walls too, out to a quarter of its reach for a silent player and the whole of it for a
 * loud one (`noise` 0 to 1, see playerNoise); it sees anyone inside its view cone out to its full reach, if nothing
 * stands between them (`clear`, asked only then, as it is the costly part).
 */
export function notices(reach: number, d: number, bearing: number, noise: number, clear?: () => boolean): boolean {
  if (d >= reach) return false;
  const n = Math.min(1, Math.max(0, noise));
  if (d < reach * (0.25 + 0.75 * n)) return true;
  return Math.abs(bearing) <= VIEW_HALF && (clear?.() ?? true);
}

/** EN-02: the noise a player makes, 0 (still) to 1: a walk is about half, a creep less; sprinting, riding and fighting are loud. */
export function playerNoise(p: { speed: number; walk: number; sprint: boolean; riding: boolean; fighting: boolean }): number {
  if (p.sprint || p.riding) return 1;
  if (p.fighting) return 0.9;
  return 0.05 + 0.45 * Math.min(1, Math.max(0, p.speed) / p.walk);
}

/** EN-02: a foe that has gone this long without seeing or hearing the one it chases gives up and goes home. */
export const SEARCH_T = 8;
/** EN-02: once roused, a foe keeps track of its target this many times further than it would first notice it. */
export const CHASE_REACH = 1.5;

/**
 * EN-02: the `i`th point of a beat of radius `r` about a post at hx, hz: four points round the ring, a quarter turn
 * apart, set at angle `phase` so neighbouring posts do not walk in step.
 */
export function patrolPoint(hx: number, hz: number, r: number, i: number, phase: number): [number, number] {
  const a = phase + ((((i % 4) + 4) % 4) * Math.PI) / 2;
  return [hx + Math.sin(a) * r, hz + Math.cos(a) * r];
}

/**
 * EN-02 ambush: a lurker's rise. Bubbles and a gurgle for RISE_TELL seconds while it is still under, then it surfaces over
 * RISE_UP seconds; only then may it move or strike (Gameplay design 13.5: a 1 s bubble tell before rising).
 */
export const RISE_TELL = 1;
export const RISE_UP = 0.35;
export const RISE_T = RISE_TELL + RISE_UP;
/** Fully under, waiting or bubbling: not drawn at all, so no hood or snout taller than its set height pokes out of the mud. */
export const lurkHidden = (under: boolean, riseLeft: number) => under && (riseLeft <= 0 || riseLeft > RISE_UP);
/** How far below its footing a lurker sits, given the seconds left of its rise (0 = risen, or never sunk when `under` is false). */
export function lurkDepth(under: boolean, riseLeft: number, height: number): number {
  const full = height + 0.15;
  if (!under) return 0;
  if (lurkHidden(under, riseLeft)) return full;
  return full * (riseLeft / RISE_UP);
}

/**
 * EN-02 over the network: what the client running a foe sends about its ambush. Nothing when it is not under, 0 while it
 * lies sunk, else the seconds of rise left (never rounded down to 0, which would say "sunk" again).
 */
export function lurkSnap(under: boolean, riseLeft: number): number | undefined {
  if (!under) return undefined;
  return riseLeft > 0 ? Math.max(0.01, Math.round(riseLeft * 100) / 100) : 0;
}

/** Reads it back; anything missing or odd (an older client) means it stands in the open. */
export function readLurkSnap(v: unknown): { under: boolean; rise: number } {
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return { under: false, rise: 0 };
  return { under: true, rise: Math.min(v, RISE_T) };
}

/**
 * EN-02: line-of-sight checks are shared out a frame at a time. Each frame (one `now`) gives `perFrame` checks; a foe that
 * finds none left keeps its last answer and asks again next frame, so a crowd never costs more than the budget.
 */
export const LOS_PER_FRAME = 12;
export function losBudget(perFrame = LOS_PER_FRAME) {
  let frame = NaN;
  let used = 0;
  return {
    take(now: number): boolean {
      if (now !== frame) {
        frame = now;
        used = 0;
      }
      if (used >= perFrame) return false;
      used++;
      return true;
    },
  };
}
