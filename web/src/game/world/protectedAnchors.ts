import { BOSSES } from "../data/bosses.ts";
import type { ZoneId } from "../data/zones.ts";

export type AnchorPoint = Readonly<{ zone: ZoneId; x: number; z: number }>;
export type ArenaAnchor = AnchorPoint & Readonly<{ id: string; kind: "boss-arena"; radius: number }>;

// Zone-local encounter footprints for the survey, not a terrain edit mask.
export const BOSS_ARENA_ANCHORS: readonly ArenaAnchor[] = Object.values(BOSSES).map(
  ({ id, zone, x, z, r }) => ({ id: `boss:${id}`, kind: "boss-arena", zone, x, z, radius: r }),
);

export function bossArenaAnchorsAt({ zone, x, z }: AnchorPoint): ArenaAnchor[] {
  return BOSS_ARENA_ANCHORS.filter((anchor) =>
    zone === anchor.zone && Math.hypot(x - anchor.x, z - anchor.z) <= anchor.radius,
  );
}
