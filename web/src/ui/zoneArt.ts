import type { LandId, ZoneId } from "../game/data/zones.ts";
import { isCave } from "../game/data/caves.ts";

/**
 * Which /art/zone-<id>.webp panel a zone shows. The mine and Burger Land
 * have no painting of their own, so they borrow the Keep's and Hearthfen's;
 * keyed by LandId so a new land must choose its art instead of 404ing.
 * Every cave borrows the Keep's dark stone, as the mine does.
 */
const ART: Record<LandId, string> = {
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
  return isCave(zone) ? ART.mine : ART[zone];
}

/** The panel-art path for a zone; the one place the template lives. */
export function zoneArtUrl(zone: ZoneId): string {
  return `/art/zone-${zoneArt(zone)}.webp`;
}
