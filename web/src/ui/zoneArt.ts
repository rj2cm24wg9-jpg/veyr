import type { ZoneId } from "../game/data/zones.ts";

/**
 * Which /art/zone-<id>.webp panel a zone shows. The mine and Burger Land
 * have no painting of their own, so they borrow the Keep's and Hearthfen's;
 * keyed by ZoneId so a new zone must choose its art instead of 404ing.
 */
const ART: Record<ZoneId, string> = {
  over: "over",
  castle: "castle",
  kingdom: "kingdom",
  hunt: "hunt",
  kennel: "kennel",
  mire: "mire",
  keep: "keep",
  waste: "waste",
  citadel: "citadel",
  mine: "keep",
  burger: "over",
};

export function zoneArt(zone: ZoneId): string {
  return ART[zone];
}

/** The panel-art path for a zone; the one place the template lives. */
export function zoneArtUrl(zone: ZoneId): string {
  return `/art/zone-${ART[zone]}.webp`;
}
