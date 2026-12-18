/**
 * WILDLIFE-01: a small state machine for the calm side of a wild animal's life.
 * Pure (no three.js, no game state): the foe that wears it (play/mobs.ts) hands in what it senses,
 * reads back where it wants to go, and keeps its existing combat states (chase, tell, active,
 * recover) for "hunt" and "attack". Deterministic for a given random source, so it is testable.
 */
import { PROFILES, type Profile, type Species } from "./species.ts";

export type WildState = "idle" | "graze" | "wander" | "alert" | "investigate" | "flee" | "hunt" | "attack" | "rest" | "stalk" | "feed";

/** Network order: snapshots send the index. Append only, never reorder. */
export const WILD_STATES: readonly WildState[] = ["idle", "graze", "wander", "alert", "investigate", "flee", "hunt", "attack", "rest", "stalk", "feed"];

export type Threat = {
  /** distance (m) */
  d: number;
  x: number;
  z: number;
  /** how fast it moves (m/s): sprinting is loud, standing still is near silent */
  speed: number;
  /** its health as a share of its most */
  hp: number;
};

export type Senses = {
  /** where this animal stands, and its home (spawn point or den) */
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  /** the nearest player it could notice, or null */
  threat: Threat | null;
  /** was struck since the last thought */
  struck: boolean;
  /** a herd-mate close by is running */
  kinFleeing: boolean;
  /** a packmate close by is fighting, and where */
  kinHunting: { x: number; z: number } | null;
  /** living kin within kin range, not counting itself */
  pack: number;
  /** its own health as a share of its most */
  hp: number;
  /** LIVING-01, prey: the nearest predator (a wolf) it could notice; feared like a player */
  predator?: Threat | null;
  /** LIVING-01, predators: the nearest living prey animal in sight */
  quarry?: { x: number; z: number; d: number } | null;
  /** LIVING-02: how dark it is, 0 (day) to 1 (night) */
  dark?: number;
  /** LIVING-02: how foul the weather is, 0 (fair) to 1 (storm) */
  foul?: number;
};

/** What a prey animal runs from: whichever of the player and the predator is nearer. */
export function danger(s: Senses): Threat | null {
  const a = s.threat;
  const b = s.predator ?? null;
  return !a ? b : !b ? a : b.d < a.d ? b : a;
}

/** How it wants to move this moment. */
/**
 * LIVING-02: how far an animal notices things under this sky. Prey see less far in the dark (a wolf does not),
 * and rain, storm and fog shorten every animal's sight: a hunter who waits for night or bad weather gets closer.
 */
export function sightIn(sight: number, hunter: boolean, dark = 0, foul = 0): number {
  return sight * (hunter ? 1 : 1 - 0.35 * dark) * (1 - 0.3 * foul);
}

/** LIVING-02: wolves grow hungry up to twice as fast at night, so most hunts happen after dark. */
export function hungerRate(dark = 0): number {
  return 1 + dark;
}

/** LIVING-02: the chance a calm prey animal beds down rather than feeds, and why. */
export function bedding(s: Senses): { p: number; why: string } | null {
  if ((s.foul ?? 0) > 0.5) return { p: 0.6, why: "sheltering" };
  if ((s.dark ?? 0) > 0.6) return { p: 0.45, why: "bedded down" };
  return null;
}

export type Move = "stay" | "goal" | "away";

export type Brain = {
  species: Species;
  state: WildState;
  /** seconds left in the current state */
  t: number;
  /** 0 = unaware of any player, 1 = sure one is there */
  aware: number;
  move: Move;
  /** share of its walking (or, running, its run) speed */
  pace: number;
  run: boolean;
  goalX: number;
  goalZ: number;
  /** rabbits: time left in the current hop or pause, and which it is */
  burst: number;
  hopping: boolean;
  /** rabbits: which way the next zig goes */
  zig: number;
  /** what changed the state last (for tests and debugging) */
  why: string;
  /** predators: seconds until it is hungry enough to go after prey */
  hunger: number;
  /** predators: set for one thought when it catches its quarry; the foe that wears the brain makes the kill */
  caught: boolean;
};

export type Rand = () => number;

const span = (r: Rand, [a, b]: [number, number]) => a + r() * (b - a);

export function makeBrain(species: Species, rand: Rand): Brain {
  const p = PROFILES[species];
  return {
    species, state: "graze", t: span(rand, p.graze) * (0.3 + rand() * 0.7), aware: 0, move: "stay", pace: 0, run: false,
    goalX: 0, goalZ: 0, burst: 0, hopping: false, zig: rand() < 0.5 ? 1 : -1, why: "born",
    hunger: p.hunger ? span(rand, p.hunger) * (0.2 + rand() * 0.6) : Infinity, caught: false,
  };
}

const CALM: ReadonlySet<WildState> = new Set<WildState>(["idle", "graze", "wander", "rest", "alert", "investigate", "feed"]);

/** Calm states: neither running nor fighting. Far-off calm animals may think less often. */
export function isCalm(s: WildState): boolean {
  return CALM.has(s) && s !== "investigate";
}

export function enter(b: Brain, state: WildState, t: number, why: string) {
  b.state = state;
  b.t = t;
  b.why = why;
}

/** Loud players are noticed sooner: a sprint is twice a walk, a creep a third of one. */
export function noise(speed: number): number {
  return speed > 5 ? 2 : speed > 1.2 ? 1 : 0.35;
}

/** Awareness rises while a player is in sight (faster when close and loud), and fades when not. */
export function sense(b: Brain, p: Profile, th: Threat | null, dt: number) {
  if (th && th.d < p.sight) {
    const close = 1 - th.d / p.sight;
    b.aware += p.wary * noise(th.speed) * (0.25 + close * 1.5) * dt;
  } else b.aware -= 0.25 * dt;
  b.aware = Math.max(0, Math.min(1, b.aware));
}

/** Predators: whether now is the moment to go for the player rather than watch them. */
export function apt(p: Profile, s: Senses): boolean {
  const th = s.threat;
  if (!th) return false;
  const territory = p.territory ?? 0;
  const inTerritory = Math.hypot(th.x - s.homeX, th.z - s.homeZ) < territory;
  // its ground, numbers, or a hurt player; or the player walked right up to it
  return inTerritory || s.pack >= 2 || th.hp < 0.4 || th.d < 4;
}

function calmNext(b: Brain, p: Profile, s: Senses, r: Rand) {
  const fromHome = Math.hypot(s.x - s.homeX, s.z - s.homeZ);
  const roll = r();
  const bed = b.species === "wolf" ? null : bedding(s);
  if (bed && fromHome <= p.roam * 1.5 && roll < bed.p) return enter(b, "rest", span(r, p.rest), bed.why);
  if (fromHome > p.roam * 1.5 || (b.state !== "wander" && roll < 0.45)) {
    // a few steps somewhere near home (back towards it when strayed)
    const a = r() * Math.PI * 2;
    const rr = r() * p.roam;
    b.goalX = s.homeX + Math.cos(a) * rr;
    b.goalZ = s.homeZ + Math.sin(a) * rr;
    enter(b, "wander", span(r, p.wander), "stroll");
  } else if (roll < 0.8 && b.species !== "wolf") enter(b, "graze", span(r, p.graze), "hungry");
  else if (roll < 0.9) enter(b, "idle", span(r, p.idle), "pause");
  else enter(b, "rest", span(r, p.rest), "tired");
}

/**
 * One thought: reads the senses, maybe changes state, and sets where it wants to go.
 * `hunt` and `attack` belong to the foe's combat code once entered; `fight` and `settle` hand them back and forth.
 */
export function think(b: Brain, s: Senses, dt: number, r: Rand): Brain {
  const p = PROFILES[b.species];
  sense(b, p, b.species === "wolf" ? s.threat : danger(s), dt);
  b.t -= dt;
  b.hunger -= dt * hungerRate(s.dark);
  b.caught = false;
  if (b.state === "hunt" || b.state === "attack") return steer(b, p, s, dt);
  const was = b.state;
  if (b.species === "wolf") wolf(b, p, s, r);
  else prey(b, p, s, r);
  // a flight with nobody in sight (the herd bolted) heads off somewhere away from home
  if (b.state === "flee" && was !== "flee" && !(b.species === "wolf" ? s.threat : danger(s))) {
    const a = r() * Math.PI * 2;
    b.goalX = s.x + Math.cos(a) * 20;
    b.goalZ = s.z + Math.sin(a) * 20;
  }
  return steer(b, p, s, dt, r);
}

function prey(b: Brain, p: Profile, s: Senses, r: Rand) {
  const th = danger(s);
  const moving = !!th && th.speed > 1.2;
  if (b.state !== "flee") {
    // a wolf coming on at a run is never mistaken for anything else
    if (s.predator && s.predator.speed > 3 && s.predator.d < p.flee) return enter(b, "flee", span(r, p.run) + 1, "hunted");
    if (s.struck) return enter(b, "flee", span(r, p.run) + 2, "struck");
    if (s.kinFleeing) return enter(b, "flee", span(r, p.run), "herd");
    if (th && th.d < p.panic && moving) return enter(b, "flee", span(r, p.run), "startled");
    if (th && b.aware >= 1 && th.d < p.flee) return enter(b, "flee", span(r, p.run), "spotted");
  }
  switch (b.state) {
    case "flee":
      if (b.t <= 0) {
        if (th && th.d < p.safe && b.aware > 0.2) b.t = span(r, p.run) * 0.6;
        // deer turn to look back from a safe distance; rabbits lie flat in cover (rest)
        else if (b.species === "deer") enter(b, "alert", span(r, p.alert), "safe");
        else enter(b, "rest", span(r, p.rest), "hiding");
      }
      return;
    case "alert":
      if (b.aware < 0.12) calmNext(b, p, s, r);
      else if (b.t <= 0) {
        if (th && b.aware >= 0.75 && th.d < p.flee) enter(b, "flee", span(r, p.run), "uneasy");
        else enter(b, "graze", span(r, p.graze) * 0.5, "wary");
      }
      return;
    default:
      // head up again while it keeps an eye on someone it already knows is there ("watching" is silent)
      if (th && b.aware >= 0.35) return enter(b, "alert", span(r, p.alert), b.why === "wary" ? "watching" : "noticed");
      if (b.t <= 0) calmNext(b, p, s, r);
  }
}

function wolf(b: Brain, p: Profile, s: Senses, r: Rand) {
  const th = s.threat;
  if (s.struck) return enter(b, "hunt", 0, "struck");
  if (b.state === "flee") {
    if (b.t <= 0) enter(b, "rest", span(r, p.rest) * 0.5, "licking wounds");
    return;
  }
  if (th && s.kinHunting && b.aware > 0.2) return enter(b, "hunt", 0, "pack");
  switch (b.state) {
    case "stalk": {
      const q = s.quarry;
      // a player matters more than a meal
      if (th && b.aware >= 0.35) return enter(b, "alert", span(r, p.alert), "noticed");
      if (!q || b.t <= 0 || Math.hypot(s.x - s.homeX, s.z - s.homeZ) > p.safe) {
        b.hunger = span(r, p.hunger ?? [60, 120]) * 0.35;
        return calmNext(b, p, s, r);
      }
      b.goalX = q.x;
      b.goalZ = q.z;
      if (q.d < CATCH) {
        b.caught = true;
        b.hunger = span(r, p.hunger ?? [60, 120]);
        enter(b, "feed", span(r, p.feed ?? [10, 16]), "caught");
      }
      return;
    }
    case "feed":
      // it will not be driven off its kill by someone merely passing, but it will fight for it
      if (th && b.aware >= 0.35 && th.d < GUARD) return enter(b, "hunt", 0, "guarding its kill");
      if (b.t <= 0) calmNext(b, p, s, r);
      return;
    case "alert":
      if (b.aware < 0.12) calmNext(b, p, s, r);
      else if (b.t <= 0 && th) enter(b, apt(p, s) ? "hunt" : "investigate", apt(p, s) ? 0 : 6 + r() * 6, apt(p, s) ? "apt" : "wary");
      return;
    case "investigate":
      // never shadowed far from its own ground
      if (Math.hypot(s.x - s.homeX, s.z - s.homeZ) > p.safe) return calmNext(b, p, s, r);
      if (th && b.aware >= 0.35 && apt(p, s)) return enter(b, "hunt", 0, "apt");
      if (th && b.aware >= 0.35) {
        // shadow it at a distance while it stays in sight
        if (b.t <= 0) b.t = 3;
        return;
      }
      if (b.t <= 0) calmNext(b, p, s, r);
      return;
    default:
      if (th && b.aware >= 0.35) return enter(b, "alert", span(r, p.alert), "noticed");
      if (!th && s.kinHunting) {
        b.goalX = s.kinHunting.x;
        b.goalZ = s.kinHunting.z;
        return enter(b, "investigate", 8, "a packmate's fight");
      }
      if (!th && b.hunger <= 0 && s.quarry && s.hp > 0.5 && b.state !== "rest") {
        b.goalX = s.quarry.x;
        b.goalZ = s.quarry.z;
        return enter(b, "stalk", STALK, "hungry");
      }
      if (b.t <= 0) calmNext(b, p, s, r);
  }
}

/** A wolf makes its kill inside this range (m), gives a stalk up after STALK seconds, and guards a kill out to GUARD. */
export const CATCH = 1.7;
export const STALK = 14;
export const GUARD = 11;
/** It creeps until this close, then breaks into a run. */
export const RUSH = 13;

/** Sets where it wants to go for the state it is in. */
function steer(b: Brain, p: Profile, s: Senses, dt: number, r?: Rand): Brain {
  const th = b.species === "wolf" ? s.threat : danger(s);
  b.move = "stay";
  b.pace = 0;
  b.run = false;
  switch (b.state) {
    case "wander":
      if (Math.hypot(b.goalX - s.x, b.goalZ - s.z) > 0.6) {
        b.move = "goal";
        b.pace = p.walk;
      }
      break;
    case "stalk": {
      const d = s.quarry ? s.quarry.d : Math.hypot(b.goalX - s.x, b.goalZ - s.z);
      b.move = "goal";
      b.run = d < RUSH;
      b.pace = b.run ? 1 : 0.6;
      break;
    }
    case "investigate":
      if (th && b.aware >= 0.35 && p.shadow) {
        // keep about `shadow` metres off, circling round
        const k = th.d < p.shadow - 2 ? -1 : th.d > p.shadow + 3 ? 1 : 0;
        const ax = (th.x - s.x) / (th.d || 1);
        const az = (th.z - s.z) / (th.d || 1);
        b.goalX = s.x + ax * k * 4 - az * 3;
        b.goalZ = s.z + az * k * 4 + ax * 3;
        b.move = "goal";
        b.pace = 0.75;
      } else if (Math.hypot(b.goalX - s.x, b.goalZ - s.z) > 1.5) {
        b.move = "goal";
        b.pace = 0.9;
      }
      break;
    case "flee":
      b.move = th ? "away" : "goal";
      b.run = true;
      b.pace = 1;
      if (p.bursts) {
        // rabbits: dash, freeze, dash, each dash jinking the other way
        b.burst -= dt;
        if (b.burst <= 0) {
          b.hopping = !b.hopping;
          b.burst = b.hopping ? p.bursts[0] : p.bursts[1];
          if (b.hopping) b.zig = -b.zig * (r && r() < 0.25 ? -1 : 1);
        }
        if (!b.hopping) {
          b.move = "stay";
          b.pace = 0;
        }
      }
      break;
  }
  return b;
}

/** The foe's combat code took over (it chases or swings) or handed back (it gave up, went home). */
export function fight(b: Brain, swinging: boolean) {
  enter(b, swinging ? "attack" : "hunt", 0, swinging ? "swing" : "chase");
}

export function settle(b: Brain, why = "home") {
  b.aware = Math.min(b.aware, 0.3);
  enter(b, "wander", 2, why);
}

/** The foe broke and ran (a wolf badly hurt, a deer struck by the combat code). */
export function bolt(b: Brain, t: number, why = "hurt") {
  enter(b, "flee", t, why);
}

/** The wild fields a foe snapshot carries: its state's index, and 1 while its carcass can still be dressed. */
export function wildSnap(b: Brain, carcass: boolean): [ws: number, lc: number] {
  return [WILD_STATES.indexOf(b.state), carcass ? 1 : 0];
}

/** Reads them back; anything unknown (an older or newer client) is ignored. */
export function readWildSnap(ws: unknown, lc: unknown): { state: WildState | null; stripped: boolean } {
  const state = typeof ws === "number" && Number.isInteger(ws) ? WILD_STATES[ws] ?? null : null;
  return { state, stripped: lc === 0 };
}
