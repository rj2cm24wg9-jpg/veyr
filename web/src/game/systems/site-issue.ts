/** Where nothing may be built. Kept apart from build-site.ts: the tables of protected places are big, and only wanted once the world is up. */
import { distToPolyline } from "../engine/noise.ts";
import { PROTECTED_ANCHORS } from "../world/protectedAnchors.ts";
import { protectedVolumeIds } from "../world/protectedVolumes.ts";
import { PLOT, piecePoint, pointInPlot, type Piece } from "./homestead.ts";

type Ground = (x: number, z: number) => number;

/** Centreline and width of each road, for telling the road itself from its graded shoulder. */
const roads = new Map(PROTECTED_ANCHORS.flatMap((a) => (a.kind === "route" ? [[a.id, a] as const] : [])));

/**
 * B01: castles, quest sites, arenas and roads stay clear of player building. The digging mask also
 * covers a road's graded shoulder (7 m), which matters for terrain and not for a wall, so a road
 * only refuses a piece that would stand on it. The old homestead plot was always buildable and stays so.
 * Applies to new placements only: a piece already standing is never removed or locked by this.
 */
export function siteIssue(piece: Piece, ground: Ground): string | null {
  const { x, z } = piecePoint(piece);
  if (pointInPlot(x, z)) return null;
  const y = ground(x, z);
  const ids = protectedVolumeIds("over", { min: [x - 0.95, y - 0.2, z - 0.95], max: [x + 0.95, y + PLOT.height, z + 0.95] }, ground)
    .filter((id) => {
      const road = roads.get(id);
      return !road || distToPolyline(x, z, road.points as [number, number][]) < road.halfWidth + 1;
    });
  if (!ids.length) return null;
  return ids.every((id) => id.startsWith("route:") || id.includes("road")) ? "Keep the road clear." : "This place is protected.";
}
