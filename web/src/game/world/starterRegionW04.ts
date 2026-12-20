import { MINE_ENTRANCE } from "../data/mining.ts";
import { PORTALS, ZONES } from "../data/zones.ts";
import { smoothPath } from "../engine/noise.ts";
import { PLOT } from "../systems/homestead.ts";
import { BELL, BRIDGE, CASTLE_DOOR, CLEARINGS, GATE, PATH_EAST, PATH_MAIN, SPAWN } from "./layout.ts";

export type StarterZone = "over" | "kingdom";
type Point = readonly [x: number, z: number];
export type ProtectedRoute = { id: string; zone: StarterZone; points: readonly Point[]; clearance: number };
export type StarterAnchor = { id: string; zone: StarterZone; x: number; z: number; route: string; clearance: number };
export type RouteObstacle = { id: string; zone: StarterZone; x: number; z: number; radius: number };

export const STARTER_REGION_BOUNDS = { over: ZONES.over.bounds, kingdom: ZONES.kingdom.bounds };
export const HARRENVALE_WALL_RADIUS = 44.6;

export const KINGDOM_W04_ROADS = {
  kingsroad: smoothPath([[-205, 0], [-160, 0.5], [-138, 2], [-112, -1.5], [-84, 1], [-62, -0.5], [-44, 0]]),
  north: smoothPath([[0, 42], [2.5, 54], [11, 70], [24, 89], [36, 111], [49, 137], [59, 158], [63, 176], [66, 210]]),
  south: smoothPath([[0, -42], [0.6, -62], [-1.8, -86], [1.2, -108], [0, -124]]),
  quarry: smoothPath([[4, 58], [28, 61], [56, 55], [82, 47], [104, 42], [116, 41]]),
};

function insideBounds(x: number, z: number, zone: StarterZone): boolean {
  const b = STARTER_REGION_BOUNDS[zone];
  return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

const within = (pts: readonly Point[], zone: StarterZone) => pts.filter(([x, z]) => insideBounds(x, z, zone));
const center = ({ x, z }: { x: number; z: number }): Point => [x, z];
const bell = { x: BELL.x - 6.5, z: BELL.z };
const workshop = { x: -6.2, z: 9.5 };
const homestead = { x: PLOT.x + PLOT.cells * PLOT.step / 2, z: PLOT.z + PLOT.cells * PLOT.step / 2 };
const wolf = CLEARINGS.find((c) => c.name === "wolf")!;

// Proposal for W01 review. Coordinates are zone-local; edge road corridors may extend beyond the playable bounds.
export const PROTECTED_ROUTES: readonly ProtectedRoute[] = [
  { id: "hearthfen-main", zone: "over", points: PATH_MAIN, clearance: 2.5 },
  { id: "workshop-lane", zone: "over", points: [center(SPAWN), [0.5, -8], center(bell), center(workshop), [-6.6, 12.2], [0, 16]], clearance: 1.5 },
  { id: "legacy-homestead", zone: "over", points: [[1.5, -40], center(homestead)], clearance: 1.5 },
  { id: "wolf-clearing", zone: "over", points: [[-7, 78], [1, 83], center(wolf)], clearance: 2 },
  { id: "green-gate-road", zone: "over", points: [[0.5, 2], ...PATH_EAST], clearance: 3.5 },
  { id: "kingsroad", zone: "kingdom", points: within(KINGDOM_W04_ROADS.kingsroad, "kingdom"), clearance: 3.5 },
  { id: "harrenvale-west-street", zone: "kingdom", points: [[-48, 0], [0, 0]], clearance: 2.5 },
  { id: "harrenvale-north-south-street", zone: "kingdom", points: [[0, -48], [0, 48]], clearance: 2.5 },
  { id: "kingdom-north-road", zone: "kingdom", points: within(KINGDOM_W04_ROADS.north, "kingdom"), clearance: 3.5 },
  { id: "kingdom-south-road", zone: "kingdom", points: [...KINGDOM_W04_ROADS.south, [0, -164]], clearance: 3.5 },
  { id: "east-quarry-track", zone: "kingdom", points: KINGDOM_W04_ROADS.quarry, clearance: 3 },
  { id: "lanternvein-approach", zone: "kingdom", points: [[104, 42], [101, 49], [103, 55], [107, 57], center(MINE_ENTRANCE)], clearance: 3.5 },
];

function portalAnchor(id: string, route: string, clearance: number): StarterAnchor {
  const portal = PORTALS.find((p) => p.id === id)!;
  return { id, zone: portal.from === "over" ? "over" : "kingdom", x: portal.x, z: portal.z, route, clearance };
}

export const STARTER_ANCHORS: readonly StarterAnchor[] = [
  { id: "hearthfen-spawn", zone: "over", x: SPAWN.x, z: SPAWN.z, route: "workshop-lane", clearance: 1 },
  { id: "hearthfen-bell", zone: "over", ...bell, route: "workshop-lane", clearance: 1 },
  { id: "tanic-workshop-stop", zone: "over", ...workshop, route: "workshop-lane", clearance: 1 },
  { id: "legacy-homestead-plot", zone: "over", ...homestead, route: "legacy-homestead", clearance: 1 },
  { id: "castle-door", zone: "over", ...CASTLE_DOOR, route: "hearthfen-main", clearance: 1 },
  { id: "kingsbridge", zone: "over", ...BRIDGE, route: "green-gate-road", clearance: 2 },
  { id: "green-gate", zone: "over", ...GATE, route: "green-gate-road", clearance: 2 },
  portalAnchor("over_kingdom", "green-gate-road", 2),
  portalAnchor("kingdom_over", "kingsroad", 2),
  { id: "harrenvale-west-gate", zone: "kingdom", x: -HARRENVALE_WALL_RADIUS, z: 0, route: "harrenvale-west-street", clearance: 2 },
  { id: "harrenvale-north-gate", zone: "kingdom", x: 0, z: HARRENVALE_WALL_RADIUS, route: "harrenvale-north-south-street", clearance: 2 },
  { id: "harrenvale-south-gate", zone: "kingdom", x: 0, z: -HARRENVALE_WALL_RADIUS, route: "harrenvale-north-south-street", clearance: 2 },
  portalAnchor("kingdom_hunt", "kingdom-north-road", 1.5),
  portalAnchor("kingdom_mire", "kingdom-south-road", 2),
  portalAnchor("kingdom_mine", "lanternvein-approach", 3.5),
];

export const QUARRY_CAIRNS: readonly RouteObstacle[] = [
  { id: "quarry-fork-cairn", zone: "kingdom", x: 96.5, z: 51, radius: 0.65 },
  { id: "mine-mouth-cairn", zone: "kingdom", x: 112.2, z: 54.5, radius: 0.65 },
];

export function distanceToRoute(x: number, z: number, points: readonly Point[]): number {
  let best = Infinity;
  for (let i = 0; i < points.length; i++) {
    const [ax, az] = points[i];
    const [bx, bz] = points[i + 1] ?? points[i];
    const dx = bx - ax, dz = bz - az;
    const lengthSq = dx * dx + dz * dz;
    const t = lengthSq ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lengthSq)) : 0;
    best = Math.min(best, Math.hypot(x - ax - t * dx, z - az - t * dz));
  }
  return best;
}

export function nearestProtectedRoute(x: number, z: number, zone: StarterZone = "kingdom") {
  if (!insideBounds(x, z, zone)) return null;
  let nearest: { route: ProtectedRoute; centerDistance: number; distance: number } | null = null;
  for (const route of PROTECTED_ROUTES) {
    if (route.zone !== zone) continue;
    const centerDistance = distanceToRoute(x, z, route.points);
    const distance = Math.max(0, centerDistance - route.clearance);
    if (!nearest || distance < nearest.distance || (distance === nearest.distance && centerDistance < nearest.centerDistance)) {
      nearest = { route, distance, centerDistance };
    }
  }
  return nearest;
}

export function isOnProtectedRoute(x: number, z: number, zone: StarterZone = "kingdom"): boolean {
  return nearestProtectedRoute(x, z, zone)?.distance === 0;
}

/** Checks the proposed corridors against their required anchors and the supplied obstacle footprints, not live terrain. */
export function validateStarterRegionIntegrity({ anchors = STARTER_ANCHORS, routes = PROTECTED_ROUTES, obstacles = QUARRY_CAIRNS }: {
  anchors?: readonly StarterAnchor[]; routes?: readonly ProtectedRoute[]; obstacles?: readonly RouteObstacle[];
} = {}): string[] {
  const errors: string[] = [];
  for (const route of routes) {
    if (!Number.isFinite(route.clearance) || route.clearance <= 0 || route.points.length < 2 ||
        route.points.some(([x, z]) => !insideBounds(x, z, route.zone))) errors.push(`${route.id}: invalid corridor`);
  }
  for (const anchor of anchors) {
    const route = routes.find((r) => r.id === anchor.route && r.zone === anchor.zone);
    if (!insideBounds(anchor.x, anchor.z, anchor.zone)) errors.push(`${anchor.id}: outside ${anchor.zone} bounds`);
    else if (!route || !Number.isFinite(anchor.clearance) || anchor.clearance < 0 ||
      distanceToRoute(anchor.x, anchor.z, route.points) + anchor.clearance > route.clearance) errors.push(`${anchor.id}: insufficient ${anchor.route} clearance`);
  }
  for (const obstacle of obstacles) {
    if (!insideBounds(obstacle.x, obstacle.z, obstacle.zone) || !Number.isFinite(obstacle.radius) || obstacle.radius < 0) {
      errors.push(`${obstacle.id}: invalid obstacle footprint`);
      continue;
    }
    for (const route of routes) {
      if (route.zone === obstacle.zone && distanceToRoute(obstacle.x, obstacle.z, route.points) < route.clearance + obstacle.radius) {
        errors.push(`${obstacle.id}: obstructs ${route.id}`);
      }
    }
  }
  return errors;
}
