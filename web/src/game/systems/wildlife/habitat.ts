/**
 * WILDLIFE-01: where wild animals may stand, how many a land holds, and when a new one may appear.
 * Pure: the game hands in its ground (height, water, walls, buildings) as functions.
 */
import { HABITATS, SERVER_CLAIM_SECONDS, WILD_LIMITS, isWild, type Species, type WildLimits } from "./species.ts";

export type Ground = {
  /** the land is a dungeon, a cave or a hall: nothing wild lives there */
  indoor: boolean;
  groundAt: (x: number, z: number) => number;
  /** water, cliffs, the edge of the land */
  blocked: (x: number, z: number) => boolean;
  /** inside something solid (a building, a wall, a rock): true when the colliders would move a body of radius r */
  solid: (x: number, z: number, r: number) => boolean;
  /** under a roof or below ground in an outdoor land (a village, a cellar, a castle's halls) */
  sheltered?: (x: number, z: number) => boolean;
};

/** Steeper than this (rise over two metres) is a cliff, not a meadow. */
const STEEP = 1.6;

/** Whether a wild animal of radius r may stand at x, z. */
export function fits(g: Ground, x: number, z: number, r: number): boolean {
  if (g.indoor) return false;
  const y = g.groundAt(x, z);
  if (!Number.isFinite(y)) return false;
  if (g.blocked(x, z) || g.solid(x, z, r) || g.sheltered?.(x, z)) return false;
  const dx = g.groundAt(x + 1, z) - g.groundAt(x - 1, z);
  const dz = g.groundAt(x, z + 1) - g.groundAt(x, z - 1);
  return Math.abs(dx) < STEEP && Math.abs(dz) < STEEP;
}

/**
 * A place near (x0, z0) where a new animal may stand: the spawn point itself when it fits, else a
 * few tries scattered round it. Null when none fits (the animal waits for its next chance).
 */
export function place(species: Species, x0: number, z0: number, g: Ground, r: number, rand: () => number, first = true, tries = 12): { x: number; z: number } | null {
  if (g.indoor) return null;
  if (first && fits(g, x0, z0, r)) return { x: x0, z: z0 };
  const s = HABITATS[species].scatter;
  for (let i = 0; i < tries; i++) {
    const a = rand() * Math.PI * 2;
    const d = s * (0.3 + 0.7 * Math.sqrt(rand())) * (1 + i / tries);
    const x = x0 + Math.cos(a) * d;
    const z = z0 + Math.sin(a) * d;
    if (fits(g, x, z, r)) return { x, z };
  }
  return null;
}

/** Population: which wild spawns a land holds, by key, in the order the data lists them. */
export function admit(spawns: readonly (readonly [key: string, kind: string, x: number, z: number, zone: string])[], lim: WildLimits = WILD_LIMITS): Set<string> {
  const n = new Map<string, number>();
  const out = new Set<string>();
  for (const [key, kind, , , zone] of spawns) {
    if (!isWild(kind)) {
      out.add(key);
      continue;
    }
    const h = HABITATS[kind];
    if (!h.zones.includes(zone)) continue;
    const cap = Math.max(1, Math.floor(h.cap * lim.population));
    const k = zone + ":" + kind;
    const have = n.get(k) ?? 0;
    if (have >= cap) continue;
    n.set(k, have + 1);
    out.add(key);
  }
  return out;
}

/** Seconds from a carcass being dressed (or spoiling) until its land breeds a new one. */
export function respawnDelay(species: Species): number {
  return Math.max(SERVER_CLAIM_SECONDS, HABITATS[species].respawn);
}

/** A new animal appears only where nobody in its land stands close enough to see it pop in. */
export function unseen(species: Species, at: { x: number; z: number; zone: string }, players: readonly { x: number; z: number; zone: string }[]): boolean {
  const r = HABITATS[species].unseen;
  return players.every((q) => q.zone !== at.zone || Math.hypot(q.x - at.x, q.z - at.z) > r);
}
