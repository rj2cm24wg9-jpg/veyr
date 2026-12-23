import { BOSSES } from "../data/bosses.ts";
import { QUESTS } from "../data/quests.ts";
import { PORTALS, SHRINES } from "../data/zones.ts";
import { distToPolyline } from "../engine/noise.ts";
import { BLOCK_DEPTH, BLOCK_WIDTH, intersects, MAX_LAYERS, type ProtectedVolumeCheck, type Volume } from "./excavation.ts";
import { BELL, CASTLE_DOOR, PATH_CAMP, PATH_EAST, PATH_MAIN, PATH_SHRINE, SPAWN } from "./layout.ts";

export const STARTER_PATCH = { minX: -76, maxX: -60, minZ: 12, maxZ: 28 };
export const STARTER_EXIT = { x: -73, z: 21 };
const RETURN_ROUTE = [[-61, 12], [-61, 28]] as const;
const FOUNDATION = MAX_LAYERS * BLOCK_DEPTH;

const sites = [
  { ...BELL, r: 3 },
  { ...CASTLE_DOOR, r: 2 },
  { ...SPAWN, r: 2 },
  ...SHRINES.filter(s => s.zone === "over").map(s => ({ ...s, r: 2 })),
  ...Object.values(BOSSES).filter(b => b.zone === "over"),
  ...QUESTS.flatMap(q => q.steps.flatMap(s => s.k === "reach" && s.zone === "over" && s.x !== undefined && s.z !== undefined
    ? [{ x: s.x, z: s.z, r: s.r ?? 10 }] : [])),
  ...PORTALS.flatMap(p => [
    ...(p.from === "over" ? [{ x: p.x, z: p.z, r: p.r }] : []),
    ...(p.to === "over" ? [{ x: p.tx, z: p.tz, r: 2 }] : []),
  ]),
  { ...STARTER_EXIT, r: 0.45 },
];
const routes = [
  { path: PATH_MAIN, width: 3.4 }, { path: PATH_EAST, width: 3.4 },
  { path: PATH_CAMP, width: 2.8 }, { path: PATH_SHRINE, width: 2.8 },
  { path: RETURN_ROUTE, width: 0.2 },
];

export function starterProtection(height: (x: number, z: number) => number, patch = STARTER_PATCH): ProtectedVolumeCheck {
  const volumes: Volume[] = [];
  const pad = BLOCK_WIDTH / 2;
  for (let x = patch.minX; x < patch.maxX; x += BLOCK_WIDTH) {
    for (let z = patch.minZ; z < patch.maxZ; z += BLOCK_WIDTH) {
      if (!sites.some(s => Math.hypot(s.x - Math.max(x, Math.min(x + BLOCK_WIDTH, s.x)),
        s.z - Math.max(z, Math.min(z + BLOCK_WIDTH, s.z))) <= s.r) &&
        !routes.some(r => distToPolyline(x + pad, z + pad, r.path) <= r.width + Math.SQRT2 * pad)) continue;
      const heights = [height(x, z), height(x + BLOCK_WIDTH, z), height(x, z + BLOCK_WIDTH), height(x + BLOCK_WIDTH, z + BLOCK_WIDTH)];
      volumes.push({ min: [x, Math.min(...heights) - FOUNDATION, z], max: [x + BLOCK_WIDTH, Math.max(...heights), z + BLOCK_WIDTH] });
    }
  }
  return (block: Volume) => volumes.some(v => block.min[0] < v.max[0] && block.max[0] > v.min[0] &&
    block.min[2] < v.max[2] && block.max[2] > v.min[2] && intersects(block, v));
}
