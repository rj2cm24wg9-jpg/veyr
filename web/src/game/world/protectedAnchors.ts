import { BOSSES } from "../data/bosses.ts";
import { QUESTS } from "../data/quests.ts";
import { PORTALS, SHRINES, toLocal, type ZoneId } from "../data/zones.ts";
import { distToPolyline } from "../engine/noise.ts";
import { BELL, CASTLE_DOOR, DUN, PATH_CAMP, PATH_EAST, PATH_MAIN, PATH_SHRINE, SPAWN } from "./layout.ts";

export type AnchorPoint = Readonly<{ zone: ZoneId; x: number; z: number }>;
export type ArenaAnchor = AnchorPoint & Readonly<{ id: string; kind: "boss-arena"; radius: number }>;
type SiteAnchor = AnchorPoint & Readonly<{ id: string; kind: "settlement" | "castle" | "spawn" | "portal-arrival" }>;
type TriggerAnchor = AnchorPoint & Readonly<{ id: string; kind: "quest-site" | "portal-entrance"; radius: number }>;
type RouteAnchor = Readonly<{
  id: string; kind: "route"; zone: ZoneId;
  points: readonly (readonly [number, number])[]; halfWidth: number;
}>;
export type ProtectedAnchor = ArenaAnchor | SiteAnchor | TriggerAnchor | RouteAnchor;

// Zone-local survey geometry, not a terrain edit mask.
export const BOSS_ARENA_ANCHORS: readonly ArenaAnchor[] = Object.values(BOSSES).map(
  ({ id, zone, x, z, r }) => ({ id: `boss:${id}`, kind: "boss-arena", zone, x, z, radius: r }),
);

export const SITE_ANCHORS: readonly SiteAnchor[] = [
  { id: "settlement:hearthfen", kind: "settlement", zone: "over", ...BELL },
  ...SHRINES.filter(({ id }) => ["harrenvale", "lodge", "drear", "caldus"].includes(id)).map(({ id, zone, x, z }): SiteAnchor =>
    ({ id: `settlement:${id}`, kind: "settlement", zone, x, z })),
  { id: "castle:cookie:door", kind: "castle", zone: "over", ...CASTLE_DOOR },
  { id: "castle:cookie:interior", kind: "castle", zone: "castle", ...toLocal("castle", DUN.entry.x, DUN.entry.z) },
  { id: "spawn:new-character", kind: "spawn", zone: "over", x: SPAWN.x, z: SPAWN.z },
  ...SHRINES.map(({ id, zone, x, z }): SiteAnchor => ({ id: `spawn:shrine:${id}`, kind: "spawn", zone, x, z })),
];

export const QUEST_SITE_ANCHORS: readonly TriggerAnchor[] = QUESTS.flatMap(({ id, steps }) =>
  steps.flatMap(({ k, zone, x, z, r }, index): TriggerAnchor[] =>
    k === "reach" && zone !== undefined && x !== undefined && z !== undefined
      ? [{ id: `quest:${id}:${index}`, kind: "quest-site", zone, x, z, radius: r ?? 10 }]
      : []));

export const PORTAL_ANCHORS: readonly (TriggerAnchor | SiteAnchor)[] = PORTALS.flatMap(
  ({ id, from, x, z, r, to, tx, tz }): (TriggerAnchor | SiteAnchor)[] => [
    {
      id: id === "over_burger" ? "portal:burger-land:entrance" : `portal:${id}:entrance`,
      kind: "portal-entrance", zone: from, x, z, radius: r,
    },
    { id: `portal:${id}:arrival`, kind: "portal-arrival", zone: to, x: tx, z: tz },
  ]);

export const ROUTE_ANCHORS: readonly RouteAnchor[] = [
  { id: "route:hearthfen-castle", kind: "route", zone: "over", points: PATH_MAIN, halfWidth: 3.4 },
  { id: "route:hearthfen-kingsbridge", kind: "route", zone: "over", points: PATH_EAST, halfWidth: 3.4 },
  { id: "route:forest-camp", kind: "route", zone: "over", points: PATH_CAMP, halfWidth: 2.8 },
  { id: "route:forest-shrine", kind: "route", zone: "over", points: PATH_SHRINE, halfWidth: 2.8 },
];

export const PROTECTED_ANCHORS: readonly ProtectedAnchor[] = [
  ...BOSS_ARENA_ANCHORS, ...SITE_ANCHORS, ...QUEST_SITE_ANCHORS, ...PORTAL_ANCHORS, ...ROUTE_ANCHORS,
];

function contains(anchor: ProtectedAnchor, { zone, x, z }: AnchorPoint): boolean {
  if (zone !== anchor.zone) return false;
  if (anchor.kind === "route") return distToPolyline(x, z, anchor.points) <= anchor.halfWidth;
  if ("radius" in anchor) return Math.hypot(x - anchor.x, z - anchor.z) <= anchor.radius;
  return x === anchor.x && z === anchor.z;
}

export function protectedAnchorsAt(point: AnchorPoint): ProtectedAnchor[] {
  return PROTECTED_ANCHORS.filter((anchor) => contains(anchor, point));
}

export function bossArenaAnchorsAt(point: AnchorPoint): ArenaAnchor[] {
  return BOSS_ARENA_ANCHORS.filter((anchor) => contains(anchor, point));
}
