import { SEAMS, mineCenter, mineWidth } from "../data/mining.ts";
import { PORTALS, ZONES } from "../data/zones.ts";
import { intersects, type ProtectedVolumeCheck, type Volume } from "./excavation.ts";
import { HOLLOW, mineFloor, mineInside, mineWater } from "./mineLayout.ts";
import type { MovePlayerTarget } from "./solo-route.ts";
import type { CaveDepths } from "./w05.ts";

const X = ZONES.mine.ox;
const mineExit = PORTALS.find((p) => p.id === "mine_kingdom")!;
const mineArrival = PORTALS.find((p) => p.id === "kingdom_mine")!;
const nodes = SEAMS.filter((s) => s.zone === "mine");

function footprint(x: number, z: number, halfX: number, halfZ: number, bottom: number, top: number): Volume {
  const y = mineFloor(x, z);
  return { min: [X + x - halfX, y + bottom, z - halfZ], max: [X + x + halfX, y + top, z + halfZ] };
}

export const mineSupportFrames = Array.from({ length: 9 }, (_, i) => {
  const z0 = 4 + i * 10;
  const z = [z0, z0 + 1.8, z0 - 1.8].find((v) => !nodes.some((s) => Math.abs(s.z - v) < 1.5)) ?? z0;
  return { z0, z, x: mineCenter(z), w: mineWidth(z) - 1.25 };
});

const entryEnd = Math.max(mineExit.z + mineExit.r, mineArrival.tz + 0.5);
const protectedVolumes = [
  footprint(mineExit.x, entryEnd / 2, 2.3, entryEnd / 2, -0.5, 4.3),
  ...mineSupportFrames.flatMap(({ x, z, w }) => [
    footprint(x - w, z, 0.27, 0.33, -0.5, 3.85),
    footprint(x + w, z, 0.27, 0.33, -0.5, 3.85),
    footprint(x, z, w + 0.45, 0.33, 3.46, 3.98),
  ]),
];

export const protectedMineVolume: ProtectedVolumeCheck = (candidate) =>
  protectedVolumes.some((anchor) => intersects(anchor, candidate));

export const HOLLOW_ROUTE = [
  { x: -7.8, z: 29.4, label: "To Amethyst Hollow" },
  { x: HOLLOW.x - 0.6, z: HOLLOW.z - 0.6, label: "To Abandoned Cut" },
] as const;

export function hollowLanding(x: number, z: number, depths: CaveDepths | undefined,
  protectedVolume: ProtectedVolumeCheck = protectedMineVolume): MovePlayerTarget | null {
  if (!depths || depths.upper || depths.deep || !Number.isFinite(x) || !Number.isFinite(z)
    || !mineInside(x, z) || mineWater(x, z) > 0) return null;
  if (protectedVolume(footprint(x, z, 0.42, 0.42, -0.15, 1.9))) return null;
  return { zone: "mine", x: X + x, z };
}
