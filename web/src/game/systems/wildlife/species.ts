/**
 * WILDLIFE-01: how each wild species senses, moves, breeds and is dressed.
 * Pure data, shared by the brain (brain.ts), the spawner (habitat.ts) and the foe that wears it
 * (play/mobs.ts). Wild animals are Mobs: they fight, take hits and sync through the existing
 * foe pipeline; this file only describes the calm side of their lives.
 */

export type Species = "deer" | "rabbit" | "wolf";

export const SPECIES: readonly Species[] = ["deer", "rabbit", "wolf"];

export function isWild(kind: string): kind is Species {
  return (SPECIES as readonly string[]).includes(kind);
}

export type Profile = {
  /** how far it notices a player at all (m) */
  sight: number;
  /** awareness gained per second at point-blank range, by a walking player (0..1 scale; 1 = sure) */
  wary: number;
  /** closer than this a moving player sends it running at once (prey) */
  panic: number;
  /** a sure, nearby player closer than this sends it running (prey) */
  flee: number;
  /** a fleeing animal stops once the threat is this far */
  safe: number;
  /** how far it strays from home when calm */
  roam: number;
  /** herd/pack: kin this close share alarm */
  kin: number;
  /** walking speed as a share of the foe's walk speed */
  walk: number;
  /** calm-state durations, seconds [min, max] */
  graze: [number, number];
  wander: [number, number];
  idle: [number, number];
  rest: [number, number];
  /** how long it holds an alert stare before deciding (s) */
  alert: [number, number];
  /** prey: how long a flight lasts at least (s) */
  run: [number, number];
  /** rabbits: flights come in short bursts with a pause between [burst, pause] (s) */
  bursts?: [number, number];
  /** predators: how far its claimed ground reaches from its den (m) */
  territory?: number;
  /** predators: a lone animal shadows a threat at about this range instead of closing in */
  shadow?: number;
  /** predators (LIVING-01): seconds between going after prey [min, max], and how long it feeds on a kill */
  hunger?: [number, number];
  feed?: [number, number];
};

/** Behaviour tuning. Sight and speeds are in metres and the foe's own speed units. */
export const PROFILES: Record<Species, Profile> = {
  deer: {
    sight: 26, wary: 0.55, panic: 7, flee: 14, safe: 34, roam: 9, kin: 14, walk: 0.7,
    graze: [6, 14], wander: [3, 6], idle: [2, 5], rest: [14, 26], alert: [2.2, 3.6], run: [4, 7],
  },
  rabbit: {
    sight: 14, wary: 0.8, panic: 4, flee: 7, safe: 18, roam: 5, kin: 8, walk: 0.9,
    graze: [3, 8], wander: [0.5, 1.2], idle: [1, 3], rest: [5, 10], alert: [1.5, 4], run: [2.5, 4], bursts: [0.55, 0.35],
  },
  wolf: {
    sight: 30, wary: 0.7, panic: 0, flee: 0, safe: 40, roam: 7, kin: 16, walk: 0.8,
    graze: [4, 8], wander: [4, 8], idle: [3, 6], rest: [16, 30], alert: [1.4, 2.4], run: [3, 4],
    territory: 20, shadow: 13, hunger: [150, 300], feed: [14, 22],
  },
};

/** What a carcass gives up, and how long it keeps. */
export type HarvestDef = {
  /** seconds a carcass lies before it spoils (and its hunter's claim is settled for them) */
  keeps: number;
  /** words for the prompt */
  verb: string;
};

export const HARVEST: Record<Species, HarvestDef> = {
  deer: { keeps: 120, verb: "Dress the deer" },
  rabbit: { keeps: 90, verb: "Skin the rabbit" },
  wolf: { keeps: 120, verb: "Skin the wolf" },
};

/**
 * Where each species lives, how many a land holds and how soon it breeds back.
 * `respawn` is never below the server's 150 s claim window (vm_loot): a beast back sooner
 * could be killed while its last carcass still counts as claimed, and pay nothing.
 */
export type Habitat = {
  /** outdoor lands it may live in */
  zones: string[];
  /** most alive at once per land */
  cap: number;
  /** seconds from a carcass being dressed (or spoiling) to a new animal */
  respawn: number;
  /** nobody may stand closer than this when one appears */
  unseen: number;
  /** how far from its spawn point a new animal may be placed */
  scatter: number;
};

export const SERVER_CLAIM_SECONDS = 150;

export const HABITATS: Record<Species, Habitat> = {
  deer: { zones: ["over", "kingdom", "hunt"], cap: 6, respawn: 180, unseen: 45, scatter: 6 },
  rabbit: { zones: ["over", "kingdom", "hunt"], cap: 8, respawn: 150, unseen: 35, scatter: 4 },
  wolf: { zones: ["over"], cap: 8, respawn: 210, unseen: 50, scatter: 4 },
};

/**
 * Performance limits for wildlife. Calm animals far from every player think and animate less
 * often; anything chasing, fleeing or fighting always runs every frame.
 */
export type WildLimits = {
  /** full-rate updates inside this range of the nearest player (m) */
  near: number;
  /** beyond `near`: one update per `mid` seconds, out to `far` */
  far: number;
  mid: number;
  /** beyond `far`: one update per `distant` seconds */
  distant: number;
  /** how often a calm brain re-reads its senses (s) */
  think: number;
  /** a share of each species' cap (lower on weak devices); 1 = the full cap */
  population: number;
};

export const WILD_LIMITS: WildLimits = { near: 45, far: 80, mid: 0.1, distant: 0.25, think: 0.2, population: 1 };

/** Seconds between updates for a wild animal this far from the nearest player. 0 = every frame. */
export function cadence(dist: number, calm: boolean, lim: WildLimits = WILD_LIMITS): number {
  if (!calm || dist <= lim.near) return 0;
  return dist <= lim.far ? lim.mid : lim.distant;
}
