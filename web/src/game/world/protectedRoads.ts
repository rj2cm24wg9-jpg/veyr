import { ZONES, type ZoneId } from "../data/zones.ts";
import { smoothPath, smoothstep } from "../engine/noise.ts";

type Point = readonly [number, number];
export type SurfaceRoad = { id: string; zone: ZoneId; halfWidth: number; paths: readonly (readonly Point[])[]; axisWidth?: true };

function sampleLane(zone: "waste" | "burger", step: number, centerX: (z: number) => number): Point[] {
  const { minZ, maxZ } = ZONES[zone].bounds;
  const points: Point[] = [];
  for (let z = minZ; z < maxZ; z += step) points.push([centerX(z), z]);
  return [...points, [centerX(maxZ), maxZ]];
}

// Snapshots of the authored grading support; these widths protect only the terrain surface.
export const SURFACE_ROADS: readonly SurfaceRoad[] = [
  { id: "route:kingdom:roads", zone: "kingdom", halfWidth: 10, paths: [
    smoothPath([[-205, 0], [-160, 0.5], [-138, 2], [-112, -1.5], [-84, 1], [-62, -0.5], [-44, 0]]),
    smoothPath([[0, 42], [2.5, 54], [11, 70], [24, 89], [36, 111], [49, 137], [59, 158], [63, 176], [66, 210]]),
    smoothPath([[0, -42], [0.6, -62], [-1.8, -86], [1.2, -108], [0, -124]]),
    smoothPath([[4, 58], [28, 61], [56, 55], [82, 47], [104, 42], [116, 41]]),
    smoothPath([[0.6, -66], [24, -74], [52, -79], [76, -80], [88, -80]]),
    smoothPath([[-62, -0.5], [-68, -14], [-78, -30], [-87, -43], [-93, -53]]),
  ] },
  { id: "route:kingdom:causeway", zone: "kingdom", halfWidth: 4.4, axisWidth: true, paths: [[[0, ZONES.kingdom.bounds.minZ], [0, -112]]] },
  { id: "route:hunt:track", zone: "hunt", halfWidth: 8, paths: [smoothPath([
    [0, -156], [0, -130], [-3, -116], [-9, -102], [-13, -90], [-13, -76], [-9, -62], [-2, -48], [6, -34], [8, -20], [3, -6], [-6, 8],
    [-10, 22], [-8, 38], [-2, 52], [6, 64], [10, 76], [8, 88], [8, 100], [10, 112], [10, 126],
  ])] },
  { id: "route:hunt:trails", zone: "hunt", halfWidth: 6, paths: [
    smoothPath([[-6, 8], [-20, 4], [-34, -2]]), smoothPath([[-2, -48], [14, -56], [30, -62]]),
    smoothPath([[8, -20], [24, 4], [38, 26], [48, 40]]), smoothPath([[-8, 38], [-30, 46], [-52, 54], [-66, 58]]),
  ] },
  { id: "route:mire:causeway", zone: "mire", halfWidth: 6.5, paths: [smoothPath([
    [0, 164], [0, 146], [-2, 132], [-8, 118], [-12, 104], [-14, 90], [-16, 76], [-15, 64], [-10, 50], [-2, 38], [4, 24], [6, 10], [4, -4],
    [-2, -18], [-6, -32], [-5, -46], [0, -60], [3, -74], [2, -90], [0, -106], [0, -122], [0, -137],
  ])] },
  { id: "route:waste:ash-road", zone: "waste", halfWidth: 7, axisWidth: true, paths: [
    sampleLane("waste", 3, (z) => Math.sin(z * 0.03) * 5 * (1 - smoothstep(110, 135, Math.abs(z)))),
  ] },
  { id: "route:burger:griddle-lane", zone: "burger", halfWidth: 7, axisWidth: true, paths: [
    sampleLane("burger", 2, (z) => Math.sin(z * 0.07) * 3 * smoothstep(8, 20, z) * (1 - smoothstep(46, 56, z))),
  ] },
];
